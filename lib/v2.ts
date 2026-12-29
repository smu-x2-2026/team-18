import rules from "../data/v2.json" with { type: "json" };

export type Kind = keyof typeof rules.stays;
export const kinds = Object.keys(rules.stays) as Kind[];
export const defaults = { ...rules.preferences, stays: rules.stays };
export type Settings = typeof defaults;
export type Place = { name: string; kind: Kind };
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
export type Leg = { minutes: number; taxi: boolean };
export type Trip = { id: string; day: number; stops: Stop[]; routes: Record<string, Leg> };
export type Store = {
  trip: Trip | null;
  past: Trip[];
  stars: Place[];
  settings: Settings;
  asked: Partial<Record<Kind, string>>;
};
export const empty = (): Store => ({trip:null, past:[], stars:[], settings:defaults, asked:{}});
export const key = "seulseul.v2.local.1";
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
export function stop(place:Place,settings:Settings):Stop {
  return {...place, id:uid(), stay:settings.stays[place.kind]};
}
export const pair = (a:Stop,b:Stop) => a.id+"/"+b.id;
export function route(t:Trip, i:number):Leg {
  const a=t.stops[i-1], b=t.stops[i];
  return t.routes[pair(a,b)] ?? {minutes:rules.travel.minutes,taxi:false};
}
export function withRoute(t:Trip,i:number,leg:Leg):Trip {
  const id=pair(t.stops[i-1],t.stops[i]);
  return {...t,routes:{...t.routes,[id]:leg}};
}
export function duration(leg:Leg) {
  return leg.taxi ? Math.max(1, Math.ceil(leg.minutes*rules.travel.taxiRatio)) : leg.minutes;
}
export function fare(leg:Leg) {
  return leg.taxi ? Math.round((rules.travel.taxiBase+duration(leg)*rules.travel.taxiPerMinute)/100)*100 : rules.travel.fare;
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
  return {...empty(),past,trip:withRoute(withRoute(trip,1,{minutes:10,taxi:false}),2,{minutes:20,taxi:false})};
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
  if(old.name!==p.name){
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

export function suggestions(t:Trip,i:number,kind:"카페"|"식당",settings:Settings,now:number,replace=false) {
  const original=replace?t.stops[i]:undefined;
  if(original?.at!==undefined||i<=currentIndex(t)||i>=t.stops.length-(replace?1:0))return [];
  const before=forecast(t,now,settings.buffer);
  const previous=original?forecast({...t,stops:t.stops.slice(i)},before.arrival[i],settings.buffer).remaining:undefined;
  // Insert before i. Measure the candidate's available time against every later lock.
  return rules.examples.filter(c=>c.kind===kind&&c.name!==original?.name).map(c=>{
    const p={...stop({name:c.name,kind},settings),stay:original?.stay??settings.stays[kind]};
    let trip=original?update(t,i,p):insert(t,i,p);
    trip=withRoute(trip,i,{taxi:false,minutes:c.before});
    trip=withRoute(trip,i+1,{taxi:false,minutes:c.after});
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
      if(b.gap||a.name!==from||b.name!==to||a.departed===undefined||b.arrived===undefined)continue;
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
export function personalTime(past:Trip[],kind:Kind) {
  const values=past.flatMap(t=>t.stops).filter(p=>!p.missed&&p.kind===kind&&p.arrived!==undefined&&p.departed!==undefined&&p.departed>p.arrived!)
    .sort((a,b)=>b.departed!-a.departed!).slice(0,rules.personalization.recent)
    .map(p=>p.departed!-p.arrived!).sort((a,b)=>a-b);
  if(values.length<rules.personalization.minVisits) return;
  return Math.round((values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2);
}
