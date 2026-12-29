import { useState } from "react";
import { ChevronRight } from "lucide-react";
import Duration from "../duration";
import { defaults, defaultStay, kindLabel, kindOptions, type PlaceKind } from "../../lib/v2";
import { Action, Sheet, Toggle, type Workspace } from "./shared";

type Timer="buffer"|"prepare"|"soon";
const labels={buffer:"안전시간",prepare:"출발 준비",soon:"출발 임박"};
export default function Preferences({data,save,close,reset}:Workspace&{close:()=>void;reset:()=>void}){
  const [prefs,set]=useState(data.settings);
  const [edit,choose]=useState<Timer|PlaceKind>();
  const [minutes,change]=useState(0);
  const [invalid,setInvalid]=useState(false);
  const [confirm,ask]=useState<"전체 초기화"|"방문 기록 전체 삭제"|"기본 설정 복원">();
  if(confirm)return <Sheet title={confirm} close={()=>ask(undefined)}>
    <p>{confirm==="전체 초기화"?"진행 중인 일정, 모든 방문 기록, 즐겨찾기와 설정이 이 기기에서 지워져요. 되돌릴 수 없어요.":
      confirm==="방문 기록 전체 삭제"?"지난 방문과 이동 기록을 모두 지울까요? 지금 일정과 즐겨찾기, 설정은 남아요. 삭제한 기록은 복구할 수 없어요.":
      "기본 설정으로 되돌릴까요? 일정, 기록, 즐겨찾기와 장소 유형은 그대로 남아요."}</p>
    <div className="actions"><Action quiet run={()=>ask(undefined)}>취소</Action>
      <Action run={()=>{
        if(confirm==="전체 초기화")return reset();
        if(confirm==="방문 기록 전체 삭제")save({past:[],asked:{}});
        else {
          const settings={...defaults,placeKinds:prefs.placeKinds};
          set(settings);save({settings});
        }
        ask(undefined);
      }}>{confirm}</Action></div>
  </Sheet>;
  if(edit){
    const title=edit in labels?labels[edit as Timer]:kindLabel(prefs,edit as PlaceKind)+" 체류 시간";
    return <Sheet title={title} close={()=>choose(undefined)}>
      <Duration title="시간 조절" label={title+"(분)"} minutes={minutes} change={change} hours={edit in labels?2:9} invalid={invalid} setInvalid={setInvalid}/>
      {invalid&&<p role="alert">0~{edit in labels?179:599}분으로 입력해 주세요.</p>}
      <Action disabled={invalid} run={()=>{
        set(edit in labels?{...prefs,[edit]:minutes}:{...prefs,stays:{...prefs.stays,[edit]:minutes}});
        choose(undefined);
      }}>{minutes}분 선택</Action>
    </Sheet>;
  }
  function timer(k:Timer|PlaceKind){
    const n=k in labels?prefs[k as Timer]:defaultStay(prefs,k as PlaceKind);
    return <button key={k} className="row" onClick={()=>{change(n);setInvalid(false);choose(k)}}>
      {k in labels?labels[k as Timer]:kindLabel(prefs,k as PlaceKind)}<span className="inline">{n}분{k==="prepare"||k==="soon"?" 전":""}<ChevronRight size={16}/></span>
    </button>;
  }
  const saveSettings=()=>{
    save({settings:{...prefs,name:prefs.name.trim()||defaults.name}});
    close();
  };
  return <Sheet title="설정" close={close} footer={<Action run={saveSettings}>설정 저장</Action>}>
    <label className="field">나의 개인 비서<input value={prefs.name} maxLength={16} placeholder="슬슬" onChange={e=>set({...prefs,name:e.target.value})}/></label>
    <h3>시간 및 안내</h3>
    {timer("buffer")}
    <Toggle label="홈에서 출발 준비 안내" on={prefs.showPrepare} toggle={()=>set({...prefs,showPrepare:!prefs.showPrepare})}/>
    {prefs.showPrepare&&timer("prepare")}
    <Toggle label="홈에서 출발 임박 안내" on={prefs.showSoon} toggle={()=>set({...prefs,showSoon:!prefs.showSoon})}/>
    {prefs.showSoon&&timer("soon")}
    <p className="notice">지금은 화면 안에서만 안내해요. 잠금화면 알림과 GPS 자동 기록은 아직 지원하지 않아요.</p>
    <h3>기본 체류 시간</h3>
    {kindOptions(prefs).filter(k=>!k.hidden).map(k=>timer(k.id))}
    <Toggle label="방문 기록으로 기본 시간 제안" on={prefs.personalize} toggle={()=>set({...prefs,personalize:!prefs.personalize})}/>
    <h3>기록 관리</h3>
    <p className="muted">이 브라우저에만 저장해요. 사이트 데이터를 지우면 복구할 수 없어요.</p>
    {(["기본 설정 복원","방문 기록 전체 삭제","전체 초기화"] as const).map(a=>
      <button key={a} className={"row "+(a==="기본 설정 복원"?"":"danger")} onClick={()=>ask(a)}>{a}<ChevronRight size={16}/></button>)}
  </Sheet>;
}
