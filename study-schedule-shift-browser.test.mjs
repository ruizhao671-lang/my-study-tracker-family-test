import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1550,height:1100},timezoneId:"Europe/Berlin"});page.setDefaultTimeout(12000);
const errors=[];page.on("pageerror",e=>errors.push(e.message));
function fixture(rules=true){
 const tasks=[{id:"a",title:"Zulu changed chapter",detail:"User 05.11.26",note:"Keep A note",attachments:[{name:"keep.pdf",data:"keep"}],done:false},{id:"b",title:"Alpha",estimatedHours:4,note:"Keep B note",done:false},{id:"c",title:"Chapter 99",done:false},{id:"d",title:"Chapter 1",done:false},{id:"pending",title:"Unscheduled work",done:false},{id:"done",title:"Done work",done:true},{id:"fixed",title:"Fixed work",done:false,schedulingMode:"fixed"},{id:"executed",title:"Executed work",done:false}];
 const planEvents=["a","b","c","d"].map((taskId,i)=>({id:taskId,title:"Session "+taskId,type:"study",taskId,date:"2026-12-0"+(i+1),startTime:"09:00",endTime:"11:00",hours:2,detail:"Event note "+taskId}));
 planEvents.push({id:"done",title:"Done",taskId:"done",type:"study",date:"2026-12-08",startTime:"15:00",endTime:"17:00",hours:2},{id:"fixed",title:"Fixed",taskId:"fixed",type:"class",schedulingMode:"fixed",date:"2026-12-09",startTime:"15:00",endTime:"17:00",hours:2},{id:"executed",title:"Executed",taskId:"executed",type:"study",executed:true,date:"2026-12-10",startTime:"15:00",endTime:"17:00",hours:2});
 return {ownerName:"Range QA",semesters:[{id:"s",name:"Fifth semester",courses:[{id:"raw",name:"Signaltheorie",note:"Course note",categories:[{id:"cat",name:"Übung",note:"Category note",tasks}]}]}],degreePlan:{name:"Degree",blocks:[],modules:[{id:"m",name:"Module",courses:[{id:"A",courseId:"raw",name:"Signaltheorie",tasks:[],exams:[],planEvents,weeklyRules:rules?[1,2,3,4,5].map(weekday=>({id:"rule-"+weekday,categoryId:"cat",categoryName:"Übung",weekday,startTime:"09:00",endTime:"11:00",fromWeek:"2026-11-30",untilWeek:"2026-12-21",skipWeeks:[],enabled:false})):[]}]}]},timer:{selectedDate:"2026-12-01",calendarMonth:"2026-12",scheduleStartMinute:0,scheduleEndMinute:0,sessions:[{id:"actual",semesterId:"s",courseId:"raw",categoryId:"cat",taskId:"a",startAt:Date.parse("2026-11-30T08:00:00+01:00"),endAt:Date.parse("2026-11-30T09:00:00+01:00"),durationMs:3600000,note:"Actual record note"}],calendarItems:[]}};
}
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const course=s=>s.degreePlan.modules[0].courses[0];
const raw=s=>s.semesters[0].courses[0];
const core=s=>JSON.stringify({semesters:s.semesters,plan:s.degreePlan,records:s.timer.sessions});
const dialog=()=>page.locator("#degreeDialog");
const section=()=>dialog().locator("[data-schedule-shift]");
const preview=()=>section().locator("[data-shift-preview]");
const save=()=>dialog().locator('[type="submit"]');
async function openA(date="2026-12-01"){
 await page.evaluate(date=>studyDegree.openSchedule("A",date),date);
 await page.locator('.schedule-event[data-entry="plan-event:a:'+date+'"] .schedule-event-open').click();
}
async function settings({date="2026-11-30",start="12:00",end="c"}={}){
 await section().locator("summary").click();await section().locator("[data-shift-end]").selectOption(end);await dialog().locator('[name="date"]').fill(date);await dialog().locator('[name="startTime"]').fill(start);await dialog().locator('[name="startTime"]').blur();await preview().click();
}
try{
 await page.clock.setFixedTime(new Date("2026-11-30T10:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture());
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree?.applyScheduleShift);
 await openA();assert.equal(await section().getAttribute("open"),null,"The extra controls are folded by default");
 const topSummary=await section().locator("summary").boundingBox(),heading=await dialog().locator(".degree-dialog-header").boundingBox();assert.ok(topSummary.y>=heading.y&&topSummary.y-heading.y<230,"The batch entry is visible at the top of the popup");
 await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/batch-entry-top.png",clip:{x:heading.x,y:heading.y,width:heading.width,height:topSummary.y+topSummary.height-heading.y+10}});
 const baseline=await get(),before=core(baseline);
 await settings();assert.equal(await section().locator("[data-shift-row]").count(),3);assert.ok((await section().locator("[data-shift-row]").first().innerText()).includes("#1 · Zulu"));assert.ok((await section().locator("[data-shift-row]").nth(1).innerText()).includes("#2 · Alpha"));
 assert.equal(await dialog().locator('[name="hours"]').inputValue(),"2");assert.equal(await dialog().locator('[name="endTime"]').inputValue(),"14:00");assert.equal(await save().isDisabled(),false);assert.equal(core(await get()),before,"Preview does not write data");
 assert.equal(await section().locator('.shift-start-fields [name="date"]').isVisible(),true);assert.equal(await section().locator('.shift-start-fields [name="startTime"]').isVisible(),true);assert.equal(await dialog().locator('[name="title"]').isVisible(),false,"Batch mode hides unrelated normal controls without removing their drafts");
 await dialog().screenshot({path:"test-results/batch-adjustment-expanded.png"});
 await dialog().locator("[data-dialog-close]").click();assert.equal(core(await get()),before,"Cancel discards the adjustment");
 await openA();await settings();await section().locator("summary").click();await page.waitForFunction(()=>!document.querySelector('#degreeDialog [name="endTime"]').disabled);assert.equal(await dialog().locator('[name="endTime"]').inputValue(),"14:00");await save().click();assert.equal(course(await get()).planEvents[0].date,"2026-11-30");assert.equal(course(await get()).planEvents[1].date,"2026-12-02");await page.locator("#undoBtn").click();
 await openA();await dialog().locator("details.plan-row-details > summary").click();await dialog().locator('[name="detail"]').fill("Explicit new event description");await settings();await save().click();
 let state=await get();assert.equal(await dialog().getAttribute("open"),null);
 assert.deepEqual(course(state).planEvents.slice(0,4).map(e=>[e.date,e.startTime,e.endTime]),[["2026-11-30","12:00","14:00"],["2026-12-01","09:00","11:00"],["2026-12-02","09:00","11:00"],["2026-12-04","09:00","11:00"]]);
 assert.equal(course(state).planEvents[0].detail,"Explicit new event description");assert.deepEqual(raw(state),raw(baseline));assert.deepEqual(state.timer.sessions,baseline.timer.sessions);assert.deepEqual(course(state).weeklyRules,course(baseline).weeklyRules);
 await page.locator("#undoBtn").click();state=await get();assert.deepEqual(course(state).planEvents,course(baseline).planEvents);assert.deepEqual(raw(state),raw(baseline));assert.deepEqual(state.timer.sessions,baseline.timer.sessions);
 await page.locator("#redoBtn").click();assert.equal(course(await get()).planEvents[0].date,"2026-11-30");await page.locator("#undoBtn").click();
 // Partial postponement exposes the untouched next task's collision; extending the chosen range fixes it.
 await openA();await settings({date:"2026-12-02",start:"09:00",end:"c"});assert.ok((await section().innerText()).includes("重叠"));assert.equal(await save().isDisabled(),true);assert.equal(course(await get()).planEvents.find(e=>e.id==="d").date,"2026-12-04");
 await section().locator("[data-shift-allow]").check();assert.equal(await save().isDisabled(),false);await section().locator("[data-shift-end]").selectOption("executed");assert.equal(await save().isDisabled(),true);await preview().click();
 assert.equal(await section().locator("[data-shift-row]").count(),4);assert.ok((await section().locator(".shift-preview-summary").innerText()).includes("3 段保留"));assert.equal(await section().locator("[data-shift-allow]").count(),0);await save().click();
 state=await get();assert.deepEqual(course(state).planEvents.slice(0,4).map(e=>e.date),["2026-12-02","2026-12-03","2026-12-04","2026-12-07"]);
 for(const id of ["done","fixed","executed"])assert.deepEqual(course(state).planEvents.find(e=>e.id===id),course(baseline).planEvents.find(e=>e.id===id));
 assert.deepEqual(raw(state),raw(baseline));assert.deepEqual(state.timer.sessions,baseline.timer.sessions);assert.equal(await page.locator('[data-task-source="pending"]').count(),1);
 // Closing range controls restores the normal editor. Completion drafts are never silently dropped by a batch.
 await openA("2026-12-02");assert.equal(await section().getAttribute("open"),null);await dialog().locator('[name="done"]').check();await section().locator("summary").click();await preview().click();assert.ok((await section().innerText()).includes("保存关联或完成状态"));assert.equal(await save().isDisabled(),true);await section().locator("summary").click();await page.waitForFunction(()=>!document.querySelector('#degreeDialog [name="done"]').disabled);assert.equal(await dialog().locator('[name="done"]').isChecked(),true);assert.equal(await dialog().locator('[name="done"]').isDisabled(),false);await dialog().locator("[data-dialog-close]").click();
 // Unpatterned schedules stop at the last known position; only the missing tail requires another date.
 await page.evaluate(s=>studyTrackerBridge.replaceState(s),fixture(false));await openA();const noRulesBefore=await get();await settings({date:"2026-12-02",start:"09:00",end:"d"});
 assert.equal(await section().locator("[data-shift-position=date]").count(),1);assert.equal(await save().isDisabled(),true);
 await page.setViewportSize({width:390,height:844});
 await section().locator("[data-shift-position=date]").fill("2026-12-07");await section().locator("[data-shift-position=startTime]").fill("09:00");await section().locator("[data-shift-position=startTime]").blur();await preview().click();assert.equal(await save().isDisabled(),false);
 const bounds=await save().boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=844,"The single Save button stays visible");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await mkdir("test-results",{recursive:true});await dialog().screenshot({path:"test-results/range-adjustment-mobile.png"});await save().click();state=await get();assert.equal(course(state).planEvents[3].date,"2026-12-07");assert.deepEqual(raw(state),raw(noRulesBefore));assert.deepEqual(state.timer.sessions,noRulesBefore.timer.sessions);
 // Protected sessions keep the same top-level entry and explain why batch adjustment is unavailable.
 const protectedBefore=core(await get());
 for(const [id,date,reason] of [["done","2026-12-08","已完成"],["fixed","2026-12-09","固定时段"],["executed","2026-12-10","已经执行"]]){
  await page.evaluate(date=>studyDegree.openSchedule("A",date),date);
  await page.locator('.schedule-event[data-entry="plan-event:'+id+':'+date+'"] .schedule-event-open').click();
  const unavailable=dialog().locator("[data-shift-unavailable]");assert.equal(await unavailable.isVisible(),true);assert.equal(await section().count(),0);
  await unavailable.locator("summary").click();assert.ok((await unavailable.locator("[data-shift-unavailable-reason]").innerText()).includes(reason));assert.equal(await save().isDisabled(),false);
  await dialog().locator("[data-dialog-close]").click();
 }
 assert.equal(core(await get()),protectedBefore,"Inspecting unavailable batch actions never writes data");
 await page.evaluate(()=>studyI18n.setLanguage("en"));await openA("2026-12-02");assert.ok((await section().locator("summary").innerText()).includes("same-category"));await dialog().locator("[data-dialog-close]").click();
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree?.applyScheduleShift);state=await get();assert.equal(course(state).planEvents[3].date,"2026-12-07");assert.deepEqual(raw(state),raw(noRulesBefore));assert.deepEqual(state.timer.sessions,noRulesBefore.timer.sessions);
 assert.deepEqual(errors,[]);console.log("PASS range-adjustment UI: folded single entry, source ordinal order, preview/cancel isolation, local advance/postpone, conflicts, protected slots, manual missing tail, one-step undo/redo, draft protection, notes/records/estimates, mobile/English/reload");
}catch(e){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/range-adjustment-failure.png",fullPage:true});console.error(errors);throw e;}finally{await browser.close();}
