import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {setScheduleFilter,scheduleFilterValue} from "./study-schedule-filter-test-helper.mjs";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1540,height:1040},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(12000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
const names=["Signaltheorie","Simulation mechatronischer Systeme","Komputer & Creativität","Ingenieurpraxis"];
const raw=names.map((name,i)=>({id:"l"+i,name,categories:[{id:"cat"+i,name:"Tasks",tasks:[
{id:"t"+i,title:"Study "+i,weekOf:"2026-11-30",estimatedHours:2,detail:"User detail "+i,note:"User note "+i,done:false,...(i===3?{planBlockId:"break"}:{})},
{id:"done"+i,title:"Done "+i,done:true,detail:"27.10.2026",note:"Keep completed note",attachments:[]}
]}]}));
const courses=[0,1,3].map(i=>({id:"c"+i,name:names[i],courseId:"l"+i,blockId:i===1?"break":"lecture",credits:5,tasks:[],exams:[],planEvents:[{id:"slot"+i,type:"study",title:"Session "+i,taskId:"done"+i,date:"2026-11-30",startTime:String(10+i*2).padStart(2,"0")+":00",endTime:String(12+i*2).padStart(2,"0")+":00",hours:2}]}));
const fixture={ownerName:"Grouped filter QA",semesters:[{id:"s",name:"Fifth semester",courses:raw}],degreePlan:{name:"TUM",requiredCredits:180,examSource:"tum-ei",blocks:[
{id:"lecture",kind:"lecture",name:"WS 2026/27 · Vorlesungszeit",start:"2026-10-12",end:"2027-02-05"},
{id:"break",kind:"break",name:"WS 2026/27 · Vorlesungsfreie Zeit",start:"2027-02-06",end:"2027-04-11"},
{id:"empty",name:"Later",start:"2027-06-01",end:"2027-06-30"}],modules:[{id:"m",name:"Courses",kind:"elective",courses}]},
timer:{sessions:[0,1].map(i=>({id:"record"+i,taskId:"done"+i,courseId:"l"+i,courseName:names[i],startAt:Date.parse("2026-11-30T08:00:00+01:00"),endAt:Date.parse("2026-11-30T09:00:00+01:00"),durationMs:3600000})),calendarItems:[],scheduleStartMinute:0,scheduleEndMinute:0}};
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const picker=()=>page.locator("[data-schedule-filter]");
const group=id=>picker().locator('[data-course-group-choice][value="'+id+'"]');
const choice=id=>picker().locator('[data-course-choice][value="'+id+'"]');
const ids=async()=>JSON.parse(await picker().getAttribute("data-selection"));
const pending=()=>page.locator("[data-task-source]");
const snapshot=s=>JSON.stringify({semesters:s.semesters,degree:s.degreePlan,timer:s.timer.sessions});
try{
 await page.clock.setFixedTime(new Date("2026-11-30T09:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);
 await page.evaluate(()=>studyDegree.openSchedule("","2026-11-30"));const baseline=snapshot(await get());
 assert.ok((await page.locator("[data-calendar-week]").innerText()).includes("第 8 周 · KW 49"));
 await picker().locator("summary").first().click();await picker().locator('[data-course-grouping="period"]').click();assert.equal(await group("empty").count(),0,"Empty periods do not clutter the course picker");
 assert.equal(await picker().locator("[data-course-filter-group]").count(),3);assert.equal(await choice("c3").count(),2,"A shared course can appear in two period groups");
 await picker().locator("[data-course-filter-none]").click();assert.deepEqual(await ids(),[]);assert.equal(await pending().count(),0);assert.equal(await page.locator(".schedule-event.study").count(),0);assert.equal(await page.locator(".schedule-actual").count(),0);
 assert.equal(await picker().getAttribute("open"),"","The picker stays open for multi-selection");
 await group("lecture").check();assert.deepEqual(await ids(),["c0","c3"]);assert.equal(await pending().count(),2);assert.equal(await page.locator(".schedule-event.study").count(),2);assert.equal(await page.locator(".schedule-actual").count(),1);
 assert.equal(await group("break").evaluate(e=>e.indeterminate),true);
 await choice("c1").check();assert.deepEqual(await ids(),["c0","c1","c3"]);assert.equal(await group("break").isChecked(),true);assert.equal(await pending().count(),3);assert.equal(await page.locator(".schedule-actual").count(),2);
 await choice("c0").uncheck();assert.deepEqual(await ids(),["c1","c3"]);assert.equal(await group("lecture").evaluate(e=>e.indeterminate),true);
 await group("lecture").check();await group("break").uncheck();assert.deepEqual(await ids(),["c0"]);assert.equal(await pending().count(),1);
 await picker().locator("[data-course-filter-search]").fill("creativitat");assert.equal(await picker().locator("[data-course-filter-row]:visible").count(),1);
 await choice("progress-l2").check();assert.deepEqual(await ids(),["c0","progress-l2"]);assert.equal(await picker().locator("[data-course-filter-search]").inputValue(),"creativitat");
 await picker().locator("[data-course-filter-search]").fill("");await picker().locator("[data-course-filter-all]").click();assert.equal(await ids(),null);assert.equal(await pending().count(),4);
 await picker().press("Escape");assert.equal(await picker().getAttribute("open"),null);
 await setScheduleFilter(page,"c0");assert.equal(await scheduleFilterValue(page),"c0");
 await page.locator('[data-schedule="month"]').click();assert.equal(await scheduleFilterValue(page),"c0");
 const week=page.locator('[data-month-week="2026-11-30"]');assert.ok((await week.innerText()).includes("KW 49"));assert.equal(await week.locator("[data-period-week]").innerText(),"第 8 周");
 assert.equal(await week.locator("small").last().innerText(),"1 任务","Month task count follows selected courses");
 await page.locator("[data-schedule-date]").fill("2026-12-30");assert.equal(await page.locator('[data-month-week="2026-12-28"] [data-period-week]').innerText(),"第 12 周");
 await page.locator("[data-schedule-date]").fill("2027-02-08");assert.equal(await page.locator('[data-month-week="2027-02-08"] [data-period-week]').innerText(),"第 2 周");
 await page.locator('[data-month-week="2027-02-08"]').click();assert.ok((await page.locator("[data-calendar-week]").innerText()).includes("第 2 周"));assert.equal(await scheduleFilterValue(page),"c0");
 assert.equal(snapshot(await get()),baseline,"All filter/view operations preserve tasks, notes, assignments, completion and records");
 await page.evaluate(()=>{const s=studyTrackerBridge.getState();s.degreePlan.blocks.push({id:"custom",name:"My interval",start:"2026-11-25",end:"2026-12-15"});studyTrackerBridge.replaceState(s);studyDegree.openSchedule("c0","2026-11-30");});
 assert.ok((await page.locator("[data-calendar-week]").innerText()).includes("第 2 周 · KW 49"));
 await picker().locator("summary").first().click();await page.locator(".schedule-controls").scrollIntoViewIfNeeded();await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/grouped-course-filter-desktop.png"});
 await picker().press("Escape");await page.locator(".language-switcher select").selectOption("en");assert.ok((await page.locator("[data-calendar-week]").innerText()).includes("Week 2 · KW 49"));
 await page.setViewportSize({width:400,height:850});await picker().locator("summary").first().click();await page.locator(".schedule-controls").scrollIntoViewIfNeeded();
 const rect=await picker().locator("[data-course-filter-menu]").evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right};});assert.ok(rect.left>=0&&rect.right<=400);
 await picker().locator("[data-course-filter-none]").click();await choice("c0").check();await choice("c1").check();assert.deepEqual(await ids(),["c0","c1"]);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:"test-results/grouped-course-filter-mobile.png"});
 assert.deepEqual(errors,[]);console.log("PASS grouped multi-course timetable: period/course union, tri-state groups, independent courses, search, open menu, task/calendar/actual totals, month counts, official/custom/break weeks, ISO year, navigation, unchanged data, English and mobile");
}catch(error){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/grouped-course-filter-failure.png",fullPage:true});throw error;}finally{await browser.close();}
