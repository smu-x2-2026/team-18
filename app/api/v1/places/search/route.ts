import rules from "../../../../../data/v2.json" with { type: "json" };
import type { SearchPlace } from "../../../../../lib/v2";

const errors = {
  400: ["INVALID_INPUT", "장소 이름을 1~64자로 입력해 주세요."],
  429: ["RATE_LIMIT", "검색이 많아요. 잠시 후 다시 시도해 주세요."],
  502: ["UPSTREAM_ERROR", "장소를 불러오지 못했어요."],
  503: ["UNAVAILABLE", "지금은 카카오 장소 검색을 사용할 수 없어요."],
  504: ["TIMEOUT", "검색이 지연되고 있어요."],
};

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function place(row: Record<string, unknown>): SearchPlace {
  const id = clean(row?.id), name = clean(row?.place_name);
  const x = clean(row?.x), y = clean(row?.y);
  const longitude = Number(x), latitude = Number(y);
  if (!/^\d+$/.test(id) || !name || !x || !y ||
      !(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) {
    throw new Error("Invalid place");
  }
  const address = clean(row.road_address_name) || clean(row.address_name) || null;
  const kind = row.category_group_code === "CE7" ? "카페" : row.category_group_code === "FD6" ? "식당" : null;
  return { id, name, address, longitude, latitude, kind };
}

export async function POST(request: Request) {
  const input = request.headers.get("content-type")?.includes("application/json")
    ? await request.json().catch(() => null) : null;
  const query = clean(input?.query);
  const nearby = input?.nearby;
  const code = nearby?.kind === "카페" ? "CE7" : nearby?.kind === "식당" ? "FD6" : null;
  const requestId = clean(input?.requestId).slice(0, 128);
  const headers = { "Cache-Control": "no-store" };
  function fail(status: keyof typeof errors) {
    const [code, detail] = errors[status];
    const message = status === 400 && nearby !== undefined ? "주변을 검색할 위치와 장소 유형을 확인해 주세요." : detail;
    const issues = [{ target: "places", code, message, retryable: status !== 400 && status !== 503 }];
    return Response.json({ requestId, status: "error", source: "live", data: null, issues }, { status, headers });
  }
  if (!requestId) return fail(400);
  if (nearby !== undefined) {
    if (!code || input.query !== undefined || !Number.isFinite(nearby.longitude) || Math.abs(nearby.longitude) > 180 ||
        !Number.isFinite(nearby.latitude) || Math.abs(nearby.latitude) > 90) return fail(400);
  } else if (!query || query.length > 64) return fail(400);
  const key = process.env.KAKAO_REST_API_KEY?.trim();
  if (!key) return fail(503);
  const url = new URL(code ? "https://dapi.kakao.com/v2/local/search/category.json"
    : "https://dapi.kakao.com/v2/local/search/keyword.json");
  url.search = new URLSearchParams(code ? {
    category_group_code: code, x: String(nearby.longitude), y: String(nearby.latitude),
    radius: String(rules.nearby.radius), sort: "distance", size: String(rules.nearby.pageSize),
  } : { query, size: "5" }).toString();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(6000)]);
  try {
    const response = await fetch(url, {
      headers: { Authorization: "KakaoAK " + key }, signal, cache: "no-store", redirect: "error",
    });
    if (response.status === 401 || response.status === 403) return fail(503);
    if (response.status === 429) return fail(429);
    const result = await response.json();
    if (result?.code === -10) return fail(429);
    if (!response.ok) return fail(502);
    if (!Array.isArray(result?.documents) || typeof result.meta?.is_end !== "boolean") return fail(502);
    const places = code ? result.documents.flatMap((row: Record<string, unknown>) => {
      if (row?.category_group_code !== code) return [];
      const categories = clean(row.category_name).split(">").map(s => s.trim());
      if (code === "FD6" && categories.some(s => ["카페","간식","술집","주점","제과,베이커리"].includes(s))) return [];
      const meters = clean(row.distance);
      if (!/^\d+$/.test(meters) || Number(meters) > rules.nearby.radius) return [];
      try {
        const p = place(row);
        return [{ ...p, meters: Number(meters) }];
      } catch {
        return [];
      }
    }) : result.documents.map(place);
    const data = { places, hasMore: !result.meta.is_end };
    return Response.json({ requestId, status: "ok", source: "live", data, issues: [] }, { headers });
  } catch {
    return fail(signal.aborted ? 504 : 502);
  }
}
