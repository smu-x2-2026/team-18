export type ArrivalTime = {period:"AM"|"PM"; hour:string; minute:string};

export function arrivalFields(value:string|undefined, reference:string):ArrivalTime {
  const hour=Number((value??reference).slice(0,2));
  return {
    period:hour<12?"AM":"PM",
    hour:value?String(hour%12||12).padStart(2,"0"):"",
    minute:value?.slice(3)??"00",
  };
}

export function arrivalClock({period,hour,minute}:ArrivalTime) {
  if(!/^(0?[1-9]|1[0-2])$/.test(hour)||!/^([0-5]?\d)$/.test(minute))return "";
  const h=Number(hour)%12+(period==="PM"?12:0);
  return String(h).padStart(2,"0")+":"+minute.padStart(2,"0");
}
