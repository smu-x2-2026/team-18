import rules from "../data/v2.json" with { type: "json" };

export type Kind = keyof typeof rules.stays;
export const kinds = Object.keys(rules.stays) as Kind[];
// Labels can change without rewriting scheduled stops, favorites or past visits.
export type PlaceKind = Kind | `custom:${string}`;
export type KindOption = { id:PlaceKind; label:string; hidden?:boolean };
const initialOptions:KindOption[] = kinds.map(id=>({id,label:id}));
export const defaults = { ...rules.preferences, stays: rules.stays };
export type Settings = typeof defaults & {
  placeKinds?: KindOption[];
  stays: Partial<Record<PlaceKind,number>>;
};
export type SearchPlace = {
  id: string; name: string; address: string | null;
  longitude: number; latitude: number; kind: Kind | null;
};
// The browser keeps the user's search text and a link, never a reusable coordinate.
export type DiningKind = "카페"|"식당";
export type NearbyQuery = {kind:DiningKind;center:PlaceLink};
export type PlaceLink = { id:string; query:string; nearby?:NearbyQuery; address?:never; longitude?:never; latitude?:never };
export type Located = SearchPlace & {query?:string;nearby?:NearbyQuery};
export type LocationChoice = Located | PlaceLink;
export function placeLink(location:LocationChoice,fallback:string):PlaceLink {
  const {id,query,nearby}=location;
  return {id,query:query??fallback,...(nearby?{nearby}:{})};
}
export type Place = { name: string; kind: PlaceKind; location?: LocationChoice };
export const placeKey = (p: Place) => p.location ? "kakao:" + p.location.id : p.name;
export type Stop = Place & {
  id: string;
  stay: number;
  at?: number;
  boarding?: boolean;
  arrived?: number;
  departed?: number;
  missed?: boolean;
  gap?: boolean;
};
export type RouteMode = "walk" | "transit" | "taxi";
export type RouteOption = {
  id:string; mode:RouteMode; source:"live"; provider:"kakao-mobility"|"kakao-map";
  departureAt:string; fetchedAt:string; durationSeconds:number; durationMinutes:number;
  waitMinutes:number|null; totalMinutes:number|null; walkMinutes:number|null;
  transfers:number|null; distanceMeters:number|null; fareWon:number|null; tollWon:number|null; steps:string[];
};
export type Leg = { minutes: number; mode: RouteMode; needsLookup?:boolean; fetchedAt?:string; waitMinutes?:number; fareWon?:number|null };
// Read schedules saved before walking was a separate mode.
type LegacyLeg = Omit<Leg,"mode"> & {taxi:boolean};
function normalizeLeg(leg:Leg|LegacyLeg):Leg {
  if ("mode" in leg) return leg;
  const {taxi,...rest}=leg;
  return {...rest,mode:taxi?"taxi":"transit"};
}
export type Trip = { id: string; day: number; stops: Stop[]; routes: Record<string, Leg> };
export type Store = {
  trip: Trip | null;
  past: Trip[];
  stars: Place[];
  settings: Settings;
  asked: Partial<Record<PlaceKind, string>>;
};
export const empty = (): Store => ({trip:null, past:[], stars:[], settings:defaults, asked:{}});
export const key = "seulseul.v2.local.1";

export function deviceStore(data:Store):Store {
  function place<T extends Place>(p:T):T {
    if(!p.location)return p;
    // Older schedules have a display label but no separate search text.
    const link=placeLink(p.location,p.name);
    return {...p,name:link.query,location:link};
  }
  function trip(t:Trip):Trip {
    const routes:Trip["routes"]={};
    for(const [id,stored] of Object.entries(t.routes)){
      const leg=normalizeLeg(stored);
      // Preserve the user's mode and waiting assumption. Do not cache a retrieved estimate.
      routes[id]=leg.fetchedAt ? {mode:leg.mode,waitMinutes:leg.waitMinutes,minutes:rules.travel.minutes,needsLookup:true} : leg;
    }
    return {...t,stops:t.stops.map(place),routes};
  }
  return {...data,trip:data.trip&&trip(data.trip),past:data.past.map(trip),stars:data.stars.map(place)};
}
export const day = 1440;
// Civil minutes in Korea. Calendar calculations use UTC accessors on this shifted clock.
export const nowInKorea = () => Math.floor(Date.now() / 60000) + 9 * 60;
export const midnight = (m: number) => Math.floor(m / day) * day;
export const dateOf = (m:number) => new Date(m * 60000);
export const pad = (n:number) => String(n).padStart(2,"0");
export function clock(m:number) {
  const date = dateOf(m);
  return pad(date.getUTCHours())+":"+pad(date.getUTCMinutes());
}
export function dateText(m:number) {
  const date = dateOf(m);
  return (date.getUTCMonth()+1)+"월 "+date.getUTCDate()+"일 "+"일월화수목금토"[date.getUTCDay()]+"요일";
}
export function stamp(m:number, base:number) {
  const diff = (midnight(m) - midnight(base)) / day;
  return (diff ? (diff > 0 ? "+" : "") + diff + "일 " : "") + clock(m);
}
export function onDay(m:number, time:string) {
  const [hours,minutes] = time.split(":").map(Number);
  return midnight(m) + hours*60 + minutes;
}
export function category(name:string):Kind {
  if (/카페|커피|스타벅스|투썸|로스터리|이디야|메가커피/.test(name)) return "카페";
  if (/영화|cgv|시네마|메가박스/i.test(name)) return "영화관";
  if (/식당|식사|국수|점심|저녁|밥|맛집|식탁/.test(name)) return "식당";
  if (/헬스|피트니스|운동|짐$/.test(name)) return "헬스장";
  if (/쇼핑|몰$|백화점|마트/.test(name)) return "쇼핑";
  return "기타";
}
export const uid = () => crypto.randomUUID();
export const kindOptions = (settings:Settings) => settings.placeKinds??initialOptions;
export const kindLabel = (settings:Settings,id:PlaceKind) =>
  kindOptions(settings).find(k=>k.id===id)?.label??"기타";
export const defaultStay = (settings:Settings,id:PlaceKind) => settings.stays[id]??settings.stays.기타;
export const cleanKind = (name:string) => name.normalize().trim().replace(/\s+/g," ");

export function matchingKind(settings:Settings,name:string,guess:PlaceKind=category(name)):PlaceKind {
  const visible=kindOptions(settings).filter(k=>!k.hidden);
  const text=cleanKind(name).toLowerCase();
  return visible.find(k=>k.label.toLowerCase()===text)?.id??visible.find(k=>k.id===guess)?.id??"기타";
}

export function addKind(settings:Settings,label:string) {
  const id:PlaceKind=`custom:${uid()}`;
  const options=kindOptions(settings);
  const placeKinds=[...options.filter(k=>k.id!=="기타"),{id,label},...options.filter(k=>k.id==="기타")];
  return {id,settings:{...settings,placeKinds,stays:{...settings.stays,[id]:settings.stays.기타}}};
}
export function stop(place:Place,settings:Settings):Stop {
  return {...place, id:uid(), stay:defaultStay(settings,place.kind)};
}
export const pair = (a:Stop,b:Stop) => a.id+"/"+b.id;
export function route(t:Trip, i:number):Leg {
  const a=t.stops[i-1], b=t.stops[i];
  const stored=t.routes[pair(a,b)];
  return stored ? normalizeLeg(stored) : {minutes:rules.travel.minutes,mode:"transit"};
}
export function withRoute(t:Trip,i:number,leg:Leg|LegacyLeg):Trip {
  const id=pair(t.stops[i-1],t.stops[i]);
  return {...t,routes:{...t.routes,[id]:normalizeLeg(leg)}};
}

// Only the live release opts in. An unmeasured leg must block every downstream estimate.
export function requireRealRoutes(t:Trip):Trip {
  const routes={...t.routes};
  for(let i=currentIndex(t)+1;i<t.stops.length;i++){
    const id=pair(t.stops[i-1],t.stops[i]);
    const leg=routes[id];
    if(!leg?.fetchedAt){
      routes[id]={mode:leg?.mode??"transit",waitMinutes:leg?.waitMinutes,minutes:0,needsLookup:true};
    }
  }
  return {...t,routes};
}
export function duration(leg:Leg) {
  if(leg.fetchedAt)return leg.minutes;
  return leg.mode==="taxi" ? Math.max(1, Math.ceil(leg.minutes*rules.travel.taxiRatio)) : leg.minutes;
}
export function pendingRoute(t:Trip){
  const current=currentIndex(t);
  return t.stops.findIndex((_,i)=>i>current&&route(t,i).needsLookup);
}
export function travelLabel(t:Trip){
  const start=currentIndex(t)+1;
  const legs=t.stops.slice(start).map((_,i)=>route(t,i+start));
  if(legs.some(l=>l.needsLookup))return "이동 시간 재조회 필요";
  const count=legs.filter(l=>l.fetchedAt).length;
  return !count?"이동 시간 예시":count===legs.length?"조회 당시 예상 시간":"조회 시간과 예시 혼합";
}
export function applyEstimate(option:RouteOption,wait:number|null):Leg|null {
  if(option.mode!=="taxi")return {
    mode:option.mode,minutes:option.durationMinutes,fetchedAt:option.fetchedAt,fareWon:option.fareWon,
  };
  if(wait===null||!Number.isInteger(wait)||wait<0||wait>120)return null;
  return {mode:"taxi",minutes:option.durationMinutes+wait,fetchedAt:option.fetchedAt,
    waitMinutes:wait,fareWon:option.fareWon};
}
export function fare(leg:Leg) {
  if(leg.mode==="walk")return 0;
  if(leg.fetchedAt)return leg.fareWon??null;
  return leg.mode==="taxi" ? Math.round((rules.travel.taxiBase+duration(leg)*rules.travel.taxiPerMinute)/100)*100 : rules.travel.fare;
}
export function routeDifference(base:RouteOption,alternative:RouteOption,wait:number|null) {
  const current=applyEstimate(base,wait);
  const next=applyEstimate(alternative,wait);
  const uncertainToll=[base,alternative].some(o=>o.mode==="taxi"&&o.tollWon!==0);
  return {
    savedMinutes:current&&next ? current.minutes-next.minutes : null,
    extraFareWon:base.fareWon===null||alternative.fareWon===null||uncertainToll
      ? null : alternative.fareWon-base.fareWon,
  };
}
export function example(base:number): Store {
  const place=(name:string)=>stop({name,kind:category(name)},defaults);
  const trip:Trip={id:uid(),day:midnight(base),routes:{},stops:[
    {...place("연신내 식당"),arrived:onDay(base,"13:00")},
    place("카페 여백"),
    {...place("연신내 영화관"),at:onDay(base,rules.demo.target)}
  ]};
  const past:Trip[]=rules.historyExamples.map(({daysAgo,visits})=>{
    const start=midnight(base)-daysAgo*day;
    const stops=visits.map(v=>{
      const date=start+("nextDay" in v&&v.nextDay?day:0);
      return {
        ...place(v.name),
        arrived:"in" in v&&v.in?onDay(date,v.in):undefined,
        departed:"out" in v&&v.out?onDay(date,v.out):undefined,
        missed:"missed" in v&&v.missed===true
      };
    });
    return {id:uid(),day:start,stops,routes:{}};
  });
  return {...empty(),past,trip:withRoute(withRoute(trip,1,{minutes:10,mode:"transit"}),2,{minutes:20,mode:"transit"})};
}

export function currentIndex(t:Trip) {
  for(let i=t.stops.length-1;i>=0;i--) if(t.stops[i].arrived!==undefined) return i;
  return 0;
}
export type Phase = "free"|"keep"|"adjust"|"late";
export type Outlook = {
  current: number; moving: boolean; arrival: number[]; leave: number[];
  phase: Phase; issue: number; remaining?:number; shortage:number;
};

// Stop times are absolute. A commitment may require waiting before its stay starts.
// Never shorten a stay to compute the current plan.
export function forecast(t:Trip,now:number,buffer:number):Outlook {
  const s=t.stops, current=currentIndex(t);
  const arrival=s.map(p=>p.arrived??now), leave=s.map(p=>p.departed??now);
  const moving=s[current]?.departed!==undefined;
  const here=s[current];
  // Arrival at a fixed stop does not mean the appointment has finished.
  // A recorded departure overrides the plan. Flexible stops can leave immediately.
  if(!moving&&here?.at!==undefined&&here.arrived!==undefined){
    leave[current]=Math.max(now,Math.max(here.at,here.arrived)+here.stay);
  }
  let issue=-1, shortage=0, remaining:number|undefined;
  let phase:Phase="free";
  for(let i=current+1;i<s.length;i++){
    const p=s[i];
    arrival[i]=Math.max(now,leave[i-1]+duration(route(t,i)));
    leave[i]=Math.max(arrival[i],p.at??arrival[i])+p.stay;
    if(p.at===undefined) continue;
    const exceeds=arrival[i]-(p.at-buffer);
    // Pick the first violated promise of the highest severity.
    if(exceeds>buffer && phase!=="late"){
      phase="late"; issue=i; shortage=exceeds-buffer;
    }else if(exceeds>0 && (phase==="free"||phase==="keep")){
      phase="adjust"; issue=i; shortage=exceeds;
    }else if(phase==="free"){
      phase="keep"; issue=i;
    }
  }
  // Backward pass. Each earlier deadline is binding even when the last one is easy.
  let last:number|undefined;
  for(let i=s.length-1;i>current;i--){
    const p=s[i];
    if(last!==undefined) last-=p.stay;
    if(p.at!==undefined) last=Math.min(last??Infinity,p.at-buffer);
    if(last!==undefined) last-=duration(route(t,i));
  }
  if(last!==undefined&&!moving) remaining=last-now;
  return {current,moving,arrival,leave,phase,issue,remaining,shortage};
}
export function formatDuration(minutes:number) {
  const hours=Math.floor(minutes/60);
  const rest=minutes%60;
  if(!hours)return rest+"분";
  return hours+"시간"+(rest?" "+rest+"분":"");
}
export function message(t:Trip,f:Outlook,settings:Settings) {
  if(f.phase==="late") return t.stops[f.issue].boarding ? "탑승이 어려울 수 있어요." : formatDuration(f.shortage)+" 늦을 것 같아요.";
  if(f.phase==="adjust") return "일정 조정이 필요해요.";
  if(f.moving) return "다음 장소로 이동 중이에요.";
  if(f.remaining===undefined) return "오늘은 여유롭게 보내셔도 돼요.";
  if(f.remaining<=0) return "지금 출발해야 해요.";
  if(settings.showSoon&&f.remaining<=settings.soon) return "곧 출발할 시간이에요.";
  if(settings.showPrepare&&f.remaining<=settings.prepare) return "슬슬 준비할까요?";
  return formatDuration(f.remaining)+" 더 머물 수 있어요.";
}
export function replaceStops(t:Trip,stops:Stop[]):Trip {
  const routes:Trip["routes"]={};
  for(let i=1;i<stops.length;i++){
    const k=pair(stops[i-1],stops[i]);
    if(t.routes[k]) routes[k]=t.routes[k];
  }
  return {...t,stops,routes};
}
export function insert(t:Trip,index:number,p:Stop) {
  const stops=t.stops.slice();
  stops.splice(index,0,p);
  return replaceStops(t,stops);
}
export function update(t:Trip,index:number,p:Stop) {
  const old=t.stops[index];
  const result=replaceStops(t,t.stops.map((v,i)=>i===index?p:v));
  if(placeKey(old)!==placeKey(p)){
    for(const i of [index,index+1]) if(i>0&&i<t.stops.length) delete result.routes[pair(result.stops[i-1],result.stops[i])];
  }
  return result;
}
export function reorder(t:Trip,from:number,to:number) {
  const current=currentIndex(t);
  const first=current+(t.stops[current]?.departed===undefined?1:2);
  if(from===to||from<first||to<first||to>=t.stops.length||!t.stops[from]||t.stops[from].at!==undefined) return t;
  const stops=t.stops.slice();
  stops.splice(to,0,...stops.splice(from,1));
  return replaceStops(t,stops);
}
export function reductions(t:Trip,now:number,buffer:number) {
  const f=forecast(t,now,buffer);
  if(f.phase==="free"||f.phase==="keep") return [];
  const options:{index:number; trip:Trip; minutes:number}[]=[];
  for(let i=f.current+1;i<f.issue;i++){
    const p=t.stops[i];
    if(p.at!==undefined) continue;
    const minutes=p.stay-(f.arrival[f.issue]-t.stops[f.issue].at!+buffer);
    if(minutes<=0||minutes>=p.stay) continue;
    const trip=update(t,i,{...p,stay:minutes});
    if(forecast(trip,now,buffer).arrival[f.issue]<f.arrival[f.issue]) options.push({index:i,trip,minutes});
  }
  return options;
}

export type VisitPlan = {
  trip:Trip; index:number; kind:DiningKind; replace:boolean; after:number;
  required:number[]; baseline:number[];
};
export type VisitCandidate = {visitId:string; place:Located; before:Leg; after:Leg};
export type VisitResults = {
  trip:Trip; candidates:VisitCandidate[]; baselineKnown:boolean; partial:boolean;
};

export function visitPlan(trip:Trip,index:number,kind:DiningKind,replace=false):VisitPlan|null {
  const current=currentIndex(trip);
  const after=index+Number(replace);
  const original=trip.stops[index];
  if(index<=current || !trip.stops[after] || (index===current+1&&trip.stops[current].departed!==undefined) ||
    (replace&&(original.at!==undefined||original.kind!==kind||original.arrived!==undefined)))return null;
  // Only legs before the visit and through the last subsequent deadline can constrain the stay.
  let last=after;
  for(let j=after+1;j<trip.stops.length;j++)if(trip.stops[j].at!==undefined)last=j;
  const required:number[]=[];
  for(let j=current+1;j<=last;j++){
    if((j<index||j>after)&&!route(trip,j).fetchedAt)required.push(j);
  }
  const baseline=replace&&trip.stops.slice(after).some(p=>p.at!==undefined)
    ? [index,after].filter(j=>!route(trip,j).fetchedAt) : [];
  return {trip,index,kind,replace,after,required,baseline};
}

export function rankVisits(plan:VisitPlan,results:VisitResults,settings:Settings,now:number){
  const {index:i,kind,replace}=plan;
  const {trip:t}=results;
  const buffer=settings.buffer;
  const original=replace?t.stops[i]:undefined;
  const desired=original?.stay??defaultStay(settings,kind);
  function capacity(trip:Trip) {
    const arrived=forecast(trip,now,buffer).arrival[i];
    const rest={...trip,stops:trip.stops.slice(i)};
    return {arrived,available:forecast(rest,arrived,buffer).remaining};
  }
  const previous=original&&results.baselineKnown?capacity(t).available:undefined;
  return results.candidates.map(c=>{
    const p:Stop={id:c.visitId,name:c.place.name,kind,location:c.place,stay:desired};
    let next=replace?update(t,i,p):insert(t,i,p);
    next=withRoute(withRoute(next,i,c.before),i+1,c.after);
    const {arrived,available}=capacity(next);
    const stay=available===undefined?desired:Math.min(desired,Math.max(0,available));
    const trip=update(next,i,{...p,stay});
    const check=forecast(trip,now,buffer);
    const fits=stay>0&&(check.phase==="keep"||check.phase==="free");
    const gain=previous!==undefined&&available!==undefined?Math.max(0,available)-Math.max(0,previous):undefined;
    return {...c,trip,arrived,available,stay,desired,fits,gain,phase:check.phase,shortage:check.shortage};
  }).sort((a,b)=>Number(b.fits)-Number(a.fits)||(b.available??0)-(a.available??0)||
    a.before.minutes+a.after.minutes-b.before.minutes-b.after.minutes)
    .slice(0,rules.nearby.show);
}

export function suggestions(t:Trip,i:number,kind:"카페"|"식당",settings:Settings,now:number,replace=false) {
  const original=replace?t.stops[i]:undefined;
  if(original?.at!==undefined||i<=currentIndex(t)||i>=t.stops.length-(replace?1:0))return [];
  const before=forecast(t,now,settings.buffer);
  const previous=original?forecast({...t,stops:t.stops.slice(i)},before.arrival[i],settings.buffer).remaining:undefined;
  // Insert before i. Measure the candidate's available time against every later lock.
  return rules.examples.filter(c=>c.kind===kind&&c.name!==original?.name).map(c=>{
    const p={...stop({name:c.name,kind},settings),stay:original?.stay??settings.stays[kind]};
    let trip=original?update(t,i,p):insert(t,i,p);
    trip=withRoute(trip,i,{mode:"transit",minutes:c.before});
    trip=withRoute(trip,i+1,{mode:"transit",minutes:c.after});
    const f=forecast(trip,now,settings.buffer);
    const arrived=f.arrival[i];
    const rest={...trip,stops:trip.stops.slice(i)};
    const after=forecast(rest,arrived,settings.buffer);
    const available=after.remaining;
    const gain=previous!==undefined&&available!==undefined?available-Math.max(0,previous):undefined;
    const stay=available===undefined?p.stay:Math.min(p.stay,Math.max(0,available));
    const proposed=update(trip,i,{...p,stay});
    const check=forecast(proposed,now,settings.buffer);
    const fits=check.phase==="keep"||check.phase==="free";
    return {...c,available,arrived,stay,trip:proposed,gain,fits};
  }).sort((a,b)=>(b.available??0)-(a.available??0)||a.before+b.after-b.before-a.after);
}
export function previousTravel(past:Trip[],from:string,to:string,time:number){
  for(const t of past){
    for(let i=t.stops.length-1;i>0;i--){
      const a=t.stops[i-1], b=t.stops[i];
      if(b.gap||placeKey(a)!==from||placeKey(b)!==to||a.departed===undefined||b.arrived===undefined)continue;
      const delta=Math.abs((a.departed%day)-(time%day));
      const minutes=b.arrived-a.departed;
      if(minutes>0&&Math.min(delta,day-delta)<=60)return minutes;
    }
  }
}
export function arrive(t:Trip,i:number,now:number) {
  const current=currentIndex(t);
  if(i<=current||i>=t.stops.length) return t;
  return {...t,stops:t.stops.map((p,j)=>{
    if(j===i) return {...p,arrived:now};
    if(j>current&&j<i) return {...p,missed:true};
    return p;
  })};
}
export function finish(t:Trip):Trip {
  return {...t,stops:t.stops.map((p,i)=>i>0&&p.arrived===undefined?{...p,missed:true}:p)};
}
export function personalTime(past:Trip[],kind:PlaceKind) {
  const values=past.flatMap(t=>t.stops).filter(p=>!p.missed&&p.kind===kind&&p.arrived!==undefined&&p.departed!==undefined&&p.departed>p.arrived!)
    .sort((a,b)=>b.departed!-a.departed!).slice(0,rules.personalization.recent)
    .map(p=>p.departed!-p.arrived!).sort((a,b)=>a-b);
  if(values.length<rules.personalization.minVisits) return;
  return Math.round((values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2);
}
