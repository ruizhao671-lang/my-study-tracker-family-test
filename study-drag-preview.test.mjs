import assert from "node:assert/strict";
import {scheduleDropTime} from "./public/study-drag-preview.js";
let p=scheduleDropTime({startHour:8,pointerOffset:3*56,grabOffset:2*56,hours:4});
assert.deepEqual([p.startTime,p.endTime,p.top,p.height],["09:00","13:00",56,224],"The grabbed position stays under the pointer");
p=scheduleDropTime({startHour:8,pointerOffset:126,hours:2});
assert.deepEqual([p.startTime,p.endTime,p.height],["10:15","12:15",112]);
p=scheduleDropTime({startHour:8,pointerOffset:131,hours:2});assert.equal(p.startTime,"10:15","Preview snaps to the same quarter hour as save");
p=scheduleDropTime({startHour:8,pointerOffset:0,grabOffset:112,hours:4});assert.equal(p.startTime,"08:00","No invisible placement above the grid");
p=scheduleDropTime({startHour:8,pointerOffset:15*56,hours:1});assert.equal(p.endTime,"");assert.equal(p.endLabel,"24:00");assert.equal(p.crossesMidnight,false);
p=scheduleDropTime({startHour:8,pointerOffset:15.5*56,hours:4});assert.equal(p.startTime,"23:30");assert.equal(p.crossesMidnight,true);assert.equal(p.endLabel,"03:30");assert.equal(p.height,28,"Cross-midnight preview clips at the date boundary without shortening stored duration");
p=scheduleDropTime({startHour:0,pointerOffset:0,hours:.25});assert.equal(p.height,14,"Short preview is not inflated to a one-hour block");
console.log("PASS exact drop geometry: grab offset, quarter-hour snap, duration, visible start clamp, midnight boundaries and short sessions");

for(const scale of [.5,.75,1.25,1.5,2]){
 const scaled=scheduleDropTime({startHour:8,pointerOffset:3*56*scale,grabOffset:2*56*scale,hours:4,scale});
 assert.deepEqual([scaled.startTime,scaled.endTime,scaled.top,scaled.height],["09:00","13:00",56,224],"Zoom changes painted pixels, not the planned clock time");
}
