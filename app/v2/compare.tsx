import { useState } from "react";
import { BusFront, CarFront, Check } from "lucide-react";
import { duration, fare, forecast, formatDuration, route, stamp, withRoute, type Trip } from "../../lib/v2";
import { Action, Sheet } from "./shared";

type Props={trip:Trip;first:number;index:number;now:number;buffer:number;close:()=>void;apply:(next:Trip)=>void};
export default function Compare({trip,first,index,now,buffer,close,apply}:Props) {
  const [i,set]=useState(index);
  const [working,edit]=useState(trip);
  const leg=route(working,i);
  const transit={...leg,taxi:false};
  const cab={...leg,taxi:true};
  return <Sheet title="이동 방법 비교" close={close}>
    <p className="muted">시간과 비용은 예시예요. 실제 교통과 택시 배차 대기는 포함하지 않아요.</p>
    <select aria-label="이동 구간" value={i} onChange={e=>set(Number(e.target.value))}>
      {working.stops.map((s,j)=>j>=first&&<option key={s.id} value={j}>{working.stops[j-1].name} → {s.name}</option>)}
    </select>
    {[transit,cab].map(chosen=>{
      const {taxi}=chosen;
      const next=withRoute(working,i,chosen);
      const f=forecast(next,now,buffer);
      const Icon=taxi?CarFront:BusFront;
      return <button key={String(taxi)} className="candidate" aria-pressed={taxi===leg.taxi} onClick={()=>edit(next)}>
        <span className="between"><b className="inline"><Icon size={18}/>{taxi?"택시":"대중교통"} {formatDuration(duration(chosen))}</b>
          {taxi===leg.taxi&&<Check size={20}/>}</span>
        <span>{stamp(f.arrival[i],trip.day)} 도착 예상 · {fare(chosen).toLocaleString("ko-KR")}원</span>
        {f.phase!=="free"&&<span>{f.phase==="late"?"약속에 "+formatDuration(f.shortage)+" 지각 예상":f.phase==="adjust"?"안전시간 "+formatDuration(f.shortage)+" 부족":"계획 유지 가능"}</span>}
      </button>;
    })}
    <p className="notice">이 구간은 택시로 {formatDuration(duration(transit)-duration(cab))} 단축 · {(fare(cab)-fare(transit)).toLocaleString("ko-KR")}원 추가</p>
    <Action run={()=>apply(working)}>선택한 방법 적용</Action>
  </Sheet>;
}
