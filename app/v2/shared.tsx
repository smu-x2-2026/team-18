import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import type { Place, Store } from "../../lib/v2";

export type Workspace = {
  data:Store;
  now:number;
  save:(changes:Partial<Store>)=>void;
  demo:boolean;
};
export type StarProps = {stars:Place[]; star:(place:Place)=>void};

export function Sheet({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=ref.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  return <dialog className="sheet" aria-label={title} ref={ref}
    onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="sheetBody">
      <div className="sheetHeading"><h2>{title}</h2><button className="bare" aria-label="닫기" onClick={close}><X/></button></div>
      {children}
    </div>
  </dialog>;
}
export function Action({children,run,disabled=false,quiet=false}:{children:ReactNode;run:()=>void;disabled?:boolean;quiet?:boolean}){
  return <button type="button" disabled={disabled} className={quiet?"action quiet":"action"} onClick={run}>{children}</button>;
}
export function Toggle({label,on,toggle}:{label:string;on:boolean;toggle:()=>void}){
  return <button type="button" className="row" role="switch" aria-checked={on} onClick={toggle}>
    {label}<span className="knob">{on&&<Check size={12}/>}</span>
  </button>;
}
export function Guide({demo,close,start}:{demo:boolean;close:()=>void;start:()=>void}){
  return <Sheet title="슬슬 사용법" close={close}>
    <p className="intro">다음 약속까지, 여기서 얼마나 더 머물 수 있을까요?</p>
    <ol className="steps">
      <li><b>오늘의 일정에 장소를 추가해요.</b>시간을 지켜야 하는 약속만 자물쇠를 눌러 도착 시각을 정해요.</li>
      <li><b>홈에서 출발할 때를 확인해요.</b>가는 시간과 머무는 시간, 안전시간까지 고려해 알려드려요.</li>
      <li><b>바뀐 계획은 직접 선택해요.</b>오늘의 일정에서 이동 방법을 비교하고, 출발과 도착을 누르면 캘린더에 남아요.</li>
    </ol>
    <p className="notice">시연용 버전이에요. 이동 시간·요금과 추천 장소는 예시예요. 실제 위치와 잠금화면 알림은 사용하지 않아요.</p>
    <Action run={start}>{demo?"예시 일정 끝내기":"예시 일정 체험하기"}<ArrowRight size={18}/></Action>
    <p className="muted center">예시에서는 상단 시각을 눌러 시간을 바꿀 수 있어요.<br/>내 일정에는 영향이 없어요.</p>
  </Sheet>;
}
export function Snail(){
  return <svg className="mascot" viewBox="0 0 148 96" aria-hidden="true" fill="none">
    <ellipse cx="73" cy="82" rx="52" ry="3" fill="#dff5f2"/>
    <g stroke="#056660" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M103 45l-6-15m18 13 8-16"/>
      <circle cx="96" cy="28" r="3.1" fill="#056660"/>
      <circle cx="124" cy="25" r="3.1" fill="#056660"/>
      <path d="M18 72c14 0 15-11 26-11h31c13 0 11-23 30-23 12 0 20 8 20 19 0 15-12 21-28 21H29q-20 0-11-6Z" fill="#e3fbf5"/>
      <path d="M32 64C22 42 35 16 59 16c26 0 36 23 29 43-1 3-6 6-11 6H36q-3 0-4-1Z" fill="#8ce4d7"/>
      <circle cx="59" cy="44" r="21" fill="white"/>
      <path d="M59 31v13l9 5" strokeWidth="3.5"/>
      <path d="M104 57q4 5 8 0" strokeWidth="2.1"/>
      <path d="M101 50v1m15-1v1" strokeWidth="3.6"/>
      <path d="M16 53H7m10 8h-4" stroke="#69bfb3" strokeWidth="2.5"/>
    </g>
    <path d="M25 12q0 9 9 9-9 0-9 10 0-10-9-10 9 0 9-9M85 3q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7" fill="#4ac8b6"/>
  </svg>;
}
