import { useEffect, useMemo, useState } from "react";
import rules from "../../data/v2.json";
import { loadVisits, LookupError } from "../../lib/recommendations";
import { formatDuration, rankVisits, stamp, visitPlan, type DiningKind, type Settings, type Trip, type VisitResults } from "../../lib/v2";
import { Action, Sheet, routeNames } from "./shared";

type Props={
  trip:Trip; index:number; kind:DiningKind; replace:boolean; settings:Settings; now:number;
  close:()=>void; recommend:(next:Trip)=>void;
};

export default function LiveRecommendations({trip,index,kind,replace,settings,now,close,recommend}:Props){
  const plan=useMemo(()=>visitPlan(trip,index,kind,replace),[trip,index,kind,replace]);
  const [results,setResults]=useState<VisitResults>();
  const [error,fail]=useState("");
  const [attempt,retry]=useState(0);
  const [started,start]=useState(now);
  useEffect(()=>{
    if(!plan)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const data=await loadVisits(plan,controller.signal,r=>
          rankVisits(plan,r,settings,started).filter(c=>c.fits).length>=rules.nearby.show);
        if(!controller.signal.aborted)setResults(data);
      }catch(e){
        if(!controller.signal.aborted)fail(e instanceof LookupError?e.message:"조회에 실패했어요. 연결을 확인해 주세요.");
      }
    },160);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[plan,attempt,settings,started]);

  const ranked=plan&&results?rankVisits(plan,results,settings,now):[];
  const list=ranked.filter(c=>c.fits);
  const limited=list[0]?.available!==undefined;
  const status=!plan?"이미 이동 중이거나 고정된 일정은 바꿀 수 없어요.":error||
    (!results?"주변 "+kind+"와 앞뒤 이동 시간을 확인하고 있어요…":
      !ranked.length?"주변에서 조건에 맞는 장소를 찾지 못했어요.":
      !list.length?"지금 일정과 안전시간을 모두 지키며 들를 곳이 없어요.":"");
  return <Sheet title={kind+(replace?" 대체 후보":" 추천")} close={close}>
    <p className="muted">카카오맵 · 조회 시점 기준 · 안전시간 {formatDuration(settings.buffer)}</p>
    {replace&&<p className="notice">{trip.stops[index].name} 대신 들르는 일정이에요.</p>}
    {status&&<p className="notice" role="status">{status}</p>}
    {list.length>0&&!limited&&<p className="notice">이후 고정 약속이 없어 두 구간의 이동 시간이 짧은 순으로 보여드려요.</p>}
    {results?.partial&&<p className="muted">일부 조회에 실패해 확인된 경로만 반영했어요.</p>}
    {list.map(c=><article className="visit" key={c.visitId}>
      <button className="candidate" onClick={()=>recommend(c.trip)}>
        <span className="between"><b>{c.place.name}</b><strong>{c.available===undefined?"합계 "+formatDuration(c.before.minutes+c.after.minutes):"최대 "+formatDuration(c.available)}</strong></span>
        {c.place.address&&<span>{c.place.address}</span>}
        <span>갈 때 {routeNames[c.before.mode]} {formatDuration(c.before.minutes)} · 다음 장소까지 {routeNames[c.after.mode]} {formatDuration(c.after.minutes)}</span>
        <span>{c.available!==undefined&&"늦어도 "+stamp(c.arrived+c.available,trip.day)+" 출발 · "}
          {formatDuration(c.stay)} 체류로 미리보기</span>
        {replace&&limited&&<span>{c.gain===undefined?"기존 경로 미확인 · 차이 계산 불가":
          c.gain>0?<strong>{formatDuration(c.gain)} 더 머물 수 있어요</strong>:
          c.gain<0?formatDuration(-c.gain)+" 줄어들어요":"머물 수 있는 시간이 같아요"}</span>}
      </button>
      <a className="mapDetail" href={"https://place.map.kakao.com/"+encodeURIComponent(c.place.id)}
        target="_blank" rel="noreferrer" aria-label={c.place.name+" 카카오맵 평점과 리뷰"}>카카오맵 평점·리뷰 ↗</a>
    </article>)}
    {plan&&(error||results?.partial)&&<Action quiet run={()=>{
      setResults(undefined);fail("");start(now);retry(n=>n+1);
    }}>다시 조회</Action>}
    <Action quiet run={close}>{replace?"돌아가기":"직접 입력하기"}</Action>
  </Sheet>;
}
