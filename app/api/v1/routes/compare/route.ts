import type { RouteMode, RouteOption } from "../../../../../lib/v2";

type Point = { longitude: number; latitude: number };
type Estimate = Omit<RouteOption, "departureAt" | "fetchedAt" | "source">;
const errors = {
  400: ["INVALID_INPUT", "서로 다른 두 장소를 검색해서 골라 주세요."],
  429: ["RATE_LIMIT", "조회 한도에 도달했어요. 잠시 후 다시 시도해 주세요."],
  502: ["UPSTREAM_ERROR", "경로 정보를 받지 못했어요."],
  503: ["UNAVAILABLE", "경로 조회 설정을 확인해 주세요."],
  504: ["TIMEOUT", "경로 조회가 지연되고 있어요."],
};
type Failure = keyof typeof errors;
type Result = { mode: RouteMode; options: RouteOption[] } | { mode: RouteMode; error: Failure };

function valid(point: Point) {
  return Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180 &&
    Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90;
}
function count(v: unknown) {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
function issue(target: RouteMode, status: Failure) {
  const [code, message] = errors[status];
  return { target, code, message, retryable: status !== 400 && status !== 503 };
}

function walkOptions(body: Record<string, unknown>): Estimate[] | null {
  const noRoute = ["SAME_POINT", "START_LINK_NOT_FOUND", "END_LINK_NOT_FOUND",
    "TOO_FAR_AWAY", "TOO_MANY_SEARCH_LINK", "ROUTE_RESULT_NOT_FOUND"];
  if (noRoute.includes(String(body.status))) return [];
  if (body.status !== "OK") return null;
  const properties = record(record(body.route).properties);
  const seconds = count(properties.totalTime);
  if (!seconds) return null;
  const minutes = Math.ceil(seconds / 60);
  return [{
    id: "walk-1", mode: "walk", provider: "kakao-map",
    durationSeconds: seconds, durationMinutes: minutes, totalMinutes: minutes, walkMinutes: minutes,
    distanceMeters: count(properties.totalDistance), waitMinutes: null, transfers: 0,
    fareWon: 0, tollWon: null, steps: [],
  }];
}

function transitOptions(body: Record<string, unknown>): Estimate[] | null {
  if (["NO_RESULTS", "STARTNODES_NULL", "ENDNODES_NULL", "EQUAL_POINTS"].includes(String(body.status))) return [];
  if (body.status !== "OK" || !Array.isArray(body.routes)) return null;
  const options: Estimate[] = [];
  for (const [i, route] of body.routes.entries()) {
    const p = record(route?.properties);
    const seconds = count(p.totalTime);
    if (!seconds) continue;
    const steps: string[] = [];
    let walkSeconds = 0, hasWalk = false, complete = true;
    for (const part of Array.isArray(route.steps) ? route.steps : []) {
      const s = record(part?.properties);
      if (s.type === "WALKING") {
        const time = count(s.time);
        if (time === null) complete = false;
        else walkSeconds += time;
        hasWalk = true;
      } else if (s.type === "BUS" || s.type === "SUBWAY") {
        const names = Array.isArray(s.vehicles)
          ? s.vehicles.map(v => v?.name).filter(n => typeof n === "string" && n.trim()) : [];
        const name = names[0]?.trim().slice(0, 60) || (s.type === "BUS" ? "버스" : "지하철");
        steps.push(name + (names.length > 1 ? " 외 " + (names.length - 1) + "개" : ""));
      } else complete = false;
    }
    const minutes = Math.ceil(seconds / 60);
    options.push({
      id: "transit-" + (i + 1), mode: "transit", provider: "kakao-map",
      durationSeconds: seconds, durationMinutes: minutes, waitMinutes: null, totalMinutes: minutes,
      walkMinutes: hasWalk && complete && walkSeconds <= seconds ? Math.ceil(walkSeconds / 60) : null,
      transfers: count(p.transfers), distanceMeters: count(p.totalDistance),
      fareWon: count(record(p.fare).value), tollWon: null, steps,
    });
  }
  if (body.routes.length && !options.length) return null;
  return options.sort((a, b) => a.durationSeconds - b.durationSeconds);
}

function taxiOptions(body: Record<string, unknown>, wait: number | null): Estimate[] | null {
  if (!Array.isArray(body.routes)) return null;
  if (!body.routes.length) return [];
  const route = body.routes[0];
  const code = count(route?.result_code);
  if (code === null) return null;
  if (code !== 0) return [];
  const summary = record(route.summary);
  const seconds = count(summary.duration);
  if (!seconds) return null;
  const minutes = Math.ceil(seconds / 60);
  const fare = record(summary.fare);
  return [{
    id: "taxi-1", mode: "taxi", provider: "kakao-mobility", durationSeconds: seconds,
    durationMinutes: minutes, waitMinutes: wait, totalMinutes: wait === null ? null : minutes + wait,
    walkMinutes: null, transfers: null, distanceMeters: count(summary.distance),
    fareWon: count(fare.taxi), tollWon: count(fare.toll), steps: [],
  }];
}

function directions(mode: RouteMode, a: Point, b: Point) {
  if (mode === "walk" || mode === "transit") {
    const path = mode === "walk" ? "walk" : "publictraffic";
    const url = new URL("https://dapi.kakao.com/v2/routing/" + path);
    url.search = new URLSearchParams({
      start_x: String(a.longitude), start_y: String(a.latitude),
      end_x: String(b.longitude), end_y: String(b.latitude), input_coord: "WGS84",
    }).toString();
    if (mode === "walk") url.searchParams.set("route_mode", "BROAD_FIRST");
    return url;
  }
  const url = new URL("https://apis-navi.kakaomobility.com/v1/directions");
  url.search = new URLSearchParams({
    origin: a.longitude + "," + a.latitude, destination: b.longitude + "," + b.latitude, summary: "true",
  }).toString();
  return url;
}

// The departure time is a shared reference for this lookup, never a future traffic prediction.
export async function POST(request: Request) {
  const input = request.headers.get("content-type")?.includes("application/json")
    ? await request.json().catch(() => null) : null;
  const requestId = typeof input?.requestId === "string" ? input.requestId.trim().slice(0, 128) : "";
  const headers = { "Cache-Control": "no-store" };
  const base = { requestId, source: "live" };
  const { origin: a, destination: b, modes, taxiWaitMinutes: wait = null } = input ?? {};
  if (!requestId || !valid(a) || !valid(b) || (a.longitude === b.longitude && a.latitude === b.latitude) ||
      !Array.isArray(modes) || !modes.length || modes.length > 3 || new Set(modes).size !== modes.length ||
      modes.some(m => m !== "walk" && m !== "transit" && m !== "taxi") || input.departureAt !== "now" ||
      (wait !== null && (count(wait) === null || wait > 120))) {
    const targets = Array.isArray(modes) ? modes.filter(m => m === "walk" || m === "transit" || m === "taxi") : [];
    const issues = [...new Set<RouteMode>(targets.length ? targets : ["taxi"])].map(m => issue(m, 400));
    return Response.json({ ...base, status: "error", data: null, issues }, { status: 400, headers });
  }

  const key = process.env.KAKAO_REST_API_KEY?.trim();
  const departureAt = new Date().toISOString();
  async function lookup(mode: RouteMode): Promise<Result> {
    if (!key) return { mode, error: 503 };
    const timeout = AbortSignal.timeout(7000);
    try {
      const response = await fetch(directions(mode, a, b), {
        headers: { Authorization: "KakaoAK " + key }, redirect: "error", cache: "no-store",
        signal: AbortSignal.any([request.signal, timeout]),
      });
      if (response.status === 401 || response.status === 403) return { mode, error: 503 };
      if (response.status === 429) return { mode, error: 429 };
      const body = record(await response.json());
      if (body.code === -10) return { mode, error: 429 };
      if (!response.ok) return { mode, error: 502 };
      const candidates = mode === "walk" ? walkOptions(body)
        : mode === "transit" ? transitOptions(body) : taxiOptions(body, wait);
      if (!candidates) return { mode, error: 502 };
      const fetchedAt = new Date().toISOString();
      return { mode, options: candidates.map(o => ({ ...o, source: "live", departureAt, fetchedAt })) };
    } catch {
      return { mode, error: timeout.aborted ? 504 : 502 };
    }
  }

  const results = await Promise.all(modes.map(lookup));
  const issues = results.flatMap(r => "error" in r ? [issue(r.mode, r.error)] : []);
  const options = results.flatMap(r => "options" in r ? r.options : []);
  const first = results[0];
  if (issues.length === results.length && "error" in first) {
    return Response.json({ ...base, status: "error", data: null, issues }, { status: first.error, headers });
  }
  return Response.json({ ...base, status: issues.length ? "partial" : "ok", data: { options }, issues }, { headers });
}
