import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1550,height:1100},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(12000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
const fixture={ownerName:"Drop preview QA",semesters:[{id:"s",name:"Fifth semester",courses:[{id:"l",name:"Ingenieurpraxis",categories:[{id:"work",name:"工作时长",tasks:[
{id:"moving",title:"工作日 72",detail:"27.10.2026",note:"Keep personal notes",attachments:[],done:false,estimatedHours:4},
{id:"pending",title:"工作日 73",detail:"My own description",note:"Keep this too",attachments:[],done:false,estimatedHours:4},
{id:"fixed",title:"Fixed lab",detail:"Original detail",note:"Fixed notes",attachments:[],done:false,schedulingMode:"fixed"}
]}]}]}],degreePlan:{name:"Test",requiredCredits:180,blocks:[],modules:[{id:"m",name:"IP",kind:"elective",courses:[{id:"ip",name:"Ingenieurpraxis",courseId:"l",credits:6,tasks:[],exams:[],planEvents:[
{id:"moving-slot",taskId:"moving",title:"工作时长 · 工作日 72",type:"study",date:"2026-12-01",startTime:"09:00",endTime:"13:00",hours:4},
{id:"fixed-slot",taskId:"fixed",title:"Fixed lab",type:"class",date:"2026-12-02",startTime:"09:00",endTime:"12:00",hours:3}
]}]}]},timer:{sessions:[{id:"actual",taskId:"moving",courseId:"l",taskName:"Keep actual",startAt:Date.parse("2026-11-27T08:00:00Z"),endAt:Date.parse("2026-11-27T09:00:00Z"),durationMs:3600000}],calendarItems:[],scheduleStartMinute:0,scheduleEndMinute:0}};
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const events=s=>s.degreePlan.modules[0].courses[0].planEvents;
const raw=s=>s.semesters[0].courses[0].categories[0].tasks;
const content=s=>raw(s).map(({id,title,detail,note,done,attachments,estimatedHours})=>({id,title,detail,note,done,attachments,estimatedHours:estimatedHours??null}));
const grid=d=>page.locator('.schedule-day-grid[data-drop-date="'+d+'"]');
const card=(id,d)=>page.locator('[data-entry="plan-event:'+id+':'+d+'"]').filter({has:page.locator(".schedule-event-open")}).first();
const preview=()=>page.locator("[data-drop-preview]");
let transfer,source;
async function start(locator,grab=5){
 source=locator;transfer=await page.evaluateHandle(()=>new DataTransfer());const box=await locator.boundingBox();
 await locator.dispatchEvent("dragstart",{dataTransfer:transfer,clientX:box.x+10,clientY:box.y+grab});
}
async function over(date,offset){
 const target=grid(date),box=await target.boundingBox(),point={dataTransfer:transfer,clientX:box.x+25,clientY:box.y+offset};
 await target.dispatchEvent("dragover",point);return {target,point};
}
async function stop(){await source.dispatchEvent("dragend",{dataTransfer:transfer});await transfer.dispose();}
async function commit(target,point){await target.dispatchEvent("drop",point);await transfer.dispose();}
try{
 await page.clock.setFixedTime(new Date("2026-11-30T09:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);await page.evaluate(()=>studyDegree.openSchedule("ip","2026-11-30"));
 const baseline=await get(),before=JSON.stringify(baseline);
 await start(card("moving-slot","2026-12-01"),112);
 let drop=await over("2026-12-04",168);
 assert.equal(await preview().getAttribute("data-start-time"),"09:00");assert.equal(await preview().getAttribute("data-end-time"),"13:00");assert.ok((await preview().innerText()).includes("2026-12-04"));
 assert.equal(await preview().evaluate(e=>e.style.top),"56px");assert.equal(await preview().evaluate(e=>e.style.height),"224px");
 assert.equal(await grid("2026-12-04").evaluate(e=>e.classList.contains("schedule-drop-over")),false,"Only the precise interval is highlighted");
 assert.equal(await page.locator(".schedule-native-drag-image").count(),1);assert.equal(JSON.stringify(await get()),before,"Hover does not write data");
 await mkdir("test-results",{recursive:true});await page.locator(".schedule-scroll").screenshot({path:"test-results/exact-time-drop-preview.png"});
 await commit(drop.target,drop.point);let s=await get(),moved=events(s).find(e=>e.id==="moving-slot");
 assert.deepEqual([moved.date,moved.startTime,moved.endTime,moved.hours],["2026-12-04","09:00","13:00",4],"Saved slot equals the preview");
 assert.equal(await preview().count(),0);assert.equal(await page.locator(".schedule-native-drag-image").count(),0);assert.deepEqual(content(s),content(baseline));assert.deepEqual(s.timer.sessions,baseline.timer.sessions);
 const beforeCategory=JSON.stringify(s);await start(page.locator("[data-weekly-drag]").first(),0);drop=await over("2026-12-05",14*56);assert.ok((await preview().innerText()).includes("午夜前结束"));await commit(drop.target,drop.point);assert.equal(JSON.stringify(await get()),beforeCategory,"A category preview cannot silently truncate its duration");
 await start(page.locator('[data-task-source="pending"]'),40);drop=await over("2026-12-03",126);assert.equal(await preview().getAttribute("data-start-time"),"10:15");assert.equal(await preview().getAttribute("data-end-time"),"12:15");assert.equal(await preview().evaluate(e=>e.style.height),"112px");
 await commit(drop.target,drop.point);s=await get();const added=events(s).find(e=>e.taskId==="pending");assert.deepEqual([added.startTime,added.endTime,added.hours],["10:15","12:15",2]);assert.equal(raw(s).find(t=>t.id==="pending").estimatedHours,4);assert.equal(raw(s).find(t=>t.id==="pending").done,false);
 const stateBeforeCancel=JSON.stringify(s),height=await grid("2026-12-05").evaluate(e=>e.style.height);
 await start(card("moving-slot","2026-12-04"),0);await over("2026-12-05",11.5*56);assert.equal(await preview().getAttribute("data-start-time"),"19:30");assert.equal(await preview().getAttribute("data-end-time"),"23:30");assert.ok(await page.locator("[data-drag-hour]").count()>0);
 await stop();assert.equal(await preview().count(),0);assert.equal(await grid("2026-12-05").evaluate(e=>e.style.height),height);assert.equal(JSON.stringify(await get()),stateBeforeCancel);
 await start(card("moving-slot","2026-12-04"),0);await over("2026-12-05",11.5*56);drop=await over("2026-12-05",15.5*56);assert.equal(await preview().evaluate(e=>e.classList.contains("is-invalid")),true);assert.ok((await preview().innerText()).includes("跨过午夜"));
 await commit(drop.target,drop.point);assert.equal(JSON.stringify(await get()),stateBeforeCancel,"An invalid drop cannot silently shorten a session");await page.locator("#degreeDialog .degree-dialog-close").click();
 await start(card("fixed-slot","2026-12-02"),0);drop=await over("2026-12-05",56);assert.ok((await preview().innerText()).includes("固定课程"));await commit(drop.target,drop.point);assert.equal(events(await get()).find(e=>e.id==="fixed-slot").date,"2026-12-02");
 await page.locator('[data-schedule="month"]').click();await page.locator("[data-schedule-date]").fill("2026-12-04");
 const monthCard=page.locator('.schedule-month-entry-wrap[data-entry="plan-event:moving-slot:2026-12-04"]');await start(monthCard,4);
 const monthTarget=page.locator('[data-month-date="2026-12-06"]'),box=await monthTarget.boundingBox(),point={dataTransfer:transfer,clientX:box.x+20,clientY:box.y+25};
 await monthTarget.dispatchEvent("dragover",point);assert.equal(await preview().getAttribute("data-start-time"),"09:00");assert.equal(await preview().getAttribute("data-end-time"),"13:00");await commit(monthTarget,point);
 s=await get();moved=events(s).find(e=>e.id==="moving-slot");assert.deepEqual([moved.date,moved.startTime,moved.endTime,moved.hours],["2026-12-06","09:00","13:00",4]);assert.deepEqual(content(s),content(baseline));assert.deepEqual(s.timer.sessions,baseline.timer.sessions);
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);assert.equal(events(await get()).find(e=>e.id==="moving-slot").date,"2026-12-06");
 await page.evaluate(()=>studyDegree.openSchedule("ip","2026-11-30"));await page.setViewportSize({width:400,height:850});await start(card("moving-slot","2026-12-06"),5);await over("2026-11-30",112);assert.equal(await preview().count(),1);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await stop();
 assert.deepEqual(errors,[]);console.log("PASS exact drag preview UI: interval-sized ghost, date/time/duration, grab offset, snap, identical save, task creation, hover/cancel isolation, midnight editor, fixed protection, month time retention, notes/records and reload");
}catch(error){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/exact-drop-failure.png",fullPage:true});throw error;}finally{await browser.close();}
