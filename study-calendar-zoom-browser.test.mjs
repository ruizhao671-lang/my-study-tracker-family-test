import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1600,height:1080},timezoneId:"Europe/Berlin"});page.setDefaultTimeout(12000);
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const fixture={ownerName:"Zoom QA",semesters:[{id:"s",name:"My fifth semester",courses:[{id:"raw",name:"Signaltheorie",categories:[{id:"cat",name:"Übung",tasks:[{id:"moving",title:"Chapter 3",detail:"Keep 05.11.26",note:"Keep moving note",estimatedHours:4,done:false},{id:"pending",title:"Worksheet 4",note:"Keep pending note",estimatedHours:2,done:false}]}]}]}],degreePlan:{name:"Test",requiredCredits:180,blocks:[],modules:[{id:"m",name:"Courses",courses:[{id:"A",name:"Signaltheorie",courseId:"raw",tasks:[],exams:[],planEvents:[{id:"moving-slot",type:"study",title:"Chapter 3 session",taskId:"moving",date:"2026-11-30",startTime:"09:00",endTime:"13:00",hours:4},{id:"fixed",type:"class",title:"Fixed class",date:"2026-12-02",startTime:"13:15",endTime:"16:15",hours:3,schedulingMode:"fixed"}]}]}]},timer:{sessions:[],calendarItems:[],selectedDate:"2026-11-30",calendarMonth:"2026-11",scheduleStartMinute:0,scheduleEndMinute:0}};
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const core=s=>JSON.stringify({semesters:s.semesters,plan:s.degreePlan,records:s.timer.sessions,items:s.timer.calendarItems});
const root=()=>page.locator("#timerSchedule .study-schedule");
const zoom=()=>root().locator("[data-calendar-zoom-label]");
const step=n=>root().locator('[data-calendar-zoom-step="'+n+'"]');
const slot=date=>root().locator('[data-entry="plan-event:moving-slot:'+date+'"]');
async function tickHeight(){return root().locator(".schedule-hours").evaluate(el=>el.children[1].getBoundingClientRect().top-el.children[0].getBoundingClientRect().top);}
async function start(element,grab=0){
 await element.evaluate((el,grab)=>{window.zoomDragData=new DataTransfer();const r=el.getBoundingClientRect();el.dispatchEvent(new DragEvent("dragstart",{bubbles:true,cancelable:true,dataTransfer:zoomDragData,clientX:r.x+10,clientY:r.y+grab}));},grab);
}
async function hover(date,hour,grab=0){
 const cell=root().locator('.schedule-day-grid[data-drop-date="'+date+'"]');
 await cell.evaluate((el,{hour,grab})=>{const r=el.getBoundingClientRect(),scale=Number(el.closest("[data-calendar-canvas]").dataset.calendarZoom);el.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:zoomDragData,clientX:r.x+20,clientY:r.y+(hour-Number(el.dataset.startHour))*56*scale+grab+2}));},{hour,grab});
 return cell;
}
async function drop(cell){await cell.evaluate(el=>el.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:zoomDragData})));}
try{
 await page.clock.setFixedTime(new Date("2026-11-30T10:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree?.openSchedule);
 await page.evaluate(()=>studyDegree.openSchedule("A","2026-11-30"));
 assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");assert.equal(await page.locator(".study-schedule").count(),1);assert.equal(await page.locator("#degreePanel .study-schedule").count(),0);
 assert.equal(await page.locator("#studyPlanReview .review-list,#studyPlanReview .review-list-toolbar,#studyPlanReview .review-shortcuts").count(),0);
 assert.equal(await root().locator('[data-task-source="pending"]').count(),1);assert.equal(await root().locator("[data-weekly-open]").count(),1);
 const before=core(await get()),baseTick=await tickHeight(),baseText=await slot("2026-11-30").locator(".calendar-course-name").evaluate(el=>el.getBoundingClientRect().height);
 await step(1).click();await step(1).click();assert.equal(await zoom().innerText(),"150%");assert.ok(Math.abs(await tickHeight()-baseTick*1.5)<1);
 assert.ok(Math.abs(await slot("2026-11-30").locator(".calendar-course-name").evaluate(el=>el.getBoundingClientRect().height)-baseText*1.5)<1,"Text scales together with time cells");assert.equal(core(await get()),before);
 // A grabbed point stays under the pointer at 150%, and preview equals the saved clock time.
 await start(slot("2026-11-30"),60);let target=await hover("2026-12-03",11,60);
 const preview=root().locator("[data-drop-preview]");assert.equal(await preview.getAttribute("data-start-time"),"11:00");assert.equal(await preview.getAttribute("data-end-time"),"15:00");assert.ok(Math.abs((await preview.boundingBox()).height-4*56*1.5)<2);assert.equal(core(await get()),before,"Hover never modifies source tasks");
 await drop(target);let state=await get(),event=state.degreePlan.modules[0].courses[0].planEvents.find(e=>e.id==="moving-slot");assert.deepEqual([event.date,event.startTime,event.endTime],["2026-12-03","11:00","15:00"]);assert.equal(await zoom().innerText(),"150%");
 // Duration resizing uses the scaled pixel distance.
 const handle=slot("2026-12-03").locator("[data-resize-entry]");await handle.scrollIntoViewIfNeeded();let box=await handle.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height/2+84,{steps:8});await page.mouse.up();
 event=(await get()).degreePlan.modules[0].courses[0].planEvents.find(e=>e.id==="moving-slot");assert.equal(event.endTime,"16:00");assert.equal(event.hours,5);
 // Unscaled shelf bricks also land on the correct time in the scaled calendar.
 await start(root().locator('[data-task-source="pending"]'));target=await hover("2026-12-02",10);assert.equal(await root().locator("[data-drop-preview]").getAttribute("data-start-time"),"10:00");await drop(target);
 state=await get();const pending=state.degreePlan.modules[0].courses[0].planEvents.find(e=>e.taskId==="pending");assert.deepEqual([pending.date,pending.startTime,pending.endTime],["2026-12-02","10:00","12:00"]);assert.equal(await root().locator('[data-task-source="pending"]').count(),0);
 // 75% zoom also changes the painted geometry; resetting affects preferences only.
 await step(-1).click();await step(-1).click();await step(-1).click();assert.equal(await zoom().innerText(),"75%");assert.ok(Math.abs(await tickHeight()-42)<1);
 await root().locator('[data-schedule="reset-calendar"]').click();assert.equal(await zoom().innerText(),"100%");
 const frame=root().locator(".calendar-resize-frame");await frame.evaluate(el=>scrollTo(0,el.getBoundingClientRect().bottom+scrollY-innerHeight+150));await page.waitForTimeout(40);
 const frameBox=await frame.boundingBox(),nativeBefore=core(await get()),nativeTick=await tickHeight();
 await page.mouse.move(frameBox.x+frameBox.width-4,frameBox.y+frameBox.height-4);await page.mouse.down();await page.mouse.move(frameBox.x+frameBox.width-4,frameBox.y+frameBox.height+76,{steps:12});await page.mouse.up();await page.waitForTimeout(80);
 const scale=Number(await root().locator("[data-calendar-canvas]").getAttribute("data-calendar-zoom"));assert.ok(scale>1.04,"Corner resize enlarges content, not only the viewport");assert.ok(await tickHeight()>nativeTick*1.04);assert.equal(core(await get()),nativeBefore);
 // All old entry points lead to this single calendar without duplicating task data.
 await page.locator("#degreePanelBtn").click();await page.locator('#degreePanel [data-degree="schedule"]').click();assert.equal(await page.locator(".study-schedule").count(),1);assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 await page.evaluate(()=>studyTrackerBridge.openCourseProgress("raw"));await page.locator('[data-course-id="raw"] [data-action="open-linked-study-schedule"]').click();assert.equal(await page.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 assert.equal((await get()).semesters[0].courses[0].categories[0].tasks.length,2);assert.equal((await get()).semesters[0].courses[0].categories[0].tasks[0].note,"Keep moving note");
 await root().locator('[data-schedule="month"]').click();assert.equal(await zoom().innerText(),Math.round(scale*100)+"%");assert.ok(await root().locator(".schedule-month-entry").count()>=3);
 await root().locator('[data-calendar-zoom-step="1"]').click();assert.ok(Number(await root().locator("[data-calendar-canvas]").getAttribute("data-calendar-zoom"))>scale);
 await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/single-calendar-zoom-desktop.png",fullPage:true});
 await page.setViewportSize({width:400,height:850});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:"test-results/single-calendar-zoom-mobile.png",fullPage:true});
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyNavigation&&!studyNavigation.restoring());assert.ok(Number(await root().locator("[data-calendar-canvas]").getAttribute("data-calendar-zoom"))>1);
 const legacy=await browser.newPage({viewport:{width:1300,height:1000},timezoneId:"Europe/Berlin"});legacy.setDefaultTimeout(10000);
 await legacy.addInitScript(s=>{
   localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));
   localStorage.setItem("study-tracker-active-panel-v1","degree");localStorage.setItem("study-tracker-degree-view-v1","schedule");
   window.history.replaceState({studyTrackerNavigation:{route:{panel:"degree",degreeView:"schedule",calendar:{date:"2026-12-03",view:"day",courses:["A"],taskId:"moving"}},scroll:{x:0,y:0}}},"");
 },fixture);
 await legacy.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});
 await legacy.waitForFunction(()=>window.studyNavigation&&!studyNavigation.restoring());
 assert.equal(await legacy.evaluate(()=>studyTrackerBridge.getActivePanel()),"timer");
 assert.equal(await legacy.locator('#timerSchedule [data-schedule-date]').inputValue(),"2026-12-03");
 assert.equal(await legacy.locator('#timerSchedule [data-schedule="day"]').getAttribute("aria-pressed"),"true");
 assert.equal(await legacy.locator("#degreePanel .study-schedule").count(),0);
 assert.equal(await legacy.evaluate(()=>window.history.state.studyTrackerNavigation.route.panel),"timer");
 await legacy.close();
 assert.deepEqual(errors,[]);console.log("PASS single timetable and content zoom: all entry points, no duplicate lists, scaled text/cells, native corner scale, exact 150% drag/drop and duration resize, shelf placement, month/mobile/preferences, stable tasks/notes/records");
}catch(e){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/single-calendar-zoom-failure.png",fullPage:true});console.error(errors);throw e;}finally{await browser.close();}
