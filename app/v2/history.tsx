import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Star, Trash2 } from "lucide-react";
import { clock, dateOf, dateText, day, formatDuration, midnight, onDay, pad, placeKey, stamp, type Place, type Stop, type Trip } from "../../lib/v2";
import { Action, Sheet, type Workspace } from "./shared";

function Correction({t,i,close,commit}:{t:Trip;i:number;close:()=>void;commit:(t:Trip)=>void}){
  const p=t.stops[i];
  const [confirm,ask]=useState(false);
  const [start,setStart]=useState(p.arrived);
  const [end,setEnd]=useState(p.departed);
  const prior=t.stops.slice(0,i).filter(x=>x.departed!==undefined||x.arrived!==undefined).pop();
  const later=t.stops.slice(i+1).find(x=>x.arrived!==undefined||x.departed!==undefined);
  const lower=prior?.departed??prior?.arrived??t.day, upper=later?.arrived??later?.departed??Infinity;
  const bad=(start!==undefined&&(start<lower||start>upper))||(end!==undefined&&(end<(start??lower)||end>upper));
  function field(label:string,v:number|undefined,set:(n?:number)=>void){
    return <div className="row">{label}<span className="inline">
      <button disabled={v===undefined} className="soft" onClick={()=>set(v!+(v!>=t.day+day?-day:day))}>{v&&v>=t.day+day?"다음 날":"당일"}</button>
      <input aria-label={label} type="time" value={v===undefined?"":clock(v)} onChange={e=>set(e.target.value?onDay(v??lower,e.target.value):undefined)}/>
    </span></div>;
  }
  return <Sheet title={confirm?"이 방문을 지울까요?":p.name} close={close}>
    {confirm?<><p>이 방문과 관련 이동 기록만 삭제해요. 즐겨찾기는 유지돼요.</p>
      <div className="actions"><Action quiet run={()=>ask(false)}>취소</Action>
        <Action run={()=>commit({...t,stops:t.stops.filter((_,j)=>j!==i).map((s,j)=>j===i?{...s,gap:true}:s)})}>방문 삭제</Action></div></>:
      <><p className="muted">기록한 시각을 고칠 수 있어요. 모르는 시각은 비워 두세요.</p>
        {field("도착 시각",start,setStart)}{field("출발 시각",end,setEnd)}
        {bad&&<p role="alert">앞뒤 방문과 출발 순서를 확인해 주세요.</p>}
        <Action disabled={bad||(!start&&!end)} run={()=>commit({...t,stops:t.stops.map((s,j)=>j===i?{...p,arrived:start,departed:end,missed:false}:s)})}>기록 수정</Action>
        <button className="row danger" onClick={()=>ask(true)}>방문 기록 삭제<Trash2 size={16}/></button></>}
  </Sheet>;
}
export default function History({data,now,save,useStars,demo,toggleDemo,liveOnly}:Workspace&{useStars:()=>void;toggleDemo:()=>void}){
  const [selected,select]=useState(demo&&data.past.length?data.past[0].day:midnight(now));
  const [edit,setEdit]=useState<{t:Trip;i:number}>();
  const [stars,showStars]=useState(false);
  const d=dateOf(selected);
  const first=selected-(d.getUTCDate()-1)*day;
  const move=(n:number)=>Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)/60000;
  const before=dateOf(first).getUTCDay();
  const count=(move(1)-first)/day;
  const trips=data.past.filter(t=>t.day===selected);
  function star(p:Place){
    const found=data.stars.some(x=>placeKey(x)===placeKey(p));
    return <button className="bare" aria-label={p.name+" 즐겨찾기"} aria-pressed={found} onClick={()=>save({stars:found?
      data.stars.filter(x=>placeKey(x)!==placeKey(p)):[...data.stars,{name:p.name,kind:p.kind,location:p.location}]})}>
      <Star size={20} fill={found?"currentColor":"none"}/></button>;
  }
  function row(t:Trip,p:Stop,i:number){
    const prev=t.stops[i-1];
    const elapsed=!p.gap&&prev?.departed!==undefined&&p.arrived!==undefined?p.arrived-prev.departed:undefined;
    return <div key={p.id}>
      {elapsed!==undefined&&<p className="muted">↓ 이동 {formatDuration(elapsed)}</p>}
      <div className="row">
        <button className="record" onClick={()=>setEdit({t,i})}><b>{p.name}</b>
          <span>{p.missed?"미방문":[p.arrived!==undefined&&stamp(p.arrived,t.day)+" 도착",p.departed!==undefined&&stamp(p.departed,t.day)+" 출발"].filter(Boolean).join(" · ")||"시각 미확인"}</span>
          {!p.missed&&p.arrived!==undefined&&p.departed!==undefined&&<span>{formatDuration(p.departed-p.arrived)} 체류</span>}
        </button>{star(p)}
      </div>
    </div>;
  }
  return <section className="page">
    <div className="between"><h1>캘린더</h1><div className="inline">
      {!liveOnly&&<button className="textBtn" onClick={toggleDemo}>{demo?"내 기록으로":"예시 기록 보기"}</button>}
      <button className="textBtn" onClick={()=>showStars(true)}><Star size={16}/>즐겨찾기</button>
    </div></div>
    {demo&&<p className="muted">예시 기록이에요. 수정하거나 삭제해도 내 기록은 그대로예요.</p>}
    <div className="month between"><b>{d.getUTCFullYear()}년 {d.getUTCMonth()+1}월</b>
      <div className="inline"><button aria-label="이전 달" className="bare" onClick={()=>select(move(-1))}><ChevronLeft/></button>
        <button className="textBtn" onClick={()=>select(midnight(now))}>오늘</button>
        <button aria-label="다음 달" className="bare" onClick={()=>select(move(1))}><ChevronRight/></button></div>
    </div>
    <div className="dates">
      {Array.from("일월화수목금토").map(v=><small key={v}>{v}</small>)}
      {Array.from({length:before},(_,i)=><span key={"s"+i}/>)}
      {Array.from({length:count},(_,i)=>{
        const dt=first+i*day, has=data.past.some(t=>t.day===dt);
        return <button key={dt} className={has?"has":""} aria-label={pad(i+1)+"일"+(has?" 기록 있음":"")} aria-pressed={dt===selected} onClick={()=>select(dt)}>
          <span className={dt===midnight(now)?"today":""}>{i+1}</span></button>;
      })}
    </div>
    <div className="dateTitle">{dateText(selected)}</div>
    {trips.length?trips.map(t=><div className="records" key={t.id}>{t.stops.map((p,i)=>row(t,p,i))}</div>):
      <div className="blank"><CalendarDays/><b>아직 방문 기록이 없어요.</b><p>일정을 마치면 방문한 장소와 이동 시간이 남아요.</p></div>}
    {stars&&<Sheet title="즐겨찾기" close={()=>showStars(false)}>
      {data.stars.length?data.stars.map(p=><div className="row" key={placeKey(p)}><span>{p.name}
        {p.location?.address&&<small className="muted"><br/>{p.location.address}</small>}</span>{star(p)}</div>):
        <p>방문 기록에서 별을 누르면 여기에 모여요.</p>}
      {!!data.stars.length&&<Action run={useStars}>오늘의 일정에 추가하기</Action>}
    </Sheet>}
    {edit&&<Correction {...edit} close={()=>setEdit(undefined)} commit={next=>{
      save({past:data.past.map(t=>t.id===next.id?next:t).filter(t=>t.stops.length)});setEdit(undefined);
    }}/>}
  </section>;
}
