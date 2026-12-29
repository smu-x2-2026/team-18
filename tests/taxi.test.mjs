import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/v1/routes/compare/route.ts";
import {applyEstimate, duration, fare, example, withRoute, forecast, travelLabel} from "../lib/v2.ts";

const query=(params={})=>POST(new Request("http://localhost/api/v1/routes/compare",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    requestId:"trip-test",origin:{longitude:127,latitude:37},destination:{longitude:127.1,latitude:37.1},
    modes:["taxi"],departureAt:"now",...params
  })
}));
const ok=summary=>Response.json({routes:[{result_code:0,summary}]});
test("검색한 구간만 조회하고 잘못된 좌표와 미래 시각은 거부",async t=>{
  const mock=t.mock.method(globalThis,"fetch",()=>{throw Error()});
  assert.equal((await query({origin:{longitude:181,latitude:60}})).status,400);
  assert.equal((await query({departureAt:"2027-01-01T12:00:00+09:00"})).status,400);
  assert.equal((await query({taxiWaitMinutes:-1})).status,400);
  for(const modes of [[],["bike"],["transit","transit"],["taxi","taxi"],["taxi","transit","bike"]]){
    assert.equal((await query({modes})).status,400);
  }
  assert.equal(mock.mock.callCount(),0);
});
test("배차 대기 미정과 0분 구분, 올림한 주행 시간과 대기 한 번만 반영",async t=>{
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  const mock=t.mock.method(globalThis,"fetch",async()=>ok({duration:901,fare:{taxi:8200,toll:0}}));
  const {data}=await (await query()).json();
  const o=data.options[0];
  assert.equal(mock.mock.calls[0].arguments[0].searchParams.get("origin"),"127,37");
  assert.equal(o.durationMinutes,16);
  assert.equal(o.totalMinutes,null);
  assert.equal(applyEstimate(o,null),null);
  assert.equal(duration(applyEstimate(o,0)),16);
  const leg=applyEstimate(o,5);
  assert.equal(duration(leg),21);
  assert.equal(fare(leg),8200);
  const now=29000000;
  const trip=example(now).trip;
  const next=withRoute(trip,1,leg);
  assert.equal(forecast(next,now,10).arrival[1],now+21);
  assert.equal(travelLabel(trip),"이동 시간 예시");
  assert.equal(travelLabel(next),"조회 시간과 예시 혼합");
  assert.equal(travelLabel(withRoute(next,2,leg)),"조회 당시 예상 시간");
  assert.equal((await (await query({taxiWaitMinutes:0})).json()).data.options[0].totalMinutes,16);
});
test("요금 누락·경로 없음·업체 오류는 예시로 대체하지 않음",async t=>{
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  const mock=t.mock.method(globalThis,"fetch",async()=>ok({duration:600}));
  assert.equal((await (await query()).json()).data.options[0].fareWon,null);
  mock.mock.mockImplementation(async()=>Response.json({routes:[]}));
  assert.deepEqual((await (await query()).json()).data.options,[]);
  mock.mock.mockImplementation(async()=>ok({duration:-1}));
  assert.equal((await query()).status,502);
  for(const [code,status] of [[401,503],[403,503],[429,429],[500,502]]){
    mock.mock.mockImplementation(async()=>new Response("private",{status:code}));
    const r=await query();
    assert.equal(r.status,status);
    assert.doesNotMatch(await r.text(),/private/);
  }
});
