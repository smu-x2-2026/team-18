import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, BusFront, CarFront, Check, Footprints, X } from "lucide-react";
import type { Place, Store } from "../../lib/v2";

export const routeIcons={walk:Footprints,transit:BusFront,taxi:CarFront};
export const routeNames={walk:"도보",transit:"대중교통",taxi:"택시"};

export type Workspace = {
  data:Store;
  now:number;
  save:(changes:Partial<Store>)=>void;
  demo:boolean;
  liveOnly:boolean;
};
export type StarProps = {stars:Place[]; star:(place:Place)=>void};

export function Sheet({title,close,children,footer}:{title:string;close:()=>void;children:ReactNode;footer?:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=ref.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  return <dialog className="sheet" aria-label={title} ref={ref}
    onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="sheetHeading"><h2>{title}</h2><button className="bare" aria-label="닫기" onClick={close}><X/></button></div>
    <div className="sheetBody" key={title}>{children}</div>
    {footer&&<div className="sheetFooter">{footer}</div>}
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
export function Guide({demo,close,start,liveOnly}:{demo:boolean;close:()=>void;start:()=>void;liveOnly:boolean}){
  if(liveOnly)return <Sheet title="슬슬 사용법" close={close}>
    <ol className="steps">
      <li><b>출발지와 도착지를 검색해요.</b>목록에서 장소를 고르면 대중교통 시간을 자동으로 확인해요. 꼭 지켜야 하는 약속은 자물쇠로 도착 시각을 고정해요.</li>
      <li><b>중간에 들를 곳은 ＋를 눌러요.</b>카페나 식당을 고르면 앞뒤 이동 시간과 안전시간을 반영해 추천해요.</li>
      <li><b>이동 방법을 비교해요.</b>도보나 택시로 바꿀 수 있어요. 택시는 예상 대기 시간도 골라 주세요.</li>
      <li><b>일정을 등록하고 홈을 확인해요.</b>출발과 도착을 누르면 방문 기록이 캘린더에 남아요.</li>
    </ol>
    <p className="notice">이동 시간은 조회 시점의 예상치예요. 미래 교통 상황은 반영되지 않아요. 위치 추적과 잠금화면 알림은 지원하지 않아요.</p>
  </Sheet>;
  return <Sheet title="슬슬 사용법" close={close}>
    <p className="intro">다음 약속까지, 여기서 얼마나 더 머물 수 있을까요?</p>
    <ol className="steps">
      <li><b>오늘의 일정에 장소를 추가해요.</b>시간을 지켜야 하는 약속만 자물쇠를 눌러 도착 시각을 정해요.</li>
      <li><b>홈에서 출발할 때를 확인해요.</b>가는 시간과 머무는 시간, 안전시간까지 고려해 알려드려요.</li>
      <li><b>바뀐 계획은 직접 선택해요.</b>오늘의 일정에서 이동 방법을 비교하고, 출발과 도착을 누르면 캘린더에 남아요.</li>
    </ol>
    <p className="notice">{demo?"예시 체험에서는 장소와 이동 정보 모두 예시예요.":"장소 이름을 검색하거나 직접 적어도 돼요. 검색해서 고른 두 장소를 비교하면 카카오맵에서 도보와 대중교통을, 카카오모빌리티에서 택시 예상 시간과 요금을 조회해요. 택시 대기는 직접 골라 주세요. 새로고침 후에는 이동 방법을 다시 조회해 주세요. 일정 사이의 ＋에서 카페·식당을 고르면 두 장소 주변을 찾아 도보와 대중교통으로 비교해요. 조회 전 이동 시간은 예시예요."} 현재 위치와 잠금화면 알림은 사용하지 않아요.</p>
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
