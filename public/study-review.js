import {studyReviewSnapshot,reviewActiveMs,reviewRecordMatches} from "./study-review-core.js";
import {addPlanDays} from "./study-plan-core.js";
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
export function renderStudyReview(container,state,bridge){
  if(!container)return;
  const ui=memory.get(container)||{stageId:"",period:"week"};memory.set(container,ui);
  if(ui.stageId&&!state.semesters.some(s=>s.id===ui.stageId))ui.stageId="";
  const model=studyReviewSnapshot(state,{stageId:ui.stageId,period:ui.period,date:state.timer?.selectedDate||localDate()});
  contexts.set(container,{model,ui,bridge});
  const rangeLabel=ui.period==="stage"?w("整个学习阶段","Whole study stage"):model.range.first===model.range.last?model.range.first:model.range.first+" — "+model.range.last;
  container.innerHTML=`<div class="review-controls"><div class="review-periods" role="group" aria-label="${w("统计范围","Review period")}">${[["day",w("日","Day")],["week",w("周","Week")],["month",w("月","Month")],["stage",w("整个阶段","Whole stage")]].map(([value,label])=>`<button type="button" class="btn secondary" data-review-action="period" data-period="${value}" aria-pressed="${ui.period===value}">${label}</button>`).join("")}</div>
    <label class="review-stage-label">${w("学习阶段","Study stage")}<select class="input" data-review-stage><option value="">${w("全部学习阶段","All study stages")}</option>${state.semesters.map(s=>`<option value="${esc(s.id)}" ${s.id===ui.stageId?"selected":""}>${esc(s.name)}</option>`).join("")}</select></label></div>
    <div class="review-range"><strong>${esc(rangeLabel)}</strong><div>${ui.period==="stage"?"":button("‹","prev")}${button(w("今天","Today"),"today")}${ui.period==="stage"?"":button("›","next")}</div></div>
    <div class="review-metrics">
      <article class="review-metric"><span>${w("已完成计划时段","Completed plan sessions")}</span><b data-review-executed>${model.sessions.length?n(model.executed)+" / "+n(model.sessions.length):"—"}</b>${meter(model.executed,model.sessions.length)}<small>${model.sessions.length?w("已完成 ","Completed ")+hours(model.executedMs)+" / "+w("已安排 ","Scheduled ")+hours(model.plannedMs):w("本期还没有时间安排","No scheduled sessions in this period")}</small></article>
      <article class="review-metric"><span>${w("内容任务完成","Content tasks completed")}</span><b data-review-completed>${model.tasks.length?n(model.completed)+" / "+n(model.tasks.length):"—"}</b>${meter(model.completed,model.tasks.length)}<small>${w("相关任务的当前完成状态","Current completion of relevant tasks")}</small></article>
      <article class="review-metric review-time"><span>${w("实际学习投入","Actual study time")}</span><b data-review-actual>${duration(model.recordedMs+model.activeMs)}</b><small>${w("本期已安排 ","Scheduled this period ")}${hours(model.plannedMs)}</small><span class="review-running" data-review-running hidden></span></article>
    </div>
    <p class="review-explanation">${w("完成勾选与学习进度同步；同一任务的所有时段共用完成状态。计时只记录投入，不会自动勾选。","Completion syncs with learning progress and every session of the same task. Time tracking measures effort and never checks tasks off automatically.")}</p>
    <small class="review-footnote">${w("日、周、月按安排、完成范围或实际学习确定涉及任务；同一任务拆成多个时段只算一项。","Day, week and month include tasks with sessions, completion windows or actual study in the period. A task split into several sessions is counted once.")}</small>`;
  container.onchange=e=>{
    if(e.target.matches("[data-review-stage]")){ui.stageId=e.target.value;renderStudyReview(container,bridge.getState(),bridge);}
  };
  container.onclick=e=>{
    const target=e.target.closest("[data-review-action]");if(!target)return;const action=target.dataset.reviewAction;
    if(action==="period"){ui.period=target.dataset.period;renderStudyReview(container,bridge.getState(),bridge);}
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
