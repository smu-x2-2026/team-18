"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, CalendarDays, ChevronDown, House, ListChecks, Settings, X } from "lucide-react";
import rules from "../../data/v2.json";
import { clock, dateOf, defaultStay, empty, example, forecast, kindLabel, kindOptions, message, nowInKorea, onDay, personalTime, type Store } from "../../lib/v2";
import { Logo } from "../ui";
import { deviceStore, pendingRoute, travelLabel, requireRealRoutes } from "../../lib/v2";
import { Action, Guide, Sheet, Snail, type Workspace } from "./shared";
import Itinerary from "./itinerary";
import History from "./history";
import Preferences from "./preferences";
import "./v2.css";

const pages=["캘린더","홈","오늘의 일정"];
const icons=[CalendarDays,House,ListChecks];

function Home({data,now,open}:{data:Store;now:number;open:()=>void}){
  const {trip,settings}=data;
  if(trip&&pendingRoute(trip)>=0)return <div className="home" aria-live="polite">
    <h1><button onClick={open} className="greeting"><Snail/><span>오늘의 일정에서<br/><em>이동 시간</em>을 확인해요.</span></button></h1>
  </div>;
  const line=trip?message(trip,forecast(trip,now,settings.buffer),settings):"";
  const duration=line.match(/^(\d+)(시간|분)(?: (\d+)분)? (.*)/);
  return <div className="home" aria-live="polite">
    <h1>{!trip?<button onClick={open} className="greeting">
      <Snail/><span>오늘은 <em>어떤 하루</em>를<br/>보내시나요?</span>
    </button>:duration?<><span className={duration[3]?"bigTime compound":"bigTime"}><em>
      {duration[1]}<small>{duration[2]}</small>{duration[3]&&<> {duration[3]}<small>분</small></>}
    </em></span>{duration[4]}</>:<><Snail/>{line}</>}</h1>
  </div>;
}

function read(key:string):Store {
  const value=localStorage.getItem(key);
  if(!value) return empty();
  const parsed=JSON.parse(value);
  if(!parsed?.settings?.stays||!Array.isArray(parsed.past)||!Array.isArray(parsed.stars)||
    !parsed.asked||(parsed.trip&&!(parsed.trip.stops?.length>=2))) throw Error();
  return deviceStore(parsed);
}
export default function Seulseul({storageKey:key,liveOnly=false}:{storageKey:string;liveOnly?:boolean}){
  const [real,setReal]=useState<Store|null>(null);
  const [sample,setSample]=useState<Store|null>(null);
  const [time,setTime]=useState(0);
  const [fake,setFake]=useState(0);
  const [tab,setTab]=useState(1);
  const [modal,setModal]=useState<"guide"|"preferences"|"time"|null>(null);
  const [warning,setWarning]=useState("");
  const [openFav,setOpenFav]=useState(false);
  const blocked=useRef(false);
  const swipe=useRef<[number,number]|null>(null);
  const panel=useRef<HTMLDivElement>(null);
  const [session,setSession]=useState(0);
  const [demoSession,setDemoSession]=useState(0);

  useEffect(()=>{
    function load(){
      try{
        const store=read(key);
        if(liveOnly&&store.trip)store.trip=requireRealRoutes(store.trip);
        setReal(store);
      }catch{
        blocked.current=true;
        setWarning("기록을 불러오지 못했어요. 기존 기록을 보호하기 위해 이 창에서만 변경돼요.");
        setReal(empty());
      }
    }
    const tick=()=>setTime(nowInKorea());
    const init=window.setTimeout(()=>{tick();load()},0);
    const timer=window.setInterval(tick,5000);
    const sync=(e:StorageEvent)=>{if(e.key===key&&!blocked.current){load();setSession(s=>s+1)}};
    window.addEventListener("storage",sync);
    window.addEventListener("focus",tick);
    return ()=>{clearTimeout(init);clearInterval(timer);window.removeEventListener("storage",sync);window.removeEventListener("focus",tick)};
  },[key,liveOnly]);
  const data=sample??real;
  const now=sample?fake:time;
  const close=()=>setModal(null);
  function go(index:number){
    if(index<0||index>2) return;
    setTab(index);
    panel.current?.scrollTo(0,0);
    setOpenFav(false);
  }
  function save(changes:Partial<Store>){
    if(!data) return;
    const next={...data,...changes};
    if(sample){setSample(next);return}
    setReal(next);
    if(!blocked.current){
      try{localStorage.setItem(key,JSON.stringify(deviceStore(next)));setWarning("")}
      catch{setWarning("기기에 저장할 수 없어요. 창을 닫으면 변경 내용이 사라져요.")}
    }
  }
  function demoMode(destination=1){
    if(liveOnly)return;
    if(sample){setSample(null)}else{setSample(example(time));setFake(onDay(time,rules.demo.start))}
    close();go(destination);
  }
  if(!data) return <div className="ss"><div className="loader" role="status">슬슬</div></div>;
  const w:Workspace={data,now,demo:!!sample,save,liveOnly};
  const month=dateOf(now).toISOString().slice(0,7);
  const kind=!data.trip&&data.settings.personalize?kindOptions(data.settings).find(({id:k,hidden})=>{
    if(hidden)return false;
    const n=personalTime(data.past,k);
    return n!==undefined&&data.asked[k]!==month&&Math.abs(defaultStay(data.settings,k)-n)>=rules.personalization.difference;
  })?.id:undefined;
  const suggestion=kind?personalTime(data.past,kind):undefined;
  function answer(yes:boolean){
    if(!data||!kind||suggestion===undefined)return;
    save({asked:{...data.asked,[kind]:month},settings:yes?{...data.settings,stays:{...data.settings.stays,[kind]:suggestion}}:data.settings});
  }
  return <div className="ss">
    <div className="frame">
      <header className="topbar">
        <button className="circle" aria-label="설정" onClick={()=>setModal("preferences")}><Settings size={21}/></button>
        {sample?<button className="sample" onClick={()=>setModal("time")}>예시 · {clock(now)} <ChevronDown size={15}/></button>:<Logo/>}
        <button className="help" onClick={()=>setModal("guide")}><BookOpen size={17}/>사용법</button>
      </header>
      {warning&&!sample&&<p className="warning" role="alert">{warning}</p>}
      <div className="content" ref={panel}
        onTouchStart={e=>{
          const p=e.touches[0];
          swipe.current=e.touches.length===1&&!(e.target as Element).closest("dialog,input,.drag,.scrollX,select")?[p.clientX,p.clientY]:null;
        }}
        onTouchEnd={e=>{
          if(!swipe.current)return;
          const p=e.changedTouches[0],dx=p.clientX-swipe.current[0],dy=p.clientY-swipe.current[1];
          if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.7)go(tab+(dx<0?1:-1));
          swipe.current=null;
        }}>
        {tab===1&&<section className="centerPane">
          {data.trip&&!sample&&!liveOnly&&<span className="mockNote">{travelLabel(data.trip)}</span>}
          <Home data={data} now={now} open={()=>go(2)}/>
          {kind&&suggestion!==undefined&&<aside className="advice">
            최근 {kindLabel(data.settings,kind)}에서 보통 {suggestion}분 머물렀어요. 기본 시간을 {defaultStay(data.settings,kind)}분에서 바꿀까요?
            <div className="actions"><Action quiet run={()=>answer(false)}>그대로 유지</Action><Action run={()=>answer(true)}>{suggestion}분으로 변경</Action></div>
          </aside>}
        </section>}
        <div hidden={tab!==2||!!sample} key={"real"+session}>
          {real&&<Itinerary {...w} data={real} demo={false} now={time} home={()=>go(1)} favorites={!sample&&openFav} onFav={()=>setOpenFav(false)}
            refresh={(old,trip)=>setReal(prev=>prev?.trip===old?{...prev,trip}:prev)} />}
        </div>
        {sample&&<div hidden={tab!==2} key={"sample"+demoSession}>
          <Itinerary {...w} home={()=>go(1)} favorites={openFav} onFav={()=>setOpenFav(false)} />
        </div>}
        {tab===0&&<History key={sample?"example":"personal"} {...w} toggleDemo={()=>demoMode(0)} useStars={()=>{go(2);setOpenFav(true)}}/>}
      </div>
      <nav aria-label="화면 이동">{pages.map((label,i)=>{
        const Icon=icons[i];
        return <button key={label} aria-current={tab===i?"page":undefined} onClick={()=>go(i)}>
          <span><Icon strokeWidth={tab===i?2.3:1.8}/></span>{label}
        </button>;
      })}</nav>
    </div>
    {modal==="guide"&&<Guide liveOnly={liveOnly} demo={!!sample} start={()=>demoMode()} close={close}/>}
    {modal==="preferences"&&<Preferences {...w} close={close} reset={()=>{save(empty());if(sample)setDemoSession(s=>s+1);else setSession(s=>s+1);close();go(1)}}/>}
    {modal==="time"&&<Sheet title="예시 시각 바꾸기" close={close}>
      <p className="muted">지금 식당에서 나가면 영화에 맞출 수 있을까요? 시각을 바꿔 홈과 오늘의 일정을 확인해 보세요.</p>
      <div className="choices">{rules.demo.steps.map(s=><button key={s} aria-pressed={clock(now)===s}
        disabled={!!sample?.trip?.stops.some(p=>(p.departed??p.arrived??0)>onDay(time,s))}
        onClick={()=>{setFake(onDay(time,s));close()}}>{s}</button>)}</div>
      <Action quiet run={()=>{setSample(example(time));setFake(onDay(time,rules.demo.start));setDemoSession(s=>s+1);close()}}>예시 처음부터</Action>
      <Action run={()=>demoMode()}><X size={16}/>예시 끝내고 내 일정으로</Action>
    </Sheet>}
  </div>;
}
