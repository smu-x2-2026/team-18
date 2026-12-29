import {test} from "node:test";
import assert from "node:assert/strict";
import {arrivalClock,arrivalFields} from "../lib/arrival-time.ts";
import {clock} from "../lib/v2.ts";

test("기존 도착 시각을 AM/PM으로 열었다가 저장해도 모든 분을 보존한다",()=>{
  for(let i=0;i<1440;i++){
    assert.equal(arrivalClock(arrivalFields(clock(i),"13:00")),clock(i));
  }
  assert.deepEqual(arrivalFields("00:05","13:00"),{period:"AM",hour:"12",minute:"05"});
  assert.deepEqual(arrivalFields("12:05","08:00"),{period:"PM",hour:"12",minute:"05"});
});

test("정각은 시만 입력하고, 시각 미정이나 범위를 벗어난 값은 저장하지 않는다",()=>{
  const fields=arrivalFields(undefined,"14:00");
  assert.equal(arrivalClock(fields),"");
  assert.equal(arrivalClock({...fields,hour:"3"}),"15:00");
  assert.equal(arrivalClock({...fields,hour:"12",period:"AM",minute:"5"}),"00:05");
  for(const [hour,minute] of [["0","00"],["13","10"],["11","60"],["11",""],["ab","10"]]){
    assert.equal(arrivalClock({...fields,hour,minute}),"");
  }
});
