import assert from "node:assert/strict";
import {layoutCalendarBlocks} from "./public/study-calendar-layout.js";
const input=[{id:"a",start:60,end:240},{id:"b",start:90,end:210},{id:"c",start:100,end:180},{id:"d",start:240,end:270}];
const before=JSON.stringify(input),out=layoutCalendarBlocks(input);
assert.deepEqual(out.map(x=>[x.lane,x.lanes]),[[0,3],[1,3],[2,3],[0,1]]);
assert.equal(JSON.stringify(input),before);
const short=layoutCalendarBlocks([{start:60,end:61,visualEnd:100},{start:80,end:90,visualEnd:110}]);assert.deepEqual(short.map(x=>x.lanes),[2,2]);
const touching=layoutCalendarBlocks([{start:60,end:100},{start:100,end:200}]);assert.deepEqual(touching.map(x=>x.lanes),[1,1]);
console.log("PASS shared interval layout: planned/actual overlap, transitive groups, touching boundaries, tiny-record hit areas and source immutability");
