import { useRef } from "react";
import type { ArrivalTime } from "../../lib/arrival-time";

type Props = {
  value:ArrivalTime;
  change:(value:ArrivalTime)=>void;
  dayOffset:number;
  chooseDay:(n:number)=>void;
};

export default function ArrivalInput({value,change,dayOffset,chooseDay}:Props){
  const hours=useRef<HTMLInputElement>(null);
  const minutes=useRef<HTMLInputElement>(null);
  const {hour,minute,period}=value;
  const badHour=Number(hour)>12||hour==="00";
  const badMinute=Number(minute)>59;
  function field(part:"hour"|"minute"){
    const isHour=part==="hour";
    const text=value[part];
    return <input ref={isHour?hours:minutes} type="text" inputMode="numeric" autoComplete="off"
      enterKeyHint={isHour?"next":"done"} aria-label={isHour?"도착 시":"도착 분"}
      aria-invalid={isHour?badHour:badMinute} maxLength={2} placeholder="--" value={text}
      onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()}
      onChange={e=>{
        const digits=e.target.value;
        if(!/^\d{0,2}$/.test(digits))return;
        change({...value,[part]:digits});
        if(isHour&&(digits.length===2||Number(digits)>1)&&Number(digits)>0&&Number(digits)<=12){
          minutes.current?.focus();
        }
      }}
      onBlur={e=>{
        const digits=e.currentTarget.value;
        if(digits.length===1)change({...value,[part]:digits.padStart(2,"0")});
      }}
      onKeyDown={e=>{
        if(isHour&&(e.key==="Enter"||e.key===":")){
          e.preventDefault();
          minutes.current?.focus();
        }else if(!isHour&&!text&&e.key==="Backspace"){
          e.preventDefault();
          hours.current?.focus();
        }else if(e.key==="ArrowUp"||e.key==="ArrowDown"){
          e.preventDefault();
          const min=isHour?1:0, range=isHour?12:60;
          const next=(Number(text||min)-min+(e.key==="ArrowUp"?1:-1)+range)%range+min;
          change({...value,[part]:String(next).padStart(2,"0")});
          e.currentTarget.select();
        }
      }}/>;
  }
  return <div className="arrival" role="group" aria-label="도착 시각">
    <div className="between">
      <b>도착 시각</b>
      <div className="timeSwitch" role="group" aria-label="도착일">
        {["오늘","내일"].map((label,n)=><button key={label} aria-pressed={dayOffset===n}
          onClick={()=>chooseDay(n)}>{label}</button>)}
      </div>
    </div>
    <div className="timeEntry">
      <div className="timeSwitch" role="group" aria-label="오전 또는 오후">
        {(["AM","PM"] as const).map(p=><button key={p} aria-pressed={period===p}
          title={p==="AM"?"오전":"오후"} onClick={()=>change({...value,period:p})}>{p}</button>)}
      </div>
      <div className="timeDigits">{field("hour")}<span aria-hidden="true">:</span>{field("minute")}</div>
    </div>
    {(badHour||badMinute)&&<p role="alert">{badHour?"시는 1~12로 입력해 주세요.":"분은 00~59로 입력해 주세요."}</p>}
  </div>;
}
