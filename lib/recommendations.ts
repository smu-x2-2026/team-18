import rules from "../data/v2.json" with { type: "json" };
import type {DiningKind, Leg, Located, LocationChoice, PlaceLink, RouteMode, RouteOption,
  SearchPlace, Stop, VisitCandidate, VisitPlan, VisitResults} from "./v2";

const limits=rules.nearby;
type Point={longitude:number;latitude:number};
export const coords=({longitude,latitude}:Point)=>({longitude,latitude});
const coordKey=(p:Point)=>p.longitude+","+p.latitude;
type PlaceResponse={places:SearchPlace[];hasMore:boolean};
type RouteResponse={options:RouteOption[]};
export class LookupError extends Error {}
class Unavailable extends LookupError {}

async function post<T>(path:string,input:object,signal:AbortSignal):Promise<T>{
  signal.throwIfAborted();
  const requestId=crypto.randomUUID();
  const r=await fetch("/api/v1/"+path,{
    method:"POST",headers:{"Content-Type":"application/json"},signal,
    body:JSON.stringify({requestId,...input}),
  });
  const body=await r.json();
  if(body.requestId!==requestId)throw new LookupError("조회 결과를 확인할 수 없어요.");
  if(r.status===429||r.status===503)throw new Unavailable(r.status===429?
    "조회 한도에 도달했어요. 잠시 후 다시 시도해 주세요.":"카카오 조회 설정을 확인해 주세요.");
  if(!r.ok||!body.data)throw new LookupError("조회에 실패했어요. 잠시 후 다시 시도해 주세요.");
  return body.data;
}

// Per open dialog only. Shared endpoints and identical segments produce a single request.
function once<T>(load:(key:string)=>Promise<T>){
  const pending=new Map<string,Promise<T>>();
  return (key:string)=>{
    let answer=pending.get(key);
    if(!answer){answer=load(key);pending.set(key,answer)}
    return answer;
  };
}

export function placeResolver(signal:AbortSignal){
  const search=once(async key=>post<PlaceResponse>("places/search",JSON.parse(key),signal));
  const keyword=(query:string)=>search(JSON.stringify({query}));
  const around=(p:Point,kind:DiningKind)=>search(JSON.stringify({nearby:{kind,...coords(p)}}));
  async function resolve(place:LocationChoice):Promise<Located|null>{
    if(place.longitude!==undefined)return place;
    const {query,nearby,id}=place;
    const center=nearby&&await resolve(nearby.center);
    if(nearby&&!center)return null;
    const found=nearby&&center?await around(center,nearby.kind):await keyword(query);
    const match=found.places.find(p=>p.id===id);
    return match?{...match,query,nearby}:null;
  }
  async function locate(stop:Stop):Promise<Located|null>{
    if(stop.location)return resolve(stop.location);
    // Never guess which branch the user meant when a free-form label is ambiguous.
    const query=stop.name.trim();
    if(!query)return null;
    const found=await keyword(query);
    const exact=found.places.filter(p=>p.name.replaceAll(" ","")===query.replaceAll(" ",""));
    return exact.length===1&&!found.hasMore?{...exact[0],query}:null;
  }
  return {around,resolve,locate};
}

// Use only the chosen travel mode. A failed transit search must not silently switch modes.
export async function lookupSegment(from:LocationChoice,to:LocationChoice,mode:RouteMode,signal:AbortSignal){
  const {resolve}=placeResolver(signal);
  const [a,b]=await Promise.all([resolve(from),resolve(to)]);
  if(!a||!b)throw new LookupError("장소를 찾지 못했어요. 다시 검색해서 선택해 주세요.");
  if(coordKey(a)===coordKey(b))throw new LookupError("서로 다른 두 장소를 골라 주세요.");
  const data=await post<RouteResponse>("routes/compare",{
    origin:coords(a),destination:coords(b),departureAt:"now",modes:[mode],taxiWaitMinutes:null,
  },signal);
  const option=data.options.find(o=>o.mode===mode&&o.source==="live"&&o.fetchedAt&&o.durationMinutes>0);
  if(!option)throw new LookupError("해당 경로가 없어요. 다른 이동 방법을 확인해 주세요.");
  return {a,b,option};
}

function reference(p:Located):PlaceLink{
  return {id:p.id,query:p.query??p.name,...(p.nearby?{nearby:p.nearby}:{})};
}

// Alternate the two neighborhoods so a dense station cannot displace the other end.
export function shortlist(centers:Located[],groups:SearchPlace[][],kind:DiningKind,exclude:Set<string>){
  const list:Located[]=[];
  const ids=new Set(exclude);
  const positions=new Set(centers.map(coordKey));
  for(let i=0;i<limits.pageSize&&list.length<limits.limit;i++){
    for(const [j,group] of groups.entries()){
      const p=group[i];
      if(!p||p.kind!==kind||ids.has(p.id)||positions.has(coordKey(p)))continue;
      const center=reference(centers[j]);
      list.push({...p,query:"추천 "+kind,nearby:{kind,center}});
      ids.add(p.id);
      positions.add(coordKey(p));
      if(list.length===limits.limit)break;
    }
  }
  return list;
}

export async function loadVisits(plan:VisitPlan,signal:AbortSignal,enough:(r:VisitResults)=>boolean){
  const {trip,index,kind,after,required,baseline}=plan;
  const {around,locate}=placeResolver(signal);
  const stops=trip.stops.slice(), routes={...trip.routes};
  const located=once(key=>locate(stops[Number(key)]));
  const location=async(i:number)=>{
    const p=await located(String(i));
    if(!p)throw new LookupError("‘"+stops[i].name+"’의 위치를 확정할 수 없어요. 일정에서 검색한 장소를 선택해 주세요.");
    const original=stops[i];
    stops[i]={...original,location:p,name:original.location?.nearby?p.name:original.name};
    return p;
  };
  const [from,to]=await Promise.all([location(index-1),location(after)]);
  const centers=coordKey(from)===coordKey(to)?[from]:[from,to];
  const groups=await Promise.allSettled(centers.map(p=>around(p,kind)));
  signal.throwIfAborted();
  if(groups.every(g=>g.status==="rejected"))throw groups[0].reason;
  const excluded=new Set(stops.flatMap(s=>s.location?[s.location.id]:[]));
  if(plan.replace&&!stops[index].location){
    const old=await located(String(index)).catch(()=>null);
    if(old)excluded.add(old.id);
    signal.throwIfAborted();
  }
  const places=shortlist(centers,groups.map(g=>g.status==="fulfilled"?g.value.places:[]),kind,excluded)
    .filter(p=>!plan.replace||stops[index].location||p.name!==stops[index].name);
  const results:VisitResults={trip:{...trip,stops,routes},candidates:[],baselineKnown:true,
    partial:groups.some(g=>g.status==="rejected")};
  if(!places.length){
    if(results.partial)throw new LookupError("주변 장소를 모두 확인하지 못했어요.");
    return results;
  }
  const disabled=new Map<RouteMode,Unavailable>();
  const fetchRoute=once(async key=>{
    const input=JSON.parse(key);
    const mode:RouteMode=input.modes[0];
    if(disabled.has(mode))return undefined;
    try{
      const data=await post<RouteResponse>("routes/compare",input,signal);
      return data.options[0] as RouteOption|undefined;
    }catch(e){
      signal.throwIfAborted();
      if(e instanceof Unavailable)disabled.set(mode,e);
      results.partial=true;
      return undefined;
    }
  });
  async function measure(a:Located,b:Located,saved?:Leg):Promise<Leg|null>{
    const get=(mode:RouteMode)=>fetchRoute(JSON.stringify({
      origin:coords(a),destination:coords(b),departureAt:"now",modes:[mode],
    }));
    let best:RouteOption|undefined;
    if(saved?.needsLookup){
      best=await get(saved.mode);
    }else{
      // Avoid transit calls for a verified short walk. A missing walking route can still have transit.
      best=await get("walk");
      if(!best||best.durationMinutes>limits.shortWalk){
        const bus=await get("transit");
        if(bus&&(!best||bus.durationSeconds<best.durationSeconds))best=bus;
      }
    }
    if(!best){
      if(disabled.has("walk")&&disabled.has("transit"))throw disabled.get("walk");
      return null;
    }
    const wait=best.mode==="taxi"?saved?.waitMinutes:undefined;
    if(best.mode==="taxi"&&wait===undefined)return null;
    return {mode:best.mode,minutes:best.durationMinutes+(wait??0),waitMinutes:wait,
      fareWon:best.fareWon,fetchedAt:best.fetchedAt};
  }

  // Resolve only surrounding legs that affect arrival or a subsequent deadline.
  for(const j of [...required,...baseline]){
    const id=stops[j-1].id+"/"+stops[j].id;
    try{
      const [a,b]=await Promise.all([location(j-1),location(j)]);
      const leg=await measure(a,b,routes[id]);
      if(!leg)throw new LookupError("기존 일정의 이동 시간을 확인할 수 없어요.");
      routes[id]=leg;
    }catch(e){
      if(required.includes(j)||signal.aborted)throw e;
      results.baselineKnown=false;
      break;
    }
  }
  async function candidate(place:Located):Promise<VisitCandidate|null>{
    const before=await measure(from,place);
    if(!before)return null;
    const next=await measure(place,to);
    return next?{visitId:crypto.randomUUID(),place,before,after:next}:null;
  }
  for(let j=0;j<places.length;j+=2){
    signal.throwIfAborted();
    if(j>=limits.initial&&enough(results))break;
    const batch=await Promise.allSettled(places.slice(j,j+2).map(candidate));
    signal.throwIfAborted();
    for(const r of batch){
      if(r.status==="fulfilled"&&r.value)results.candidates.push(r.value);
      else results.partial=true;
    }
    if(batch.every(r=>r.status==="rejected")){
      if(!results.candidates.length)throw batch[0].reason;
      break;
    }
  }
  if(!results.candidates.length)throw new LookupError("앞뒤 이동 시간을 모두 확인한 장소가 없어요.");
  return results;
}
