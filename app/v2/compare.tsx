import { useEffect, useState } from "react";
import { coords, placeResolver } from "../../lib/recommendations";
import { Check, RefreshCw } from "lucide-react";
import { applyEstimate, duration, fare, forecast, formatDuration, pendingRoute, route, routeDifference, stamp, uid, withRoute, type Leg, type Located, type RouteMode, type RouteOption, type Trip } from "../../lib/v2";
import { Action, Sheet, routeIcons, routeNames as names } from "./shared";

type Props={trip:Trip;first:number;index:number;now:number;buffer:number;demo:boolean;liveOnly:boolean;close:()=>void;apply:(next:Trip)=>void};

const modes:RouteMode[]=["walk","transit","taxi"];
type Results=Partial<Record<RouteMode,RouteOption[]|string>>;
type ResponseBody={
  requestId:string;
  data:{options:RouteOption[]}|null;
  issues:{target:RouteMode;message:string}[];
};

function price(won:number|null){
  return won===null?"요금 미확인":won.toLocaleString("ko-KR")+"원";
}

function distance(meters:number|null){
  if(meters===null)return "거리 미확인";
  return meters<1000 ? meters+"m" : Number((meters/1000).toFixed(2))+"km";
}

function Difference({base,others,wait}:{base:RouteOption;others:RouteOption[];wait:number|null}){
  return <div className="routeDelta" role="status">
    <strong>{names[base.mode]} 기준</strong>
    {others.map(other=>{
      const {savedMinutes,extraFareWon}=routeDifference(base,other,wait);
      const time=savedMinutes===null?"택시 대기 미정":savedMinutes===0?"같은 시간":
        formatDuration(Math.abs(savedMinutes))+(savedMinutes>0?" 단축":" 더 걸림");
      const cost=extraFareWon===null?"비용 비교 불가":extraFareWon===0?"같은 요금":
        price(Math.abs(extraFareWon))+(extraFareWon>0?" 추가":" 절약");
      return <div className="deltaLine" key={other.mode}>
        <b>{names[other.mode]}</b><span>{time}</span><span>{cost}</span>
      </div>;
    })}
  </div>;
}

function LiveCompare({trip,index,now,buffer,apply}:Pick<Props,"trip"|"index"|"now"|"buffer"|"apply">){
  const from=trip.stops[index-1].location!, to=trip.stops[index].location!;
  const saved=route(trip,index);
  const [wait,setWait]=useState<number|null>(saved.waitMinutes??null);
  const [chosen,choose]=useState<RouteMode>(saved.mode);
  const [path,pick]=useState(0);
  const [results,show]=useState<Results>({});
  const [points,setPoints]=useState<[Located,Located]>();
  const [requested,request]=useState(modes);

  useEffect(()=>{
    const controller=new AbortController();
    const requestId=uid();
    async function lookup(){
      const next:Results={};
      try{
        const {resolve}=placeResolver(controller.signal);
        const [origin,destination]=await Promise.all([resolve(from),resolve(to)]);
        if(controller.signal.aborted)return;
        if(!origin||!destination){
          const message=(!origin?"출발지":"도착지")+"를 찾지 못했어요. 장소를 다시 검색해 주세요.";
          for(const mode of requested)next[mode]=message;
          show(prev=>({...prev,...next}));
          return;
        }
        setPoints([origin,destination]);
        const r=await fetch("/api/v1/routes/compare",{
          method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},
          body:JSON.stringify({requestId,origin:coords(origin),destination:coords(destination),
            modes:requested,departureAt:"now",taxiWaitMinutes:null}),
        });
        const body:ResponseBody=await r.json();
        if(body.requestId!==requestId)throw Error();
        for(const mode of requested){
          const issue=body.issues.find(i=>i.target===mode);
          const options=body.data?.options.filter(o=>o.mode===mode);
          next[mode]=issue?.message??(!r.ok?"조회에 실패했어요.":
            options?.length?options:"이 구간에 맞는 경로가 없어요.");
        }
      }catch{
        for(const mode of requested)next[mode]="연결을 확인한 뒤 다시 시도해 주세요.";
      }
      if(!controller.signal.aborted)show(prev=>({...prev,...next}));
    }
    const timer=setTimeout(lookup,200);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[from,to,requested]);

  const busy=modes.some(mode=>!results[mode]);
  function retry(targets:RouteMode[]){
    if(busy)return;
    if(targets.includes("transit"))pick(0);
    const keep={...results};
    for(const mode of targets)delete keep[mode];
    show(keep);
    request([...targets]);
  }
  const paths=Array.isArray(results.transit)?results.transit:[];
  const candidates:Record<RouteMode,RouteOption|undefined>={
    walk:Array.isArray(results.walk)?results.walk[0]:undefined,
    transit:paths[path],
    taxi:Array.isArray(results.taxi)?results.taxi[0]:undefined,
  };
  const option=candidates[chosen]??candidates.transit??candidates.walk??candidates.taxi;
  const selected=option?.mode;
  const others=Object.values(candidates).filter((o):o is RouteOption=>!!o&&o!==option);
  const leg=option&&applyEstimate(option,wait);
  const pending=pendingRoute(trip);
  const blocked=pending>=0&&pending<index;

  return <div className="liveRoutes">
    <div className="between lookupBar">
      <span>조회 시점 기준 · 미래 교통 미반영</span>
      <button className="textBtn" disabled={busy} onClick={()=>retry(modes)}><RefreshCw size={14}/>새로고침</button>
    </div>
    {modes.map(mode=>{
      const transit=mode==="transit", taxi=mode==="taxi", candidate=candidates[mode];
      const result=results[mode], label=names[mode];
      if(!candidate)return <div className="between lookupStatus" role="status" key={mode}>
        <span><b>{label}</b> · {typeof result==="string"?result:"경로를 찾고 있어요…"}</span>
        {result&&<button className="textBtn" disabled={busy} aria-label={label+" 다시 조회"}
          onClick={()=>retry([mode])}>다시 조회</button>}
      </div>;
      const estimate=applyEstimate(candidate,wait);
      const arrival=estimate&&!blocked?forecast(withRoute(trip,index,estimate),now,buffer).arrival[index]:null;
      const Icon=routeIcons[mode];
      const fetched=new Date(candidate.fetchedAt).toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hour12:false});
      const details=mode==="walk"?[distance(candidate.distanceMeters)]:transit?[
        candidate.transfers===null?null:candidate.transfers===0?"환승 없음":"환승 "+candidate.transfers+"회",
        candidate.walkMinutes===null?null:"도보 "+formatDuration(candidate.walkMinutes)+" 포함",
      ]:wait===null?["탑승까지 기다릴 시간을 골라 주세요"]:["주행 "+formatDuration(candidate.durationMinutes),"대기 "+formatDuration(wait)];
      return <section className="routeBox" key={mode} data-active={selected===mode}>
        <button className="routePick" aria-pressed={selected===mode} onClick={()=>choose(mode)}>
          <span className="between routeTitle">
            <b className="inline"><Icon size={18}/>{label} {!estimate&&"주행 "}{formatDuration(estimate?.minutes??candidate.durationMinutes)}</b>
            <span className="inline"><b>{taxi&&candidate.fareWon!==null?"약 ":""}{price(candidate.fareWon)}</b>
              <span className="routeMark">{selected===mode&&<Check size={14} strokeWidth={3}/>}</span>
            </span>
          </span>
          <span className="routeInfo">
            {estimate&&<b>{arrival!==null?stamp(arrival,trip.day)+" 도착 예상":"앞 구간 재조회 필요"}</b>}
            {details.filter(Boolean).map(d=><span key={d}>{d}</span>)}
            {taxi&&candidate.tollWon!==0&&<span>{candidate.tollWon===null?"통행료 미확인":"통행료 "+price(candidate.tollWon)}</span>}
          </span>
          <span className="routeSource">{taxi?"카카오모빌리티":"카카오맵"} · {fetched} 조회</span>
        </button>
        {transit&&paths.length>1?<select className="routeList" aria-label="대중교통 경로" value={path}
          onChange={e=>{pick(Number(e.target.value));choose("transit")}}>
          {paths.map((p,i)=><option key={p.id} value={i}>
            {i===0?"최단 ":""}{formatDuration(p.durationMinutes)} · {p.steps.join(" → ")||"경로 "+(i+1)} · {price(p.fareWon)}
          </option>)}
        </select>:transit&&candidate.steps.length>0?<p className="routeSteps">{candidate.steps.join(" → ")}</p>:null}
        {taxi&&<div className="choices waits" role="group" aria-label="예상 택시 대기 시간">
          {[0,5,10,15].map(n=><button key={n} aria-pressed={wait===n}
            onClick={()=>{setWait(n);choose("taxi")}}>{n?n+"분":"바로 탑승"}</button>)}
        </div>}
      </section>;
    })}
    {option&&others.length>0&&<Difference base={option} others={others} wait={wait}/>}
    {selected&&<div className="applyRoute">
      <Action disabled={!leg} run={()=>{if(!leg||!points)return;
          const stops=trip.stops.slice();
          points.forEach((location,j)=>{
            const i=index-1+j,p=stops[i];
            stops[i]={...p,location,name:location.nearby?location.name:p.name};
          });
          apply(withRoute({...trip,stops},index,leg))}}>
        {selected==="taxi"&&wait===null?"택시 대기 시간을 선택하세요":names[selected]+" 적용"}
      </Action>
    </div>}
  </div>;
}

export default function Compare({trip,first,index,now,buffer,close,apply,demo,liveOnly}:Props) {
  const [i,set]=useState(index);
  const [working,edit]=useState(trip);
  const leg=route(working,i);
  const transit:Leg={...leg,mode:"transit"};
  const cab:Leg={...leg,mode:"taxi"};
  const live=!demo&&working.stops[i-1].location&&working.stops[i].location;
  if(liveOnly&&!live)return <Sheet title="이동 방법 비교" close={close}>두 장소를 검색해서 선택해 주세요.</Sheet>;
  return <Sheet title="이동 방법 비교" close={close}>
    {!live&&<p className="muted">시간과 비용은 예시예요. {demo?"실제 교통과 택시 배차 대기는 포함하지 않아요.":"두 장소를 모두 검색해서 고르면 도보·대중교통·택시를 조회해요."}</p>}
    <select aria-label="이동 구간" value={i} onChange={e=>set(Number(e.target.value))}>
      {working.stops.map((s,j)=>j>=first&&<option key={s.id} value={j}>{working.stops[j-1].name} → {s.name}</option>)}
    </select>
    {live?<LiveCompare key={i} trip={working} index={i} now={now} buffer={buffer} apply={apply}/>:<>
    {[transit,cab].map(chosen=>{
      const {mode}=chosen;
      const next=withRoute(working,i,chosen);
      const f=forecast(next,now,buffer);
      const Icon=routeIcons[mode];
      return <button key={mode} className="candidate" aria-pressed={mode===leg.mode} onClick={()=>edit(next)}>
        <span className="between"><b className="inline"><Icon size={18}/>{names[mode]} {formatDuration(duration(chosen))}</b>
          {mode===leg.mode&&<Check size={20}/>}</span>
        <span>{pendingRoute(next)<0?stamp(f.arrival[i],trip.day)+" 도착 예상":"다른 구간 재조회 필요"} · {price(fare(chosen))}</span>
        {pendingRoute(next)<0&&f.phase!=="free"&&<span>{f.phase==="late"?"약속에 "+formatDuration(f.shortage)+" 지각 예상":f.phase==="adjust"?"안전시간 "+formatDuration(f.shortage)+" 부족":"계획 유지 가능"}</span>}
      </button>;
    })}
    <p className="notice">이 구간은 택시로 {formatDuration(duration(transit)-duration(cab))} 단축 · {(fare(cab)!-fare(transit)!).toLocaleString("ko-KR")}원 추가</p>
    <Action run={()=>apply(working)}>선택한 방법 적용</Action>
    </>}
  </Sheet>;
}
