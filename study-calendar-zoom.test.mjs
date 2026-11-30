import assert from "node:assert/strict";
import {normalizeCalendarZoom,resizedCalendarZoom,calendarElementScale} from "./public/study-calendar-zoom.js";
assert.deepEqual([normalizeCalendarZoom(.1),normalizeCalendarZoom(3),normalizeCalendarZoom(NaN)],[.5,2,1]);
assert.equal(resizedCalendarZoom({width:1000,height:800,zoom:1},{width:1000,height:1000}),1.25);
assert.equal(resizedCalendarZoom({width:1000,height:800,zoom:1.5},{width:500,height:800}),.75);
assert.equal(calendarElementScale({closest:()=>({dataset:{calendarZoom:"1.5"}})}),1.5);
assert.equal(calendarElementScale({closest:()=>null}),1);
console.log("PASS calendar zoom: bounded scale, corner width/height scaling and scaled versus unscaled sources");
