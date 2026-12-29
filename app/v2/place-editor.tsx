import { useEffect, useRef, useState } from "react";
import { Clock3, Coffee, LockKeyhole, LockKeyholeOpen, Plus, Star, Trash2, Utensils } from "lucide-react";
import { clock, day, defaultStay, formatDuration, kindOptions, matchingKind, midnight, onDay, placeKey, stamp, stop, suggestions, uid, type PlaceKind, type SearchPlace, type Stop, type Trip } from "../../lib/v2";
import { Action, Sheet, Toggle, type Workspace } from "./shared";
import { arrivalClock, arrivalFields } from "../../lib/arrival-time";
import ArrivalInput from "./arrival-input";
import LiveRecommendations from "./recommendations";
import KindEditor from "./kind-editor";

export type Edit={i:number; add?:boolean; lock?:boolean; favorites?:boolean; replace?:boolean};
type Props=Workspace & Edit & {trip:Trip; close:()=>void; apply:(s:Stop)=>void; remove:()=>void; recommend:(t:Trip)=>void};
export default function PlaceEditor({i,add,trip,now,data,save,demo,liveOnly,close,apply,remove,recommend,lock,favorites,replace}:Props){
  const origin=i===0, last=i===trip.stops.length-(add?0:1);
  const existing=add?undefined:trip.stops[i];
  const [s,set]=useState(()=>existing??stop({name:"",kind:"기타"},data.settings));
  const [locked,toggle]=useState(lock||s.at!==undefined);
  const [changed,mark]=useState(!!existing?.kind.startsWith("custom:"));
  const [manager,manage]=useState<"add"|"manage">();
  const optionsByKind=kindOptions(data.settings);
  const prev=trip.stops.slice(0,i).reverse().find(p=>p.at!==undefined)?.at;
  const auto=prev??now;
  const [fields,setFields]=useState(()=>arrivalFields(s.at===undefined?undefined:clock(s.at),clock(auto)));
  const time=arrivalClock(fields);
  const [offset,shift]=useState<number|undefined>(s.at===undefined?undefined:midnight(s.at));
  const date=offset??(midnight(auto)+(time&&time<clock(auto)&&(prev!==undefined||clock(auto)>="18:00")?day:0));
  const at=locked&&time?onDay(date,time):undefined;
  const [type,choose]=useState<"카페"|"식당"|undefined>(replace&&existing?.kind==="식당"?"식당":replace?"카페":undefined);
  const [customStay,write]=useState<string>();
  // A final destination can become a waypoint later, even though its input is hidden.
  const stay=customStay??String(existing?.name&&existing.kind===s.kind?existing.stay:defaultStay(data.settings,s.kind));
  const allowSuggest=!!add&&!last&&trip.stops.every(x=>x.name);
  const showStay=!origin&&!last;
  const needsPlace=liveOnly&&!s.location;
  const valid=!needsPlace&&!!s.name.trim()&&(!locked||!!time)&&(!showStay||(/^\d{1,3}$/.test(stay)));
  const recent=data.past.flatMap(t=>t.stops.filter(p=>!p.missed));
  const options=[...data.stars,...(favorites?[]:recent)].filter((p,j,list)=>list.findIndex(v=>placeKey(v)===placeKey(p))===j);
  const name=origin?"출발지":last?"도착지":"경유지";
  const pending=useRef<AbortController|null>(null);
  const [search,setSearch]=useState<{loading?:boolean;hint:string;places?:SearchPlace[]}>();
  useEffect(()=>()=>pending.current?.abort(),[]);
  const query=s.location?.nearby?s.name.trim():s.location?.query??s.name.trim();
  async function lookup(){
    if(!query||demo||search?.loading)return;
    const controller=new AbortController();
    pending.current=controller;
    const requestId=uid();
    setSearch({loading:true,hint:"카카오맵에서 찾고 있어요…"});
    try{
      const response=await fetch("/api/v1/places/search",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({query,requestId}),signal:controller.signal,
      });
      const result=await response.json();
      if(controller.signal.aborted)return;
      if(result.requestId!==requestId)throw Error();
      if(!response.ok){
        setSearch({hint:result.issues[0].message+(liveOnly?"":" 직접 입력해도 돼요.")});
        return;
      }
      const {places,hasMore}=result.data;
      const hint=places.length ? "카카오맵 · "+(hasMore?"지역명을 넣으면 더 정확해요.":"장소를 선택하세요.")
        : liveOnly?"검색 결과가 없어요. 지역명이나 지점명을 넣어 보세요.":"검색 결과가 없어요. 직접 입력하거나 지역명을 넣어 보세요.";
      setSearch({places,hint});
    }catch{
      if(!controller.signal.aborted)setSearch({hint:liveOnly?"검색에 연결하지 못했어요. 다시 검색해 주세요.":"검색에 연결하지 못했어요. 장소를 직접 입력해도 돼요."});
    }
  }
  function selectKind(kind:PlaceKind){
    mark(true);
    set({...s,kind});
    if(kind!==s.kind)write(undefined);
  }
  function edit(text:string,kind:PlaceKind,location?:Stop["location"]){
    pending.current?.abort();
    setSearch(undefined);
    set({...s,name:text,kind,location});
    if(kind!==s.kind)write(undefined);
  }
  function done(){
    if(valid)apply({...s,name:s.name.trim(),at,stay:Number(stay),boarding:locked&&!!s.boarding});
  }
  if(manager)return <KindEditor mode={manager} settings={data.settings} select={selectKind}
    save={settings=>{
      save({settings});
      if(existing?.kind!==s.kind&&settings.placeKinds?.some(k=>k.id===s.kind&&k.hidden))selectKind("기타");
    }} close={()=>manage(undefined)}/>;
  if(type&&!demo)return <LiveRecommendations trip={trip} index={i} kind={type} settings={data.settings}
    now={now} replace={!add} recommend={recommend} close={replace?close:()=>choose(undefined)}/>;
  if(type){
    const list=suggestions(trip,i,type,data.settings,now,replace);
    const personal=data.settings.stays[type];
    return <Sheet title={type+" 추천"} close={()=>choose(undefined)}>
      <p className="muted">장소와 이동 시간은 예시예요. 가는 길과 다음 구간, 안전시간 {formatDuration(data.settings.buffer)}을 반영했어요.</p>
      {replace&&<p className="notice">{existing?.name} 대신 들를 때의 예상이에요.</p>}
      {list.map(c=><button key={c.name} className="candidate" disabled={!c.fits||(c.available!==undefined&&c.available<=0)} onClick={()=>recommend(c.trip)}>
        <span className="between"><b>{c.name}</b><strong>{!c.fits?"일정 조정 필요":c.available===undefined?"도착 시각 미정":c.available>0?"최대 "+formatDuration(c.available):"시간 부족"}</strong></span>
        <span>앞 장소에서 {formatDuration(c.before)} · 다음 장소까지 {formatDuration(c.after)}</span>
        {c.fits&&c.available!==undefined&&c.available>0&&<>
          <span>늦어도 {stamp(c.arrived+c.available,trip.day)} 출발 · {personal===c.stay?"기본 ":"이번엔 "}{formatDuration(c.stay)} 체류</span>
          {c.gain!==undefined&&<strong>{c.gain>0?formatDuration(c.gain)+" 더 머물 수 있어요":c.gain===0?"머물 수 있는 시간이 같아요":formatDuration(-c.gain)+" 줄어들어요"}</strong>}
        </>}
      </button>)}
      {list[0]?.available===undefined&&<p className="notice">다음 약속의 도착 시각을 잠그면 머물 수 있는 시간을 비교해요.</p>}
      <Action quiet run={()=>choose(undefined)}>직접 입력하기</Action>
    </Sheet>;
  }
  return <Sheet title={name+(existing?.name?" 편집":" 추가")} close={close}>
    <div className="field"><label htmlFor="placeName">장소 이름</label>
      <div className="placeLookup">
      <input id="placeName" autoFocus={!lock&&!favorites&&!allowSuggest} placeholder={name+"를 입력하세요"} value={s.name} maxLength={64}
        onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();if(needsPlace)void lookup();else done()}}}
        onChange={e=>edit(e.target.value,changed?s.kind:matchingKind(data.settings,e.target.value))}/>
      {!demo&&<button disabled={!s.name.trim()||search?.loading} aria-label="카카오 장소 검색" onClick={lookup}>검색</button>}
      </div>
    </div>
    {needsPlace&&s.name.trim()&&!search&&<p className="muted">검색 결과에서 장소를 골라 주세요.</p>}
    {search&&<div className="placeResults">
      <p className="muted" role="status">{search.hint}</p>
      {search.places?.map(p=><button className="row" key={p.id} onClick={()=>{
        edit(p.name,changed?s.kind:matchingKind(data.settings,p.name,p.kind??undefined),{...p,query});
      }}><span><b>{p.name}</b><small>{p.address}</small></span></button>)}
    </div>}
    {!search&&s.location&&<a className="mapDetail" target="_blank" rel="noreferrer"
      href={"https://place.map.kakao.com/"+encodeURIComponent(s.location.id)}>{s.location.address??"선택한 장소"} · 카카오맵 ↗</a>}
    {!search&&options.length>0&&<div className="scrollX choices">{options.slice(0,20).map(p=>
      <button key={placeKey(p)} onClick={()=>{mark(true);edit(p.name,optionsByKind.some(k=>k.id===p.kind&&!k.hidden)?p.kind:"기타",p.location)}}>
        {data.stars.some(x=>placeKey(x)===placeKey(p))?<Star size={14}/>:<Clock3 size={14}/>}{p.name}
        {options.some(x=>x!==p&&x.name===p.name)&&p.location?.address}</button>)}</div>}
    {allowSuggest&&!s.name&&<>
      <h3>사이에 들를 곳 추천 · {demo?"예시":"카카오맵"}</h3>
      <div className="actions">
        <Action quiet run={()=>choose("카페")}><Coffee size={17}/>카페</Action>
        <Action quiet run={()=>choose("식당")}><Utensils size={17}/>식당</Action>
      </div>
    </>}
    {!origin&&<>
      <button className="row" role="switch" aria-checked={locked} onClick={()=>toggle(!locked)}>
        <span className="inline">{locked?<LockKeyhole size={18}/>:<LockKeyholeOpen size={18}/>}장소와 도착 시각 고정</span>
        <span className="knob"/>
      </button>
      {locked&&<div className="well arrivalPanel">
        <ArrivalInput value={fields} change={setFields} dayOffset={(date-midnight(now))/day}
          chooseDay={n=>shift(midnight(now)+day*n)}/>
        <Toggle label="버스·기차 탑승 일정" on={!!s.boarding} toggle={()=>set({...s,boarding:!s.boarding})}/>
      </div>}
    </>}
    <div className="between kindHeading">
      <h3>장소 유형</h3>
      <button className="textBtn" aria-label="장소 유형 편집" onClick={()=>manage("manage")}>편집</button>
    </div>
    <div className="choices kindChoices" role="group" aria-label="장소 유형">
      {optionsByKind.filter(k=>k.id!=="기타"&&(!k.hidden||s.kind===k.id)).map(k=>
        <button key={k.id} aria-pressed={s.kind===k.id} onClick={()=>selectKind(k.id)}>
          {k.label}{k.hidden&&" · 숨김"}
        </button>)}
      <span className="inline">
        <button aria-pressed={s.kind==="기타"} onClick={()=>selectKind("기타")}>기타</button>
        <button className="addKind" onClick={()=>manage("add")}><Plus size={15}/>직접 입력</button>
      </span>
    </div>
    {!demo&&showStay&&existing&&existing.at===undefined&&!locked&&s===existing&&customStay===undefined&&
      (existing.kind==="카페"||existing.kind==="식당")&&
      <button className="row" onClick={()=>choose(existing.kind==="카페"?"카페":"식당")}>다른 {existing.kind} 비교하기</button>}
    {showStay&&<label className="row">머무는 시간<span className="inline">
      <input type="text" inputMode="numeric" className="num" value={stay} maxLength={3} onFocus={e=>e.target.select()} onChange={e=>write(e.target.value)}/> 분
    </span></label>}
    {needsPlace&&s.name.trim()&&!search?<Action run={lookup}>장소 검색</Action>:
      <Action disabled={!valid} run={done}>{existing?.name?"변경 미리보기":name+" 추가"}</Action>}
    {existing?.name&&!origin&&<button className="row danger" onClick={remove}>일정에서 삭제<Trash2 size={17}/></button>}
  </Sheet>;
}
