import {test} from "node:test";
import assert from "node:assert/strict";
import { arrive, currentIndex, day, defaults, empty, example, finish, forecast, formatDuration, message, midnight,
  insert, onDay, personalTime, previousTravel, reductions, reorder, stamp, stop, suggestions, update, withRoute } from "../lib/v2.ts";

const base=midnight(29000000);
const at=s=>onDay(base,s);
const t=example(base).trip;
test("시간 표시 · 1시간 전후와 정각",()=>{
  assert.deepEqual([0,59,60,61,120,329].map(formatDuration),["0분","59분","1시간","1시간 1분","2시간","5시간 29분"]);
});
test("미리보기와 카페 추천은 329분을 5시간 29분으로 표시",()=>{
  const evening=update(t,2,{...t.stops[2],at:at("20:09")});
  assert.equal(message(evening,forecast(evening,at("13:30"),10),defaults),"5시간 29분 더 머물 수 있어요.");
  const direct={...evening,stops:[evening.stops[0],evening.stops[2]]};
  const cafe=suggestions(direct,1,"카페",defaults,at("14:10"))[0];
  assert.equal(formatDuration(cafe.available),"5시간 29분");
  assert.equal(cafe.stay,30);
});
test("예시 방문 4일은 달이 바뀌어도 개인 기록과 분리된다",()=>{
  const jan1=Date.UTC(2027,0,1)/60000;
  const {past}=example(jan1);
  assert.deepEqual(past.map(t=>(jan1-t.day)/day),[1,2,4,7]);
  assert.equal(past[1].stops[1].missed,true);
  assert.equal(stamp(past[2].stops[2].arrived,past[2].day),"+1일 00:05");
  assert.equal(past[0].stops[1].departed-past[0].stops[1].arrived,70);
  assert.equal(empty().past.length,0);
});
test("경유지 이동 후에도 잠금과 원본을 보존하고, 이동 중인 목적지를 건너뛰지 않는다",()=>{
  const moved=reorder(t,1,2);
  assert.equal(moved.stops[1].at,at("15:00"));
  assert.equal(moved.stops[2].id,t.stops[1].id);
  assert.deepEqual(reorder(moved,2,1).stops,t.stops);
  const enRoute=update(t,0,{...t.stops[0],departed:at("13:30")});
  assert.equal(reorder(enRoute,1,2),enRoute);
});
for(const [time,phase,remaining,text] of [
  ["13:30","keep",20,"20분 더 머물 수 있어요."],
  ["13:40","keep",10,"슬슬 준비할까요?"],
  ["13:50","keep",0,"지금 출발해야 해요."],
  ["13:55","adjust",-5,"일정 조정이 필요해요."],
  ["14:00","adjust",-10,"일정 조정이 필요해요."],
  ["14:05","late",-15,"5분 늦을 것 같아요."],
]) test("V2 식당에서 "+time,()=>{
  const f=forecast(t,at(time),10);
  assert.deepEqual([f.phase,f.remaining,message(t,f,defaults)],[phase,remaining,text]);
});
test("단축안을 승인하기 전 원래 30분은 유지된다",()=>{
  const option=reductions(t,at("13:55"),10)[0];
  assert.equal(option.minutes,25);
  assert.equal(t.stops[1].stay,30);
  assert.equal(forecast(option.trip,at("13:55"),10).arrival[2],at("14:50"));
  assert.deepEqual(reductions(t,at("14:20"),10),[]);
});
test("시간 없는 일정",()=>{
  const trip=update(t,2,{...t.stops[2],at:undefined});
  const f=forecast(trip,at("14:05"),10);
  assert.equal(f.phase,"free");
  assert.equal(f.remaining,undefined);
});
test("이른 도착과 늦은 도착, 중간 고정 약속도 확인",()=>{
  const both=update(t,1,{...t.stops[1],at:at("13:45")});
  const early=forecast(both,at("13:00"),10);
  assert.equal(early.leave[1],at("14:15"));
  assert.equal(early.remaining,25);
  const late=forecast(both,at("13:40"),10);
  assert.equal(late.issue,1);
  assert.equal(late.shortage,5);
  assert.equal(late.phase,"late");
  assert.equal(late.arrival[2],at("14:40"));
  assert.equal(reorder(both,1,2),both);
});
test("마지막 약속과 중간 일정이 충돌하면 대기 시간까지 반영",()=>{
  const both=update(t,1,{...t.stops[1],at:at("14:20")});
  const f=forecast(both,at("13:00"),10);
  assert.equal(f.issue,2);
  assert.equal(f.phase,"late");
  assert.equal(f.shortage,10);
});
function moviePlan(stay=defaults.stays["영화관"]){
  const school={...stop({name:"학교",kind:"기타"},defaults),departed:at("13:30")};
  const movie={...stop({name:"영화관",kind:"영화관"},defaults),at:at("14:00"),stay};
  const trip={id:"movie",day:base,stops:[school,movie],routes:{}};
  return insert(trip,2,{...stop({name:"약속",kind:"기타"},defaults),at:at("16:00")});
}
test("영화관 뒤에 약속을 붙이면 체류 120분과 직접 지정한 75분을 각각 보존",()=>{
  const film=moviePlan();
  assert.equal(film.stops[1].stay,120);
  assert.equal(forecast(film,at("13:30"),10).arrival[2],at("16:20"));
  assert.equal(forecast(moviePlan(75),at("13:30"),10).arrival[2],at("15:35"));
});
test("고정 영화관에 일찍 도착해도 영화가 끝날 때까지 20분 지각 안내 유지",()=>{
  const trip=arrive(moviePlan(),1,at("13:50"));
  for(const time of ["13:50","14:00","14:55","15:59","16:00"]){
    const f=forecast(trip,at(time),10);
    assert.equal(f.leave[1],at("16:00"));
    assert.equal(f.arrival[2],at("16:20"));
    assert.equal(f.phase,"late");
    assert.equal(message(trip,f,defaults),"20분 늦을 것 같아요.");
  }
  assert.equal(forecast(trip,at("16:07"),10).shortage,27);
});
test("실제 출발 시각은 예정 종료보다 우선하고 이동 시간을 중복 계산하지 않는다",()=>{
  const trip=arrive(moviePlan(),1,at("13:50"));
  const left=update(trip,1,{...trip.stops[1],departed:at("15:20")});
  const f=forecast(left,at("15:30"),10);
  assert.equal(f.arrival[2],at("15:40"));
  assert.equal(f.phase,"keep");
  assert.equal(f.moving,true);
});
test("유동 장소에 도착하면 바로 떠날 수 있고 다음 교통수단과 안전시간을 반영",()=>{
  const trip=arrive(t,1,at("13:40"));
  const f=forecast(trip,at("13:50"),10);
  assert.equal(f.leave[1],at("13:50"));
  assert.equal(f.remaining,40);
  assert.equal(f.arrival[2],at("14:10"));
});
test("자정에 걸친 고정 체류도 도착 전후의 다음 약속 예측이 같다",()=>{
  const trip=moviePlan(75);
  trip.stops[0].departed=at("23:00");
  trip.stops[1].at=at("23:30");
  trip.stops[2].at=at("01:00")+day;
  const visited=arrive(trip,1,at("23:20"));
  const f=forecast(visited,at("00:10")+day,10);
  assert.equal(f.arrival[2],forecast(trip,at("23:00"),10).arrival[2]);
  assert.equal(f.shortage,5);
});
test("자정이 지나도 날짜를 보존한다",()=>{
  const next=update(t,2,{...t.stops[2],at:at("01:00")+1440});
  const f=forecast(next,at("23:30"),10);
  assert.equal(f.remaining,20);
  assert.equal(stamp(f.arrival[2],base),"+1일 00:30");
});
test("구간 변경 시 원래 경로 및 도착 시각 보존",()=>{
  const changed=withRoute(t,2,{minutes:20,taxi:true});
  assert.equal(forecast(t,at("13:55"),10).phase,"adjust");
  assert.equal(forecast(changed,at("13:55"),10).phase,"keep");
  assert.equal(reorder(changed,1,2).stops[1].at,at("15:00"));
});
test("추천은 직행 시간을 빼고 앞뒤 이동을 반영, 짧은 후보도 포함",()=>{
  const direct={...t,stops:[t.stops[0],t.stops[2]]};
  const list=suggestions(direct,1,"카페",defaults,at("14:00"));
  assert.deepEqual(list.map(c=>c.available),[30,20,10]);
  assert.equal(list[2].stay,10);
  assert.equal(forecast(list[2].trip,at("14:00"),10).arrival[2],at("14:50"));
  assert.equal(t.stops[1].stay,30);
});
test("이동 기록을 두 번 더하지 않고 건너뛴 곳은 미방문",()=>{
  const left=update(t,0,{...t.stops[0],departed:at("13:30")});
  assert.equal(forecast(left,at("13:36"),10).arrival[1],at("13:40"));
  const last=arrive(left,2,at("14:10"));
  assert.equal(currentIndex(last),2);
  assert.equal(finish(last).stops[1].missed,true);
  assert.equal(finish(last).stops[2].missed,undefined);
});
test("동일 유형의 실제 방문 5건부터 중앙값을 사용",()=>{
  const past=[45,50,55,50,120].map(n=>({...t,stops:[{...t.stops[1],arrived:base,departed:base+n}]}));
  assert.equal(personalTime(past.slice(0,4),"카페"),undefined);
  assert.equal(personalTime([...past,finish(t)],"카페"),50);
  assert.equal(personalTime(past,"식당"),undefined);
});
test("조정 필요 시 기존 카페에서 다른 카페로 바꾸면 10분 추가 확보",()=>{
  const options=suggestions(t,1,"카페",defaults,at("13:55"),true);
  assert.deepEqual(options.map(p=>p.gain),[10,-10]);
  assert.equal(options[0].available,35);
  assert.equal(options[0].stay,30);
  assert.equal(options[0].trip.stops.length,3);
  assert.equal(t.stops[1].name,"카페 여백");
  assert.equal(suggestions(t,2,"식당",defaults,at("13:55"),true).length,0);
});
test("방문 기록은 같은 방향과 시간대만 참고하고 삭제된 구간은 건너뛴다",()=>{
  const stops=[{...t.stops[0],departed:at("23:50")},{...t.stops[1],arrived:at("00:10")+1440}];
  const past=[{...t,stops}];
  const a=stops[0].name,b=stops[1].name;
  assert.equal(previousTravel(past,a,b,at("00:05")),20);
  assert.equal(previousTravel(past,b,a,at("00:05")),undefined);
  assert.equal(previousTravel(past,a,b,at("12:00")),undefined);
  stops[1].gap=true;
  assert.equal(previousTravel(past,a,b,at("00:05")),undefined);
});
