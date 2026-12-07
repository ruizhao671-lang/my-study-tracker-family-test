import assert from "node:assert/strict";
import {migrateTaskCompletion,setStudyTaskDone} from "./public/study-task-sync.js";
import {studyScheduleEntries,patchStudyScheduleEntry,studyEntryStatus,courseStudyTasks} from "./public/study-plan-core.js";
import {saveCoursePlanUpdate,captureCoursePlan} from "./public/study-plan-history.js";
export function fixture(){
 const tasks=[{id:"old",title:"工作日 77",detail:"Original 05.11.26",note:"Keep private notes",attachments:[{name:"keep.pdf",data:"keep"}],done:false},
 {id:"split",title:"Chapter 3",done:false,estimatedHours:4},
 ...[1,2,3].map((n)=>({id:"week"+n,title:"Week "+n,weekOf:["2026-12-07","2026-12-14","2026-12-21"][n-1],planSeriesKey:"weekly",done:false})),
 {id:"legacy",title:"Legacy task-owned session",plannedDate:"2026-12-08",plannedStart:"18:00",plannedEnd:"19:00",scheduleExecuted:true,done:false}];
 const events=[{id:"old",title:"Work",type:"study",taskId:"old",date:"2026-12-07",startTime:"09:00",endTime:"13:00",executed:true},
 {id:"part1",title:"Part one",type:"study",taskId:"split",date:"2026-12-08",startTime:"09:00",endTime:"11:00"},
 {id:"part2",title:"Part two",type:"study",taskId:"split",date:"2026-12-10",startTime:"09:00",endTime:"11:00"},
 {id:"weekly",title:"Class",type:"class",taskSeriesKey:"weekly",date:"2026-12-07",startTime:"14:00",endTime:"15:00",repeat:{until:"2026-12-21",weekdays:[1],exceptDates:[]},completedDates:["2026-12-07"]},
 {id:"independent",title:"Independent plan",type:"study",date:"2026-12-09",startTime:"19:00",endTime:"20:00"}];
 return {ownerName:"Completion QA",semesters:[{id:"s",name:"Fifth semester",courses:[{id:"raw",name:"Ingenieurpraxis",categories:[{id:"cat",name:"工作时长",tasks}]}]}],
 degreePlan:{name:"QA",requiredCredits:180,blocks:[],modules:[{id:"m",name:"Courses",courses:[{id:"A",courseId:"raw",name:"Ingenieurpraxis",tasks:[],exams:[],planEvents:events}]}]},
 timer:{selectedDate:"2026-12-07",sessions:[{id:"actual",courseId:"raw",taskId:"split",startAt:Date.parse("2026-12-07T08:00:00+01:00"),endAt:Date.parse("2026-12-07T09:00:00+01:00"),durationMs:3600000,note:"Actual note"}],calendarItems:[]}};
}
const tasks=s=>s.semesters[0].courses[0].categories[0].tasks,course=s=>s.degreePlan.modules[0].courses[0];
export function run(){
 const state=fixture(),before=structuredClone(state);assert.equal(migrateTaskCompletion(state),true);
 assert.deepEqual(tasks(state).filter(t=>t.done).map(t=>t.id),["old","week1","legacy"]);
 assert.deepEqual(course(state).planEvents,course(before).planEvents);assert.deepEqual(state.timer,before.timer);
 for(const t of tasks(state)){const original=tasks(before).find(x=>x.id===t.id);const {done,...content}=t;const {done:oldDone,...oldContent}=original;assert.deepEqual(content,oldContent);}
 const entries=()=>studyScheduleEntries(state,"2026-12-01","2026-12-31"),entry=id=>entries().find(e=>e.id===id);
 setStudyTaskDone(state,"old",false);assert.equal(entry("plan-event:old:2026-12-07").executed,false);
 assert.equal(migrateTaskCompletion(state),false);assert.equal(tasks(state)[0].done,false,"A later uncheck is never replaced by legacy execution");
 const eventSnapshot=structuredClone(course(state).planEvents);
 patchStudyScheduleEntry(state,"A","plan-event:part1:2026-12-08","2026-12-08",{taskDone:true});
 assert.equal(tasks(state).find(t=>t.id==="split").done,true);
 for(const e of entries().filter(e=>e.taskId==="split")){assert.equal(e.executed,true);assert.equal(studyEntryStatus(e),"complete");}
 assert.deepEqual(course(state).planEvents,eventSnapshot,"Completion only never rewrites or detaches sessions");
 setStudyTaskDone(state,"split",false);assert.ok(entries().filter(e=>e.taskId==="split").every(e=>!e.executed));
 patchStudyScheduleEntry(state,"A","plan-event:weekly:2026-12-14","2026-12-14",{executed:true});
 assert.equal(tasks(state).find(t=>t.id==="week2").done,true);assert.equal(tasks(state).find(t=>t.id==="week3").done,false);
 assert.deepEqual(course(state).planEvents,eventSnapshot,"Per-week completion keeps recurring IDs and rules");
 patchStudyScheduleEntry(state,"A","plan-event:weekly:2026-12-07","2026-12-07",{taskDone:false});assert.equal(tasks(state).find(t=>t.id==="week1").done,false);
 patchStudyScheduleEntry(state,"A","plan-event:independent:2026-12-09","2026-12-09",{executed:true});
 assert.equal(entry("plan-event:independent:2026-12-09").executed,true);assert.equal(tasks(state).find(t=>t.id==="split").done,false);
 const snapshot=captureCoursePlan(state,"A");saveCoursePlanUpdate(state,"A",{...snapshot,tasks:courseStudyTasks(course(state),state.semesters).map(t=>({...t,done:false,doneEdited:false}))});
 assert.equal(tasks(state).find(t=>t.id==="week2").done,true,"Incremental imports preserve completion");
 assert.deepEqual(state.timer,before.timer);assert.equal(tasks(state)[0].note,"Keep private notes");assert.equal(tasks(state)[0].detail,"Original 05.11.26");assert.deepEqual(tasks(state)[0].attachments,tasks(before)[0].attachments);
 const progressOnly=fixture();progressOnly.semesters[0].courses[0].planEvents=course(progressOnly).planEvents;delete progressOnly.degreePlan;
 migrateTaskCompletion(progressOnly);patchStudyScheduleEntry(progressOnly,"progress-raw","plan-event:part1:2026-12-08","2026-12-08",{executed:true});assert.equal(tasks(progressOnly).find(t=>t.id==="split").done,true);
 console.log("PASS unified completion: legacy tick migration, single canonical task, split sessions, repeat weeks, independent plans, progress-only courses, reimport and notes/records preserved");
}
if(process.argv[1]?.replaceAll("\\\\","/").endsWith("study-completion.test.mjs"))run();
