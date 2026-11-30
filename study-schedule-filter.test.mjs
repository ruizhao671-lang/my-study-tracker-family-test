import assert from "node:assert/strict";
import {scheduleCourseGroups,toggleScheduleCourses,normalizeScheduleSelection,matchesScheduleCourses,schedulePeriodName} from "./public/study-schedule-filter.js";
import {studyCalendarWeek,studyWeekLabel,monthTaskWeeks} from "./public/study-plan-core.js";
const state={semesters:[{id:"s",courses:[
 {id:"a",name:"A",categories:[{id:"cat",name:"Tasks",tasks:[{id:"t",title:"Read",weekOf:"2026-11-30",planBlockId:"break",done:false,note:"Do not alter",detail:"02.11.2026"}]}]},
 {id:"b",name:"B",categories:[]},{id:"loose",name:"Independent",categories:[]}
]}],degreePlan:{examSource:"tum-ei",blocks:[
{id:"lecture",kind:"lecture",name:"WS · Vorlesungszeit",start:"2026-10-12",end:"2027-02-05"},
{id:"break",kind:"break",name:"WS · Vorlesungsfreie Zeit",start:"2027-02-06",end:"2027-04-11"},
{id:"empty",name:"Future",start:"2027-06-01",end:"2027-06-30"}],
modules:[{courses:[{id:"A",name:"A",courseId:"a",blockId:"lecture",tasks:[],planEvents:[]},{id:"B",name:"B",courseId:"b",blockId:"break",tasks:[],planEvents:[]}]}]},timer:{sessions:[],calendarItems:[]}};
const before=JSON.stringify(state),groups=scheduleCourseGroups(state);
assert.deepEqual(groups.map(g=>[g.id,g.courses.map(c=>c.id)]),[["lecture",["A"]],["break",["A","B"]],["empty",[]],["__unassigned",["progress-loose"]]]);
assert.equal(schedulePeriodName(groups[0].block),"WS · 上课期间");assert.equal(schedulePeriodName(groups[1].block,true),"WS · Semester break");
let selection=toggleScheduleCourses(state,[],["A"],true);assert.deepEqual(selection,["A"]);
selection=toggleScheduleCourses(state,selection,["A","B"],true);assert.deepEqual(selection,["A","B"]);
selection=toggleScheduleCourses(state,selection,["A"],false);assert.deepEqual(selection,["B"]);
assert.equal(matchesScheduleCourses(selection,"A"),false);assert.equal(matchesScheduleCourses(null,""),true);
assert.deepEqual(toggleScheduleCourses(state,null,["A","B"],false),["progress-loose"]);
assert.equal(toggleScheduleCourses(state,["A","B"],["progress-loose"],true),null,"Selecting all is a dynamic all-courses view");
assert.deepEqual(normalizeScheduleSelection(state,["A","missing","A"]),["A"]);
assert.deepEqual(monthTaskWeeks(state,"2026-11",[]),[]);
assert.equal(monthTaskWeeks(state,"2026-11",["A","B"])[0].count,1,"Multiple selected courses never duplicate tasks");
const plan=state.degreePlan;
assert.equal(studyCalendarWeek("2026-11-30",plan).periodWeek,8);
assert.equal(studyCalendarWeek("2027-01-01",plan).isoWeek,53);
assert.equal(studyCalendarWeek("2027-01-01",plan).periodWeek,12);
assert.equal(studyCalendarWeek("2027-01-04",plan).periodWeek,13);
assert.equal(studyCalendarWeek("2027-02-06",plan).periodWeek,1,"The week containing a period start is week 1");
assert.equal(studyCalendarWeek("2027-02-08",plan).periodWeek,2);
assert.equal(studyCalendarWeek("2027-03-02",{examSource:"tum-ei"}).periodWeek,5,"Official fallback includes the semester break");
assert.equal(studyCalendarWeek("2027-03-02",plan).teachingWeek,null,"A break is not a lecture week");
assert.equal(studyCalendarWeek("2026-11-30",{}).periodWeek,null,"Never invent another university's week number");
const custom={...plan,blocks:[...plan.blocks,{id:"custom",name:"My interval",start:"2026-11-25",end:"2026-12-15"}]};
assert.equal(studyCalendarWeek("2026-11-30",custom).periodWeek,2,"Specific user intervals override broader official periods");
assert.equal(studyCalendarWeek("2026-12-15",custom).periodWeek,4);
assert.equal(studyCalendarWeek("2026-12-16",custom).periodWeek,10,"Interval end is respected");
assert.equal(studyCalendarWeek("2026-11-03",{blocks:[{name:"Custom",start:"2026-11-02",end:"2026-11-13"}]}).periodWeek,1,"Custom periods need no lecture kind");
assert.ok(studyWeekLabel("2027-02-08",plan).includes("第 2 周 · KW 6 · 2027 · 假期"));
assert.ok(!studyWeekLabel("2026-11-30",plan).includes("校历第"));
assert.ok(studyWeekLabel("2026-11-30",plan,true).includes("Week 8 · KW 49"));
assert.equal(JSON.stringify(state),before,"Grouping, selecting and week labels do not edit user data");
const personal=structuredClone(state);personal.semesters[0].name="我的第五学期";
personal.semesters.push({id:"old",name:"我的第四学期",courses:[{id:"old-a",name:"A",categories:[]}]});
personal.degreePlan.modules[0].courses.push({id:"catalog",name:"Lineare Algebra",courseId:"",tasks:[],exams:[]});
const personalBefore=JSON.stringify(personal),stageGroups=scheduleCourseGroups(personal,"stage");
assert.deepEqual(stageGroups.map(g=>[g.id,g.courses.map(c=>c.id)]),[["stage:s",["A","B","progress-loose"]],["stage:old",["progress-old-a"]],["__unassigned",["catalog"]]]);
assert.deepEqual(stageGroups[0].references.map(b=>b.id),["lecture","break"]);
assert.equal(stageGroups[2].pool,true);
personal.degreePlan.modules[0].courses[0].blockId="break";
assert.deepEqual(scheduleCourseGroups(personal,"stage")[0].courses.map(c=>c.id),["A","B","progress-loose"],"Changing a planning period never changes the user's personal course stage");
personal.degreePlan.modules[0].courses[0].blockId="lecture";
assert.equal(JSON.stringify(personal),personalBefore,"Grouping performs no date/name-based merging or migration");
console.log("PASS grouped course selections and period weeks: task/course block membership, independent courses, union/deselection, no duplicates/writes, official breaks, custom overrides, boundaries, Christmas and ISO year changes");
