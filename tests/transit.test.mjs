import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/v1/routes/compare/route.ts";
import { applyEstimate, deviceStore, duration, example, fare, forecast, pendingRoute, route, routeDifference, withRoute } from "../lib/v2.ts";

const query=(modes=["transit","taxi"],extra={})=>POST(new Request("http://localhost/api/v1/routes/compare",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({requestId:"test",origin:{longitude:127,latitude:37.5},
    destination:{longitude:127.1,latitude:37.6},modes,departureAt:"now",...extra}),
}));
const path=(totalTime,properties={},steps=[])=>({properties:{totalTime,...properties},steps});
const walk=time=>({properties:{type:"WALKING",time}});
const ride=(type,...names)=>({properties:{type,vehicles:names.map(name=>({name}))}});
const transit=()=>Response.json({status:"OK",routes:[
  path(1200,{fare:{value:0},transfers:0},[ride("BUS","예시 1","예시 2")]),
  path(901,{transfers:1,totalDistance:2780,fare:{value:1550}},
    [walk(11),ride("SUBWAY","예시 A"),walk(50),ride("BUS","예시 B"),walk(10)]),
  path(920,{fare:{min:1300,max:1700}},[walk(20),walk(null)]),path(-1)
]});
const taxi=()=>Response.json({routes:[{result_code:0,summary:{duration:480,fare:{taxi:8200,toll:0}}}]});
function mockServices(t,map=transit,car=taxi){
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  return t.mock.method(globalThis,"fetch",async url=>url.hostname==="dapi.kakao.com"?map():car());
}

test("같은 출발·도착 좌표로 두 수단을 조회하고 실제 응답만 정규화",async t=>{
  const mock=mockServices(t);
  const r=await query();
  const out=await r.json();
  assert.equal(r.headers.get("cache-control"),"no-store");
  assert.equal(out.status,"ok");
  assert.equal(out.requestId,"test");
  const [[map,opts],[cab]]=mock.mock.calls.map(c=>c.arguments);
  assert.equal(map.pathname,"/v2/routing/publictraffic");
  assert.deepEqual(Object.fromEntries(map.searchParams),{
    start_x:"127",start_y:"37.5",end_x:"127.1",end_y:"37.6",input_coord:"WGS84"
  });
  assert.equal(opts.cache,"no-store");
  assert.equal(cab.searchParams.get("origin"),"127,37.5");
  assert.equal(cab.searchParams.get("destination"),"127.1,37.6");
  assert.equal(JSON.stringify(out).includes(process.env.KAKAO_REST_API_KEY),false);
  const [first,second,third,car]=out.data.options;
  assert.deepEqual(out.data.options.map(o=>o.durationSeconds),[901,920,1200,480]);
  assert.equal(first.departureAt,car.departureAt);
  assert.equal(first.provider,"kakao-map");
  assert.equal(car.provider,"kakao-mobility");
  assert.equal(first.totalMinutes,16);
  assert.equal(first.walkMinutes,2);
  assert.equal(first.distanceMeters,2780);
  assert.equal(first.transfers,1);
  assert.deepEqual(first.steps,["예시 A","예시 B"]);
  assert.equal(second.fareWon,null);
  assert.equal(second.walkMinutes,null);
  assert.equal(second.transfers,null);
  assert.equal(third.fareWon,0);
  assert.equal(third.transfers,0);
  assert.equal(third.walkMinutes,null);
  assert.deepEqual(third.steps,["예시 1 외 1개"]);
});

test("대중교통 적용 시 총시간에 도보·택시 대기를 다시 더하지 않고 원래 일정 보존",async t=>{
  const mock=mockServices(t);
  const {data}=await (await query(["transit"],{taxiWaitMinutes:15})).json();
  assert.equal(mock.mock.callCount(),1);
  const leg=applyEstimate(data.options[0],15);
  assert.equal(leg.mode,"transit");
  assert.equal(duration(leg),16);
  assert.equal(fare(leg),1550);
  assert.equal(fare(applyEstimate(data.options[1],null)),null);
  const now=29000000;
  const trip=example(now).trip;
  const next=withRoute(trip,1,leg);
  assert.equal(forecast(next,now,10).arrival[1],now+16);
  assert.equal(forecast(trip,now,10).arrival[1],now+10);
});

test("대기 미정·바로 탑승·동일 시간·택시 지연 및 통행료와 운임 누락 구분",async t=>{
  mockServices(t);
  const [bus,missing,,cab]=(await (await query()).json()).data.options;
  assert.deepEqual(routeDifference(bus,cab,null),{savedMinutes:null,extraFareWon:6650});
  assert.equal(routeDifference(bus,cab,0).savedMinutes,8);
  assert.equal(routeDifference(bus,cab,8).savedMinutes,0);
  assert.equal(routeDifference(bus,cab,10).savedMinutes,-2);
  assert.equal(routeDifference(missing,cab,5).extraFareWon,null);
  for(const change of [{fareWon:null},{tollWon:300},{tollWon:null}]){
    assert.equal(routeDifference(bus,{...cab,...change},5).extraFareWon,null);
  }
  assert.equal(routeDifference(bus,{...cab,fareWon:1000},0).extraFareWon,-550);
});

test("대중교통 경로 없음은 빈 목록, 남아 있는 택시는 유지",async t=>{
  for(const status of ["ENDNODES_NULL","STARTNODES_NULL","NO_RESULTS","EQUAL_POINTS"]){
    const mock=mockServices(t,()=>Response.json({status}));
    const out=await (await query()).json();
    assert.equal(out.status,"ok");
    assert.deepEqual(out.data.options.map(o=>o.mode),["taxi"]);
    mock.mock.restore();
  }
});

test("한쪽 오류는 partial로 분리하고 성공한 경로 유지, 양쪽 실패 시 원문 비공개",async t=>{
  const bad=()=>new Response("private",{status:403});
  const mock=mockServices(t,()=>Response.json({code:-10},{status:400}));
  let result=await (await query()).json();
  assert.equal(result.status,"partial");
  assert.equal(result.issues[0].target,"transit");
  assert.equal(result.issues[0].code,"RATE_LIMIT");
  assert.equal(result.data.options[0].mode,"taxi");
  mock.mock.mockImplementation(async url=>url.hostname==="dapi.kakao.com"?transit():bad());
  result=await (await query()).json();
  assert.equal(result.status,"partial");
  assert.equal(result.issues[0].target,"taxi");
  assert.equal(result.data.options.length,3);
  mock.mock.mockImplementation(async()=>bad());
  const r=await query();
  result=await r.json();
  assert.equal(r.status,503);
  assert.equal(result.data,null);
  assert.equal(result.issues.length,2);
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test("일정, 기록, 즐겨찾기는 검색어와 링크만 남기고 조회한 위치와 경로는 보관하지 않음",async t=>{
  mockServices(t);
  const [bus,,,cab]=(await (await query()).json()).data.options;
  const data=example(29000000);
  const start=data.trip.stops[0];
  start.location={query:"직접 입력한 검색어",name:"응답 장소명",address:"응답 주소",id:"123",latitude:37,longitude:127};
  start.name=start.location.name;
  data.trip=withRoute(withRoute(data.trip,1,applyEstimate(bus,null)),2,applyEstimate(cab,5));
  data.stars=[{name:start.name,kind:start.kind,location:start.location}];
  data.past.push(data.trip);
  const saved=deviceStore(data);
  assert.doesNotMatch(JSON.stringify(saved),/longitude|latitude|address|fetchedAt|fareWon|응답 장소명/);
  assert.deepEqual(saved.stars[0].location,{id:"123",query:"직접 입력한 검색어"});
  assert.equal(saved.trip.stops[0].name,"직접 입력한 검색어");
  assert.equal(saved.trip.stops[1].name,data.trip.stops[1].name);
  assert.equal(route(saved.trip,1).needsLookup,true);
  assert.equal(pendingRoute(saved.trip),1);
  assert.equal(pendingRoute(withRoute(saved.trip,1,applyEstimate(bus,null))),2);
  assert.equal(pendingRoute(data.trip),-1);
  assert.equal(route(saved.trip,2).waitMinutes,5);
  assert.ok(route(data.trip,1).fetchedAt);
  assert.equal(data.trip.stops[0].location.latitude,37);
  assert.deepEqual(deviceStore(saved),saved);
});

test("잘못된 경로와 네트워크 실패를 경로 없음이나 예시로 대체하지 않음",async t=>{
  const mock=mockServices(t,()=>Response.json({status:"OK",routes:[path(0)]}));
  assert.equal((await query(["transit"])).status,502);
  mock.mock.mockImplementation(async()=>{throw Error("private")});
  assert.equal((await query()).status,502);
  delete process.env.KAKAO_REST_API_KEY;
  const response=await query();
  assert.equal(response.status,503);
  assert.equal(mock.mock.callCount(),3);
});
