import { useEffect, useEffectEvent, useState } from "react";
import { lookupSegment, LookupError } from "../../lib/recommendations";
import { applyEstimate, route, withRoute, type Trip } from "../../lib/v2";
import { Action, routeNames } from "./shared";

type Props={trip:Trip;index:number;complete:(next:Trip)=>void;compare:()=>void};

// Mounted once per pending segment. Closing the draft or changing a stop cancels it.
export default function RouteLookup({trip,index,complete,compare}:Props){
  const [error,fail]=useState("");
  const [attempt,retry]=useState(0);
  const finish=useEffectEvent(complete);
  const leg=route(trip,index);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    async function load(){
      try{
        const stops=trip.stops.slice();
        const from=stops[index-1].location,to=stops[index].location;
        if(!from||!to)throw new LookupError("출발지와 도착지를 검색해서 골라 주세요.");
        const {a,b,option}=await lookupSegment(from,to,leg.mode,signal);
        if(signal.aborted)return;
        const estimate=applyEstimate(option,leg.waitMinutes??null);
        if(!estimate)throw new LookupError("이동 방법 비교에서 택시 대기 시간을 선택해 주세요.");
        stops[index-1]={...stops[index-1],name:a.name,location:a};
        stops[index]={...stops[index],name:b.name,location:b};
        finish(withRoute({...trip,stops},index,estimate));
      }catch(e){
        if(!signal.aborted)fail(e instanceof LookupError?e.message:"연결을 확인하고 다시 시도해 주세요.");
      }
    }
    const timer=setTimeout(load,180);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[trip,index,attempt,leg.mode,leg.waitMinutes]);
  return <div className="notice" role="status">
    {error||routeNames[leg.mode]+" 이동 시간을 확인하고 있어요…"}
    {error&&<div className="actions">
      <Action quiet run={()=>{fail("");retry(n=>n+1)}}>다시 조회</Action>
      <Action run={compare}>이동 방법 비교</Action>
    </div>}
  </div>;
}
