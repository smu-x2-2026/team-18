import type {ReactNode} from "react";
export function Logo(){
 return <div className="word"><svg viewBox="0 0 36 26" aria-hidden="true"><path d="M3 20 14 6c3-4 9-1 6 4l-5 7c-3 5 3 8 6 4L33 6" fill="none" stroke="currentColor" strokeWidth="5.2" strokeLinecap="round"/></svg>슬슬</div>
}
export function Line({name,children}:{name:string;children:ReactNode}){
 return <div className="li"><span>{name}</span><b>{children}</b></div>
}
export function Hint({title,tone="",children}:{title:string;tone?:string;children:ReactNode}){
 return <div className={"hint "+tone} role="status"><b>{title}</b><p>{children}</p></div>
}
export function Action({run,children,disabled=false}:{run:()=>void;children:ReactNode;disabled?:boolean}){
 return <button className="cta" disabled={disabled} onClick={run}>{children}</button>
}
export function Toggle({label,on,toggle}:{label:string;on:boolean;toggle:()=>void}){
 return <button className="li switch" role="switch" aria-checked={on} onClick={toggle}><span>{label}</span><i/></button>
}
export function Track({rows,edit}:{rows:string[][];edit?:()=>void}){
 return <div className="track">{rows.map(([title,label,value],i)=>{
   const content=<><div><b>{title}</b><span>{label}</span></div><strong>{value}</strong></>;
   return edit?<button key={i} onClick={edit}>{content}</button>:<div key={i}>{content}</div>
 })}</div>
}
export const screens=["일정 등록","이동 계획","여유 시간","위험 안내와 이동 비교","변경 승인","장소 비교","알림과 위젯","도착 확인","방문 달력"];
