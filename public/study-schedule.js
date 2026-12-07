import {attachScheduleShift} from "./study-shift-editor.js";
import {normalizeCalendarZoom,calendarElementScale,resizedCalendarZoom} from "./study-calendar-zoom.js";
import {layoutCalendarBlocks} from "./study-calendar-layout.js";
import {scheduleCourses,findScheduleCourse} from "./study-workspace.js";
import {openWeeklyPlanner} from "./study-batch-editor.js";
import {scheduleDropTime,createScheduleDragFeedback} from "./study-drag-preview.js";
import {renderScheduleCourseFilter,bindScheduleCourseFilter,matchesScheduleCourses,normalizeScheduleSelection} from "./study-schedule-filter.js";
import { studyEntryStatus, studyExamEntries, studyPlanFocusDate, studyScheduleEntries, courseStudyTasks, taskActualHours, addPlanDays, planWeek, studySessionHours,studyTaskItems,studyTaskWindow,studyCalendarEntries,monthTaskWeeks,studyWeekLabel,eventSchedulingMode,taskSchedulingMode,studySchedulePeriod,shiftStudyScheduleDate,studyMonthEntries,studyCalendarWeek,studyWeekNumber } from "./study-plan-core.js";
const SCHEDULE_VERSION="2026.12.07.1";
const en=()=>window.studyI18n?.getLanguage?.()==="en";
const w=(zh,english)=>en()?english:zh;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const number=n=>new Intl.NumberFormat(en()?"en-GB":"zh-CN",{maximumFractionDigits:2}).format(n);
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const clock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const typeLabel=e=>e.kind==="exam"?w("考试","Exam"):e.kind==="task"?w("学习任务","Study task"):({class:w("上课","Class"),workshop:"Workshop",reminder:w("事项","Calendar item"),deadline:w("截止","Deadline"),milestone:w("重要日期","Milestone"),study:w("学习时段","Study session")})[e.type];
const btn=(label,action)=>`<button class="btn secondary" type="button" data-schedule="${action}">${esc(label)}</button>`;
const cancellable=e=>movable(e)||Boolean(e?.taskId&&canExecute(e));
const movable=e=>!["exam","calendar"].includes(e.kind)&&!["milestone","deadline","reminder"].includes(e.type)&&e.schedulingMode!=="fixed";
const canExecute=e=>e.kind==="task"?Boolean(e.date):["study","class","workshop"].includes(e.type);

export function calendarNames(e){
  const course=e.course?.name||e.courseName||w("独立事项","Independent item");
  const category=e.taskGroup||e.group||e.categoryName||typeLabel(e)||w("学习安排","Study plan");
  const task=(e.kind==="task"||e.sourceTask?e.title:e.taskTitle||e.taskName||e.title)||"";
  return {course,category,task:task===category?"":task};
}
function calendarTooltip(e){
  const n=calendarNames(e);
  return [n.course,n.category,n.task,[e.date,e.startTime&&(e.startTime+(e.endTime?"–"+e.endTime:"")),studySessionHours(e)>0?number(studySessionHours(e))+" h":""].filter(Boolean).join(" · "),e.location,e.detail,e.taskDetail].filter((value,index,all)=>value&&all.indexOf(value)===index).join("\n");
}
function calendarNameMarkup(e,{month=false}={}){
  const n=calendarNames(e);
  return `<span class="calendar-course-name">${esc(n.course)}</span><span class="calendar-category-name">${e.schedulingMode==="fixed"?"🔒 ":""}${esc(n.category)}</span>${!month&&n.task?`<span class="calendar-task-name">${esc(n.task)}</span>`:""}`;
}
const taskPath=e=>[e.group||e.taskGroup,e.kind==="task"||e.sourceTask?e.title:e.taskTitle].filter(Boolean).join(" · ");
export const calendarStatusClass=e=>"study-status-"+studyEntryStatus(e);
export function calendarStatusBadge(e,compact=false){
  const status=studyEntryStatus(e),content=e.contentTask||(e.kind==="task"&&!e.date)||e.sourceTask;
  const label=status==="complete"?w("已完成","Completed"):
    status==="overdue"?(content?w("已过期未完成","Overdue task"):compact?w("已过期","Overdue"):w("已过期未完成","Overdue task")):
    status==="exam"?w("考试","Exam"):status==="record"?w("实际计时","Actual time"):status==="date"?w("重要日期","Key date"):
    (content?w("内容待完成","Task pending"):!e.date&&!e.weekOf?w("待安排","Unscheduled"):w("待完成","Pending"));
  return `<span class="study-status-badge" data-status-badge>${esc(label)}</span>`;
}
export function renderCalendarLegend(){
  const items=[["complete",w("已完成","Completed")],["overdue",w("已过期未完成","Overdue / missed")],["pending",w("待完成","Pending")],["exam",w("考试","Exam")],["record",w("实际计时（虚线）","Actual time (dashed)")],["date",w("重要日期","Key date")]];
  return `<div class="study-calendar-legend" aria-label="${w("日历颜色说明","Calendar color legend")}">${items.map(([status,label])=>`<span class="study-legend-item study-status-${status}"><i aria-hidden="true"></i>${esc(label)}</span>`).join("")}</div>`;
}

export function renderMonthTaskWeeks(state,month){
  const weeks=monthTaskWeeks(state,month);
  if(!weeks.length)return "";
  return `<div class="timer-task-weeks"><strong>${w("按完成周看任务","Tasks by completion week")}</strong><div>${weeks.map(week=>`<button class="btn secondary" type="button" data-open-study-week="${week.date<month+"-01"?month+"-01":week.date}">${esc(week.date.slice(5).replace("-","/"))} ${w("周","week")} · ${week.count} ${w("项任务","tasks")}</button>`).join("")}</div></div>`;
}

export function calendarOverviewItems(state,date) {
  const exams=studyExamEntries(state,date,date).filter(exam=>!exam.sourceCalendarId).map(exam=>({...exam,
    virtualPlanExam:true,degreeCourseId:exam.course.id,degreeExamId:exam.examId,courseName:exam.course.name,requirements:exam.detail||""}));
  return [...(state.timer?.calendarItems||[]).filter(item=>item.date===date),...planCalendarItems(state,date),...exams];
}

let courseColorIds=[];
export function calendarCourseStyle(course){
  let value=0;for(const char of course?.id||course?.name||"")value=(value*31+char.charCodeAt(0))>>>0;
  const colors=["#386da6","#a35b34","#7854a6","#278778","#b14d7c","#7b7e30","#47748c","#8e6444","#b85e34","#426c43","#aa4488","#4e65ad","#327e92","#8b6535","#725e88","#668337","#a34e4e","#3e7e65","#865d9f","#7f7350"];
  const index=courseColorIds.indexOf(course?.id),color=index<0?colors[value%colors.length]:colors[index]||"hsl("+Math.round(index*137.508%360)+" 45% 38%)";
  return "--study-course-color:"+color+";";
}

function windowText(e){
  const range=e.window||studyTaskWindow(e),parts=[];
  if(range.teachingWeek)parts.push(w("课程第 "+range.teachingWeek+" 周","Course week "+range.teachingWeek));
  if(range.calendar)parts.push(studyWeekNumber(range.calendar,en()));
  if(range.calendar)parts.push("KW "+range.calendar.isoWeek+" · "+range.calendar.isoYear);
  if(range.start||range.end)parts.push([range.start||"…",range.end||"…"].join(" — "));
  return parts.join(" · ")||w("完成范围待定","Completion window TBD");
}

export function planCalendarItems(state,date){
  courseColorIds=scheduleCourses(state).map(c=>c.id);
  return studyScheduleEntries(state,date,date).filter(e=>e.date===date).map(e=>{
    const task=e.taskId?courseStudyTasks(e.course,state.semesters).find(t=>t.id===e.taskId):null;
    return {...e,done:task?.done??e.done,canonical:task?.canonical??e.canonical,executionAvailable:canExecute(e),statusEndTime:e.endTime||"",planType:e.type,type:"study",title:[e.course.name,taskPath(e),e.kind==="task"||e.sourceTask?"":e.title].filter(Boolean).join(" · "),degreeCourseId:e.course.id,
      endTime:e.endTime||(e.startTime&&studySessionHours(e)>0&&minutes(e.startTime)+studySessionHours(e)*60<1440?clock(Math.round(minutes(e.startTime)+studySessionHours(e)*60)):""),details:e.detail||"",privatePlanTask:true};
  });
}

// One timetable owns view preferences; tasks and records come from the existing workspace.
export function createStudySchedule({surface="timer"}={}){
let size={width:0,height:0},sizeObserver=null,expanded=false;
const viewports=new Map();
let zoom=1,canvasWidth=0,canvasMode="",canvasExpanded=false,lastWindowWidth=0,resizeCleanup=null;
try{const saved=localStorage.getItem("study-tracker-calendar-zoom-v1");if(saved)zoom=normalizeCalendarZoom(saved);}catch{}
const saveZoom=()=>{try{localStorage.setItem("study-tracker-calendar-zoom-v1",String(zoom));}catch{}};
function renderTaskShelf(items){
  const tasks=items.filter(e=>!e.done&&!e.allocations.length);
  const groups=new Map();
  for(const task of tasks){
    if(!groups.has(task.course.id))groups.set(task.course.id,{course:task.course,categories:new Map()});
    const categories=groups.get(task.course.id).categories,name=task.group||w("未分组","Uncategorized");
    if(!categories.has(name))categories.set(name,[]);categories.get(name).push(task);
  }
  return `<section class="schedule-flexible" data-unschedule="true"><div class="plan-section-title"><h3>${w("待安排任务","Unscheduled tasks")} · ${tasks.length}</h3>${btn(w("分类每周安排","Schedule category weekly"),"weekly-category")}</div>
    <p class="degree-help">${w("拖到日历，或点「安排时间」。排好就从这里移走；拖回来可取消安排。","Drag onto the calendar or choose Schedule. Scheduled tasks leave this area; drag a session back to cancel it.")}</p>
    <label class="task-drop-duration">${w("每次拖入安排","Duration when dropping")}<input class="input" data-drop-hours type="number" min=".25" max="12" step=".25" value="${dropHours}">h</label>
    <div class="schedule-flexible-grid" data-unschedule="true">${[...groups.values()].map(group=>`<details class="task-shelf-course" data-key="${esc("shelf-course:"+group.course.id)}" data-initial-open><summary><span class="shelf-chevron" aria-hidden="true">▸</span><h4 style="${calendarCourseStyle(group.course)}">${esc(group.course.name)}</h4><small>${[...group.categories.values()].reduce((n,list)=>n+list.length,0)} ${w("项","tasks")}</small></summary>${[...group.categories].map(([name,children])=>`<details class="task-shelf-category" data-task-category="${esc(name)}" data-key="${esc("shelf-category:"+group.course.id+":"+(children[0].categoryId||name))}" data-initial-open><summary ${children.some(e=>e.schedulingMode!=="fixed")&&children[0].categoryId?`draggable="true" data-weekly-drag data-weekly-course="${esc(group.course.id)}" data-weekly-category="${esc(children[0].categoryId)}"`:""}><span class="shelf-chevron" aria-hidden="true">▸</span><h5>${esc(name)}</h5><small>${children.length} ${w("项","tasks")}</small>${children.some(e=>e.schedulingMode!=="fixed")&&children[0].categoryId?`<button class="btn secondary weekly-category-button" type="button" data-weekly-open data-weekly-course="${esc(group.course.id)}" data-weekly-category="${esc(children[0].categoryId)}">${w("每周安排","Schedule weekly")}</button>`:""}</summary><div class="task-group-grid">${children.sort((a,b)=>a.title.localeCompare(b.title,"en",{numeric:true})).map(e=>`<article class="schedule-event plan-task task-brick ${focusTaskId&&e.taskId===focusTaskId?"is-focused":""}" data-task-source="${esc(e.taskId)}" data-entry="${esc(e.id)}" draggable="${e.schedulingMode!=="fixed"}" style="${calendarCourseStyle(e.course)}">
      <div class="task-brick-head"><button type="button" class="task-mode-button" data-task-mode>${e.schedulingMode==="fixed"?w("🔒 固定时间待定","🔒 Fixed · time TBD"):w("自由安排","Flexible")} ▾</button><label class="task-brick-done"><input type="checkbox" data-task-done>${w("完成","Done")}</label></div>
      <strong>${esc(taskPath(e))}</strong><button class="task-window-label" type="button" data-task-window>${esc(windowText(e))} ✎</button>
      <small>${w("预计 ","Estimated ")}${e.hours==null?w("未估算","Unknown"):number(e.hours)+" h"} · ${w("实际 ","Actual ")}${number(e.actualHours)} h</small>
      <div class="task-brick-actions"><button class="btn secondary" type="button" data-plan-task-time>${w("安排时间","Schedule")}</button><button class="btn secondary" type="button" data-edit-task>${w("编辑","Edit")}</button><button class="btn secondary task-delete" type="button" data-delete-task>${w("删除","Delete")}</button></div>
      ${e.schedulingMode!=="fixed"?`<span class="task-drag-hint" aria-hidden="true">⠿ ${w("拖到日历","Drag onto calendar")}</span>`:""}
    </article>`).join("")}</div></details>`).join("")}</details>`).join("")||`<div class="plan-empty">${w("没有待安排任务。已安排的任务在日历里，已完成的可到学习进度查看。","No unscheduled tasks. Find scheduled tasks on the calendar and completed tasks in learning progress.")}</div>`}</div></section>`;
}

let selectedDate=today(),filter="",selectedCourses=null,coursePickerOpen=false,coursePickerExtraOpen=false,courseGrouping="stage",mode="week",dragging="",dropHours=2,focusTaskId="";
function selectStudySchedule(courseId="",date="",{view="week",taskId="",stageId=""}={}){
  filter=courseId;selectedCourses=courseId?[courseId]:null;
  if(!courseId&&stageId){const state=window.studyTrackerBridge.getState(),ids=new Set(state.semesters.find(s=>s.id===stageId)?.courses.map(c=>c.id)||[]);selectedCourses=scheduleCourses(state).filter(c=>ids.has(c.courseId)).map(c=>c.id);}
  coursePickerOpen=false;selectedDate=date||today();mode=["month","week","day"].includes(view)?view:"week";focusTaskId=taskId;
}

function renderScheduleMonth(state,first,last,entries,sessions){
  const gridStart=planWeek(first),gridEnd=addPlanDays(planWeek(last),6),count=1+Math.round((Date.parse(gridEnd)-Date.parse(gridStart))/86400000);
  const weeks=new Map(monthTaskWeeks(state,first.slice(0,7),selectedCourses).map(week=>[week.date,week.count]));
  const localDate=time=>{const date=new Date(time);return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");};
  const days=new Map();
  for(const entry of entries){if(!entry.date)continue;if(!days.has(entry.date))days.set(entry.date,[]);days.get(entry.date).push(entry);}
  for(const items of days.values())items.sort((a,b)=>(a.startTime||"").localeCompare(b.startTime||"")||a.title.localeCompare(b.title));
  const actual=new Map();for(const session of sessions){const date=localDate(session.startAt);if(!actual.has(date))actual.set(date,[]);actual.get(date).push(session);}
  let cells=`<div class="schedule-month-weekday month-kw-head">${w("周次","Week")}</div>`+Array.from({length:7},(_,i)=>`<div class="schedule-month-weekday">${esc(new Intl.DateTimeFormat(en()?"en-GB":"zh-CN",{weekday:"short"}).format(new Date(addPlanDays("2026-11-23",i)+"T12:00:00")))}</div>`).join("");
  for(let i=0;i<count;i++){
    const date=addPlanDays(gridStart,i),outside=date<first||date>last;
    if(i%7===0){const reference=Array.from({length:7},(_,n)=>addPlanDays(date,n)).find(d=>studyCalendarWeek(d,state.degreePlan).periodWeek)||date,week=studyCalendarWeek(reference,state.degreePlan);cells+=`<button class="schedule-month-week" type="button" data-month-week="${date}" title="${esc(studyWeekLabel(reference,state.degreePlan,en()))}"><b>KW ${week.isoWeek}</b><span data-period-week>${esc(studyWeekNumber(week,en()))}</span>${week.isoYear!==Number(first.slice(0,4))?`<small>${week.isoYear}</small>`:""}${weeks.get(date)?`<small>${weeks.get(date)} ${w("任务","tasks")}</small>`:""}</button>`;}
    const events=outside?[]:days.get(date)||[];
    cells+=`<div class="schedule-month-day ${outside?"is-outside":""} ${date===today()?"is-today":""}" data-month-date="${date}" ${outside?"":'data-drop-date="'+date+'"'}>
      <button type="button" class="schedule-month-date" data-day="${date}" aria-label="${date} · ${w("查看日视图","Open day view")}">${Number(date.slice(8))}</button>
      <div class="schedule-month-events">${events.map(e=>{const title=calendarTooltip(e);return `<div class="schedule-month-entry-wrap" data-entry="${esc(e.id)}" draggable="${cancellable(e)}"><button type="button" class="schedule-month-entry ${calendarStatusClass(e)}" style="${calendarCourseStyle(e.course)}" data-scheduling-mode="${esc(e.schedulingMode||"")}" draggable="${movable(e)}" title="${esc(title)}" aria-label="${esc(title)}">${e.startTime?`<b class="calendar-clock">${esc(e.startTime)}</b>`:""}${calendarNameMarkup(e,{month:true})}</button>${e.kind!=="exam"&&e.kind!=="calendar"?`<button class="schedule-delete-x" type="button" data-delete-calendar aria-label="${e.taskId?w("删除任务","Delete task"):w("删除事项","Delete event")}">×</button>`:""}</div>`;}).join("")}
      </div>
      ${(actual.get(date)||[]).map(record=>`<button class="schedule-month-actual study-status-record" type="button" data-actual-date="${date}" data-actual-record="${esc(record.id)}" title="${esc([record.courseName,record.categoryName,record.taskName,date,record.note].filter(Boolean).join("\n"))}">${calendarNameMarkup({...record,type:"study"},{month:true})}<b class="calendar-clock">${w("实际","Actual")} ${number(record.durationMs/3600000)} h</b></button>`).join("")}</div>`;
  }
  return `<div class="schedule-month" aria-label="${w("学习时间表月视图","Monthly study timetable")}">${cells}</div><p class="schedule-month-help">${w("点击日期看具体时段。KW 旁的第几周按所在时间区间计算，上课期间和假期分别计数；任务数只统计所选课程。","Click a date for time slots. Week numbers follow the current study period or break; task counts use the selected courses.")}</p>`;
}

function renderStudySchedule(state){
  const courses=scheduleCourses(state);courseColorIds=courses.map(c=>c.id);
  selectedCourses=normalizeScheduleSelection(state,selectedCourses);filter=selectedCourses?.length===1?selectedCourses[0]:"";
  const {first,last,dates}=studySchedulePeriod(selectedDate,mode);
  const taskDetails=new Map(state.semesters.flatMap(stage=>stage.courses.flatMap(course=>course.categories.flatMap(category=>category.tasks.map(task=>[task.id,task.detail])))));
  const entries=(mode==="month"?studyMonthEntries(state,first,last):studyCalendarEntries(state,first,last)).filter(e=>matchesScheduleCourses(selectedCourses,e.course.id)).map(e=>({...e,taskDetail:taskDetails.get(e.taskId)||""})),allTasks=studyTaskItems(state,first,last).filter(e=>matchesScheduleCourses(selectedCourses,e.course.id)),plans=entries.filter(canExecute),weekPlans=plans.filter(e=>e.date||e.weekOf);
  const localDate=time=>{const d=new Date(time);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
  const sessions=(state.timer?.sessions||[]).filter(s=>localDate(s.startAt)>=first&&localDate(s.startAt)<=last&&(selectedCourses===null||courses.some(c=>c.courseId===s.courseId&&matchesScheduleCourses(selectedCourses,c.id)))).map(record=>{
    const raw=state.semesters.flatMap(stage=>stage.courses).find(c=>c.id===record.courseId),category=raw?.categories.find(c=>c.id===record.categoryId||c.tasks.some(t=>t.id===record.taskId)),task=category?.tasks.find(t=>t.id===record.taskId);
    return {...record,courseName:record.courseName||raw?.name,categoryName:record.categoryName||category?.name,taskName:record.taskName||task?.title};
  });
  const unfinished=allTasks.filter(e=>!e.done&&(e.bucket==="current"||e.allocations.some(slot=>slot.date>=first&&slot.date<=last))),unestimated=unfinished.filter(e=>e.hours==null).length;
  const timed=entries.filter(e=>e.date&&e.startTime);
  const begin=Math.min(8,...timed.map(e=>Math.floor(minutes(e.startTime)/60)),...sessions.map(s=>new Date(s.startAt).getHours()));
  const end=Math.min(24,Math.max(20,...timed.map(e=>Math.ceil((e.endTime?minutes(e.endTime):minutes(e.startTime)+Math.max(.5,studySessionHours(e)||.5)*60)/60)),...sessions.map(s=>new Date(s.endAt).getHours()+1))),height=(end-begin)*56;
  const execution=(e,compact=false)=>canExecute(e)?`<label class="schedule-execution"><input type="checkbox" data-schedule-execute ${e.executed?"checked":""}>${w("完成","Done")}</label>`:"";
  function card(e,style=""){
    return `<article class="schedule-event ${esc(e.kind==="task"?"plan-task":e.type)} ${e.done?"done":""} ${e.executed?"executed":""} ${calendarStatusClass(e)} ${focusTaskId&&e.taskId===focusTaskId?"is-focused":""}" draggable="${cancellable(e)}" data-scheduling-mode="${esc(e.schedulingMode||"")}" data-study-status="${studyEntryStatus(e)}" data-task-source-id="${esc(e.taskId||"")}" data-entry="${esc(e.id)}" style="${calendarCourseStyle(e.course)}${style}">
      ${e.kind!=="exam"&&e.kind!=="calendar"?`<button type="button" class="schedule-delete-x" data-delete-calendar title="${e.taskId?w("删除任务","Delete task"):w("删除事项","Delete event")}" aria-label="${e.taskId?w("删除任务","Delete task"):w("删除事项","Delete event")}">×</button>`:""}${movable(e)?`<button type="button" class="schedule-drag-grip" data-drag-entry draggable="true" aria-label="${w("拖动此时段","Drag this session")}">⠿</button>`:""}<button class="schedule-event-open" type="button" title="${esc(calendarTooltip(e))}" aria-label="${esc(calendarTooltip(e))}">${calendarNameMarkup(e)}<b class="calendar-clock">${esc(e.startTime?e.startTime+(e.endTime?"–"+e.endTime:""):e.period||(e.date?w("全天","All day"):w("待安排","Unscheduled")))}${studySessionHours(e)>0?" · "+number(studySessionHours(e))+" h":""}</b></button>${calendarStatusBadge(e,true)}${execution(e,true)}${movable(e)&&canExecute(e)&&e.date&&e.startTime?`<button type="button" draggable="false" class="schedule-resize" data-resize-entry aria-label="${w("拖动调整时长；也可点击时段编辑","Drag to resize, or click the session to edit")}"></button>`:""}
      ${e.kind==="task"&&!e.date?`<button class="btn secondary" type="button" data-plan-task-time>${w("安排学习时段","Plan a study session")}</button>`:""}</article>`;
  }
  return `<section class="study-schedule ${mode==="month"?"is-month-view":""} ${expanded?"calendar-expanded":""} ${window.studyTrackerBridge?.getDegreeWorkspace?.()?.editable===false?"is-readonly":""}" data-calendar-surface="${surface}"><header class="schedule-controls"><div>${btn("‹","prev")}${btn(w("今天","Today"),"today")}${btn("›","next")}</div><div class="schedule-week-heading"><strong>${mode==="month"?esc(new Intl.DateTimeFormat(en()?"en-GB":"zh-CN",{year:"numeric",month:"long"}).format(new Date(first+"T12:00:00"))):first+" — "+last}</strong><small data-calendar-week>${mode==="month"?w("点击日期查看具体时段","Click a date for time slots"):esc(studyWeekLabel(selectedDate,state.degreePlan,en(),{dates:false}))}</small></div><div class="schedule-view-switch">${[["month",w("月视图","Month")],["week",w("周视图","Week")],["day",w("日视图","Day")]].map(([value,label])=>`<button class="btn secondary" type="button" data-schedule="${value}" aria-pressed="${mode===value}">${label}</button>`).join("")}</div>
    ${renderScheduleCourseFilter(state,selectedCourses,coursePickerOpen,courseGrouping,coursePickerExtraOpen)}
    <label>${w("跳到日期","Go to date")}<input class="input" type="date" data-schedule-date value="${selectedDate}"></label>${filter?btn(w("课程任务","Course tasks"),"edit-course"):""}${btn(w("+ 安排学习时段","＋ Plan study session"),"new-session")}<small class="schedule-version" data-schedule-version title="${w("当前载入的时间表版本","Loaded timetable version")}">v${SCHEDULE_VERSION}</small></header>
    <div class="schedule-summary"><span>${mode==="month"?w("本月计划","Planned this month"):w("本周 / 当日计划","Planned this period")}<b>${number(weekPlans.reduce((n,e)=>n+studySessionHours(e),0))} h</b></span><span>${w("已完成计划时段","Completed plan sessions")}<b>${weekPlans.filter(e=>e.executed).length} / ${weekPlans.length}</b></span><span>${w("实际学习计时","Actual study time")}<b>${number(sessions.reduce((n,s)=>n+s.durationMs/3600000,0))} h</b></span><span>${mode==="month"?w("本月未完成内容任务预计用时","Incomplete content task estimates this month"):w("未完成内容任务预计用时","Incomplete content task estimates")}<b>${number(unfinished.reduce((n,e)=>n+(e.hours??0),0))} h${unestimated?" + "+unestimated+" "+w("项未估算","unestimated"):""}</b></span></div>
    <p class="degree-help">${w("彩色块是计划，虚线块是实际计时。勾选完成会同步学习进度；计时不会自动完成任务。","Colored blocks are plans; dashed blocks are actual time. Completion syncs with learning progress; timing never completes a task automatically.")}</p>
    ${renderCalendarLegend()}<p class="course-color-note">${w("每门课用不同顶边颜色；侧边与状态文字表示是否完成。","Each course has a different top color; side colors and labels show status.")}</p>
    <div class="schedule-workspace"><aside class="schedule-plan-list">${renderTaskShelf(allTasks)}</aside>
    <section class="calendar-resize-frame" style="${!expanded&&size.width?"width:"+size.width+"px;":""}${!expanded&&size.height?"height:"+size.height+"px;":""}"><div class="calendar-size-tools"><small>${w("拖动右下角，文字与格子同步缩放","Drag the corner to scale text and cells together")}</small><div class="calendar-zoom-controls" role="group" aria-label="${w("日历内容缩放","Calendar content zoom")}"><button class="btn secondary" type="button" data-calendar-zoom-step="-1" aria-label="${w("缩小日历内容","Zoom out")}">−</button><output data-calendar-zoom-label aria-live="polite">${Math.round(zoom*100)}%</output><button class="btn secondary" type="button" data-calendar-zoom-step="1" aria-label="${w("放大日历内容","Zoom in")}">＋</button></div>${btn(expanded?w("退出全屏","Exit full screen"):w("全屏日历","Full-screen calendar"),"expand-calendar")}${btn(w("还原大小","Reset size"),"reset-calendar")}</div>${mode==="month"?`<div class="schedule-scroll schedule-month-scroll"><div class="calendar-canvas" data-calendar-canvas data-calendar-zoom="${zoom}" style="zoom:${zoom}">${renderScheduleMonth(state,first,last,entries,sessions)}</div></div>`:`<div class="schedule-scroll"><div class="calendar-canvas" data-calendar-canvas data-calendar-zoom="${zoom}" style="zoom:${zoom}"><div class="schedule-table" style="--days:${dates.length};min-width:${dates.length===1?300:850}px">
      <div class="schedule-day-head schedule-axis">${w("时间","Time")}</div>${dates.map(d=>`<button class="schedule-day-head ${d===today()?"is-today":""}" data-day="${d}" type="button">${esc(new Intl.DateTimeFormat(en()?"en-GB":"zh-CN",{weekday:"short",month:"numeric",day:"numeric"}).format(new Date(d+"T12:00:00")))}</button>`).join("")}
      <div class="schedule-all-day schedule-axis">${w("全天","All day")}</div>${dates.map(d=>`<div class="schedule-all-day" data-drop-date="${d}">${entries.filter(e=>e.date===d&&!e.startTime).map(e=>card(e)).join("")}</div>`).join("")}
      <div class="schedule-axis schedule-hours" style="height:${height}px">${Array.from({length:end-begin},(_,i)=>`<span style="top:${i*56}px">${clock((begin+i)*60)}</span>`).join("")}</div>
      ${dates.map(d=>{
        const planned=entries.filter(e=>e.date===d&&e.startTime).map(e=>{
          const start=minutes(e.startTime),end=Math.min(1440,e.endTime?minutes(e.endTime):start+Math.max(.5,studySessionHours(e)||.5)*60);
          return {e,start,end,visualEnd:Math.max(end,start+73*60/56)};
        });
        const recorded=sessions.filter(s=>localDate(s.startAt)===d).map(s=>{
          const st=new Date(s.startAt),et=new Date(s.endAt),start=st.getHours()*60+st.getMinutes(),end=localDate(s.endAt)>d?1440:et.getHours()*60+et.getMinutes()+et.getSeconds()/60;
          const raw=state.semesters.flatMap(stage=>stage.courses).find(c=>c.id===s.courseId),category=raw?.categories.find(c=>c.id===s.categoryId||c.tasks.some(t=>t.id===s.taskId)),task=category?.tasks.find(t=>t.id===s.taskId);
          return {record:{...s,courseName:s.courseName||raw?.name,categoryName:s.categoryName||category?.name,taskName:s.taskName||task?.title},start,end,visualEnd:Math.max(end,start+45*60/56)};
        });
        const placed=layoutCalendarBlocks([...planned,...recorded]);
        return `<div class="schedule-day-grid" data-drop-date="${d}" data-start-hour="${begin}" style="height:${height}px">${placed.map(({e,record,start,end,lane,lanes})=>{
          const style=`top:${Math.max(0,(start-begin*60)*56/60)}px;height:${Math.max(record?42:70,(end-start)*56/60-3)}px;left:${lane*100/lanes}%;width:${100/lanes}%;`;
          if(!record)return card(e,style);
          const s=record,title=[s.courseName,s.categoryName,s.taskName,clock(Math.floor(start))+"–"+(end===1440?"24:00":clock(Math.floor(end))),number(s.durationMs/3600000)+" h",s.note].filter(Boolean).join("\n");
          return `<button class="schedule-actual study-status-record" type="button" data-actual-date="${d}" data-actual-record="${esc(s.id)}" title="${esc(title)}" style="${style}">${calendarNameMarkup({...s,type:"study"})}<b class="calendar-clock">${w("实际","Actual")} ${number(s.durationMs/3600000)} h</b></button>`;
        }).join("")}</div>`;

      }).join("")}</div></div></div>`}</section></div>
    </section>`;
}

function bindStudySchedule(panel,{bridge,showDialog,render}){
  const root=panel.querySelector(".study-schedule");if(!root)return;
  const viewport=root.querySelector(".schedule-scroll"),viewportKey=JSON.stringify([selectedDate,mode,selectedCourses]);
  if(viewport){const saved=viewports.get(viewportKey);if(saved){viewport.scrollTop=saved.top;viewport.scrollLeft=saved.left;}viewport.addEventListener("scroll",()=>{viewports.set(viewportKey,{top:viewport.scrollTop,left:viewport.scrollLeft});if(viewports.size>40)viewports.delete(viewports.keys().next().value);},{passive:true});}
  sizeObserver?.disconnect();resizeCleanup?.();
  const frame=root.querySelector(".calendar-resize-frame"),canvas=root.querySelector("[data-calendar-canvas]");
  if(canvas&&viewport){
    if(!canvasWidth||canvasMode!==mode||canvasExpanded!==expanded||lastWindowWidth!==innerWidth){canvasWidth=Math.max(mode==="month"?920:mode==="week"?850:300,viewport.clientWidth);canvasMode=mode;canvasExpanded=expanded;lastWindowWidth=innerWidth;}
    canvas.style.width=canvasWidth+"px";
  }
  function setZoom(value,{persist=true}={}){
    const previous=zoom;zoom=normalizeCalendarZoom(value);
    const x=viewport?.scrollLeft/previous||0,y=viewport?.scrollTop/previous||0;
    if(canvas){canvas.style.zoom=String(zoom);canvas.dataset.calendarZoom=String(zoom);}
    root.querySelector("[data-calendar-zoom-label]").textContent=Math.round(zoom*100)+"%";
    root.querySelectorAll("[data-calendar-zoom-step]").forEach(button=>{button.disabled=Number(button.dataset.calendarZoomStep)<0?zoom<=.5:zoom>=2;});
    if(viewport){viewport.scrollLeft=x*zoom;viewport.scrollTop=y*zoom;}if(persist)saveZoom();
  }
  setZoom(zoom,{persist:false});
  const savedViewport=viewports.get(viewportKey);if(viewport&&savedViewport){viewport.scrollTop=savedViewport.top;viewport.scrollLeft=savedViewport.left;}
  if(frame&&typeof ResizeObserver!=="undefined"){
    let resizing=null;
    const stop=()=>{if(resizing)saveZoom();resizing=null;window.removeEventListener("pointerup",stop);window.removeEventListener("mouseup",stop);};
    resizeCleanup=stop;
    frame.addEventListener("pointerdown",event=>{if(event.target!==frame)return;const r=frame.getBoundingClientRect();if(event.clientX>r.right-24&&event.clientY>r.bottom-24){resizing={width:frame.offsetWidth,height:frame.offsetHeight,zoom};window.addEventListener("pointerup",stop,{once:true});window.addEventListener("mouseup",stop,{once:true});}});
    sizeObserver=new ResizeObserver(()=>{if(resizing){size={width:frame.offsetWidth,height:frame.offsetHeight};setZoom(resizedCalendarZoom(resizing,size),{persist:false});}});sizeObserver.observe(frame);
  }
  const state=bridge.getState(),courses=scheduleCourses(state),dragFeedback=createScheduleDragFeedback(root);
  bindScheduleCourseFilter(root,state,selectedCourses,{grouping:courseGrouping,toggle:open=>{coursePickerOpen=open;},change:(next,{scroll,focus,query,grouping=courseGrouping,extrasOpen=false})=>{
    selectedCourses=next;focusTaskId="";coursePickerOpen=true;courseGrouping=grouping;coursePickerExtraOpen=extrasOpen;render();
    const picker=panel.querySelector("[data-schedule-filter]"),menu=picker.querySelector("[data-course-filter-menu]");menu.scrollTop=scroll;
    const search=picker.querySelector("[data-course-filter-search]");search.value=query||"";search.dispatchEvent(new Event("input",{bubbles:true}));
    const attr=focus.kind==="course"?"data-course-choice":focus.kind==="group"?"data-course-group-choice":focus.kind==="grouping"?"data-course-grouping":"data-course-filter-"+focus.kind;
    [...picker.querySelectorAll("["+attr+"]")].find(el=>!focus.id||el.value===focus.id)?.focus({preventScroll:true});
  }});
  const {first,last}=studySchedulePeriod(selectedDate,mode);
  const items=studyTaskItems(state,first,last);
  const entries=mode==="month"?studyMonthEntries(state,first,last):studyCalendarEntries(state,first,last),find=id=>entries.find(e=>e.id===id)||items.find(e=>e.id===id)||studyScheduleEntries(state,"0001-01-01","9999-12-31").find(e=>e.id===id);
  const patch=(entry,changes)=>bridge.patchStudyScheduleEntry(entry.course.id,entry.id,entry.date||"",changes);
  function deleteTask(task){
    if(!confirm(w("删除任务「"+task.title+"」及它的未来安排？实际计时记录会保留。","Delete "+task.title+" and its future sessions? Actual time records will be kept.")))return;
    bridge.removeCourseStudyTask(task.course.id,task.taskId||task.id);document.querySelector("#degreeDialog")?.close();
  }
  function editTask(task){
    const current=bridge.getDegreeWorkspace(),course=findScheduleCourse(bridge.getState(),task.course.id),taskId=task.taskId||task.id;
    const list=courseStudyTasks(course,current.semesters),original=list.find(t=>t.id===taskId);if(!original)return;
    const field=(label,key,value="",type="text",extra="")=>`<label>${esc(label)}<input class="input" name="${key}" type="${type}" value="${esc(value??"")}" ${extra}></label>`;
    const form=showDialog(w("编辑任务 · ","Edit task · ")+original.title,`
      <div class="degree-fields">${field(w("任务名称","Task name"),"title",original.title,"text","required")}${field(w("分类","Category"),"group",original.group)}${field(w("预计小时（未知可留空）","Estimated hours (optional)"),"hours",original.hours??"","number",'min="0" max="1000" step="any"')}</div>
      <label class="plan-check"><input name="done" type="checkbox" ${original.done?"checked":""}>${w("内容任务已完成","Content task completed")}</label>
      <label>${w("任务说明","Task description")}<textarea class="input" name="detail" rows="3">${esc(original.detail)}</textarea></label>
      <details class="plan-row-details"><summary>${w("完成周次与期限（可选）","Completion week and deadline (optional)")}</summary><div class="degree-fields">
      ${field(w("课程第几周","Course week"),"teachingWeek",original.teachingWeek||"","number",'min="1" max="100"')}
      ${field(w("所属周","Week of"),"weekOf",original.weekOf,"date")}${field(w("范围开始","Window starts"),"windowStart",original.windowStart,"date")}${field(w("范围结束","Window ends"),"windowEnd",original.windowEnd,"date")}${field(w("截止日期","Deadline"),"deadline",original.deadline,"date")}</div></details>
      <p class="degree-help">${w("这里编辑的是学习进度中的同一个任务。具体日期、时刻和固定/自由方式，请点日历时间块修改。","This edits the same progress task. Click its calendar block to change the session time or fixed/flexible mode.")}</p>
      <button class="btn secondary task-delete" type="button" data-delete-editing-task>${w("删除这个任务","Delete this task")}</button>`,data=>{
        const workspace=bridge.getDegreeWorkspace(),target=findScheduleCourse(bridge.getState(),course.id),tasks=courseStudyTasks(target,workspace.semesters),value=tasks.find(t=>t.id===taskId);
        if(!value)throw new Error(w("任务已删除，请重新打开。","This task was removed. Reopen the planner."));
        const hours=data.get("hours")===""?null:Number(data.get("hours"));
        if(hours!==null&&(!Number.isFinite(hours)||hours<0||hours>1000))throw new Error(w("请填写有效的预计小时。","Enter valid estimated hours."));
        const title=String(data.get("title")).trim();if(!title)throw new Error(w("请填写任务名称。","Enter a task name."));
        Object.assign(value,{title,group:data.get("group"),detail:data.get("detail"),hours,done:data.has("done"),doneEdited:data.has("done")!==original.done});
        for(const key of ["weekOf","windowStart","windowEnd","deadline","teachingWeek"])value[key]=data.get(key);
        bridge.saveCourseStudyPlan(target.id,{tasks,events:target.planEvents||[],link:target.courseId||"",range:target.planRange});
      },w("保存任务","Save task"));
    form.querySelector("[data-delete-editing-task]").onclick=()=>deleteTask({...task,title:original.title});
  }
function editWindow(task){
  const field=(label,key,value="",type="date")=>`<label>${esc(label)}<input class="input" name="${key}" value="${esc(value)}" type="${type}"></label>`;
  showDialog(w("任务完成范围 · ","Completion window · ")+task.title,
    `<p class="degree-help">${w("这里只改任务应在哪个范围完成，不会创建或移动日历时段。","This changes when the task should be completed, without creating or moving sessions.")}</p><div class="degree-fields">${field(w("课程周次（可选）","Course week (optional)"),"teachingWeek",task.window.teachingWeek||"","number")}${field(w("所属周（周一）","Week of (Monday)"),"weekOf",task.weekOf)}${field(w("范围开始（可选）","Window starts (optional)"),"windowStart",task.windowStart)}${field(w("范围结束（可选）","Window ends (optional)"),"windowEnd",task.windowEnd)}${field(w("截止日期（可选）","Deadline (optional)"),"deadline",task.deadline)}</div>`,
    data=>{
      const current=bridge.getDegreeWorkspace(),course=findScheduleCourse(bridge.getState(),task.course.id),tasks=courseStudyTasks(course,current.semesters);
      Object.assign(tasks.find(t=>t.id===task.taskId),Object.fromEntries(["teachingWeek","weekOf","windowStart","windowEnd","deadline"].map(key=>[key,data.get(key)])));
      bridge.saveCourseStudyPlan(course.id,{tasks,events:course.planEvents||[],link:course.courseId||"",range:course.planRange});
    });
}
  function openSession(entry=null,plannedTask=null,preset={}){
    if(entry&&bridge.getDegreeWorkspace().editable===false){
      showDialog(w("日历详情","Calendar details"),`<p style="white-space:pre-wrap">${esc(calendarTooltip(entry))}</p>`,()=>{});
      return;
    }
    if(entry?.kind==="calendar"&&bridge.editCalendarEntry){bridge.editCalendarEntry(entry);return;}
    if(entry?.kind==="calendar"){showDialog(w("事项 · ","Calendar item · ")+entry.title,`<p>${esc(entry.date)} ${esc(entry.startTime||w("全天","All day"))}${entry.endTime?"–"+esc(entry.endTime):""}</p><p>${esc(entry.detail||"")}</p>`,()=>bridge.openStudyCalendar(entry.date),w("查看学习计时日历","Open timer calendar"));return;}
    if(entry?.kind==="exam"&&bridge.editCalendarEntry){bridge.editCalendarEntry(entry);return;}
    if(entry?.kind==="exam"){showDialog(w("考试 · ","Exam · ")+entry.title,`<p>${esc(entry.date)} ${esc(entry.startTime||w("具体时间待公布","Time pending"))}${entry.endTime?"–"+esc(entry.endTime):""}</p>${entry.location?`<p>${esc(entry.location)}</p>`:""}<p>${esc(entry.detail||"")}</p><p class="degree-help">${w("考试来自毕业规划或学习计时日历，日历中会单独用紫色标识。","Exams come from the degree planner or timer calendar and are marked in purple.")}</p>`,()=>bridge.openStudyCalendar(entry.date),w("查看学习计时日历","Open timer calendar"));return;}
    let course=courses.find(c=>c.id===(entry?.course.id||plannedTask?.course.id||filter))||courses[0];
    if(!course)return;
    const isTask=entry?.kind==="task",isDeadline=entry?.sourceTask||["milestone","deadline"].includes(entry?.type);
    const field=(label,key,value="",type="text",extra="")=>`<label>${esc(label)}<input class="input" name="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`;
    const initial={title:entry?.title||plannedTask?.title||w("学习时段","Study session"),date:entry?.date||selectedDate,period:entry?.period||"",weekOf:entry?(entry.weekOf||""):(plannedTask?.weekOf||planWeek(selectedDate)),startTime:entry?.startTime||"",endTime:entry?.endTime||"",hours:entry?(isTask?entry.scheduleHours??entry.hours:entry.hours??(entry.startTime&&entry.endTime?studySessionHours(entry):null)):plannedTask?.hours??null,taskLink:entry?.taskSeriesKey?"series:"+entry.taskSeriesKey:entry?.taskId||plannedTask?.taskId||""};
    Object.assign(initial,preset);if(plannedTask&&!Object.hasOwn(preset,"hours"))initial.hours=plannedTask.remainingHours==null?null:plannedTask.remainingHours>0?Math.min(dropHours,plannedTask.remainingHours):dropHours;
    let timerAfterSave=false,linkedTask=null,modeEdited=false,linkEdited=false,shiftEditor=null;
    const form=showDialog(entry?course.name+" · "+entry.title:w("添加学习时段","Add study session"),`<div class="session-editor-intro">${w("只需勾选一次完成，关联任务会同步到学习进度和其他时段。计时单独记录，不会自动完成。","Check completion once to update the linked task in progress and every session. Time is tracked separately and never completes a task automatically.")}</div>
      <div class="session-task-actions">${entry&&!entry.sourceTask?btn(w("取消这个时段，保留任务","Cancel this session, keep task"),"unschedule"):""}<div class="session-task-actions">${btn(w("编辑关联任务","Edit linked task"),"edit-task")}${btn(w("删除关联任务","Delete linked task"),"delete-linked-task")}</div></div>
      <label>${w("所属课程","Course")}<select class="input" name="courseId" ${entry?"disabled":""}>${courses.map(c=>`<option value="${esc(c.id)}" ${c.id===course.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
      ${field(w("安排名称","Time plan"),"title",initial.title,"text",isTask?"readonly":"")}
      ${!isDeadline?`<label>${w("安排方式","Scheduling")}<select class="input" name="schedulingMode"><option value="fixed" ${(entry?.schedulingMode||plannedTask?.schedulingMode)==="fixed"?"selected":""}>${w("固定时间","Fixed time")}</option><option value="flexible" ${(entry?.schedulingMode||plannedTask?.schedulingMode)!=="fixed"?"selected":""}>${w("自由安排","Flexible")}</option></select></label>`:""}
      <div class="degree-fields">${field(w("日期","Date"),"date",initial.date,"date","required")}${field(w("时段备注，例如晚上","Period, e.g. evening"),"period",initial.period)}${field(w("预计小时","Planned hours"),"hours",initial.hours??"","number",'min="0" max="1000" step="any" placeholder="'+w("未估算","Unknown")+'"')}</div>
      <div class="degree-fields">${field(w("开始时间（可选）","Start (optional)"),"startTime",initial.startTime,"time")}${field(w("结束时间（可选）","End (optional)"),"endTime",initial.endTime,"time")}</div>
      ${isTask?"":`<label>${w("关联内容任务（可选）","Content task (optional)")}<select class="input" name="taskLink"></select></label>`}
      <p data-linked-task-label class="session-linked-task"></p>
      ${entry?.repeat?`<p class="degree-help">${w("时间修改只影响本次；完成勾选同步同一任务。整组重复可在课程计划里编辑。","Time edits affect this occurrence; completion updates the shared task. Edit the course plan for the full series.")}</p>`:""}
      <div class="session-task-progress"><label class="plan-check session-execution-check"><input type="checkbox" name="done">${w("完成","Done")}</label>${btn(w("保存并开始计时","Save & start timer"),"task-timer")}</div>
      <details class="plan-row-details"><summary>${w("所属周和详细说明","Flexible week and details")}</summary>${field(w("所属周（日期待定时使用）","Week of (if date TBD)"),"weekOf",initial.weekOf,"date")}<label>${w("说明","Details")}<textarea class="input" name="detail" rows="3">${esc(entry?.detail||"")}</textarea></label></details>
      ${entry&&entry.taskId?btn(w("+ 为这个任务再安排一段","＋ Schedule another session for this task"),"add-task-session"):""}${entry?btn(w("编辑课程任务","Edit course tasks"),"edit-source"):""}`,data=>{
        if(shiftEditor?.active){shiftEditor.save();return;}
        const hours=data.get("hours")===""?null:Number(data.get("hours"));if(hours!==null&&(!Number.isFinite(hours)||hours<0||hours>1000))throw new Error(w("请填写有效的预计小时。","Enter valid planned hours."));
        const values={date:data.get("date"),startTime:data.get("startTime"),endTime:data.get("endTime"),period:data.get("period"),hours,weekOf:data.get("weekOf"),detail:data.get("detail")};
        if(!values.date)throw new Error(w("请选择这个时段的日期；尚未决定时，可取消并将任务留在待安排区。","Choose a date for this session, or cancel to leave the task unscheduled."));
        if(!isTask){values.title=data.get("title");const link=data.get("taskLink")||"";values.taskId=link.startsWith("series:")?"":link;values.taskSeriesKey=link.startsWith("series:")?link.slice(7):"";}
        if(data.has("schedulingMode")&&(modeEdited||!entry))values.schedulingMode=data.get("schedulingMode");
        if(linkEdited)values.autoLinkDisabled=!(data.get("taskLink")||"");
        if(linkedTask&&form.elements.done.checked!==linkedTask.done)values.taskDone=form.elements.done.checked;
        if(!linkedTask&&!isDeadline)values.executed=form.elements.done.checked;
        if(entry){
          if(isDeadline&&!values.date)throw new Error(w("请填写截止日期。","Deadline date required."));
          const old={...initial,title:entry.title,detail:entry.detail||"",taskId:initial.taskLink.startsWith("series:")?"":initial.taskLink,taskSeriesKey:initial.taskLink.startsWith("series:")?initial.taskLink.slice(7):"",executed:entry.executed===true};
          const changed=Object.fromEntries(Object.entries(values).filter(([key,value])=>key==="taskDone"||JSON.stringify(value??"")!==JSON.stringify(old[key]??"")));
          if(Object.keys(changed).length)patch(entry,changed);
        }
        else{
          const current=bridge.getDegreeWorkspace(),target=findScheduleCourse(bridge.getState(),form.elements.courseId.value),events=structuredClone(target.planEvents||[]);
          const tasks=courseStudyTasks(target,current.semesters);
          if(typeof values.taskDone==="boolean" && linkedTask){const task=tasks.find(task=>task.id===linkedTask.id);if(task){task.done=values.taskDone;task.doneEdited=true;}}
          if(linkedTask&&values.schedulingMode){const task=tasks.find(t=>t.id===linkedTask.id);task.schedulingMode=values.schedulingMode;if(modeEdited)task.classDefaultMode=false;}
          const {taskDone,...session}=values;events.push({id:crypto.randomUUID(),type:"study",...session});
          bridge.saveCourseStudyPlan(target.id,{tasks,events,link:target.courseId||"",range:target.planRange});
        }
        if(timerAfterSave&&linkedTask){document.querySelector("#degreeDialog").close();bridge.startPlannedTaskTimer(course.id,linkedTask.id);}
      },w("保存时间安排","Save time plan"));
    function fillLinks(value=""){
      const selector=form.elements.taskLink;if(!selector)return;
      const tasks=courseStudyTasks(course,state.semesters),series=new Map();
      const list=[["",w("不关联内容任务","No task association")],...tasks.map(t=>[t.id,[t.group,t.title,t.weekOf].filter(Boolean).join(" · ")])];
      for(const t of tasks)if(t.seriesKey)series.set(t.seriesKey,[t.group,t.title].filter(Boolean).join(" · "));
      for(const [key,title]of series)list.push(["series:"+key,title+" · "+w("按周关联","match each week")]);
      selector.innerHTML=list.map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join("");selector.value=list.some(item=>item[0]===value)?value:"";
    }
    function refreshLink(){
      const tasks=courseStudyTasks(course,state.semesters),key=isTask?entry.taskId:form.elements.taskLink?.value||"";
      linkedTask=key.startsWith("series:")?tasks.find(t=>t.seriesKey===key.slice(7)&&t.weekOf===planWeek(form.elements.date.value||form.elements.weekOf.value||today())):tasks.find(t=>t.id===key);
      if(form.elements.schedulingMode&&linkedTask&&!modeEdited)form.elements.schedulingMode.value=taskSchedulingMode(linkedTask,course.planEvents);
      form.elements.done.disabled=isDeadline&&!linkedTask;form.elements.done.checked=linkedTask?linkedTask.done===true:entry?.executed===true;
      form.querySelector("[data-linked-task-label]").textContent=linkedTask?[linkedTask.group,linkedTask.title].filter(Boolean).join(" · ")+" · "+w("预计 ","Estimated ")+(linkedTask.hours==null?w("未估算","unknown"):number(linkedTask.hours)+" h")+" · "+w("实际 ","Actual ")+number(taskActualHours(state,linkedTask.id))+" h"+(()=>{const task=items.find(t=>t.taskId===linkedTask.id);return task?" · "+w("已安排 ","Scheduled ")+number(task.plannedHours)+" h"+(task.remainingHours==null?"":" · "+w("还需安排 ","Still to schedule ")+number(task.remainingHours)+" h"):"";})():w("这是独立安排，可单独勾选完成。","This is an independent plan with its own completion check.");
      form.querySelector('[data-schedule="task-timer"]').disabled=!linkedTask?.canonical;
      for(const action of ["edit-task","delete-linked-task"])form.querySelector('[data-schedule="'+action+'"]').disabled=!linkedTask;
    }
    fillLinks(initial.taskLink);refreshLink();
    if(form.elements.schedulingMode)form.elements.schedulingMode.onchange=()=>{modeEdited=true;};
    const syncHours=()=>{if(form.elements.startTime.value&&form.elements.endTime.value&&form.elements.endTime.value>form.elements.startTime.value)form.elements.hours.value=String((minutes(form.elements.endTime.value)-minutes(form.elements.startTime.value))/60);};
    const syncEnd=()=>{const start=form.elements.startTime.value,hours=Number(form.elements.hours.value);if(start&&form.elements.hours.value!==""&&hours>0&&minutes(start)+hours*60<1440)form.elements.endTime.value=clock(Math.round(minutes(start)+hours*60));};
    form.elements.startTime.addEventListener("change",()=>{if(form.elements.endTime.value)syncHours();else syncEnd();});
    form.elements.endTime.addEventListener("change",syncHours);
    form.elements.hours.addEventListener("change",syncEnd);
    const another=form.querySelector('[data-schedule="add-task-session"]');if(another)another.onclick=()=>{const task=studyTaskItems(bridge.getState(),first,last).find(t=>t.taskId===entry.taskId);if(task)openSession(null,task);};
    const remove=form.querySelector('[data-schedule="unschedule"]');if(remove)remove.onclick=()=>{bridge.removeStudyScheduleEntry(entry.course.id,entry.id,entry.date||"");document.querySelector("#degreeDialog").close();};
    form.elements.courseId.onchange=()=>{course=courses.find(c=>c.id===form.elements.courseId.value);fillLinks();refreshLink();};
    if(form.elements.taskLink)form.elements.taskLink.onchange=()=>{linkEdited=true;refreshLink();};
    form.querySelector('[data-schedule="edit-task"]').onclick=()=>{if(linkedTask)editTask({...linkedTask,taskId:linkedTask.id,course});};
    form.querySelector('[data-schedule="delete-linked-task"]').onclick=()=>{if(linkedTask)deleteTask({...linkedTask,taskId:linkedTask.id,course});};
    form.elements.date.onchange=refreshLink;
    form.querySelector('[data-schedule="task-timer"]').onclick=()=>{timerAfterSave=true;form.requestSubmit();};
    form.querySelector('[type="submit"]').onclick=()=>{timerAfterSave=false;};
    const sourceButton=form.querySelector('[data-schedule="edit-source"]');if(sourceButton)sourceButton.onclick=()=>window.studyDegree.openCourseStudyPlan(entry.course.id);
    shiftEditor=attachScheduleShift(form,{bridge,course,entry});
  }
  const weekly=(courseId=filter,categoryId="",date=selectedDate,preset={})=>openWeeklyPlanner({bridge,showDialog,courseId,categoryId,date,preset});
  root.addEventListener("click",e=>{
    const zoomButton=e.target.closest("[data-calendar-zoom-step]");if(zoomButton){setZoom(zoom+Number(zoomButton.dataset.calendarZoomStep)*.25);return;}
    const weeklyButton=e.target.closest("[data-weekly-open]");if(weeklyButton){e.preventDefault();weekly(weeklyButton.dataset.weeklyCourse,weeklyButton.dataset.weeklyCategory);return;}
    if(e.target.closest(".schedule-execution,[data-resize-entry],[data-drag-entry],[data-task-done]"))return;
    const brick=e.target.closest("[data-task-source]");
    if(brick){
      const task=items.find(t=>t.taskId===brick.dataset.taskSource);if(!task)return;
      if(e.target.closest("[data-edit-task]")||e.target.closest("strong")){editTask(task);return;}
      if(e.target.closest("[data-delete-task]")){deleteTask(task);return;}
      const allocation=e.target.closest("[data-open-allocation]");if(allocation){openSession(find(allocation.dataset.openAllocation));return;}
      if(e.target.closest("[data-task-mode]")){const slot=task.allocations.find(e=>e.date>=first&&e.date<=last)||task.allocations[0];openSession(slot||null,slot?null:task);return;}
      if(e.target.closest("[data-task-window]")){editWindow(task);return;}
      if(e.target.closest("[data-brick-timer]")){if(task.canonical)bridge.startPlannedTaskTimer(task.course.id,task.taskId);else window.studyDegree.openCourseStudyPlan(task.course.id);return;}
      if(e.target.closest("[data-plan-task-time]"))openSession(null,task);
      return;
    }
    const card=e.target.closest("[data-entry]");
    if(e.target.closest("[data-plan-task-time]")){openSession(null,find(card.dataset.entry));return;}
    if(card){const entry=find(card.dataset.entry);if(e.target.closest("[data-delete-calendar]")){if(entry.taskId)deleteTask({...entry,title:entry.taskTitle||entry.title});else if(confirm(w("删除这个日历事项？","Delete this calendar event?")))bridge.removeStudyScheduleEntry(entry.course.id,entry.id,entry.date||"");return;}openSession(entry);return;}
    const actual=e.target.closest("[data-actual-date]");if(actual){
      if(actual.dataset.actualRecord)bridge.editStudyRecord?.(actual.dataset.actualRecord);
      else if(surface==="timer"){selectedDate=actual.dataset.actualDate;mode="day";render();}
      else bridge.openStudyCalendar(actual.dataset.actualDate);
      return;
    }
    const week=e.target.closest("[data-month-week]");if(week){selectedDate=week.dataset.monthWeek;mode="week";render();return;}
    const day=e.target.closest("[data-day],[data-month-date]");if(day){selectedDate=day.dataset.day||day.dataset.monthDate;mode="day";render();return;}
    const action=e.target.closest("[data-schedule]")?.dataset.schedule;if(!action)return;
    if(action==="expand-calendar"){expanded=!expanded;render();panel.querySelector('[data-schedule="expand-calendar"]')?.focus({preventScroll:true});return;}
    if(action==="reset-calendar"){size={width:0,height:0};zoom=1;canvasWidth=0;saveZoom();render();return;}
    if(action==="new-session"){openSession();return;}
    if(action==="weekly-category"){weekly();return;}
    if(action==="edit-course"||action==="link-tasks"){window.studyDegree.openCourseStudyPlan(filter);return;}
    if(action==="prev"||action==="next")selectedDate=shiftStudyScheduleDate(selectedDate,mode,action==="next"?1:-1);
    if(action==="today")selectedDate=today();if(["month","week","day"].includes(action)){mode=action;}render();
  });
  root.addEventListener("change",e=>{
    if(e.target.matches("[data-task-done]")){const task=items.find(t=>t.taskId===e.target.closest("[data-task-source]").dataset.taskSource);bridge.setPlannedTaskDone(task.course.id,task.taskId,e.target.checked);return;}
    if(e.target.matches("[data-drop-hours]")){const value=Number(e.target.value);if(value>=.25&&value<=12)dropHours=value;else e.target.value=dropHours;return;}
    if(e.target.matches("[data-schedule-execute]")){const entry=find(e.target.closest("[data-entry]").dataset.entry);patch(entry,{executed:e.target.checked});return;}
    if(e.target.matches("[data-schedule-date]")&&e.target.value){selectedDate=e.target.value;render();}
  });
  root.addEventListener("keydown",e=>{if(e.key==="Escape"&&expanded){expanded=false;render();}});
  let dropPreview=null;
  function dropTarget(source,cell,clientY){
    const category=source.startsWith("category:"),brick=source.startsWith("task-brick:");
    const entry=category?null:brick?items.find(t=>t.taskId===source.slice(11)):find(source);
    if(!category&&!entry)return null;
    const hours=category?dropHours:brick?Math.min(dropHours,entry.remainingHours>0?entry.remainingHours:dropHours):studySessionHours(entry)||dropHours;
    const title=category?w("分类每周安排","Schedule category weekly"):[entry.course.name,taskPath(entry)||entry.title].filter(Boolean).join(" · ");
    if(cell.dataset.unschedule)return {category,brick,entry,hours,title,cancel:true,invalid:category||brick,caption:category||brick?w("请拖到日历中的时间位置","Drop onto a calendar time"):w("松手取消这个时段，保留任务","Release to cancel this session and keep the task")};
    let target={category,brick,entry,hours,title,date:cell.dataset.dropDate,startTime:cell.dataset.monthDate&&!brick&&!category?entry.startTime||"":"",endTime:cell.dataset.monthDate&&!brick&&!category?entry.endTime||"":"",caption:category?w("松手后预览每周安排","Release to preview weekly sessions"):w("松手放在这个时段","Release to schedule here")};
    if(cell.matches(".schedule-day-grid")){
      const placement=scheduleDropTime({startHour:Number(cell.dataset.startHour),pointerOffset:clientY-cell.getBoundingClientRect().top,grabOffset:brick||category?0:dragFeedback.grabOffset,hours,scale:calendarElementScale(cell)});
      target={...target,...placement,placement,endLabel:placement.crossesMidnight?w("次日 ","Next day ")+placement.endLabel:placement.endLabel};
      if(placement.crossesMidnight){target.invalid=true;target.caption=w("跨过午夜，请调整时长或拆成两段","Crosses midnight; shorten or split the session");}
      else if(category&&placement.endMinute===1440){target.invalid=true;target.caption=w("每周安排需要在午夜前结束，请提前一点","Weekly sessions must end before midnight; move earlier");}
    }else target.caption=target.startTime?w("松手改到这一天，保留原时间","Release to move the date and keep the time"):w("松手放到这一天，具体时刻待安排","Release to set the date; time stays unspecified");
    if(entry&&!movable(entry)){target.invalid=true;target.caption=w("固定课程不能拖动改期，请点时间块编辑","Fixed classes cannot be moved; click to edit");}
    return target;
  }
  root.addEventListener("dragstart",e=>{
    if(e.target.closest("[data-resize-entry],input")){e.preventDefault();return;}
    const category=e.target.closest("[data-weekly-drag]");
    if(category&&!e.target.closest("[data-task-source]")){
      dragging="category:"+JSON.stringify([category.dataset.weeklyCourse,category.dataset.weeklyCategory]);e.dataTransfer.setData("text/study-plan",dragging);e.dataTransfer.effectAllowed="copy";dragFeedback.start(e,category);e.stopPropagation();return;
    }
    const brick=e.target.closest("[data-task-source]"),card=e.target.closest("[data-entry]");
    if(!card)return;
    const entry=brick?items.find(t=>t.taskId===brick.dataset.taskSource):find(card.dataset.entry);
    if(!(brick?movable(entry):cancellable(entry))){e.preventDefault();return;}
    dragging=brick?"task-brick:"+brick.dataset.taskSource:card.dataset.entry;
    e.dataTransfer.setData("text/study-plan",dragging);e.dataTransfer.effectAllowed=brick?"copy":"move";
    dragFeedback.start(e,card,{hours:studySessionHours(entry)||dropHours,keepGrabOffset:!brick&&Boolean(card.closest(".schedule-day-grid"))});e.stopPropagation();
  });
  root.addEventListener("dragend",()=>{dragging="";dropPreview=null;dragFeedback.finish();});
  root.addEventListener("dragover",e=>{
    if(!dragging)return;
    const cell=e.target.closest("[data-drop-date],[data-unschedule]");
    if(!cell){dropPreview=null;dragFeedback.clear();return;}
    const target=dropTarget(dragging,cell,e.clientY);if(!target){dropPreview=null;dragFeedback.clear();return;}
    dropPreview={source:dragging,cell,target};
    e.preventDefault();e.dataTransfer.dropEffect=target.brick||target.category?"copy":"move";dragFeedback.show(cell,target);
  });
  root.addEventListener("dragleave",e=>{
    const rect=root.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){dropPreview=null;dragFeedback.clear();}
  });
  root.addEventListener("drop",e=>{
    if(!dragging)return;e.preventDefault();e.stopPropagation();
    const source=dragging,cell=e.target.closest("[data-drop-date],[data-unschedule]");
    const target=cell?(dropPreview?.source===source&&dropPreview.cell===cell?dropPreview.target:dropTarget(source,cell,e.clientY)):null;
    dragging="";dropPreview=null;dragFeedback.finish();if(!target)return;
    const {category,brick,entry,date,startTime,endTime,hours}=target;
    if(target.cancel){if(!category&&!brick&&canExecute(entry))bridge.removeStudyScheduleEntry(entry.course.id,entry.id,entry.date||"");return;}
    if(category){
      if(target.invalid){bridge.showToast(target.caption);return;}
      const ids=JSON.parse(source.slice(9)),preset={weekday:String(new Date(date+"T12:00:00Z").getUTCDay()||7)};
      if(target.placement){preset.startTime=startTime;preset.endTime=endTime;}
      weekly(ids[0],ids[1],date,preset);return;
    }
    if(!movable(entry)){bridge.showToast(target.caption);return;}
    if(target.crossesMidnight){openSession(brick?null:entry,brick?entry:null,{date,startTime,hours,endTime:""});bridge.showToast(target.caption);return;}
    try{if(brick)bridge.createTaskStudySession(entry.course.id,entry.taskId,{date,startTime,endTime,hours});
    else patch(entry,{date,startTime,endTime,hours,viaDrag:true});}catch(error){bridge.showToast(error.message);}
  });
  root.addEventListener("pointerdown",e=>{
    const handle=e.target.closest("[data-resize-entry]");if(!handle)return;e.preventDefault();e.stopPropagation();dragging="";dragFeedback.finish();
    const card=handle.closest("[data-entry]"),entry=find(card.dataset.entry);if(!entry?.startTime||!movable(entry))return;
    const start=minutes(entry.startTime),original=(studySessionHours(entry)||1)*60,origin=e.clientY;let span=original;
    handle.setPointerCapture(e.pointerId);
    const move=ev=>{span=Math.max(15,Math.min(1440-start,Math.round((original+(ev.clientY-origin)*60/(56*calendarElementScale(card)))/15)*15));card.style.height=Math.max(70,span*56/60-3)+"px";handle.title=number(span/60)+" h";};
    const finish=ev=>{handle.releasePointerCapture(ev.pointerId);handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",finish);handle.removeEventListener("pointercancel",cancel);if(span!==original)patch(entry,{hours:span/60,endTime:start+span<1440?clock(start+span):"",viaDrag:true});};
    const cancel=ev=>{handle.releasePointerCapture(ev.pointerId);handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",finish);handle.removeEventListener("pointercancel",cancel);render();};
    handle.addEventListener("pointermove",move);handle.addEventListener("pointerup",finish);handle.addEventListener("pointercancel",cancel);
  });
}

  function getLocation(){return {date:selectedDate,view:mode,courses:selectedCourses,taskId:focusTaskId};}
  function restoreLocation(value={}){
    if(/^\d{4}-\d{2}-\d{2}$/.test(value.date||""))selectedDate=value.date;
    if(["day","week","month"].includes(value.view))mode=value.view;
    selectedCourses=Array.isArray(value.courses)?value.courses.filter(id=>typeof id==="string"):null;
    filter=selectedCourses?.length===1?selectedCourses[0]:"";focusTaskId=value.taskId||"";coursePickerOpen=false;
  }
  return {render:renderStudySchedule,bind:bindStudySchedule,select:selectStudySchedule,getLocation,restoreLocation};
}
