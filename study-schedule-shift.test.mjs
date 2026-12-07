import assert from "node:assert/strict";
import {migrateTaskCompletion} from "./public/study-task-sync.js";
import {scheduleShiftContext,previewScheduleShift,applyScheduleShift,preserveScheduleShiftNotes} from "./public/study-schedule-shift.js";
import {studyScheduleEntries,studyTaskItems} from "./public/study-plan-core.js";
const now=new Date("2026-11-30T08:00:00");
function rawFixture({rules=true}={}){
 const tasks=[{id:"a",title:"Zulu renamed",note:"Private A",detail:"05.11.26",attachments:[{name:"keep.pdf",data:"keep"}],estimatedHours:null,done:false},{id:"b",title:"Alpha",estimatedHours:4,note:"Private B",done:false},{id:"c",title:"Chapter 200",estimatedHours:2,done:false},{id:"d",title:"Chapter 1",done:false},{id:"pending",title:"Unscheduled",done:false},{id:"done",title:"Done",done:true},{id:"fixed",title:"Fixed",done:false,schedulingMode:"fixed"},{id:"executed",title:"Executed",done:false}];
 const events=["a","b","c","d"].map((taskId,i)=>({id:taskId,type:"study",title:"Session "+taskId,taskId,date:"2026-12-0"+(i+1),startTime:"09:00",endTime:"11:00",hours:2,detail:"Event note "+taskId}));
 events.push({id:"done",taskId:"done",type:"study",title:"Done session",date:"2026-12-08",startTime:"15:00",endTime:"17:00",hours:2},{id:"fixed",taskId:"fixed",type:"class",title:"Fixed session",date:"2026-12-09",startTime:"15:00",endTime:"17:00",hours:2,schedulingMode:"fixed"},{id:"executed",taskId:"executed",type:"study",title:"Executed session",date:"2026-12-10",startTime:"15:00",endTime:"17:00",hours:2,executed:true});
 return {ownerName:"QA",semesters:[{id:"s",name:"Stage",courses:[{id:"raw",name:"Course",note:"Course note",categories:[{id:"cat",name:"Practice",note:"Category note",tasks}]}]}],degreePlan:{name:"Degree",blocks:[],modules:[{id:"m",name:"Module",courses:[{id:"A",courseId:"raw",name:"Course",tasks:[],exams:[],planEvents:events,weeklyRules:rules?[1,2,3,4,5].map(weekday=>({id:"rule-"+weekday,categoryId:"cat",weekday,startTime:"09:00",endTime:"11:00",fromWeek:"2026-11-30",untilWeek:"2026-12-21",skipWeeks:[],enabled:false})):[]}]}]},timer:{calendarItems:[],sessions:[{id:"actual",taskId:"a",courseId:"raw",startAt:1,endAt:2,durationMs:1,note:"Actual note"}],active:{taskId:"b",status:"paused",elapsedBeforePause:1000}}};
}
const fixture=options=>{const state=rawFixture(options);migrateTaskCompletion(state);return state;};
const course=s=>s.degreePlan.modules[0].courses[0];
const source=s=>s.semesters[0].courses[0];
const request=(extra={})=>({entryId:"plan-event:a:2026-12-01",endTaskId:"c",date:"2026-11-30",startTime:"09:00",...extra});
{
 const state=fixture(),before=JSON.stringify(state),input=request(),preview=previewScheduleShift(state,"A",input,now);
 assert.deepEqual(preview.rows.map(r=>[r.ordinal,r.title,r.date]),[[1,"Zulu renamed","2026-11-30"],[2,"Alpha","2026-12-01"],[3,"Chapter 200","2026-12-02"]]);
 assert.equal(preview.invalid,false);assert.equal(preview.conflicts,false);assert.equal(JSON.stringify(state),before);
 const {state:next}=applyScheduleShift(state,"A",input,preview.token,{now,anchorPatch:{detail:"Explicit event edit",taskDone:true}});
 assert.deepEqual(source(next),source(state));assert.deepEqual(next.timer,state.timer);assert.deepEqual(course(next).weeklyRules,course(state).weeklyRules);
 assert.equal(course(next).planEvents.find(e=>e.id==="a").detail,"Explicit event edit");assert.equal(course(next).planEvents.find(e=>e.id==="b").detail,"Event note b");
 assert.equal(course(next).planEvents.find(e=>e.id==="d").date,"2026-12-04");assert.equal(course(next).planEvents.length,course(state).planEvents.length);
 assert.equal(studyTaskItems(next,"2026-11-30","2026-12-31").find(t=>t.taskId==="b").remainingHours,2);
 assert.equal(course(next).planHistory.at(-1).label,"批量调整安排");assert.equal(JSON.stringify(state),before,"Apply returns an atomic new state");
}
{
 const state=fixture(),input=request({endTaskId:"d",date:"2026-12-02"}),preview=previewScheduleShift(state,"A",input,now);
 assert.deepEqual(preview.rows.map(r=>r.date),["2026-12-02","2026-12-03","2026-12-04","2026-12-07"]);assert.equal(preview.conflicts,false);
 const {state:next}=applyScheduleShift(state,"A",input,preview.token,{now});
 for(const id of ["done","fixed","executed"])assert.deepEqual(course(next).planEvents.find(e=>e.id===id),course(state).planEvents.find(e=>e.id===id));
 assert.equal(studyTaskItems(next,"2026-11-30","2026-12-31").find(t=>t.taskId==="pending").allocations.length,0);
}
{
 const state=fixture({rules:false}),input=request({endTaskId:"d",date:"2026-12-02"}),preview=previewScheduleShift(state,"A",input,now);
 assert.equal(preview.rows.at(-1).missing,true);assert.equal(preview.invalid,true);
 assert.throws(()=>applyScheduleShift(state,"A",input,preview.token,{now}));
 const supplied={...input,positions:{"plan-event:d:2026-12-04":{date:"2026-12-07",startTime:"09:00"}}},complete=previewScheduleShift(state,"A",supplied,now);
 assert.equal(complete.invalid,false);assert.equal(complete.rows.at(-1).date,"2026-12-07");
}
{
 const state=fixture(),input=request({entryId:"plan-event:b:2026-12-02",endTaskId:"c",date:"2026-12-01"}),preview=previewScheduleShift(state,"A",input,now),before=JSON.stringify(state);
 assert.equal(preview.conflicts,true);assert.ok(preview.rows[0].conflicts.some(c=>c.id==="plan-event:a:2026-12-01"));
 assert.throws(()=>applyScheduleShift(state,"A",input,preview.token,{now}));assert.equal(JSON.stringify(state),before);
 const accepted=applyScheduleShift(state,"A",input,preview.token,{now,allowConflicts:true}).state;assert.equal(course(accepted).planEvents.find(e=>e.id==="a").date,"2026-12-01");
 state.timer.calendarItems.push({id:"new-exam",type:"exam",title:"New exam",date:"2026-12-01",startTime:"10:00",endTime:"12:00"});
 assert.throws(()=>applyScheduleShift(state,"A",input,preview.token,{now,allowConflicts:true}),/变化/);
}
{
 const state=fixture(),input=request(),preview=previewScheduleShift(state,"A",input,now);
 source(state).categories[0].tasks.reverse();assert.throws(()=>applyScheduleShift(state,"A",input,preview.token,{now}));
 const changed=fixture(),p=previewScheduleShift(changed,"A",input,now);changed.timer.sessions.push({id:"new actual",taskId:"b",durationMs:500});
 const next=applyScheduleShift(changed,"A",input,p.token,{now}).state;assert.deepEqual(next.timer,changed.timer,"Actual records may grow while previewing");
}
{
 const state=fixture(),input=request({endTaskId:"executed"}),p=previewScheduleShift(state,"A",input,now);assert.equal(p.retained,3);
 assert.equal(previewScheduleShift(state,"A",request({date:"2026-11-29"}),now).invalid,true);
 assert.equal(previewScheduleShift(state,"A",request({startTime:"23:30"}),now).invalid,true);
 for(const id of ["fixed","executed","done"])assert.throws(()=>scheduleShiftContext(state,"A","plan-event:"+id+":"+course(state).planEvents.find(e=>e.id===id).date));
}
{
 const state=fixture({rules:false});course(state).planEvents.push({id:"a-second",taskId:"a",title:"A later part",type:"study",date:"2026-12-01",startTime:"13:00",endTime:"15:00",hours:2});
 const input=request({entryId:"plan-event:a-second:2026-12-01",endTaskId:"a",date:"2026-12-02",startTime:"13:00"}),p=previewScheduleShift(state,"A",input,now);
 assert.equal(p.rows.length,1);const next=applyScheduleShift(state,"A",input,p.token,{now}).state;assert.deepEqual(course(next).planEvents.find(e=>e.id==="a"),course(state).planEvents.find(e=>e.id==="a"));
}
{
 const state=fixture({rules:false});source(state).categories[0].tasks=source(state).categories[0].tasks.slice(0,3);
 for(const [i,t] of source(state).categories[0].tasks.entries())t.weekOf=["2026-11-30","2026-12-07","2026-12-14"][i];
 course(state).planEvents=[{id:"weekly",type:"study",title:"Repeated",date:"2026-12-01",startTime:"09:00",endTime:"11:00",hours:2,taskWeekLinks:{"2026-11-30":"a","2026-12-07":"b","2026-12-14":"c"},repeat:{frequency:"weekly",weekdays:[2],until:"2026-12-15",exceptDates:[]},completedDates:["2026-12-08"]}];
 delete state.taskCompletionVersion;migrateTaskCompletion(state);
 const input=request({entryId:"plan-event:weekly:2026-12-01"}),p=previewScheduleShift(state,"A",input,now);
 assert.equal(p.retained,1);const next=applyScheduleShift(state,"A",input,p.token,{now}).state;
 const entries=studyScheduleEntries(next,"2026-11-30","2026-12-20").filter(e=>e.kind==="event");
 assert.equal(entries.find(e=>e.date==="2026-12-08").executed,true);assert.equal(entries.filter(e=>e.taskId==="a").length,1);assert.equal(entries.find(e=>e.taskId==="a").date,"2026-11-30");assert.equal(entries.find(e=>e.taskId==="c").date,"2026-12-01");assert.deepEqual(source(next),source(state));
}
{
 const state=fixture(),original=course(state),raw=source(state);raw.planEvents=structuredClone(original.planEvents);raw.weeklyRules=structuredClone(original.weeklyRules);state.degreePlan=null;
 const input=request(),p=previewScheduleShift(state,"progress-raw",input,now),next=applyScheduleShift(state,"progress-raw",input,p.token,{now}).state;
 assert.equal(next.semesters[0].courses.length,1);assert.equal(next.semesters[0].courses[0].planEvents[0].date,"2026-11-30");assert.equal(next.semesters[0].courses[0].categories[0].tasks[0].note,"Private A");
 assert.deepEqual(next.timer,state.timer);
}
{
 const state=fixture({rules:false});course(state).tasks=[{id:"legacy",title:"Old task",group:"Practice",hours:4,date:"2026-12-01",startTime:"09:00",endTime:"11:00",done:false,note:"Old note",attachments:[{name:"old.pdf",data:"old"}]}];course(state).courseId="";course(state).planEvents=[];state.semesters=[];
 const input={entryId:"plan-task:legacy",endTaskId:"legacy",date:"2026-12-02",startTime:"10:00"},p=previewScheduleShift(state,"A",input,now),next=applyScheduleShift(state,"A",input,p.token,{now}).state;
 const tasks=next.semesters.flatMap(s=>s.courses.flatMap(c=>c.categories.flatMap(g=>g.tasks)));
 assert.equal(tasks.filter(t=>t.id==="legacy").length,1);assert.equal(tasks.find(t=>t.id==="legacy").note,"Old note");assert.deepEqual(tasks.find(t=>t.id==="legacy").attachments,[{name:"old.pdf",data:"old"}]);
 const entries=studyScheduleEntries(next,"2026-12-01","2026-12-03").filter(e=>e.taskId==="legacy");assert.equal(entries.length,1);assert.equal(entries[0].date,"2026-12-02");assert.equal(entries[0].startTime,"10:00");
}
{
 const state=fixture(),input=request(),preview=previewScheduleShift(state,"A",input,now),updated=applyScheduleShift(state,"A",input,preview.token,{now}).state;
 source(updated).categories[0].tasks[0].note="Latest private note";source(updated).categories[0].tasks[0].attachments.push({name:"latest.pdf",data:"new"});source(updated).note="Latest course note";updated.semesters[0].note="Latest stage note";
 const restored=preserveScheduleShiftNotes(structuredClone(state),updated);
 assert.equal(source(restored).categories[0].tasks[0].note,"Latest private note");assert.equal(source(restored).categories[0].tasks[0].attachments.length,2);assert.equal(source(restored).note,"Latest course note");assert.equal(restored.semesters[0].note,"Latest stage note");assert.equal(course(restored).planEvents[0].date,"2026-12-01");
}
{
 const state=fixture({rules:false});Object.assign(course(state).planEvents[0],{startTime:"20:00",endTime:"",hours:4});
 const input=request({endTaskId:"a",date:"2026-12-02",startTime:"20:00"}),p=previewScheduleShift(state,"A",input,now);
 assert.equal(p.invalid,false);assert.equal(p.rows[0].endTime,"24:00");
 const moved=applyScheduleShift(state,"A",input,p.token,{now}).state;assert.equal(course(moved).planEvents[0].endTime,"");assert.equal(course(moved).planEvents[0].hours,4);
}
console.log("PASS range adjustment: progress order not title, local forward/backward moves, saved slots/rules, missing tail, explicit conflict confirmation, stale protection, split/repeated sessions, protected completions/fixed/executed/actuals, unchanged notes and atomic history");
