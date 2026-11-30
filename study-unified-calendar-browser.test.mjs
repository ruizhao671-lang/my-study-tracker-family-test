import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1600,height:1120},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(12000);
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const tasks=[{id:"work",title:"Arbeitsblock 72",detail:"Own description 05.11.26",note:"Private note unchanged",estimatedHours:4,done:false,attachments:[]},{id:"small",title:"Short worksheet",estimatedHours:1,done:false},{id:"pending",title:"Future worksheet",estimatedHours:2,done:false}];
const events=[{id:"work-slot",type:"study",title:"Work slot",taskId:"work",date:"2026-11-30",startTime:"09:00",endTime:"13:00",hours:4},{id:"small-slot",type:"study",title:"Short study",taskId:"small",date:"2026-11-30",startTime:"14:00",endTime:"15:00",hours:1},...Array.from({length:5},(_,i)=>({id:"milestone-"+i,title:"Important date "+i,type:"milestone",date:"2026-11-30",detail:"Milestone detail "+i}))];
const fixture={ownerName:"Calendar QA",semesters:[{id:"s",name:"第五学期",courses:[{id:"raw",name:"Ingenieurpraxis · Teil 2",categories:[{id:"cat",name:"Arbeitszeit",tasks}]}]}],degreePlan:{name:"Test degree",requiredCredits:180,blocks:[],modules:[{id:"m",name:"Courses",courses:[{id:"A",name:"Ingenieurpraxis · Teil 2",courseId:"raw",tasks:[],exams:[{id:"exam",date:"2026-11-30",time:"18:00",location:"Garching"}],planEvents:events}]}]},timer:{selectedDate:"2026-11-30",calendarMonth:"2026-11",scheduleStartMinute:0,scheduleEndMinute:0,calendarItems:[{id:"appointment",type:"reminder",title:"Own appointment",date:"2026-11-30",startTime:"17:00",endTime:"17:30",details:"Keep appointment"}],sessions:[{id:"record",courseId:"raw",categoryId:"cat",taskId:"work",startAt:Date.parse("2026-11-30T09:00:00+01:00"),endAt:Date.parse("2026-11-30T09:30:00+01:00"),durationMs:1200000,note:"Actual record note",segments:[{startAt:Date.parse("2026-11-30T09:00:00+01:00"),endAt:Date.parse("2026-11-30T09:10:00+01:00")},{startAt:Date.parse("2026-11-30T09:20:00+01:00"),endAt:Date.parse("2026-11-30T09:30:00+01:00")}]}]}};
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const source=s=>JSON.stringify({semesters:s.semesters,plan:s.degreePlan,records:s.timer.sessions,items:s.timer.calendarItems});
const cal=()=>page.locator(".study-schedule");
const entry=id=>cal().locator('.schedule-event[data-entry="'+id+'"]');
const action=name=>cal().locator('[data-schedule="'+name+'"]');
async function back(){await page.goBack();await page.waitForFunction(()=>!studyNavigation.restoring());}
async function forward(){await page.goForward();await page.waitForFunction(()=>!studyNavigation.restoring());}
try{
 await page.clock.setFixedTime(new Date("2026-11-30T15:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});
 await page.waitForFunction(()=>window.studyNavigation);
 const before=source(await get());
 assert.equal(await page.locator("#undoBtn").count(),1);assert.equal(await page.locator(".app-navigation-row #undoBtn").isVisible(),true);
 await page.locator("#timerPanelBtn").click();
 assert.equal(await page.locator("#timerSchedule .study-schedule").count(),1);
 assert.equal(await page.locator("#timerCalendarGrid,#timerDayTimeline").count(),0,"One calendar instead of duplicated month/day sections");
 const timer=await page.locator(".timer-card").boundingBox(),review=await page.locator(".timer-focus-plan").boundingBox(),calendar=await page.locator(".timer-unified-calendar").boundingBox();
 assert.ok(review.x>=timer.x+timer.width);assert.ok(Math.abs(review.y-timer.y)<3);assert.ok(calendar.y>=Math.max(review.y+review.height,timer.y+timer.height));
 const long=entry("plan-event:work-slot:2026-11-30"),short=entry("plan-event:small-slot:2026-11-30");
 assert.equal(await long.locator(".calendar-course-name").innerText(),"Ingenieurpraxis · Teil 2");assert.equal(await long.locator(".calendar-category-name").innerText(),"Arbeitszeit");assert.equal(await long.locator(".calendar-task-name").innerText(),"Arbeitsblock 72");
 assert.equal(await short.locator(".calendar-course-name").isVisible(),true);assert.equal(await short.locator(".calendar-category-name").isVisible(),true);assert.equal(await short.locator(".calendar-task-name").isVisible(),false);
 assert.ok((await long.locator(".calendar-clock").innerText()).includes("09:00–13:00"));
 assert.ok((await long.locator(".schedule-event-open").getAttribute("title")).includes("Arbeitsblock 72"));
 assert.ok((await cal().locator(".schedule-summary").innerText()).includes("计划任务时段已执行"));assert.ok((await cal().locator(".schedule-summary").innerText()).includes("未完成内容任务预计用时"));
 // Overlapping actual and planned records have independent clickable lanes.
 const record=cal().locator('[data-actual-record="record"]');
 assert.equal(await record.locator(".calendar-course-name").innerText(),"Ingenieurpraxis · Teil 2");
 const a=await record.boundingBox(),b=await long.boundingBox();assert.ok(a.x+a.width<=b.x+1||b.x+b.width<=a.x+1);
 await record.click();await page.locator("#editModal.open").waitFor();
 assert.ok((await page.locator('[name="recordSegments"]').inputValue()).includes("09:20"));assert.ok((await page.locator('[name="recordDuration"]').inputValue()).includes("20"));assert.equal(await page.locator('[name="recordNote"]').inputValue(),"Actual record note");await page.locator("#cancelEditBtn").click();
 await page.locator("#addManualSessionBtn").click();await page.locator("#editModal.open").waitFor();assert.equal(await page.locator("#editForm .dialog-footer [data-record-extra]").count(),0);await page.locator("#cancelEditBtn").click();
 // Month shows every plan, exam, appointment, and actual record without a +N cap.
 await action("month").click();
 const day=cal().locator('[data-month-date="2026-11-30"]');
 assert.equal(await day.locator(".schedule-month-entry").count(),9);
 assert.equal(await day.locator(".schedule-month-more").count(),0);
 const monthEntry=day.locator('[data-entry="plan-event:work-slot:2026-11-30"] .schedule-month-entry');
 assert.equal(await monthEntry.locator(".calendar-course-name").innerText(),"Ingenieurpraxis · Teil 2");assert.equal(await monthEntry.locator(".calendar-category-name").innerText(),"Arbeitszeit");assert.equal(await monthEntry.locator(".calendar-task-name").count(),0);assert.ok((await monthEntry.getAttribute("title")).includes("Arbeitsblock 72"));
 assert.equal(await day.locator('[data-actual-record="record"]').count(),1);
 await action("expand-calendar").click();assert.equal(await cal().evaluate(el=>el.classList.contains("calendar-expanded")),true);await page.keyboard.press("Escape");assert.equal(await cal().evaluate(el=>el.classList.contains("calendar-expanded")),false);
 // Native viewport resize survives redraw and never edits task/record data.
 const frame=cal().locator(".calendar-resize-frame");await frame.scrollIntoViewIfNeeded();
 const old=await frame.boundingBox();await page.mouse.move(old.x+old.width-4,old.y+old.height-4);await page.mouse.down();await page.mouse.move(old.x+old.width-84,old.y+old.height+35,{steps:10});await page.mouse.up();
 const resized=await frame.boundingBox();assert.ok(resized.width<old.width-25||Math.abs(resized.height-old.height)>15,"Calendar can be resized from its corner");
 await action("week").click();assert.equal(await cal().locator(".schedule-day-grid").count(),7);
 assert.equal(source(await get()),before,"View navigation/resize does not edit content");
 await action("reset-calendar").click();
 // Shared edit, global undo/redo and retained notes/records.
 const navigationCount=await page.evaluate(()=>window.history.length);
 await entry("plan-event:work-slot:2026-11-30").locator(".schedule-event-open").click();
 await page.locator('#degreeDialog [name="endTime"]').fill("12:00");await page.locator('#degreeDialog [name="endTime"]').blur();await page.locator('#degreeDialog [type="submit"]').click();
 assert.equal((await get()).degreePlan.modules[0].courses[0].planEvents.find(e=>e.id==="work-slot").endTime,"12:00");
 await page.locator("#undoBtn").click();assert.equal((await get()).degreePlan.modules[0].courses[0].planEvents.find(e=>e.id==="work-slot").endTime,"13:00");assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 await page.locator("#redoBtn").click();assert.equal((await get()).degreePlan.modules[0].courses[0].planEvents.find(e=>e.id==="work-slot").endTime,"12:00");
 assert.equal((await get()).semesters[0].courses[0].categories[0].tasks[0].note,"Private note unchanged");assert.deepEqual((await get()).timer.sessions[0].segments,fixture.timer.sessions[0].segments);
 assert.equal(await page.evaluate(()=>window.history.length),navigationCount,"Data edits and undo/redo do not create page navigation entries");
 // Browser arrows change only location and restore calendar course/date/view.
 await page.locator("#systemPanelBtn").click();
 await page.evaluate(()=>scrollTo(0,180));await page.waitForTimeout(230);const systemScroll=await page.evaluate(()=>scrollY);
 await page.evaluate(()=>studyDegree.openSchedule("A","2026-12-02",{view:"day"}));
 assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 await cal().locator(".schedule-scroll").evaluate(el=>{el.scrollTop=150;});await page.waitForTimeout(30);const plannerScroll=await cal().locator(".schedule-scroll").evaluate(el=>el.scrollTop);
 await page.evaluate(()=>studyTrackerBridge.openStudyCalendar("2026-12-04"));
 assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");assert.equal(await cal().locator("[data-schedule-date]").inputValue(),"2026-12-04");
 const dataBeforeBack=source(await get());
 await back();assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");assert.ok(Math.abs(await cal().locator(".schedule-scroll").evaluate(el=>el.scrollTop)-plannerScroll)<3,"Internal calendar scroll is restored");assert.equal(await cal().locator("[data-schedule-date]").inputValue(),"2026-12-02");assert.equal(await action("day").getAttribute("aria-pressed"),"true");assert.equal(await cal().locator("[data-schedule-filter]").getAttribute("data-selection"),'["A"]');
 await back();assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"system");assert.ok(Math.abs(await page.evaluate(()=>scrollY)-systemScroll)<3,"Back restores the prior page scroll position");
 await forward();assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 await forward();assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 assert.equal(source(await get()),dataBeforeBack,"Back/Forward never undo task edits");
 // Former planner entry opens the same calendar with its current state.
 await action("month").click();await page.locator("#degreePanelBtn").click();assert.equal(await page.locator("#degreePanel .study-schedule").count(),0);await page.locator('#degreePanel [data-degree="schedule"]').click();assert.equal(await action("month").getAttribute("aria-pressed"),"true");assert.equal(await page.locator(".study-schedule").count(),1);
 await page.evaluate(()=>studyTrackerBridge.openStudyCalendar("2026-11-30"));
 await mkdir("test-results",{recursive:true});
 await page.screenshot({path:"test-results/unified-calendar-desktop.png",fullPage:true});
 await page.setViewportSize({width:400,height:850});await page.screenshot({path:"test-results/unified-calendar-mobile.png",fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"No page-level overflow on mobile");
 assert.equal(await action("day").isVisible(),true);assert.equal(await page.locator("#undoBtn").isVisible(),true);
 await page.evaluate(()=>studyI18n.setLanguage("en"));await page.waitForTimeout(120);
 assert.ok((await cal().locator(".schedule-summary").innerText()).includes("Executed plan sessions"));
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyNavigation&&!studyNavigation.restoring());assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");assert.equal(await cal().locator("[data-schedule-date]").inputValue(),"2026-11-30");
 await page.locator("#addManualSessionBtn").click();await page.locator('#editForm [name="manualStartAt"]').fill("2026-12-05T07:30");await page.locator('#editForm [name="manualEndAt"]').fill("2026-12-05T08:00");await page.locator("#editForm [type=submit]").click();
 assert.equal(await cal().locator("[data-schedule-date]").inputValue(),"2026-12-05");assert.equal(await action("day").getAttribute("aria-pressed"),"true");assert.equal(await cal().locator(".schedule-actual").count(),1,"Saved manual records immediately open on the correct calendar date");assert.equal((await get()).semesters[0].courses[0].categories[0].tasks[0].done,false);
 // Shared calendar navigation remains usable while private data and edit controls stay protected.
 const shared=await browser.newPage({viewport:{width:1000,height:900},timezoneId:"Europe/Berlin"});shared.setDefaultTimeout(10000);shared.on("pageerror",e=>errors.push(e.message));
 const publicState={ownerName:"Public calendar",semesters:[{id:"public-stage",name:"Shared stage",courses:[{id:"public-course",name:"Shared course",categories:[{id:"public-category",name:"Study",tasks:[{id:"public-task",title:"Public task",done:false}]}]}]}],timer:{selectedDate:"2026-11-30",calendarMonth:"2026-11",sessions:[],calendarItems:[{id:"public-exam",type:"exam",title:"Shared exam",courseId:"public-course",courseName:"Shared course",date:"2026-11-30",startTime:"14:00",endTime:"16:00",requirements:"Public requirement"}]}};
 await shared.addInitScript(()=>{localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify({ownerName:"PRIVATE_LOCAL_SENTINEL",semesters:[]}));});
 await shared.route("**/api/**",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(new URL(route.request().url()).pathname.startsWith("/api/shared/")?{state:publicState}:{status:"ok"})}));
 await shared.goto((process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096")+"?view=calendar-qa",{waitUntil:"networkidle"});
 await shared.waitForFunction(()=>window.studyTrackerBridge?.getState().ownerName==="Public calendar");
 await shared.locator("#timerPanelBtn").click();await shared.locator('#timerSchedule [data-schedule="month"]').click();
 assert.equal(await shared.locator('#timerSchedule [data-schedule="month"]').isDisabled(),false);
 assert.equal(await shared.locator("#timerSchedule .schedule-month-entry").count(),1);
 assert.equal(await shared.locator("#timerSchedule .schedule-actual").count(),0);
 await shared.locator("#timerSchedule .schedule-month-entry").click();assert.ok((await shared.locator("#degreeDialog").innerText()).includes("Public requirement"));await shared.locator('#degreeDialog [data-dialog-close]').click();
 assert.equal(await shared.locator("#degreeDialog").getAttribute("open"),null);
 assert.equal((await shared.locator("body").innerText()).includes("PRIVATE_LOCAL_SENTINEL"),false);
 assert.ok((await shared.evaluate(()=>localStorage.getItem("study-tracker-online-guest-v1"))).includes("PRIVATE_LOCAL_SENTINEL"));
 await shared.close();
 assert.deepEqual(errors,[]);
 console.log("PASS unified calendars: three-level names, compact/month hierarchy, all entries, actual record details/lanes, timer-review layout, native resize/expand, shared edits/global undo, separate browser Back/Forward, view isolation, mobile/English/reload");
}catch(e){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/unified-calendar-failure.png",fullPage:true});console.error(errors);throw e;}finally{await browser.close();}
