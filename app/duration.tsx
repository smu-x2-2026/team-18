import { useLayoutEffect, useRef, useState } from "react";

type Change = (n:number) => void;
function Roll({value, max, label, change}:{value:number; max:number; label:string; change:Change}) {
  const el=useRef<HTMLDivElement>(null);
  const current=useRef(value);
  const initial=useRef(value);
  useLayoutEffect(()=>{
    const node=el.current!;
    const align=()=>{node.scrollTop=current.current * node.clientHeight / 5};
    current.current=initial.current;
    align();
    const observer=new ResizeObserver(align);
    observer.observe(node);
    function onWheel(e:WheelEvent){
      if(!e.deltaY || e.ctrlKey) return;
      e.preventDefault();
      node.scrollTop+=Math.sign(e.deltaY)*node.clientHeight/5;
    }
    node.addEventListener("wheel",onWheel,{passive:false});
    return ()=>{observer.disconnect();node.removeEventListener("wheel",onWheel)};
  },[]);
  function move(n:number){
    const node=el.current!;
    current.current=Math.max(0,Math.min(max,n));
    node.scrollTop=current.current*node.clientHeight/5;
    change(current.current);
  }
  return <div className="roll" role="spinbutton" ref={el} tabIndex={0} aria-label={label}
    aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}
    onKeyDown={e=>{
      const keys:Record<string,number>={ArrowUp:value+1,ArrowDown:value-1,Home:0,End:max,PageUp:value+5,PageDown:value-5};
      if(e.key in keys){e.preventDefault();move(keys[e.key])}
    }}
    onScroll={e=>{
      const node=e.currentTarget;
      if(!node.clientHeight)return;
      const n=Math.max(0,Math.min(max,Math.round(node.scrollTop*5/node.clientHeight)));
      if(n!==current.current){current.current=n;change(n)}
    }}>
    {Array.from({length:max+1},(_,i)=><span key={i} onClick={()=>move(i)}>{String(i).padStart(2,"0")}</span>)}
  </div>
}

export default function Duration({minutes,change,invalid,setInvalid,title="지금부터 더 머무는 시간",label="추가 운동 시간(분)",hours=2}:{minutes:number;change:Change;invalid:boolean;setInvalid:(v:boolean)=>void;title?:string;label?:string;hours?:number}){
  const [manual,setManual]=useState(false);
  const [text,setText]=useState(String(minutes));
  return <>
    <div className="picktitle">{title}
      <button className="plain" onClick={()=>{setText(String(minutes));setInvalid(false);setManual(!manual)}}>{manual?"휠로 선택":"숫자 입력"}</button>
    </div>
    {manual?<div className="manual"><input aria-label={label} aria-invalid={invalid} type="text" inputMode="numeric" value={text}
      onFocus={e=>e.target.select()} onChange={e=>{
        const v=e.target.value;
        const ok=/^\d{1,3}$/.test(v)&&Number(v)<(hours+1)*60;
        setText(v);setInvalid(!ok);if(ok)change(Number(v));
      }}/> 분</div>:
      <div className="wheel">
        <Roll label="시간" value={Math.floor(minutes/60)} max={hours} change={n=>change(n*60+minutes%60)}/><b>시간</b>
        <Roll label="분" value={minutes%60} max={59} change={n=>change(Math.floor(minutes/60)*60+n)}/><b>분</b>
      </div>}
  </>
}
