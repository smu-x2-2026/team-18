import {test} from "node:test";
import assert from "node:assert/strict";
import trip from "../data/demo.json" with {type:"json"};
import {preview,time} from "../lib/schedule.ts";
for (const [extra,stay,arrival,status] of [
  [5,30,920,"계획 유지"], [6,29,920,"조정 필요"], [10,25,920,"조정 필요"],
  [20,15,920,"조정 필요"], [21,15,921,"탑승 주의"], [25,15,925,"탑승 주의"]
]) test("추가 "+extra+"분",()=>{
  const p=preview(trip,extra);
  assert.deepEqual([p.spare,p.limit,p.stay,p.arrival,p.status],[5,20,stay,arrival,status]);
});
test("자정 이후 도착",()=>assert.equal(time(1450),"+1일 00:10"));
