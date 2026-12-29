import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowDown, ArrowRightLeft, ArrowUp, Check, ChevronRight, Circle, CircleDot, GripVertical, LockKeyhole, LockKeyholeOpen, MapPin, Plus } from "lucide-react";
import { arrive, clock, dateText, defaults, duration, finish, forecast, formatDuration, insert, message, midnight, placeKey, previousTravel, reductions, reorder, replaceStops, route, stamp, stop, uid, update, type Trip } from "../../lib/v2";
import { Action, Sheet, routeIcons, routeNames, type Workspace } from "./shared";
import Compare from "./compare";
import { pendingRoute, requireRealRoutes, travelLabel } from "../../lib/v2";
import RouteLookup from "./route-lookup";
import PlaceEditor, { type Edit } from "./place-editor";

type Props=Workspace & {home:()=>void;favorites:boolean;onFav:()=>void;refresh?:(old:Trip,next:Trip)=>void};
function create(t:number):Trip {
  const blank=()=>stop({name:"",kind:"기타"},defaults);
  return {id:uid(),day:midnight(t),routes:{},stops:[blank(),blank()]};
}

type Drop={from:number;to:number};
type Gesture={pointer:number;startX:number;startY:number;y:number;list:HTMLElement;panel:HTMLElement;frame:number;target?:number};
function Handle({reposition,index,first,count,name,mark}:{
  reposition:(n:number)=>void;index:number;first:number;count:number;name:string;
  mark:(target:Drop|null)=>void;
}){
  const [menu,show]=useState(false);
  const gesture=useRef<Gesture|null>(null);
  const dragged=useRef(false);
  useEffect(()=>()=>{if(gesture.current)cancelAnimationFrame(gesture.current.frame)},[]);

  // Snap to the nearest stop vertically, including the gap between two stops.
  function destination(g:Gesture){
    let nearest=index, distance=Infinity;
    for(const row of g.list.querySelectorAll<HTMLElement>("[data-stop] > .stop")){
      const i=Number(row.parentElement?.dataset.stop);
      if(i<first)continue;
      const rect=row.getBoundingClientRect();
      const delta=Math.abs(g.y-rect.top-rect.height/2);
      if(delta<distance){nearest=i;distance=delta}
    }
    return nearest;
  }
  function track(g:Gesture){
    if(gesture.current!==g)return;
    const rect=g.panel.getBoundingClientRect();
    const edge=rect.bottom-(g.list.closest(".page")?.querySelector<HTMLElement>(".sticky")?.offsetHeight??0);
    const step=g.y<rect.top+42?-8:g.y>edge-42?8:0;
    const before=g.panel.scrollTop;
    if(step)g.panel.scrollTop+=step;
    const to=destination(g);
    if(to!==g.target){
      g.target=to;
      mark({from:index,to});
    }
    g.frame=g.panel.scrollTop!==before?requestAnimationFrame(()=>track(g)):0;
  }
  function move(e:PointerEvent){
    const g=gesture.current;
    if(!g||g.pointer!==e.pointerId)return;
    g.y=e.clientY;
    if(!dragged.current&&Math.abs(g.y-g.startY)<5)return;
    dragged.current=true;
    if(!g.frame)track(g);
  }
  function release(e:PointerEvent,apply:boolean){
    const g=gesture.current;
    if(!g||g.pointer!==e.pointerId)return;
    gesture.current=null;
    cancelAnimationFrame(g.frame);
    mark(null);
    if(!apply)return;
    if(dragged.current||Math.abs(e.clientY-g.startY)>=5){
      dragged.current=true;
      g.y=e.clientY;
      const to=destination(g);
      if(to!==index)reposition(to);
    }else if(e.pointerType==="touch"&&Math.abs(e.clientX-g.startX)<10){
      // A quick tap following a touch drag can end without a synthetic click.
      show(true);
    }
  }
  return <>
    <button className="drag bare" aria-label={name+" 순서 변경"}
      title="끌어서 순서 변경 · 눌러서 위아래로 이동"
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        const list=e.currentTarget.closest<HTMLElement>(".journey");
        const panel=list?.closest<HTMLElement>(".content");
        if(!list||!panel)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragged.current=false;
        gesture.current={pointer:e.pointerId,startX:e.clientX,startY:e.clientY,y:e.clientY,list,panel,frame:0};
      }}
      onPointerMove={move} onPointerCancel={e=>release(e,false)}
      onLostPointerCapture={e=>release(e,false)} onPointerUp={e=>release(e,true)}
      onTouchEnd={e=>{if(e.cancelable)e.preventDefault()}}
      onKeyDown={e=>{
        if(e.key==="ArrowUp"||e.key==="ArrowDown"){
          e.preventDefault();
          reposition(index+(e.key==="ArrowUp"?-1:1));
        }
      }}
      onClick={e=>{if(!dragged.current||e.detail===0)show(true)}}>
      <GripVertical size={21}/>
    </button>
    {menu&&<Sheet title="방문 순서 변경" close={()=>show(false)}>
      <p>{name}</p><div className="actions">
        <Action disabled={index===first} run={()=>{show(false);reposition(index-1)}}><ArrowUp size={16}/>위로</Action>
        <Action disabled={index===count-1} run={()=>{show(false);reposition(index+1)}}><ArrowDown size={16}/>아래로</Action>
      </div></Sheet>}
  </>;
}

export default function Itinerary(props:Props){
  const {data,now,save,home,liveOnly}=props;
  const active=data.trip;
  const [blank,setBlank]=useState(()=>create(now));
  const [draft,change]=useState<Trip|null>(null);
  const [editor,open]=useState<Edit>();
  const [leg,compare]=useState<number>();
  const [end,confirm]=useState(false);
  const [skip,ask]=useState<number>();
  const [notice,notify]=useState("");
  const [drop,mark]=useState<Drop|null>(null);
  const t=draft??active??blank;
  const s=t.stops, n=s.length;
  const valid=n>=2&&s.every(p=>!!p.name.trim()&&(!liveOnly||!!p.location));
  const buffer=data.settings.buffer;
  const f=forecast(t,now,buffer);
  const current=f.current;
  const pending=pendingRoute(t);
  const mutable=current+1;
  const first=mutable+(f.moving?1:0);
  const editable=!!active&&!draft;
  const previous=data.past.find(p=>p.day===midnight(now))?.stops.at(-1);
  const options=valid&&pending<0?reductions(t,now,buffer):[];
  const close=()=>{open(undefined);props.onFav()};
  const edit=editor??(props.favorites?{i:!active&&!draft?0:n,add:!!active||!!draft,favorites:true}:undefined);
  function stage(next:Trip){
    change(liveOnly?requireRealRoutes(next):next);close();compare(undefined);notify("");
  }
  function applyTransport(next:Trip){
    // Keep an unfinished itinerary editable without committing unrelated changes.
    if(!editable)return stage(next);
    compare(undefined);
    if(next!==active)save({trip:next});
  }
  function reset(){
    setBlank(create(now));change(null);confirm(false);ask(undefined);notify("");
  }
  function commit(){
    if(!valid||(liveOnly&&pending>=0))return;
    save({trip:{...t,day:active?.day??midnight(now)}});
    reset();home();
  }
  function archive(trip:Trip){
    save({trip:null,past:[finish(trip),...data.past]});
    reset();
    notify("일정을 마쳤어요. 캘린더에 기록을 남겼어요.");
  }
  function reached(i:number){
    if(!active)return;
    const next=arrive(active,i,now);
    ask(undefined);
    if(i===n-1)archive(next);
    else save({trip:next});
  }
  function depart(){
    if(active)save({trip:update(active,current,{...s[current],departed:now})});
  }
  function remove(i:number){
    if(n===2){
      stage(update(t,i,stop({name:"",kind:"기타"},data.settings)));
    }else stage(replaceStops(t,s.filter((_,j)=>i!==j)));
  }
  const phase=f.phase==="keep"?"계획 유지":f.phase==="adjust"?"조정 필요":f.phase==="late"?(s[f.issue].boarding?"탑승 주의":"지각 주의"):"";
  const preview=valid&&(!active||draft);
  const issue=valid&&f.issue>=0?s[f.issue]:null;
  return <section className="page">
    <div className="between"><h1>오늘의 일정</h1>
      {active&&!draft?<button className="textBtn" onClick={()=>confirm(true)}>일정 종료</button>:draft?
        <span className="muted">편집 중</span>:null}
    </div>
    <div className="between metaLine"><span>{dateText(now)} · {clock(now)}</span>{!liveOnly&&<span>{travelLabel(t)}</span>}</div>
    {notice&&<p className="notice" role="status">{notice}</p>}
    {!active&&!draft&&previous?.arrived!==undefined&&<button className="row" onClick={()=>stage(update(blank,0,stop({name:previous.name,kind:previous.kind,location:previous.location},data.settings)))}>
      {previous.name}에서 이어서 출발<ChevronRight size={18}/></button>}
    <div className="journey">
      {s.map((p,i)=>{
        const start=i===0,last=i===n-1;
        const done=active&&i<current;
        const future=!active||i>current;
        const moving=f.moving&&i===current+1;
        const locked=p.at!==undefined;
        const Icon=start?CircleDot:last?MapPin:Circle;
        const link=last?null:route(t,i+1);
        const TravelIcon=link&&routeIcons[link.mode];
        const past=link&&i>=current&&(!liveOnly||pending<0)?previousTravel(data.past,placeKey(p),placeKey(s[i+1]),f.leave[i]):undefined;
        const canEdit=future||(!done&&!f.moving&&!p.arrived&&start);
        const enabled=i>=current&&!done&&!moving;
        const fields=[
          locked?stamp(p.at!,t.day)+(p.boarding?" 탑승":" 약속"):"",
          !last&&!start?formatDuration(p.stay)+" 체류":"",
          p.missed?"미방문":p.departed!==undefined?stamp(p.departed,t.day)+" 출발":p.arrived!==undefined?stamp(p.arrived,t.day)+" 도착":valid&&!start&&(pending<0||i<pending)?stamp(f.arrival[i],t.day)+" 도착 예상":""
        ].filter(Boolean);
        const canMove=i>=first&&!!p.name&&!locked&&n>first+1;
        return <div className="step" key={p.id} data-stop={i}>
          <div className={"stop"+(done?" done":"")+(drop?.from===i?" dragging":"")+
            (drop?.to===i&&drop.from!==i?(drop.from<i?" dropAfter":" dropBefore"):"")}>
            <Icon className="marker" size={start||last?21:14}/>
            <button disabled={!canEdit||moving} className="place" aria-label={(start?"출발지":last?"도착지":"경유지")+" "+p.name} onClick={()=>open({i})}>
              <span className={p.name?"":"emptyName"}>{p.name||(start?"출발지":last?"도착지":"경유지")}</span>
              {p.location?.address&&<small>{p.location.address}</small>}
              <small>{p.name?fields.join(" · ")||(start?"여기에서 출발해요":"시간 미정"):(start?"출발할 장소를 입력하세요":"어디로 가시나요?")}</small>
            </button>
            {canMove&&<Handle name={p.name} first={first} count={n} index={i} mark={mark}
              reposition={j=>{if(j>=first&&j<n&&j!==i)stage(reorder(t,i,j))}}/>}
            {!start&&future&&!moving&&<button className={"bare lock"+(locked?" fixedStop":"")} aria-label={(p.name||"도착지")+(locked?" 고정 편집":" 시각 고정")} aria-pressed={locked} onClick={()=>open({i,lock:true})}>
              {locked?<LockKeyhole size={18}/>:<LockKeyholeOpen size={18}/>}</button>}
            {editable&&i===current&&!f.moving&&<button className="soft" onClick={depart}>출발</button>}
            {editable&&f.moving&&future&&<button className="soft" onClick={()=>i===current+1?reached(i):ask(i)}>도착</button>}
          </div>
          {link&&<div className="connector">
            {enabled&&i+1>=first?<button aria-label={(p.name||"출발지")+" 다음 경유지 추가"} className="plus" onClick={()=>open({i:i+1,add:true})}><Plus size={16}/></button>:<span className="dot"/>}
            {p.name&&s[i+1].name?<button disabled={i+1<first||!valid} className="leg" onClick={()=>compare(i+1)}>
              {TravelIcon&&<TravelIcon size={15}/>}{routeNames[link.mode]} {link.needsLookup?(i+1>=first?(liveOnly?"비교":"다시 조회"):""):formatDuration(duration(link))}
              {!liveOnly&&!props.demo&&!link.needsLookup&&(link.fetchedAt?" · 조회값":" · 예시")} {i+1>=first&&<ChevronRight size={13}/>}
            </button>:<button className="leg" onClick={()=>open({i:i+1,add:true})}>경유지 추가</button>}
          </div>}
          {past!==undefined&&<p className="muted memory">지난번 이 시간대에는 {formatDuration(past)} 걸렸어요.</p>}
        </div>;
      })}
      {valid&&<button className="append" onClick={()=>open({i:n,add:true})}><Plus size={17}/>일정 추가</button>}
    </div>
    {valid&&liveOnly&&pending>=0?(
      leg===undefined&&!edit&&!end&&<RouteLookup key={s[pending-1].id+"/"+s[pending].id+"/"+s[pending-1].location?.id+"/"+s[pending].location?.id}
        trip={t} index={pending} complete={next=>draft?change(next):props.refresh?.(t,next)}
        compare={()=>compare(pending)}/>
    ):valid&&pending>=0?<div className="notice">
      {pending>=first?"이동 시간을 다시 조회하고 적용하면 도착 예상을 확인할 수 있어요.":"이동 중이에요. 도착을 기록하면 남은 일정을 계산해요."}
      {first<n&&<Action run={()=>compare(Math.max(first,pending))}>이동 방법 비교</Action>}
    </div>:valid?<><div className={"outlook "+f.phase} aria-live="polite">
      <div className="between"><span>{preview?"미리보기":data.settings.name+"의 안내"}</span><b>{phase}</b></div>
      <strong>{message(t,f,data.settings)}</strong>
      {issue&&<p>{f.remaining!==undefined&&f.phase==="keep"?"늦어도 "+stamp(now+f.remaining,t.day)+" 출발 · ":""}{issue.name} {stamp(f.arrival[f.issue],t.day)} 도착 예상</p>}
      {f.phase==="adjust"&&<p>안전시간이 {formatDuration(f.shortage)} 부족해요.</p>}
    </div>
    {options.map(o=><button key={o.index} className="row suggestion" onClick={()=>stage(o.trip)}>
      <span>{s[o.index].name}에서 {formatDuration(o.minutes)}만 머물기</span><ChevronRight size={17}/></button>)}
    {f.shortage>0&&s.map((p,i)=>i>=first&&i<f.issue&&p.at===undefined&&<div key={p.id}>
      {(p.kind==="카페"||p.kind==="식당")&&<button className="row" onClick={()=>open({i,replace:true})}>다른 {p.kind} 비교하기<ChevronRight size={17}/></button>}
      <button className="row" onClick={()=>remove(i)}>{p.name} 빼고 보기<ChevronRight size={17}/></button>
    </div>)}
    {first<n&&<button className="row" onClick={()=>compare(first)}><span className="inline"><ArrowRightLeft size={16}/>이동 방법 비교</span><ChevronRight size={17}/></button>}
    </>:<p className="notice">{liveOnly?"장소를 검색해서 고르면 대중교통 시간을 자동으로 확인해요.":"장소를 누르고 이름만 입력해도 돼요."} 시간을 지켜야 하는 약속은 자물쇠를 눌러 주세요.</p>}
    {draft&&<div className="sticky actions">
      <Action quiet run={()=>change(null)}>취소</Action>
      <Action disabled={!valid||(liveOnly&&pending>=0)} run={commit}><Check size={18}/>{active?"변경 적용":"일정 등록"}</Action></div>}
    {edit&&<PlaceEditor {...props} {...edit} trip={t} close={close}
      apply={p=>stage(edit.add?insert(t,edit.i,p):update(t,edit.i,p))}
      remove={()=>remove(edit.i)} recommend={stage}/>}
    {leg!==undefined&&<Compare liveOnly={liveOnly} demo={props.demo} trip={t} first={Math.min(first,leg)} index={leg} now={now} buffer={buffer} close={()=>compare(undefined)} apply={applyTransport}/>}
    {skip!==undefined&&<Sheet title="중간 장소를 건너뛸까요?" close={()=>ask(undefined)}>
      <p>{s.slice(current+1,skip).map(p=>p.name).join(", ")}에 미방문으로 표시하고 {s[skip].name}에 도착한 것으로 기록해요.</p>
      <div className="actions"><Action quiet run={()=>ask(undefined)}>취소</Action><Action run={()=>reached(skip)}>도착 확인</Action></div>
    </Sheet>}
    {end&&<Sheet title="오늘 일정을 종료할까요?" close={()=>confirm(false)}>
      <p>지금까지의 방문 기록은 남고, 남은 장소는 미방문으로 표시돼요.</p>
      <div className="actions"><Action quiet run={()=>confirm(false)}>취소</Action><Action run={()=>archive(t)}>일정 종료</Action></div>
    </Sheet>}
  </section>;
}
