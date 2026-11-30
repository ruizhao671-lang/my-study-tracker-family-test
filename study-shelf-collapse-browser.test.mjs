import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
const page=await browser.newPage({viewport:{width:1500,height:1050},timezoneId:"Europe/Berlin"});
page.setDefaultTimeout(10000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
const fixture={ownerName:"Shelf collapse QA",semesters:[{id:"s",name:"Fifth semester",courses:[
{id:"a",name:"Elektromagnetische Feldtheorie",categories:[{id:"alt",name:"Altklausur",tasks:[{id:"a1",title:"Alt 1",done:false,note:"Keep note",detail:"27.10.2026",attachments:[]},{id:"a2",title:"Alt 2",done:false,note:"Keep note 2",detail:"Own explanation",attachments:[]}]},{id:"lecture",name:"Vorlesung",tasks:[{id:"v1",title:"Chapter 1",done:false,attachments:[]}]}]},
{id:"b",name:"Signaltheorie",categories:[{id:"sheet",name:"Hausaufgabe",tasks:[{id:"b1",title:"Sheet 1",done:false,attachments:[]}]}]}
]}],degreePlan:{name:"Test",requiredCredits:180,blocks:[],modules:[{id:"m",name:"Courses",courses:[{id:"A",name:"Elektromagnetische Feldtheorie",courseId:"a",tasks:[],exams:[],planEvents:[]},{id:"B",name:"Signaltheorie",courseId:"b",tasks:[],exams:[],planEvents:[]}]}]},timer:{sessions:[],calendarItems:[],scheduleStartMinute:0,scheduleEndMinute:0}};
const course=id=>page.locator('details.task-shelf-course[data-key="shelf-course:'+id+'"]');
const cat=id=>page.locator('details.task-shelf-category[data-key="shelf-category:A:'+id+'"]');
const task=id=>page.locator('[data-task-source="'+id+'"]');
const get=()=>page.evaluate(()=>studyTrackerBridge.getState());
const data=s=>JSON.stringify({semesters:s.semesters,plan:s.degreePlan,timer:s.timer});
try{
 await page.clock.setFixedTime(new Date("2026-11-30T09:00:00+01:00"));
 await page.addInitScript(s=>{if(!localStorage.getItem("study-tracker-online-guest-v1"))localStorage.setItem("study-tracker-online-guest-v1",JSON.stringify(s));localStorage.setItem("study-tracker-language-v1","zh-CN");},fixture);
 await page.goto(process.env.STUDY_TRACKER_TEST_URL||"http://127.0.0.1:8096",{waitUntil:"networkidle"});await page.waitForFunction(()=>window.studyDegree);await page.evaluate(()=>studyDegree.openSchedule("","2026-11-30"));
 const before=data(await get());assert.equal(await task("a1").isVisible(),true);
 await cat("alt").locator("summary").first().click();assert.equal(await task("a1").isVisible(),false);assert.equal(await task("v1").isVisible(),true);assert.equal(await task("b1").isVisible(),true);
 assert.ok((await cat("alt").locator("summary").innerText()).includes("2"));await cat("alt").locator("[data-weekly-open]").click();assert.equal(await page.locator("#degreeDialog[open]").count(),1);assert.equal(await cat("alt").getAttribute("open"),null,"Weekly button does not also toggle the category");await page.keyboard.press("Escape");
 await course("B").locator("summary").first().click();await page.locator('[data-schedule="next"]').click();assert.equal(await task("b1").isVisible(),false);assert.equal(await task("a1").isVisible(),false);assert.equal(await task("v1").isVisible(),true,"Both fold levels survive a redraw");
 await course("A").locator("summary").first().click();assert.equal(await task("v1").isVisible(),false);assert.ok((await course("A").locator("summary").first().innerText()).includes("3"));
 await page.evaluate(()=>studyDegree.openSchedule("A","2026-11-30",{taskId:"a1"}));await task("a1").waitFor({state:"visible"});assert.equal(await course("A").getAttribute("open"),"");assert.equal(await cat("alt").getAttribute("open"),"","Direct task navigation opens both containing folds");
 await cat("alt").locator("summary").first().click();await cat("alt").locator("[data-weekly-drag]").dragTo(page.locator('.schedule-day-grid[data-drop-date="2026-12-02"]'),{targetPosition:{x:30,y:112}});
 assert.equal(await page.locator("#degreeDialog[open]").count(),1);assert.equal(await page.locator('#degreeDialog [name="categoryId"]').inputValue(),"alt");assert.equal(await page.locator('#degreeDialog [name="weekday"]').inputValue(),"3");await page.keyboard.press("Escape");assert.equal(await cat("alt").getAttribute("open"),null);
 assert.equal(data(await get()),before,"Folding and scheduling previews do not modify user tasks or records");
 await page.setViewportSize({width:400,height:850});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await mkdir("test-results",{recursive:true});await page.locator(".schedule-plan-list").screenshot({path:"test-results/task-shelf-collapse.png"});
 assert.deepEqual(errors,[]);console.log("PASS shelf folds: independent course/category collapse, counts, redraw retention, weekly buttons/drag while closed, direct task navigation, unchanged data and mobile");
}catch(error){await mkdir("test-results",{recursive:true});await page.screenshot({path:"test-results/shelf-collapse-failure.png",fullPage:true});throw error;}finally{await browser.close();}
