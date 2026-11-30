import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1500,height:1050},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(12000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
const fixture={ownerName:"Personal stage QA",semesters:[
{id:"fourth",name:"我的第四学期",courses:[{id:"old",name:"Signaltheorie",categories:[{id:"old-cat",name:"Past work",tasks:[{id:"old-task",title:"Keep old notes",detail:"27.10.2026",note:"Historical course remains separate",done:true,attachments:[]}]}]}]},
{id:"fifth",name:"我的第五学期",courses:[
{id:"a",name:"Signaltheorie",categories:[{id:"cat-a",name:"Vorlesung",tasks:[{id:"task-a",title:"Chapter 3",detail:"Personal explanation",note:"Keep my notes",done:false,estimatedHours:4,attachments:[]}]}]},
{id:"b",name:"Simulation mechatronischer Systeme",categories:[{id:"cat-b",name:"Projekt",tasks:[{id:"task-b",title:"Project",detail:"My own deadline",note:"Do not move this course",done:false,attachments:[]}]}]}
]}],degreePlan:{name:"TUM EI",requiredCredits:180,examSource:"tum-ei",blocks:[
{id:"lecture",kind:"lecture",name:"WS 2026/27 · Vorlesungszeit",start:"2026-10-12",end:"2027-02-05"},
{id:"break",kind:"break",name:"WS 2026/27 · Vorlesungsfreie Zeit",start:"2027-02-06",end:"2027-04-11"}],modules:[{id:"m",name:"Required",courses:[
{id:"A",name:"Signaltheorie",courseId:"a",blockId:"lecture",credits:5,passed:false,tasks:[],exams:[{id:"exam",date:"2027-03-15",time:"10:00",kind:"retake"}],planEvents:[{id:"outside",type:"study",taskId:"task-a",title:"Cross-period study",date:"2027-05-17",startTime:"10:00",endTime:"12:00",hours:2}]},
{id:"B",name:"Simulation mechatronischer Systeme",courseId:"b",blockId:"break",credits:5,passed:false,tasks:[],exams:[],planEvents:[]},
{id:"catalog",name:"Lineare Algebra",code:"MA9409",credits:7,passed:false,courseId:"",blockId:"",tasks:[],exams:[],planEvents:[]}
]}]},timer:{sessions:[{id:"actual",courseId:"a",taskId:"task-a",taskName:"Original actual record",startAt:Date.parse("2026-11-27T08:00:00Z"),endAt:Date.parse("2026-11-27T09:00:00Z"),durationMs:3600000}],calendarItems:[],scheduleStartMinute:0,scheduleEndMinute:0}};
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const snapshot=s=>JSON.stringify({semesters:s.semesters,degreePlan:s.degreePlan,timer:s.timer});
const picker=()=>page.locator("[data-schedule-filter]");
const choice=id=>picker().locator('[data-course-choice][value="'+id+'"]');
const ids=async()=>JSON.parse(await picker().getAttribute("data-selection"));
try{
 await page.clock.setFixedTime(new Date("2026-11-30T09:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);await page.evaluate(()=>studyDegree.openSchedule("","2026-11-30"));
 const baseline=snapshot(await get());await picker().locator("summary").first().click();
 assert.equal(await picker().getAttribute("data-grouping"),"stage");
 const fifth=picker().locator('[data-course-filter-group="stage:fifth"]');
 assert.equal(await fifth.count(),1);assert.ok((await fifth.innerText()).includes("我的第五学期"));assert.ok((await fifth.innerText()).includes("参考：WS 2026/27"));
 assert.equal(await picker().locator('[data-course-filter-group="lecture"]').count(),0,"The reference period is not another copy of the stage");
 assert.equal(await choice("A").count(),1);assert.equal(await choice("progress-old").count(),1,"Same-name courses in different stages retain separate IDs");
 const extra=picker().locator("[data-course-extra]");assert.equal(await extra.getAttribute("open"),null);assert.equal(await choice("catalog").isVisible(),false);
 await picker().locator("[data-course-filter-none]").click();await picker().locator('[data-course-group-choice][value="stage:fifth"]').check();assert.deepEqual(await ids(),["A","B"]);
 await picker().locator('[data-course-grouping="period"]').click();assert.deepEqual(await ids(),["A","B"]);assert.equal(await picker().locator('[data-course-filter-group="stage:fifth"]').count(),0);
 await picker().locator('[data-course-grouping="stage"]').click();assert.deepEqual(await ids(),["A","B"]);assert.equal(await fifth.count(),1);
 await picker().locator("[data-course-extra]>summary").click();await choice("catalog").check();assert.deepEqual(await ids(),["A","B","catalog"]);assert.equal(await extra.getAttribute("open"),"");await choice("catalog").uncheck();assert.deepEqual(await ids(),["A","B"]);assert.equal(await choice("catalog").isVisible(),true,"Extra section stays open across checks");
 await picker().locator("[data-course-extra]>summary").click();await picker().locator("[data-course-filter-search]").fill("Lineare");assert.equal(await choice("catalog").isVisible(),true,"Search can reveal an unused template course");
 await picker().locator("[data-course-filter-search]").fill("");await picker().locator("[data-course-extra]>summary").click();
 await page.locator(".schedule-controls").scrollIntoViewIfNeeded();await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/personal-stage-course-filter.png"});
 await picker().press("Escape");await page.locator("[data-schedule-date]").fill("2027-03-15");assert.equal(await page.locator(".schedule-event.exam").count(),1,"An exam after teaching ends stays in the selected personal stage");
 await page.locator("[data-schedule-date]").fill("2027-05-17");assert.equal(await page.locator(".schedule-event.study").count(),1,"A study session outside the reference term remains visible");
 assert.deepEqual(await ids(),["A","B"]);assert.equal(snapshot(await get()),baseline,"View changes do not move, merge or rewrite any task/course/record");
 await page.setViewportSize({width:400,height:850});if(await picker().getAttribute("open")===null)await picker().locator("summary").first().click();await picker().locator('[data-course-grouping="period"]').click();await picker().locator('[data-course-grouping="stage"]').click();assert.deepEqual(await ids(),["A","B"]);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await picker().press("Escape");
 await page.reload({waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);assert.equal(snapshot(await get()),baseline);assert.deepEqual(errors,[]);
 console.log("PASS personal study stages: no duplicate period group, reference-only blocks, grouped multi-select, separate same-name history, collapsed/searchable template pool, stable selection, cross-period study/exam dates, unchanged notes/records, mobile and reload");
}catch(error){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/personal-stage-failure.png",fullPage:true});throw error;}finally{await browser.close();}
