import assert from "node:assert/strict";
import {studyReviewSnapshot,reviewRecordMs,reviewActiveMs,reviewRange,reviewSessionStatus} from "./public/study-review-core.js";
process.env.TZ="Europe/Berlin";
const now=Date.parse("2026-11-30T12:00:00+01:00"),stamp=s=>Date.parse(s+"+01:00");
const tasks=[{id:"task",title:"Chapter",done:false,estimatedHours:1,detail:"27.10.2026",note:"Keep notes"},
{id:"due",title:"Due task",done:true,deadline:"2026-11-30"},{id:"old",title:"Done previously",done:true},{id:"unplanned",title:"Unknown effort",done:false}];
const course={id:"A",name:"Signaltheorie",courseId:"a",tasks:[],exams:[],planEvents:[
{id:"one",type:"study",taskId:"task",date:"2026-11-30",startTime:"08:00",endTime:"10:00",hours:2,executed:false},
{id:"two",type:"study",taskId:"task",date:"2026-12-02",startTime:"10:00",endTime:"12:00",hours:2,executed:true},
{id:"exam-like",type:"milestone",title:"Pitch",date:"2026-11-30"}]};
const state={semesters:[{id:"s",courses:[{id:"a",name:"Signaltheorie",categories:[{id:"cat",name:"Vorlesung",tasks}]}]},{id:"other",courses:[{id:"b",name:"Other",categories:[]}]}],
degreePlan:{modules:[{courses:[course]}],blocks:[]},timer:{calendarItems:[],sessions:[
{id:"r",courseId:"a",taskId:"task",semesterId:"s",startAt:stamp("2026-11-30T08:00:00"),endAt:stamp("2026-11-30T10:00:00"),durationMs:7200000},
{id:"other",courseId:"b",semesterId:"other",startAt:stamp("2026-11-30T09:00:00"),endAt:stamp("2026-11-30T10:00:00"),durationMs:3600000},
{id:"future",courseId:"a",semesterId:"s",startAt:stamp("2026-11-30T14:00:00"),endAt:stamp("2026-11-30T15:00:00"),durationMs:3600000}
]}};
const before=JSON.stringify(state);let m=studyReviewSnapshot(state,{stageId:"s",period:"week",date:"2026-11-30"},now);
assert.equal(m.sessions.length,2);assert.equal(m.plannedMs,14400000);assert.equal(m.executed,1);assert.equal(m.executedMs,7200000);
assert.deepEqual(m.tasks.map(t=>t.taskId).sort(),["due","task"]);assert.equal(m.completed,1,"Current done state is separate from execution and time");
assert.equal(m.recordedMs,7200000);assert.equal(m.actualByTask.get("task"),7200000);assert.equal(tasks[0].done,false,"Time exceeding the estimate is never completion");
assert.equal(m.unscheduled,1);assert.equal(m.missed,1,"Future sessions are not missed");
assert.equal(studyReviewSnapshot(state,{period:"week",date:"2026-11-30"},now).recordedMs,10800000);
const whole=studyReviewSnapshot(state,{stageId:"s",period:"stage",date:"2026-11-30"},now);assert.equal(whole.tasks.length,4);assert.equal(whole.completed,2);
assert.equal(JSON.stringify(state),before,"A review never writes a task, goal, event or actual record");
const range=reviewRange("day","2026-11-30",now);
const cross={startAt:stamp("2026-11-29T23:00:00"),endAt:stamp("2026-11-30T02:00:00"),durationMs:7200000,segments:[
{startAt:stamp("2026-11-29T23:00:00"),endAt:stamp("2026-11-30T00:00:00")},{startAt:stamp("2026-11-30T01:00:00"),endAt:stamp("2026-11-30T02:00:00")}]};
assert.equal(reviewRecordMs(cross,range.from,range.until,now),3600000,"A midnight pause is not counted as study");
const active={taskId:"unplanned",courseId:"a",semesterId:"s",status:"running",startedAt:stamp("2026-11-30T10:00:00"),segments:[{startAt:stamp("2026-11-30T10:00:00"),endAt:stamp("2026-11-30T10:30:00")},{startAt:stamp("2026-11-30T11:00:00"),endAt:null}]};
assert.equal(reviewActiveMs(active,range.from,range.until,now),5400000);
assert.equal(reviewActiveMs({...active,status:"paused"},range.from,range.until,now),1800000);
state.timer.active=active;m=studyReviewSnapshot(state,{stageId:"s",period:"week",date:"2026-11-30"},now);assert.equal(m.activeMs,5400000);assert.ok(m.tasks.some(t=>t.taskId==="unplanned"),"Actual work can make an unscoped task relevant without completing it");assert.equal(tasks[3].done,false);
assert.equal(studyReviewSnapshot(state,{stageId:"other",period:"week",date:"2026-11-30"},now).activeMs,0);
assert.equal(reviewSessionStatus({date:"2026-11-30",startTime:"11:00",endTime:"13:00",executed:false},now),"pending");
assert.equal(reviewSessionStatus({date:"2026-12-01",startTime:"09:00",endTime:"10:00",executed:false},now),"future");
assert.equal(reviewRange("week","2027-01-01",now).first,"2026-12-28");assert.equal(reviewRange("month","2028-02-10",now).last,"2028-02-29");
const recurring=structuredClone(state);recurring.timer.active=null;recurring.degreePlan.modules[0].courses[0].planEvents=[{id:"weekly",type:"class",taskId:"task",date:"2026-11-30",startTime:"10:00",endTime:"12:00",repeat:{until:"2026-12-14",weekdays:[1],exceptDates:["2026-12-07"]},completedDates:["2026-11-30"]}];
m=studyReviewSnapshot(recurring,{stageId:"s",period:"month",date:"2026-12-01"},now);assert.equal(m.sessions.length,1,"Repeat exceptions remain excluded");assert.equal(m.executed,0,"Completion of another occurrence is not copied");
const empty=studyReviewSnapshot({semesters:[],timer:{sessions:[],calendarItems:[]}}, {period:"week",date:"2026-11-30"},now);assert.equal(empty.tasks.length,0);assert.equal(empty.sessions.length,0);assert.equal(empty.recordedMs,0);
console.log("PASS plan review: three independent metrics, split-task deduplication, stage/date filters, no inferred completion dates, unknown estimates, future records, repeat exceptions, live/paused/midnight time, actual-only tasks, empty state and no writes");
