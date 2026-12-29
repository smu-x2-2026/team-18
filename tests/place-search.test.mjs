import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/v1/places/search/route.ts";
import { example, placeKey, update, pair } from "../lib/v2.ts";

const search = query => POST(new Request("http://localhost/api/v1/places/search", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query, requestId: "test-1" }),
}));
const row = {id:"12", place_name:"예시 카페", category_group_code:"CE7",
  address_name:"예시동", road_address_name:"", x:"127.02", y:"37.5"};
const reply = documents => Response.json({documents,meta:{is_end:false}});
// This test file runs in its own process. Never contact the provider.
delete process.env.KAKAO_REST_API_KEY;
test("공백·길이 오류와 설정 누락은 카카오 요청 없이 처리",async t=>{
  const mock=t.mock.method(globalThis,"fetch",()=>{throw Error()});
  assert.equal((await search(" ")).status,400);
  assert.equal((await search("가".repeat(65))).status,400);
  assert.equal((await search("역")).status,503);
  assert.equal(mock.mock.callCount(),0);
});
test("검색어 정리, 주소 대체, 경위도와 유형 변환, 추가 결과 표시",async t=>{
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  const mock=t.mock.method(globalThis,"fetch",async()=>reply([row]));
  const result=await (await search(" 카페 & 역 ")).json();
  const [url,options]=mock.mock.calls[0].arguments;
  assert.equal(url.searchParams.get("query"),"카페 & 역");
  assert.equal(options.cache,"no-store");
  assert.equal(result.requestId,"test-1");
  assert.equal(result.data.hasMore,true);
  assert.deepEqual(result.data.places,[{id:"12",name:"예시 카페",kind:"카페",address:"예시동",longitude:127.02,latitude:37.5}]);
});
test("빈 결과와 좌표 오류, 인증 실패, 한도 초과를 구분하고 원문을 숨김",async t=>{
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  const mock=t.mock.method(globalThis,"fetch",async()=>reply([]));
  assert.deepEqual((await (await search("역")).json()).data.places,[]);
  mock.mock.mockImplementation(async()=>reply([{...row,y:""}]));
  assert.equal((await search("역")).status,502);
  for(const [code,status] of [[401,503],[403,503],[429,429],[500,502]]){
    mock.mock.mockImplementation(async()=>new Response("private detail",{status:code}));
    const r=await search("예시");
    assert.equal(r.status,status);
    assert.doesNotMatch(await r.text(),/private detail/);
  }
});
test("같은 이름의 다른 지점으로 변경하면 이전 구간 선택을 해제",()=>{
  const trip=example(29000000).trip;
  const [a,b]=trip.stops;
  const first={...a,location:{id:"123"}};
  const other={...a,location:{id:"456"}};
  const route=pair(a,b);
  const before={...trip,stops:[first,b],routes:{[route]:{minutes:12,taxi:true}}};
  assert.notEqual(placeKey(first),placeKey(other));
  assert.equal(update(before,0,other).routes[route],undefined);
  assert.equal(before.routes[route].taxi,true);
});
