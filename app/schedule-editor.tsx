import type {Trip} from "../lib/schedule";
import {time} from "../lib/schedule";
import {useState} from "react";

export default function Editor({trip,save,close}:{trip:Trip;save:(trip:Trip)=>void;close:()=>void}){
 const [error,setError]=useState("");
 return <dialog aria-label="일정 편집" ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={close}>
 <form onSubmit={e=>{
   e.preventDefault();
   const data=new FormData(e.currentTarget);
   const str=(key:string)=>String(data.get(key)).trim();
   const num=(key:string)=>Number(str(key));
   const [h,m]=str("departure").split(":").map(Number);
   const departure=h*60+m;
   if(num("minimum")>num("cafe"))return setError("카페 최소 시간은 체류 시간 이하여야 해요.");
   if(departure-num("prep")<=trip.now)return setError("오늘 승차 준비를 시작할 시각이 현재보다 늦어야 해요.");
   save({...trip,origin:str("origin"),mealPlace:str("mealPlace"),cafePlace:str("cafePlace"),destination:str("destination"),
    meal:num("meal"),cafe:num("cafe"),minimum:num("minimum"),prep:num("prep"),departure});
 }}>
 <h2>오늘의 일정 편집</h2><p>이동 시간은 예시 경로 기준이에요.</p>
 {([["origin","출발지"],["mealPlace","식당"],["cafePlace","카페"],["destination","도착지"]] as const).map(([k,n])=>
 <label key={k}>{n}<input name={k} defaultValue={trip[k]} maxLength={24} pattern=".*\S.*" required/></label>)}
 {([["meal","식사 시간"],["cafe","카페 체류"],["minimum","카페 최소"],["prep","승차 준비"]] as const).map(([k,n])=>
 <label key={k}>{n} (분)<input name={k} type="number" defaultValue={trip[k]} min={0} max={180} required/></label>)}
 <label>오늘 버스 출발<input name="departure" type="time" required defaultValue={time(trip.departure)}/></label>
 <small>저장하면 기존 조정안은 초기화돼요.</small>
 {error&&<p role="alert">{error}</p>}
 <div className="smallact"><button type="button" className="plain" onClick={close}>취소</button><button className="cta">저장하고 다시 계산</button></div>
 </form></dialog>
}

