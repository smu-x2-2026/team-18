import {test} from "node:test";
import assert from "node:assert/strict";
import {addKind, cleanKind, defaultStay, defaults, empty, kindLabel, kindOptions, kinds, matchingKind, personalTime, stop} from "../lib/v2.ts";

test("기존 설정과 기타를 유지하고 새 유형을 브라우저 저장 형식에서 다시 불러온다",()=>{
  assert.deepEqual(kindOptions(defaults).map(k=>k.id),kinds);
  const home=addKind(defaults,"집");
  const school=addKind(home.settings,"학교");
  const state=JSON.parse(JSON.stringify({...empty(),settings:school.settings}));
  const settings=state.settings;
  assert.equal(matchingKind(settings,"  학교 "),school.id);
  assert.equal(matchingKind(settings,"집"),home.id);
  assert.equal(matchingKind(settings,"예시 커피"),"카페");
  assert.equal(matchingKind(settings,"예시 장소"),"기타");
  assert.equal(kindOptions(settings).at(-1).label,"기타");
  assert.equal(defaultStay(settings,school.id),defaults.stays.기타);
  assert.equal(cleanKind("  예시   학교  "),"예시 학교");
  assert.equal(kindOptions(defaults).length,kinds.length);
});

test("이름을 바꾸거나 숨겨도 기존 일정, 유형별 체류 시간과 기록을 보존한다",()=>{
  const {settings,id}=addKind(defaults,"학교");
  const saved={...settings,stays:{...settings.stays,[id]:45}};
  const place=stop({name:"예시 장소",kind:id},saved);
  const renamed={...saved,placeKinds:saved.placeKinds.map(k=>k.id===id?{...k,label:"교실"}:k)};
  assert.equal(kindLabel(renamed,place.kind),"교실");
  assert.equal(matchingKind(renamed,"교실"),id);
  assert.equal(defaultStay(renamed,id),45);
  const hidden={...renamed,placeKinds:renamed.placeKinds.map(k=>k.id===id?{...k,hidden:true}:k)};
  assert.equal(matchingKind(hidden,"교실",id),"기타");
  assert.equal(place.stay,45);
  const visits=Array.from({length:5},()=>({...place,arrived:1,departed:46}));
  assert.equal(personalTime([{stops:visits}],id),45);
  assert.equal(personalTime([{stops:visits}],"기타"),undefined);
});
