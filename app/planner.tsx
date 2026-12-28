"use client";
import {useState} from "react";
import Link from "next/link";
import {preview,time,type Trip} from "../lib/schedule";
import type {Itinerary} from "../lib/provider";
import {Logo,Line,Hint,Action,Track,Toggle,screens} from "./ui";
import Duration from "./duration";
import Editor from "./schedule-editor";

type Choice={taxi:boolean;n:number;trip:Trip};
const sum=(t:Trip)=>t.legs.reduce((a,b)=>a+b,0);
function option({taxi,n,trip}:Choice){
  const ride:Trip=taxi?{...trip,legs:[10,15,5]}:trip;
  return {...preview(ride,n),taxi,travel:sum(ride),mode:taxi?"택시":"대중교통"};
}
const coffee=["식당 옆 카페","약속 근처 카페"];
const number=(i:number)=>String(i+1).padStart(2,"0");

export default function Planner({itinerary,initialExtra}:{itinerary:Itinerary;initialExtra?:number}){
 const original=itinerary.trip;
 const [page,setPage]=useState(initialExtra === undefined ? 0 : 2);

 const [editing,setEditing]=useState(false);
 const [plan,setPlan]=useState(original);
 const [inside,setInside]=useState(false);
 const trip:Trip=inside?{...plan,cafePlace:"터미널 안 카페",legs:[plan.legs[0],22,3]}:plan;
 const [n,setN]=useState(initialExtra ?? 12);
 const [invalid,setInvalid]=useState(false);
 const [taxi,setTaxi]=useState(false);
 const [history,setHistory]=useState<Choice[]>([]);
 const saved=history.at(-1);
 const choice={taxi,n,trip};
 const base=preview(trip,0);
 const bus=option({...choice,taxi:false}), cab=option({...choice,taxi:true});
 const o=taxi?cab:bus;
 const sameRoute=!!saved&&saved.trip.cafePlace===trip.cafePlace&&sum(saved.trip)===sum(trip);
 const applied=sameRoute&&saved.taxi===taxi&&saved.n===n;
 const active=saved?.trip??plan;
 const fixed=option(saved??{trip:plan,n:Math.max(0,preview(plan,0).spare),taxi:false});
 const [near,setNear]=useState(1);
 const [alerts,setAlerts]=useState([true,true,false]);
 const [auto,setAuto]=useState(false);
 const [visited,setVisited]=useState(true);
 const [day,setDay]=useState(23);
 const [notice,setNotice]=useState("");
 const [version,setVersion]=useState(0);

 function go(i:number,message=""){
   setPage(i);setInvalid(false);setNotice(message);
   if(typeof window!=="undefined")window.scrollTo(0,0);
 }
 function reset(t:Trip){
   setPlan(t);setHistory([]);setInside(false);setN(12);setInvalid(false);setTaxi(false);setVersion(v=>v+1);
 }
 function changeTime(v:number){setN(v);setTaxi(false);setNotice("")}
 function cancel(){
   setTaxi(saved?.taxi??false);setN(saved?.n??0);setInvalid(false);setInside(saved?sum(saved.trip)!==sum(plan):false);
   go(2,"취소했어요. 확정한 일정은 그대로예요.");
 }
 const savedStay=fixed.stay;
 const duration=invalid?"올바른 시간을 입력해 주세요":o.late?"카페에 "+trip.minimum+"분만 있어도 목표보다 "+o.late+"분 늦어요.":o.cut?"카페를 "+o.cut+"분 줄이면 목표에 맞아요.":"카페에서 "+trip.cafe+"분을 모두 보낼 수 있어요.";
 const headers=["일정 편집","예시 경로",time(trip.now)+" 현재","도착 예상","미리보기","성수 약속 14:50","알림 설정","이동 확인","방문 기록"];
 const savePlan=()=>{setHistory([...history,choice]);setNotice("계획을 적용했어요. 되돌리거나 장소 비교로 이동할 수 있어요.")};
 const first=<>
  <h2>오늘 갈 곳</h2>
  <Track edit={()=>setEditing(true)} rows={[
   [active.origin,"출발지","현재"],[active.mealPlace,"체류 시간 고정",active.meal+"분"],
   [active.cafePlace,"최소 "+active.minimum+"분",savedStay+"분"],[active.destination,"고정 시각",time(fixed.target)]
  ]}/>
  <button className="split" onClick={()=>setEditing(true)}><span>버스 출발<b>{time(active.departure)}</b></span><span>승차 준비<b>{active.prep}분</b></span></button>
  <Action run={()=>go(1)}>저장하고 다시 계산</Action>
 </>;
 const route=<>
   <h2>이동 시간 {sum(trip)}분</h2>
   <div className="chips">{[plan.cafePlace,"터미널 안 카페"].map((name,i)=><button key={i} aria-pressed={inside===!!i} onClick={()=>{setInside(!!i);setTaxi(false)}}>{name}</button>)}</div>
   {["헬스장 → 식당","식당 → 카페","카페 → 터미널"].map((label,i)=><Line key={label} name={label}>{trip.legs.at(i)}분</Line>)}
   <Hint tone={base.spare<0?"amber":""} title={base.spare<0?"지금 출발해도 조정이 필요해요":time(trip.now+base.spare)+"에 출발하면"}>
    식사 {trip.meal}분과 카페 {trip.cafe}분을 포함해 {time(base.target+Math.max(0,-base.spare))}에 도착해요.</Hint>
   <Action run={()=>go(2)}>이 경로로 시작</Action>
 </>;
 const pick=<>
   <h2>얼마나 더 운동할까요?</h2>
   <p className="mini">계획대로 {Math.max(0,base.spare)}분 · 조정하면 최대 {Math.max(0,base.limit)}분</p>
   <Duration key={version} minutes={n} change={changeTime} invalid={invalid} setInvalid={setInvalid}/>
   <div className="summaryline">{invalid?"0~179분 사이의 정수만 입력하세요.":<><b>{n}분</b> 더 운동 · {time(o.start)} 출발</>}</div>
   <Hint title={invalid?"입력 확인":taxi?"택시 · "+o.status:o.status} tone={invalid||o.late?"red":o.cut?"amber":""}>{duration}</Hint>
   <Action disabled={invalid} run={()=>go(3)}>예상 결과 보기</Action>
 </>;
 const compare=<>
   <h2>{n}분 더 운동한다면</h2>
   <p className="meta">{time(o.target)} 도착 목표 · {time(trip.departure)} 버스 출발</p>
   {[bus,cab].map(v=><button key={v.mode} className="mode" aria-pressed={taxi===v.taxi} onClick={()=>setTaxi(v.taxi)}>
    <span><b>{v.mode}</b><strong>{v.taxi?"+8,500원":"추가 비용 없음"}</strong></span>
    <span><small>이동 {v.travel}분 · 카페 {v.stay}분</small><small className={v.late?"delay":""}>{time(v.arrival)} 도착{v.late?" (+"+v.late+"분)":""}</small></span>
   </button>)}
   <Hint tone={cab.late?"red":""} title={"8,500원 더 내면 이동 "+(bus.travel-cab.travel)+"분 절약"}>
    {cab.late?"택시로도 도착 목표를 "+cab.late+"분 넘겨요.":!bus.cut?"대중교통으로도 카페 "+trip.cafe+"분을 지켜요.":!cab.cut?"카페 "+trip.cafe+"분을 그대로 지킬 수 있어요.":"카페에 "+cab.stay+"분 머물러도 목표에 맞아요."}
   </Hint>
   <small className="sim">예시 요금·시간 · 택시 대기 포함 가정</small>
   <Action run={()=>o.late?(cab.late?go(2):setTaxi(true)):go(4)}>{o.late?(cab.late?"운동 시간 다시 선택":"택시로 바꿔 보기"):"선택한 변경안 확인"}</Action>
 </>;
 const approval=<>
   <h2>{o.late?"목표보다 "+o.late+"분 늦어요.":applied?"계획을 적용했어요":taxi?"택시로 이동할까요?":o.cut?"카페를 "+o.stay+"분으로 바꿀까요?":"이대로 출발할까요?"}</h2>
   <div className="review">
    <Line name="헬스장 출발">{time(o.start)}</Line>
    <Line name="이동 수단">{o.mode} · {o.travel}분</Line>
    <Line name="대중교통 대비">{taxi?"+8,500원":"0원"}</Line>
    <Line name="카페 체류">{savedStay===o.stay?o.stay+"분 유지":savedStay+"분 → "+o.stay+"분"}</Line>
    <Line name="도착 예상">{time(o.arrival)} · 준비 {Math.max(0,trip.departure-o.arrival)}분</Line>
   </div>
   <Hint title={o.late?"승인 보류":applied?"시뮬레이션 완료":"승인 전"} tone={o.late?"red":"gray"}>
   {o.late?"최소 체류 "+trip.minimum+"분을 지키면 승차 준비가 부족해요.":applied?"일정만 변경했어요. 택시는 호출되지 않아요.":saved?"확정안은 "+fixed.mode+" · 카페 "+fixed.stay+"분이에요.":"적용하기 전까지 원래 일정을 유지해요."}</Hint>
   <div className="smallact">{o.late?<Action run={()=>go(3)}>다른 방법 보기</Action>:applied?
    <><button className="plain" onClick={()=>{setHistory(history.slice(0,-1));setNotice("이전 일정으로 되돌렸어요.")}}>되돌리기</button><Action run={()=>go(5)}>장소 비교</Action></>:
    <><button className="plain" onClick={cancel}>취소</button><Action run={savePlan}>계획 적용</Action></>}</div>
 </>;
 const cafes=<>
   <h2>어디서 커피 마실까요?</h2>
   <Line name="식사 종료">13:40</Line>
   {coffee.map((name,i)=><button key={name} className={"hint "+(i===near?"":"gray")} aria-pressed={i===near} onClick={()=>setNear(i)}>
     <b>{name}　·　{i?35:25}분 가능</b><span>가는 길 {i?30:5}분　이후 이동 {i?5:40}분</span>
   </button>)}
   <Line name="카페 출발">{near?"14:45":"14:10"}</Line>
   <Action run={()=>go(6,coffee[near]+" 선택 · 성수 예시와 터미널 일정은 별개예요.")}>{coffee[near]} 선택</Action>
 </>;
 const alarm=<>
   <h2>언제 알려드릴까요?</h2>
   {["출발 10분 전","약속이 늦어질 때","장소 이름 표시"].map((label,i)=><Toggle key={label} label={label} on={alerts[i]} toggle={()=>setAlerts(alerts.map((v,j)=>i===j?!v:v))}/>)}
   <div className="label">잠금 화면 미리보기</div>
   <Hint title={alerts[0]?(fixed.start===active.now?"지금 출발할 시간이에요":fixed.start-active.now+"분 뒤 출발할 시간이에요"):alerts[1]?"늦어질 때만 알려드려요":"알림이 꺼져 있어요"}>
    {alerts[2]?active.origin+" · ":""}{time(fixed.start)} 출발 예정　·　{fixed.status}</Hint>
   <Action run={()=>go(7,"알림 설정을 저장했어요. 실제 알림과 위치 수집은 꺼져 있어요.")}>설정 저장</Action>
 </>;
 const arrival=<>
   <h2>{visited?"식당에 도착했어요":"식당으로 이동 중이에요"}</h2>
   <Track rows={[[active.origin,"출발 완료",time(fixed.start)],[active.mealPlace,visited?"도착 확인":"도착 예정",time(fixed.lunch)],[active.cafePlace,"다음 장소","예정"]]}/>
   <Toggle label="위치 자동 확인" on={auto} toggle={()=>{setAuto(!auto);if(!auto)setVisited(true);setNotice("예시 위치로만 확인해요. 실제 GPS는 사용하지 않아요.")}}/>
   <button className="li" onClick={()=>{setVisited(!visited);setAuto(false)}}><span>직접 체크</span><b>{visited?"도착 취소":"도착 확인"}</b></button>
   <Action run={()=>{setDay(23);go(8)}}>다음 일정 보기</Action>
 </>;
 const calendar=<>
   <h2>2026년 12월</h2>
   <div className="cal">{[..."일월화수목금토","",""].map((d,i)=><span key={i}>{d}</span>)}
    {Array.from({length:31},(_,i)=><button key={i} aria-label={i+1+"일"} aria-pressed={day===i+1} onClick={()=>setDay(i+1)}>{i+1}</button>)}</div>
   {day===23?<><Line name="헬스장 → 식당">{visited?"방문":"미확인"}</Line><Line name="카페 → 터미널">방문</Line></>:<p className="mini">이날은 방문 기록이 없어요.</p>}
   <Action disabled={day!==23} run={()=>{reset(active);setDay(23);setVisited(false);setAuto(false);go(0,"방문 장소로 새 일정을 만들었어요.")}}>이 장소로 새 일정 만들기</Action>
 </>;
 const pages=[first,route,pick,compare,approval,cafes,alarm,arrival,calendar];
 return <main>
   <nav aria-label="화면 이동">
    <button className="back" onClick={()=>go(page-1)} disabled={!page} aria-label="이전 화면">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12 4 6 10l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>이전
    </button>
    <b>{screens[page]}</b><span>{number(page)} / 09</span>
   </nav>
   <div className="progress" aria-hidden="true"><i style={{width:(page+1)*100/9+"%"}}/></div>
   <section key={page} aria-label={screens[page]} className={"phone screen"+page}>
    <div className="phonehead"><Link href="/" aria-label="슬슬 홈으로"><Logo/></Link>{page===0?<button className="edit" onClick={()=>setEditing(true)}>일정 편집</button>:<small>{headers[page]}</small>}</div>
    {pages[page]}
   </section>
   <footer>
     <p role="status">{notice||(page===5?"성수 약속은 터미널 일정과 별개의 예시예요.":page===7?"예시 위치로만 확인해요. 실제 GPS는 사용하지 않아요.":page===6?"잠금 화면 예시입니다. 실제 알림은 발송되지 않아요.":page===8?"12월 23일 예시 방문 기록입니다.":page===0?"장소나 시간을 눌러 일정을 편집할 수 있어요.":"")}</p>
     <small>예시 데이터 · 새로고침하면 초기화됩니다.</small>
   </footer>
   {editing&&<Editor trip={active} close={()=>setEditing(false)} save={t=>{reset(t);setEditing(false);go(1,"일정을 저장하고 다시 계산했어요.")}}/>}
 </main>
}
