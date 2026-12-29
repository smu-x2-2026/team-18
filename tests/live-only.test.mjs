import {test} from "node:test";
import assert from "node:assert/strict";
import {applyEstimate,deviceStore,empty,pendingRoute,requireRealRoutes,route,update,withRoute} from "../lib/v2.ts";
import {lookupSegment} from "../lib/recommendations.ts";

const place=id=>({id,name:"예시 "+id,query:"예시 "+id,longitude:127+Number(id)/100,latitude:37});
const trip=()=>({id:"test",day:0,stops:["1","2"].map(id=>({id,name:"예시 "+id,location:place(id),stay:30,kind:"기타"})),routes:{}});

test("V3.1은 미조회 구간과 장소 수정 후의 가상 시간을 차단하고 기존 버전은 유지",()=>{
  const old=trip();
  const live=requireRealRoutes(old);
  assert.equal(pendingRoute(old),-1);
  assert.equal(pendingRoute(live),1);
  assert.equal(route(live,1).minutes,0);
  const measured=withRoute(live,1,{mode:"walk",minutes:4,fetchedAt:"now"});
  assert.equal(pendingRoute(requireRealRoutes(measured)),-1);
  const saved=deviceStore({...empty(),trip:measured}).trip;
  const restored=requireRealRoutes(saved);
  assert.equal(pendingRoute(restored),1);
  assert.equal(route(restored,1).mode,"walk");
  assert.equal(route(restored,1).minutes,0);
  const moved=update(measured,1,{...measured.stops[1],location:place("3")});
  assert.equal(pendingRoute(requireRealRoutes(moved)),1);
});

test("새 구간은 대중교통만 요청하며 확인한 소요 시간으로 계산",async t=>{
  t.mock.method(globalThis,"fetch",async(_,init)=>{
    const {requestId,modes}=JSON.parse(init.body);
    assert.deepEqual(modes,["transit"]);
    return Response.json({requestId,data:{options:[{source:"live",mode:"transit",durationMinutes:13,fetchedAt:"now"}]}});
  });
  const {option}=await lookupSegment(place("1"),place("2"),"transit",new AbortController().signal);
  assert.equal(applyEstimate(option,null).minutes,13);
});

test("경로 없음, 예시, 다른 수단, 네트워크 오류, 동일 위치는 모두 계산 보류",async t=>{
  let option;
  t.mock.method(globalThis,"fetch",async(_,init)=>{
    if(option===null)throw new Error("offline");
    return Response.json({requestId:JSON.parse(init.body).requestId,data:{options:option?[option]:[]}});
  });
  const lookup=(end="2")=>lookupSegment(place("1"),place(end),"transit",new AbortController().signal);
  await assert.rejects(lookup(),/경로/);
  option={source:"example",mode:"transit",durationMinutes:20,fetchedAt:"now"};
  await assert.rejects(lookup(),/경로/);
  option={...option,source:"live",mode:"walk"};
  await assert.rejects(lookup(),/경로/);
  option=null;
  await assert.rejects(lookup(),/offline/);
  await assert.rejects(lookup("1"),/서로 다른/);
});
