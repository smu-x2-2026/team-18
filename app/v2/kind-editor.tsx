import { useEffect, useRef, useState } from "react";
import { EyeOff, Pencil, Plus } from "lucide-react";
import { addKind, cleanKind, kindOptions, type KindOption, type PlaceKind, type Settings } from "../../lib/v2";
import { Action, Sheet } from "./shared";

type Props={
  mode:"add"|"manage";
  settings:Settings;
  save:(settings:Settings)=>void;
  select:(id:PlaceKind)=>void;
  close:()=>void;
};

export default function KindEditor({mode,settings,save,select,close}:Props){
  const [editing,edit]=useState<KindOption|"new"|undefined>(mode==="add"?"new":undefined);
  const [text,write]=useState("");
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{input.current?.focus()},[editing]);
  const options=kindOptions(settings);
  const hidden=options.filter(k=>k.hidden);
  function update(option:KindOption){
    save({...settings,placeKinds:options.map(k=>k.id===option.id?option:k)});
  }
  function back(){
    if(mode==="add")close();
    else edit(undefined);
  }
  if(editing){
    const adding=editing==="new";
    const label=cleanKind(text);
    const duplicate=options.find(k=>(adding||editing.id!==k.id)&&k.label.toLowerCase()===label.toLowerCase());
    const valid=label.length>0&&!duplicate&&(adding||editing.label!==label);
    function submit(){
      if(!valid)return;
      if(editing==="new"){
        const next=addKind(settings,label);
        save(next.settings);
        select(next.id);
        close();
      }else if(editing){
        update({...editing,label});
        back();
      }
    }
    return <Sheet title={adding?"장소 유형 추가":"유형 이름 변경"} close={back}>
      <label className="field">유형 이름
        <input ref={input} value={text} maxLength={16} placeholder="예) 집, 학교" autoComplete="off"
          onFocus={e=>e.target.select()} onChange={e=>write(e.target.value)}
          onKeyDown={e=>{
            if(e.key!=="Enter"||e.nativeEvent.isComposing)return;
            e.preventDefault();
            submit();
          }}/>
      </label>
      {duplicate?<p role="alert">{duplicate.hidden?"숨긴 유형이에요. 편집에서 다시 표시할 수 있어요.":"이미 있는 유형이에요."}</p>:
        <p className="muted">{adding?"추가하면 다음에도 목록에서 고를 수 있어요.":"기존 일정의 체류 시간은 그대로 유지돼요."}</p>}
      <Action run={submit} disabled={!valid}>{adding?"추가하고 선택":"이름 저장"}</Action>
    </Sheet>;
  }
  return <Sheet title="장소 유형 편집" close={close} footer={<Action run={close}>완료</Action>}>
    <button className="row addKind" onClick={()=>{write("");edit("new")}}>
      <span className="inline"><Plus size={17}/>유형 추가</span>
    </button>
    {options.filter(k=>!k.hidden&&k.id!=="기타").map(k=><div className="row kindRow" key={k.id}>
      <button className="between" aria-label={k.label+" 이름 변경"} onClick={()=>{write(k.label);edit(k)}}>
        {k.label}<Pencil size={16}/>
      </button>
      <button className="bare" aria-label={k.label+" 숨기기"} title="목록에서 숨기기"
        onClick={()=>update({...k,hidden:true})}><EyeOff size={18}/></button>
    </div>)}
    <p className="muted">‘기타’는 항상 선택할 수 있어요.</p>
    {hidden.length>0&&<>
      <h3>숨긴 유형</h3>
      {hidden.map(k=><button className="row" key={k.id} onClick={()=>update({...k,hidden:false})}>
        {k.label}<span className="soft">다시 표시</span>
      </button>)}
    </>}
  </Sheet>;
}
