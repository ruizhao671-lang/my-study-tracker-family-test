import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1550,height:1100},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(12000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
const tasks=[{id:"task",title:"Chapter 3",detail:"27.10.2026",note:"Personal note",attachments:[],estimatedHours:1,done:false},
{id:"lecture",title:"Lecture 1",detail:"Preserve description",note:"Lecture note",attachments:[],done:false},
{id:"due",title:"Worksheet",deadline:"2026-11-30",done:true,detail:"Done without a timer",note:"Keep due note",attachments:[]},
{id:"old",title:"Historical task",done:true,detail:"Historical detail",note:"Old note",attachments:[]},
{id:"unknown",title:"Project planning",done:false,note:"Unknown estimate",attachments:[]}];
const goals={semesterId:"s",startDate:"2026-08-10",endDate:"2026-09-23",dailyGoalMinutes:120,targetHistory:[{fromDate:"2026-08-10",minutes:120}]};
const fixture={ownerName:"Plan review QA",semesters:[{id:"s",name:"我的第五学期",courses:[{id:"a",name:"Signaltheorie",categories:[{id:"cat",name:"Vorlesung",tasks}]}]},{id:"other",name:"Other stage",courses:[{id:"b",name:"Other course",categories:[{id:"other-cat",name:"Study",tasks:[{id:"other-task",title:"Other work",done:false}]}]}]}],
degreePlan:{name:"Test",requiredCredits:180,blocks:[],modules:[{id:"m",name:"Courses",courses:[
{id:"A",name:"Signaltheorie",courseId:"a",tasks:[],exams:[],planEvents:[
{id:"e1",title:"Chapter 3",type:"study",taskId:"task",date:"2026-11-30",startTime:"08:00",endTime:"10:00",hours:2},
{id:"e2",title:"Chapter 3 continued",type:"study",taskId:"task",date:"2026-12-02",startTime:"10:00",endTime:"12:00",hours:2},
{id:"e3",title:"Lecture 1",type:"class",taskId:"lecture",date:"2026-12-01",startTime:"13:00",endTime:"16:00",hours:3}]},
{id:"B",name:"Other course",courseId:"b",tasks:[],exams:[],planEvents:[{id:"other-slot",title:"Other work",type:"study",taskId:"other-task",date:"2026-12-01",startTime:"18:00",endTime:"20:00",hours:2}]}
]}]},timer:{selectedDate:"2026-11-30",calendarMonth:"2026-11",selectedFocusSemesterId:"s",focusPlans:{s:goals},scheduleStartMinute:0,scheduleEndMinute:0,calendarItems:[],sessions:[
{id:"record-a",semesterId:"s",courseId:"a",taskId:"task",taskName:"Chapter 3",startAt:Date.parse("2026-11-30T08:00:00+01:00"),endAt:Date.parse("2026-11-30T10:00:00+01:00"),durationMs:7200000},
{id:"record-b",semesterId:"other",courseId:"b",taskId:"other-task",taskName:"Other work",startAt:Date.parse("2026-11-30T09:00:00+01:00"),endAt:Date.parse("2026-11-30T10:00:00+01:00"),durationMs:3600000}
]}};
const box=()=>page.locator("#studyPlanReview");
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const raw=s=>s.semesters[0].courses[0].categories[0].tasks;
const events=s=>s.degreePlan.modules[0].courses[0].planEvents;
const action=(name)=>box().locator('[data-review-action="'+name+'"]');
const executed=()=>box().locator("[data-review-executed]").innerText();
const completed=()=>box().locator("[data-review-completed]").innerText();
try{
 await page.clock.install({time:new Date("2026-11-30T12:00:00+01:00")});
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree?.renderStudyReview);await page.locator("#timerPanelBtn").click();
 assert.equal(await page.locator(".review-header h3").innerText(),"计划完成情况");assert.equal(await executed(),"0 / 4");assert.ok((await box().locator("[data-review-actual]").innerText()).includes("3 小时"));
 await box().locator("[data-review-stage]").selectOption("s");assert.equal(await executed(),"0 / 3");assert.equal(await completed(),"1 / 3");assert.ok((await box().locator("[data-review-actual]").innerText()).includes("2 小时"));
 assert.equal(raw(await get()).find(t=>t.id==="task").done,false,"Two hours on a one-hour estimate is not content completion");
 assert.equal(await page.locator(".legacy-focus-goals").getAttribute("open"),null);await page.locator(".legacy-focus-goals>summary").click();
 assert.equal(await page.locator("#focusDailyGoalHours").inputValue(),"2");assert.equal(await page.locator("#focusStartDate").inputValue(),"2026-08-10");assert.equal(await page.locator("#focusEndDate").inputValue(),"2026-09-23");await page.locator(".legacy-focus-goals>summary").click();
 assert.equal(await box().locator(".review-list,.review-list-toolbar,.review-shortcuts").count(),0,"Review is a summary, not a duplicate task manager");
 const slot=()=>page.locator('.schedule-event[data-entry="plan-event:e1:2026-11-30"]');
 await slot().locator('[data-schedule-execute]').check();assert.equal(await executed(),"2 / 3");assert.equal(await completed(),"2 / 3");assert.equal(raw(await get()).find(t=>t.id==="task").done,true);
 await slot().locator('[data-schedule-execute]').uncheck();assert.equal(await executed(),"0 / 3");
 await slot().locator('.schedule-event-open').click();await page.locator('#degreeDialog [name="done"]').check();await page.locator('#degreeDialog [type=submit]').click();assert.equal(await completed(),"2 / 3");assert.equal(await executed(),"2 / 3");
 await page.evaluate(()=>studyTrackerBridge.openCourseProgress("a"));assert.equal(await page.locator('[data-task-id="task"] [data-action="toggle-task"]').isChecked(),true);await page.locator('[data-task-id="task"] [data-action="toggle-task"]').uncheck();await page.locator("#timerPanelBtn").click();assert.equal(await completed(),"1 / 3");
 await slot().locator('.schedule-event-open').click();await page.locator('#degreeDialog [data-schedule="task-timer"]').click();assert.equal((await get()).timer.active.taskId,"task");assert.equal(await page.locator("#timerTask").inputValue(),"task");assert.equal(await page.locator("#timerCompleteTask").isChecked(),false);
 await page.clock.fastForward(61000);assert.ok((await box().locator("[data-review-running]").innerText()).includes("正在计时"));assert.ok((await box().locator("[data-review-actual]").innerText()).includes("1 分钟"),"Actual time updates live alongside the upper timer");
 assert.equal(raw(await get()).find(t=>t.id==="task").done,false);assert.equal(events(await get()).find(e=>e.id==="e1").executed===true,false);
 await page.locator("#timerFinishBtn").click();let s=await get();assert.equal(s.timer.active,null);assert.equal(s.timer.sessions.length,3);assert.equal(s.timer.sessions.at(-1).taskId,"task");assert.equal(raw(s).find(t=>t.id==="task").done,false);assert.equal(await completed(),"1 / 3");
 await box().locator('[data-review-action="period"][data-period="stage"]').click();assert.equal(await completed(),"2 / 5");assert.ok((await page.locator('[data-task-source="unknown"]').innerText()).includes("未估算"),"Unknown task effort remains unknown in the single task shelf");
 await page.evaluate(()=>studyDegree.openSchedule("","2026-11-30",{view:"week",stageId:"s"}));assert.deepEqual(JSON.parse(await page.locator("[data-schedule-filter]").getAttribute("data-selection")),["A"],"Timetable jump retains the personal stage's course selection");
 await page.locator("#timerPanelBtn").click();await box().locator('[data-review-action="period"][data-period="day"]').click();assert.equal(await executed(),"0 / 1");
 await action("next").click();assert.equal((await get()).timer.selectedDate,"2026-12-01");assert.equal(await executed(),"0 / 1");await action("today").click();assert.equal((await get()).timer.selectedDate,"2026-11-30");
 await box().locator('[data-review-action="period"][data-period="week"]').click();await page.locator(".timer-focus-plan").scrollIntoViewIfNeeded();await mkdir("test-results",{recursive:true});await page.locator(".timer-focus-plan").screenshot({path:"test-results/plan-review-desktop.png"});
 s=await get();assert.deepEqual(s.timer.focusPlans.s,goals);for(const t of tasks){const current=raw(s).find(x=>x.id===t.id);assert.equal(current.detail||"",t.detail||"");assert.equal(current.note,t.note);assert.equal(current.done,t.done);}
 await page.locator(".language-switcher select").selectOption("en");assert.equal(await page.locator(".review-header h3").innerText(),"Plan review");assert.ok((await box().innerText()).includes("Completed plan sessions"));await page.setViewportSize({width:400,height:850});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator(".timer-focus-plan").screenshot({path:"test-results/plan-review-mobile.png"});
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree?.renderStudyReview);s=await get();assert.deepEqual(s.timer.focusPlans.s,goals);assert.equal(s.timer.sessions.length,3);assert.equal(raw(s).find(t=>t.id==="task").detail,"27.10.2026");
 await page.evaluate(()=>studyTrackerBridge.replaceState({ownerName:"Empty review QA",onboardingSeeded:true,starterContentVersion:2,templateCatalogVersion:3,courseTemplates:[],semesterTemplates:[],semesters:[],timer:{sessions:[],calendarItems:[]}}));await page.locator("#timerPanelBtn").click();assert.equal(await box().locator("[data-review-completed]").innerText(),"—");assert.equal(await box().locator("[data-review-executed]").innerText(),"—");assert.equal(await page.locator("#focusDailyGoalHours").isDisabled(),true);
 assert.deepEqual(errors,[]);console.log("PASS plan review UI: shared task/session completion and separate actual time, shared progress toggles, timer start/live/finish without auto-completion, stage/period filters, stage-aware calendar jump, retained old goals/notes/records, mobile/English/reload and empty state");
}catch(error){console.error(await page.evaluate(()=>[...document.querySelectorAll("body *")].map(e=>({tag:e.tagName,cls:e.className,text:(e.textContent||"").slice(0,45),parent:e.parentElement?.className,right:Math.round(e.getBoundingClientRect().right),width:Math.round(e.getBoundingClientRect().width)})).filter(e=>e.right>innerWidth+1).slice(0,12)));await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/plan-review-failure.png",fullPage:true});throw error;}finally{await browser.close();}
