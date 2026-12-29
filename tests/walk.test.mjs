import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/v1/routes/compare/route.ts";
import { applyEstimate, deviceStore, duration, example, fare, forecast, pendingRoute, route, routeDifference, withRoute } from "../lib/v2.ts";

const modes=["walk","transit","taxi"];
const query=(requested=modes,extra={})=>POST(new Request("http://localhost/api/v1/routes/compare",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    requestId:"walk-test",modes:requested,departureAt:"now",taxiWaitMinutes:5,
    origin:{longitude:127.1,latitude:37.2},destination:{longitude:127.3,latitude:37.4},...extra,
  })
}));
const walking=()=>Response.json({status:"OK",route:{properties:{totalTime:1801,totalDistance:2050},legs:[
  {properties:{time:901}},{properties:{time:900}}
]}});
function services(t,walk=walking){
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  return t.mock.method(globalThis,"fetch",async url=>{
    switch(url.pathname){
      case "/v2/routing/walk":return walk();
      case "/v2/routing/publictraffic":return Response.json({status:"OK",routes:[
        {properties:{totalTime:1200,fare:{value:1550}},steps:[{properties:{type:"WALKING",time:300}}]}
      ]});
      case "/v1/directions":return Response.json({routes:[
        {result_code:0,summary:{duration:720,fare:{taxi:9500,toll:0}}}
      ]});
      default: throw Error("Unexpected provider");
    }
  });
}

test("세 수단 동시 요청, 도보 경로 한 건의 총시간과 거리를 읽고 0원으로 계산",async t=>{
  const mock=services(t);
  const response=await query();
  assert.equal(response.status,200);
  const {status,data}=await response.json();
  assert.equal(status,"ok");
  assert.deepEqual(data.options.map(o=>o.mode),modes);
  assert.equal(mock.mock.callCount(),3);
  const [url,init]=mock.mock.calls[0].arguments;
  assert.equal(url.origin,"https://dapi.kakao.com");
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    start_x:"127.1",start_y:"37.2",end_x:"127.3",end_y:"37.4",input_coord:"WGS84",route_mode:"BROAD_FIRST",
  });
  assert.equal(init.cache,"no-store");
  const [walk,bus,cab]=data.options;
  assert.equal(walk.provider,"kakao-map");
  assert.equal(walk.departureAt,cab.departureAt);
  assert.equal(walk.departureAt,bus.departureAt);
  assert.equal(walk.distanceMeters,2050);
  assert.equal(walk.durationSeconds,1801);
  assert.equal(walk.totalMinutes,31);
  assert.equal(walk.walkMinutes,31);
  assert.equal(walk.waitMinutes,null);
  assert.equal(walk.fareWon,0);
  assert.equal(bus.walkMinutes,5);
  assert.equal(bus.totalMinutes,20);
  assert.equal(cab.totalMinutes,17);
});

test("도보 기준 양방향 시간·비용 차이, 대기 미정과 통행료 미확인",async t=>{
  services(t);
  const [walk,bus,cab]=(await (await query()).json()).data.options;
  assert.deepEqual(routeDifference(walk,bus,5),{savedMinutes:11,extraFareWon:1550});
  assert.deepEqual(routeDifference(bus,walk,15),{savedMinutes:-11,extraFareWon:-1550});
  assert.deepEqual(routeDifference(walk,cab,5),{savedMinutes:14,extraFareWon:9500});
  assert.deepEqual(routeDifference(cab,walk,5),{savedMinutes:-14,extraFareWon:-9500});
  assert.equal(routeDifference(cab,walk,null).savedMinutes,null);
  assert.equal(routeDifference({...cab,tollWon:null},walk,5).extraFareWon,null);
  assert.equal(routeDifference(walk,{...bus,fareWon:null},null).extraFareWon,null);
});

test("도보 적용, 여유 시간 재계산, 재조회 시 도보 선택 유지와 이전 저장 형식 호환",async t=>{
  services(t);
  const [walk]=(await (await query(["walk"])).json()).data.options;
  const now=29000000, data=example(now);
  const leg=applyEstimate(walk,15);
  assert.equal(leg.mode,"walk");
  assert.equal(duration(leg),31);
  assert.equal(fare(leg),0);
  const next=withRoute(data.trip,1,leg);
  const f=forecast(next,now,10);
  assert.equal(f.arrival[1],now+31);
  assert.equal(f.remaining,forecast(data.trip,now,10).remaining-21);
  const saved=deviceStore({...data,trip:next});
  assert.equal(pendingRoute(saved.trip),1);
  assert.equal(route(saved.trip,1).mode,"walk");
  assert.equal(route(saved.trip,1).fetchedAt,undefined);
  assert.equal(route(saved.trip,1).fareWon,undefined);
  assert.equal(route(data.trip,1).mode,"transit");
  for(const taxi of [true,false]){
    const id=Object.keys(data.trip.routes)[0];
    const old={...data.trip,routes:{[id]:{minutes:10,taxi}}};
    assert.equal(route(deviceStore({...data,trip:old}).trip,1).mode,taxi?"taxi":"transit");
  }
});

test("도보만 실패하면 나머지 결과 유지, 도보만 재시도 가능",async t=>{
  const mock=services(t,()=>new Response("sensitive",{status:403}));
  const out=await (await query()).json();
  assert.equal(out.status,"partial");
  assert.equal(out.issues[0].target,"walk");
  assert.deepEqual(out.data.options.map(o=>o.mode),["transit","taxi"]);
  assert.doesNotMatch(JSON.stringify(out),/sensitive/);
  mock.mock.mockImplementation(walking);
  const retry=await (await query(["walk"])).json();
  assert.equal(retry.data.options[0].mode,"walk");
  assert.equal(mock.mock.callCount(),4);
});

test("도보 경로 없음·형식 오류·중복 모드·동일 좌표를 구분",async t=>{
  const mock=services(t);
  for(const status of ["SAME_POINT","START_LINK_NOT_FOUND","END_LINK_NOT_FOUND","TOO_FAR_AWAY","TOO_MANY_SEARCH_LINK","ROUTE_RESULT_NOT_FOUND"]){
    mock.mock.mockImplementation(()=>Response.json({status}));
    const r=await query(["walk"]);
    assert.equal(r.status,200);
    assert.deepEqual((await r.json()).data.options,[]);
  }
  mock.mock.mockImplementation(()=>Response.json({status:"OK",route:{properties:{totalTime:-1}}}));
  assert.equal((await query(["walk"])).status,502);
  const invalid=await query(["walk","walk"]);
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).issues[0].target,"walk");
  const same=await query(["walk"],{destination:{longitude:127.1,latitude:37.2}});
  assert.equal(same.status,400);
  assert.equal((await same.json()).issues[0].target,"walk");
  assert.equal(mock.mock.callCount(),7);
});
