import {studyReviewSnapshot,reviewActiveMs,reviewRecordMatches} from "./study-review-core.js";
import {studySessionHours,addPlanDays} from "./study-plan-core.js";
const memory=new WeakMap(),contexts=new WeakMap();
const en=()=>window.studyI18n?.getLanguage?.()==="en";
const w=(zh,english)=>en()?english:zh;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const n=value=>new Intl.NumberFormat(en()?"en-GB":"zh-CN",{maximumFractionDigits:2}).format(value);
const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
function duration(ms){const seconds=Math.floor(Math.max(0,ms)/1000);return seconds<60?n(seconds)+w(" 秒"," sec"):seconds<3600?n(Math.floor(seconds/60))+w(" 分钟"," min"):n(Math.floor(seconds/3600))+w(" 小时"," h")+(seconds%3600>=60?" "+n(Math.floor(seconds%3600/60))+w(" 分钟"," min"):"");}
const hours=ms=>n(ms/3600000)+w(" 小时"," h");
const button=(text,action,extra="")=>`<button class="btn secondary" type="button" data-review-action="${action}" ${extra}>${esc(text)}</button>`;
function meter(done,total){return total?`<div class="review-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(done/total*100)}"><i style="width:${Math.min(100,done/total*100)}%"></i></div>`:`<div class="review-meter is-empty"></div>`;}
function row(task,entry,model,state,editable){
  const id=task?.taskId||"",path=task?[task.group,task.title].filter(Boolean).join(" · "):entry.title;
  const status=entry?(entry.executed?w("已执行","Executed"):entry.reviewStatus==="missed"?w("已过时，待确认","Past time · confirm"):entry.reviewStatus==="future"?w("尚未开始","Upcoming"):w("待执行","To execute")):task.done?w("内容已完成","Task completed"):w("待完成","To do");
  const info=entry?entry.date+" "+(entry.startTime?entry.startTime+(entry.endTime?"–"+entry.endTime:""):w("时刻未定","Time TBD"))+" · "+w("计划 ","Planned ")+hours(studySessionHours(entry)*3600000):
    [task.deadline?w("截止 ","Due ")+task.deadline:task.window.start?[task.window.start,task.window.end].filter(Boolean).join(" — "):"",w("预计 ","Estimated ")+(task.hours==null?w("未估算","Unknown"):n(task.hours)+w(" 小时"," h")),w("实际 ","Actual ")+duration(model.actualByTask.get(id)||0)].filter(Boolean).join(" · ");
  const course=task?.course||entry.course;
  return `<article class="review-row ${entry?.executed||!entry&&task.done?"is-complete":""}" data-review-row data-review-item="${esc(entry?.id||id)}">
    <div class="review-row-heading"><strong>${esc(path)}</strong><span class="review-status ${entry?.reviewStatus==="missed"?"needs-confirmation":""}">${esc(status)}</span></div>
    <small>${esc(course.name)}</small><p>${esc(info)}</p>
    <div class="review-row-actions"><label class="review-check"><input type="checkbox" ${editable?"":"disabled"} ${entry?.executed||!entry&&task.done?"checked":""} ${entry?`data-review-execute="${esc(entry.id)}"`:`data-review-done="${esc(id)}"`}>${entry?w("已按计划执行","Executed as planned"):w("任务内容完成","Task content completed")}</label>
      ${editable&&task?.canonical?button(state.timer?.active?w("查看计时","View timer"):w("开始计时","Start timer"),"timer",`data-review-task="${esc(id)}"`):""}
      ${entry?(editable?button(w("调整安排","Edit schedule"),"session",`data-review-entry="${esc(entry.id)}"`):""):button(w("课程进度","Course progress"),"progress",`data-review-task="${esc(id)}"`)}
    </div></article>`;
}
export function renderStudyReview(container,state,bridge){
  if(!container)return;
  const ui=memory.get(container)||{stageId:"",period:"week",list:"sessions",all:false,expanded:false};memory.set(container,ui);
  if(ui.stageId&&!state.semesters.some(s=>s.id===ui.stageId))ui.stageId="";
  const model=studyReviewSnapshot(state,{stageId:ui.stageId,period:ui.period,date:state.timer?.selectedDate||localDate()});
  const editable=bridge.getDegreeWorkspace().editable,allRows=ui.list==="sessions"?model.sessions:model.tasks;
  const rows=allRows.filter(item=>ui.all||!(ui.list==="sessions"?item.executed:item.done)),visible=ui.expanded?rows:rows.slice(0,5);
  contexts.set(container,{model,ui,bridge});
  const rangeLabel=ui.period==="stage"?w("整个学习阶段","Whole study stage"):model.range.first===model.range.last?model.range.first:model.range.first+" — "+model.range.last;
  container.innerHTML=`<div class="review-controls"><div class="review-periods" role="group" aria-label="${w("统计范围","Review period")}">${[["day",w("日","Day")],["week",w("周","Week")],["month",w("月","Month")],["stage",w("整个阶段","Whole stage")]].map(([value,label])=>`<button type="button" class="btn secondary" data-review-action="period" data-period="${value}" aria-pressed="${ui.period===value}">${label}</button>`).join("")}</div>
    <label class="review-stage-label">${w("学习阶段","Study stage")}<select class="input" data-review-stage><option value="">${w("全部学习阶段","All study stages")}</option>${state.semesters.map(s=>`<option value="${esc(s.id)}" ${s.id===ui.stageId?"selected":""}>${esc(s.name)}</option>`).join("")}</select></label></div>
    <div class="review-range"><strong>${esc(rangeLabel)}</strong><div>${ui.period==="stage"?"":button("‹","prev")}${button(w("今天","Today"),"today")}${ui.period==="stage"?"":button("›","next")}</div></div>
    <div class="review-metrics">
      <article class="review-metric"><span>${w("安排已执行","Sessions executed")}</span><b data-review-executed>${model.sessions.length?n(model.executed)+" / "+n(model.sessions.length):"—"}</b>${meter(model.executed,model.sessions.length)}<small>${model.sessions.length?w("已执行 ","Executed ")+hours(model.executedMs)+" / "+w("已安排 ","Scheduled ")+hours(model.plannedMs):w("本期还没有时间安排","No scheduled sessions in this period")}</small></article>
      <article class="review-metric"><span>${w("内容任务完成","Content tasks completed")}</span><b data-review-completed>${model.tasks.length?n(model.completed)+" / "+n(model.tasks.length):"—"}</b>${meter(model.completed,model.tasks.length)}<small>${w("相关任务的当前完成状态","Current completion of relevant tasks")}</small></article>
      <article class="review-metric review-time"><span>${w("实际学习投入","Actual study time")}</span><b data-review-actual>${duration(model.recordedMs+model.activeMs)}</b><small>${w("本期已安排 ","Scheduled this period ")}${hours(model.plannedMs)}</small><span class="review-running" data-review-running hidden></span></article>
    </div>
    <p class="review-explanation">${w("计时记录学习投入；安排执行和内容完成由你分别确认，计时达到预计时长不会自动勾选。","Time tracking measures effort. Confirm session execution and task completion separately; reaching an estimate does not check them off.")}</p>
    <div class="review-shortcuts">${editable?button(w("查看时间表","Open timetable"),"schedule"):""}${editable&&model.unscheduled?button(w("未安排任务 ","Unscheduled tasks ")+model.unscheduled,"schedule"):""}${model.missed?`<span>${model.missed} ${w("段已过时，等待确认","past sessions need confirmation")}</span>`:""}</div>
    <div class="review-list-toolbar"><div class="review-list-tabs" role="group" aria-label="${w("查看安排或任务","Sessions or tasks")}">${[["sessions",w("时间安排","Sessions")],["tasks",w("内容任务","Content tasks")]].map(([value,label])=>`<button type="button" class="btn secondary" data-review-action="list" data-list="${value}" aria-pressed="${ui.list===value}">${label}</button>`).join("")}</div><label class="review-check"><input type="checkbox" data-review-show-all ${ui.all?"checked":""}>${w("显示已完成","Show completed")}</label></div>
    <div class="review-list">${visible.map(item=>ui.list==="sessions"?row(item.reviewTask,item,model,state,editable):row(item,null,model,state,editable)).join("")||`<p class="review-empty">${allRows.length?w("本期这一栏都已确认完成。","Everything in this list is confirmed complete."):ui.list==="sessions"?w("本期还没有安排。可到时间表拖入任务，也可以先从内容任务开始计时。","No sessions yet. Schedule a task on the timetable, or start timing a content task."):w("本期没有指定的内容任务。未定期任务仍在时间表的待安排区。","No content tasks are scoped to this period. Undated tasks remain in the timetable's unscheduled area.")}</p>`}</div>
    ${rows.length>5?button(ui.expanded?w("收起列表","Show less"):w("查看全部 ","Show all ")+rows.length+" "+w("项","items"),"expand"):""}
    <small class="review-footnote">${w("日、周、月按安排、完成范围或实际学习确定涉及任务；同一任务拆成多个时段只算一项。","Day, week and month include tasks with sessions, completion windows or actual study in the period. A task split into several sessions is counted once.")}</small>`;
  container.onchange=e=>{
    if(e.target.matches("[data-review-stage]")){ui.stageId=e.target.value;ui.expanded=false;renderStudyReview(container,bridge.getState(),bridge);}
    if(e.target.matches("[data-review-show-all]")){ui.all=e.target.checked;renderStudyReview(container,bridge.getState(),bridge);}
    if(e.target.matches("[data-review-execute]")){const entry=model.sessions.find(s=>s.id===e.target.dataset.reviewExecute);if(entry&&editable)bridge.patchStudyScheduleEntry(entry.course.id,entry.id,entry.date,{executed:e.target.checked});}
    if(e.target.matches("[data-review-done]")){const task=model.tasks.find(t=>t.taskId===e.target.dataset.reviewDone);if(task&&editable)bridge.setPlannedTaskDone(task.course.id,task.taskId,e.target.checked);}
  };
  container.onclick=e=>{
    const target=e.target.closest("[data-review-action]");if(!target)return;const action=target.dataset.reviewAction;
    if(action==="period"){ui.period=target.dataset.period;ui.expanded=false;renderStudyReview(container,bridge.getState(),bridge);}
    if(action==="list"){ui.list=target.dataset.list;ui.expanded=false;renderStudyReview(container,bridge.getState(),bridge);}
    if(action==="expand"){ui.expanded=!ui.expanded;renderStudyReview(container,bridge.getState(),bridge);}
    if(action==="schedule")window.studyDegree.openSchedule("",model.range.date,{view:ui.period==="stage"?"week":ui.period,stageId:ui.stageId});
    if(action==="session"){const entry=model.sessions.find(s=>s.id===target.dataset.reviewEntry);if(entry)window.studyDegree.openSchedule(entry.course.id,entry.date,{view:"day",taskId:entry.taskId});}
    if(["timer","progress"].includes(action)){const task=model.allTasks.find(t=>t.taskId===target.dataset.reviewTask);if(task){if(action==="timer"&&editable){bridge.startPlannedTaskTimer(task.course.id,task.taskId);document.getElementById("timerDisplay")?.scrollIntoView({block:"center"});}else if(action==="progress")bridge.openCourseProgress(task.course.courseId);}}
    if(["today","prev","next"].includes(action)){
      let date=action==="today"?localDate():model.range.date;
      if(action!=="today"){const delta=action==="next"?1:-1;if(ui.period==="month"){const d=new Date(date.slice(0,7)+"-01T12:00:00");d.setMonth(d.getMonth()+delta);date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),"01"].join("-");}else date=addPlanDays(date,delta*(ui.period==="day"?1:7));}
      if(ui.period==="stage")ui.period="week";bridge.openStudyCalendar(date);
    }
  };
  updateStudyReviewTimer(container,state);
}
export function updateStudyReviewTimer(container,state,now=Date.now()){
  const context=contexts.get(container);if(!context)return;
  const {model}=context,active=state.timer?.active;
  const matches=active&&reviewRecordMatches(active,model.membership),ms=matches?reviewActiveMs(active,model.range.from,model.range.until,now):0;
  const label=container.querySelector("[data-review-actual]");if(label)label.textContent=duration(model.recordedMs+ms);
  const running=container.querySelector("[data-review-running]");
  if(running){running.hidden=!(matches&&(ms>0||now>=model.range.from&&now<model.range.until));running.textContent=running.hidden?"":(active.status==="paused"?w("已暂停 · ","Paused · "):w("正在计时 · ","Timing · "))+[active.taskName||active.courseName,duration(ms)].filter(Boolean).join(" · ");}
}
