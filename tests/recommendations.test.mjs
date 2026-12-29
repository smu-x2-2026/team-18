import {test} from "node:test";
import assert from "node:assert/strict";
import {POST} from "../app/api/v1/places/search/route.ts";
import {defaults, deviceStore, empty, formatDuration, rankVisits, visitPlan} from "../lib/v2.ts";
import {loadVisits, placeResolver, shortlist} from "../lib/recommendations.ts";

const point=n=>({id:String(n),name:"예시 "+n,kind:"카페",longitude:127+n/1000,latitude:37,address:"예시동"});
const stop=(n,at)=>({id:String(n),name:"예시 "+n,kind:"카페",stay:30,at,location:point(n)});
const leg=minutes=>({mode:"walk",minutes,fetchedAt:"now"});
const trip=(...stops)=>({stops,day:0,routes:{},id:"example"});
const candidate=(n,a,b)=>({visitId:"new"+n,place:point(n),before:leg(a),after:leg(b)});
function rank(t,candidates,replace=false,buffer=10){
  return rankVisits(visitPlan(t,1,"카페",replace),{trip:t,candidates,baselineKnown:true},{...defaults,buffer},100);
}

test("주변 검색은 유형, 반경, 주소, 지점 정보를 확인하고 잘못된 요청을 차단",async t=>{
  process.env.KAKAO_REST_API_KEY=crypto.randomUUID();
  const row={id:"1",category_group_code:"FD6",place_name:"예시 식당",x:"127",y:"37",distance:"13"};
  const fetch=t.mock.method(globalThis,"fetch",async()=>Response.json({meta:{is_end:true},documents:[
    row,{...row,category_name:"음식점 > 술집"},{...row,distance:"501"},{...row,id:""},{...row,category_group_code:"CE7"}
  ]}));
  const call=(kind,query)=>POST(new Request("http://localhost/",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestId:"test",query,nearby:{kind,longitude:127,latitude:37}})}));
  assert.equal((await call("기타")).status,400);
  assert.equal((await call("식당","test")).status,400);
  assert.equal(fetch.mock.callCount(),0);
  const r=await call("식당");
  assert.equal((await r.json()).data.places.length,1);
  assert.equal(r.headers.get("cache-control"),"no-store");
  await call("카페");
  const params=fetch.mock.calls.map(c=>c.arguments[0].searchParams);
  assert.deepEqual(params.map(p=>p.get("category_group_code")),["FD6","CE7"]);
  assert.equal(params[0].get("radius"),"500");
});

test("두 지역에서 일정, 같은 지점, 같은 좌표를 제외하고 최대 여섯 곳만 비교",()=>{
  const list=shortlist([point(1),point(2)],[[1,3,4,5,6,7].map(point),[point(9),point(3),{...point(4),id:"11"},point(8),point(10)]],"카페",new Set(["9"]));
  assert.deepEqual(list.map(p=>p.id),["3","4","5","8","6","10"]);
  assert.equal(list[3].nearby.center.id,"2");
});

test("앞뒤 이동, 이후 체류와 안전시간으로 세 곳 정렬, 변경 전 일정 보존",()=>{
  const t=trip(stop(1),stop(2),stop(3,245));
  t.routes["2/3"]=leg(10);
  const list=rank(t,[candidate(4,12,12),candidate(5,4,6),candidate(6,6,9),candidate(7,2,10)],false,15);
  assert.deepEqual(list.map(c=>c.available),[80,78,75]);
  assert.equal(formatDuration(list[0].available),"1시간 20분");
  assert.equal(list[0].trip.stops[3].at,245);
  assert.equal(t.stops.length,3);
  assert.deepEqual(visitPlan(t,1,"카페").required,[]);
  assert.deepEqual(visitPlan({...t,routes:{}},1,"카페").required,[2]);
});
test("대체 시 늘어난 최대 체류를 계산하고 개인 체류를 유지, 고정·이동 중 변경 금지",()=>{
  const t=trip(stop(1),{...stop(2),stay:23},stop(3,155));
  t.routes={"1/2":leg(15),"2/3":leg(10)};
  const [pick]=rank(t,[candidate(4,5,10)],true);
  assert.deepEqual([pick.gain,pick.stay,pick.fits],[10,23,true]);
  assert.equal(pick.trip.stops.length,3);
  assert.equal(visitPlan(trip(stop(1),stop(2,110),stop(3)),1,"카페",true),null);
  assert.equal(visitPlan(trip({...stop(1),departed:98},stop(2)),1,"카페"),null);
});
test("체류 단축과 0분, 고정 시각 미정, 뒤 약속과 충돌 구분",()=>{
  const candidates=[candidate(3,5,5)];
  assert.equal(rank(trip(stop(1),stop(2,125)),candidates)[0].stay,5);
  assert.equal(rank(trip(stop(1),stop(2,120)),candidates)[0].fits,false);
  assert.equal(rank(trip(stop(1),stop(2)),candidates)[0].available,undefined);
  const t=trip(stop(1),stop(2,150),stop(4,180));
  t.routes["2/4"]=leg(12);
  assert.equal(rank(t,candidates)[0].fits,false);
});
function stub(t,answer){
  return t.mock.method(globalThis,"fetch",async(_,init)=>{
    const input=JSON.parse(init.body);
    const data=answer(input);
    return Response.json({requestId:input.requestId,data},{status:data?200:502});
  });
}
const modeResult=(mode,n)=>({options:[{mode,durationSeconds:n*60,durationMinutes:n,fetchedAt:"now"}]});
test("두 구간 도보 우선, 5분 초과 시 대중교통 비교, 충분하면 네 후보에서 중지",async t=>{
  const plan=visitPlan(trip(stop(1),stop(2,230)),1,"카페");
  const calls=stub(t,({nearby,origin,modes})=>nearby?{places:[3,4,5,6,7,8].map(point)}:
    modeResult(modes[0],origin.longitude===point(1).longitude?5:modes[0]==="transit"?7:30));
  const data=await loadVisits(plan,new AbortController().signal,()=>true);
  assert.equal(data.candidates.length,4);
  assert.equal(calls.mock.callCount(),2+4*3);
  const [first]=rankVisits(plan,data,defaults,100);
  assert.deepEqual([first.before.mode,first.after.mode,first.available],["walk","transit",108]);
  const saved=deviceStore({...empty(),trip:first.trip});
  assert.doesNotMatch(JSON.stringify(saved),/longitude|latitude|예시동|fetchedAt|예시 3/);
  assert.equal(saved.trip.stops[1].location.id,"3");
});
test("한 구간의 도보 실패 시 실제 대중교통으로만 계산하고, 전체 실패 시 예시 없음",async t=>{
  const plan=visitPlan(trip(stop(1),stop(2,230)),1,"카페");
  let offline=false;
  stub(t,({nearby,modes})=>nearby?{places:[point(3)]}:offline||modes[0]==="walk"?null:modeResult("transit",9));
  const run=()=>loadVisits(plan,new AbortController().signal,()=>true);
  const r=await run();
  assert.equal(r.partial,true);
  assert.equal(r.candidates[0].before.minutes,9);
  offline=true;
  await assert.rejects(run(),/이동 시간/);
});
test("다시 조회할 때 이름이 같아도 저장된 지점 ID만 사용",async t=>{
  const resolver=placeResolver(new AbortController().signal);
  const calls=stub(t,({nearby})=>nearby?{places:[point(5)]}:{places:[point(1)]});
  const p={id:"5",query:"추천 카페",nearby:{kind:"카페",center:{id:"1",query:"예시 1"}}};
  assert.equal((await resolver.resolve(p)).id,"5");
  assert.equal(await resolver.resolve({...p,id:"8"}),null);
  assert.equal(calls.mock.callCount(),2);
});
