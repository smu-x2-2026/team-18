import { useState } from "react";
import { Clock3, Coffee, LockKeyhole, LockKeyholeOpen, Star, Trash2, Utensils } from "lucide-react";
import { category, clock, day, formatDuration, kinds, midnight, onDay, stamp, stop, suggestions, type Kind, type Stop, type Trip } from "../../lib/v2";
import { Action, Sheet, Toggle, type Workspace } from "./shared";

export type Edit={i:number; add?:boolean; lock?:boolean; favorites?:boolean; replace?:boolean};
type Props=Workspace & Edit & {trip:Trip; close:()=>void; apply:(s:Stop)=>void; remove:()=>void; recommend:(t:Trip)=>void};
export default function PlaceEditor({i,add,trip,now,data,close,apply,remove,recommend,lock,favorites,replace}:Props){
  const origin=i===0, last=i===trip.stops.length-(add?0:1);
  const existing=add?undefined:trip.stops[i];
  const [s,set]=useState(()=>existing??stop({name:"",kind:"기타"},data.settings));
  const [locked,toggle]=useState(lock||s.at!==undefined);
  const [changed,mark]=useState(false);
  const prev=trip.stops.slice(0,i).reverse().find(p=>p.at!==undefined)?.at;
  const [time,setTime]=useState(s.at===undefined?"":clock(s.at));
  const [offset,shift]=useState<number|undefined>(s.at===undefined?undefined:midnight(s.at));
  const auto=prev??now;
  const date=offset??(midnight(auto)+(time&&time<clock(auto)&&(prev!==undefined||clock(auto)>="18:00")?day:0));
  const at=locked&&time?onDay(date,time):undefined;
  const [type,choose]=useState<"카페"|"식당"|undefined>(replace&&existing?.kind==="식당"?"식당":replace?"카페":undefined);
  const [customStay,write]=useState<string>();
  // A final destination can become a waypoint later, even though its input is hidden.
  const stay=customStay??String(existing?.name&&existing.kind===s.kind?existing.stay:data.settings.stays[s.kind]);
  const allowSuggest=!!add&&!last&&trip.stops.every(x=>x.name);
  const showStay=!origin&&!last;
  const valid=!!s.name.trim()&&(!locked||!!time)&&(!showStay||(/^\d{1,3}$/.test(stay)));
  const recent=data.past.flatMap(t=>t.stops.filter(p=>!p.missed));
  const options=[...data.stars,...(favorites?[]:recent)].filter((p,j,list)=>list.findIndex(v=>v.name===p.name)===j);
  const name=origin?"출발지":last?"도착지":"경유지";
  function edit(text:string,kind:Kind){
    set({...s,name:text,kind});
    if(kind!==s.kind)write(undefined);
  }
  function done(){
    if(valid)apply({...s,name:s.name.trim(),at,stay:Number(stay),boarding:locked&&!!s.boarding});
  }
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
    <label className="field">장소 이름
      <input autoFocus={!lock&&!favorites&&!allowSuggest} placeholder={name+"를 입력하세요"} value={s.name} maxLength={64}
        onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing)done()}}
        onChange={e=>edit(e.target.value,changed?s.kind:category(e.target.value))}/>
    </label>
    {options.length>0&&<div className="scrollX choices">{options.slice(0,20).map(p=>
      <button key={p.name} onClick={()=>{mark(true);edit(p.name,p.kind)}}>
        {data.stars.some(x=>x.name===p.name)?<Star size={14}/>:<Clock3 size={14}/>}{p.name}</button>)}</div>}
    {allowSuggest&&!s.name&&<>
      <h3>사이에 들를 곳 추천 · 예시</h3>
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
      {locked&&<div className="well">
        <div className="between"><label htmlFor="dateInput">몇 시까지 도착할까요?</label>
          <input type="time" id="dateInput" value={time} onChange={e=>setTime(e.target.value)}/>
        </div>
        <div className="choices">{[0,1].map(n=><button key={n} aria-pressed={date===midnight(now)+day*n}
          onClick={()=>shift(midnight(now)+day*n)}>{n?"내일":"오늘"}</button>)}</div>
        <Toggle label="버스·기차 탑승 일정" on={!!s.boarding} toggle={()=>set({...s,boarding:!s.boarding})}/>
      </div>}
    </>}
    {(showStay||!!s.name)&&<>
      <h3>장소 유형</h3>
      <div className="choices">{kinds.map(k=><button key={k} aria-pressed={s.kind===k} onClick={()=>{mark(true);edit(s.name,k)}}>{k}</button>)}</div>
    </>}
    {showStay&&<label className="row">머무는 시간<span className="inline">
      <input type="text" inputMode="numeric" className="num" value={stay} maxLength={3} onFocus={e=>e.target.select()} onChange={e=>write(e.target.value)}/> 분
    </span></label>}
    <Action disabled={!valid} run={done}>{existing?.name?"변경 미리보기":name+" 추가"}</Action>
    {existing?.name&&!origin&&<button className="row danger" onClick={remove}>일정에서 삭제<Trash2 size={17}/></button>}
  </Sheet>;
}
