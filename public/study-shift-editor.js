import {studySessionHours} from "./study-plan-core.js";
import {scheduleShiftContext,previewScheduleShift} from "./study-schedule-shift.js";
const en=()=>window.studyI18n?.getLanguage?.()==="en";
const w=(zh,english)=>en()?english:zh;
const tr=text=>window.studyI18n?.translateText?.(text)||text;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const clock=minutes=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
export function attachScheduleShift(form,{bridge,course,entry}){
  if(!entry||!bridge.getDegreeWorkspace().editable)return null;
  let context;
  try{context=scheduleShiftContext(bridge.getState(),course.id,entry.id);}catch{
    const unavailable=document.createElement("details");unavailable.className="schedule-shift-controls";unavailable.dataset.shiftUnavailable="";
    const message=entry.executed?w("这段安排已经执行。请从下一项尚未执行的自由时段开始调整。","This session was executed. Start from the next unexecuted flexible session."):
      entry.contentDone||entry.kind==="task"&&entry.done?w("这个任务已完成。请点要前移或顺延的第一项未完成任务。","This task is completed. Choose the first unfinished task you want to move."):
      entry.schedulingMode==="fixed"?w("这是固定时段。批量调整从一个未完成的自由时段开始。","This is a fixed session. Start a batch from an unfinished flexible session."):
      entry.sourceTask||["deadline","milestone"].includes(entry.type)?w("这是截止日期或重要日期，请从课程的学习时段中使用批量调整。","This is a deadline or milestone. Use a course study session for batch adjustment."):
      !entry.taskId?w("这个时段还没关联学习任务。先在「关联内容任务」里选择任务并保存，再重新打开。","This session has no linked task. Select a content task, save, then reopen."):
      w("先填好并保存当前时段的日期、开始时间和时长，再重新打开。","Save this session's date, start time and duration first, then reopen.");
    unavailable.innerHTML=`<summary>${w("批量调整：提前／顺延","Adjust same-category tasks: earlier / later")}</summary><p class="degree-help" data-shift-unavailable-reason>${esc(message)}</p>`;
    form.querySelector(".session-editor-intro").after(unavailable);return null;
  }
  const options=context.group.filter(task=>task.ordinal>=context.task.ordinal&&task.allocations.some(slot=>slot.date&&slot.startTime));
  const section=document.createElement("details");section.className="schedule-shift-controls";section.dataset.scheduleShift="";
  section.innerHTML=`<summary>${w("批量调整：提前／顺延","Adjust same-category tasks: earlier / later")}</summary>
    <p class="degree-help">${esc(context.task.group)} · ${w("从第 ","From #")}${context.task.ordinal}${w(" 项开始，按学习进度的任务顺序调整已有时段。"," onward, following the progress task order.")}</p>
    <label>${w("调整到哪一项","Last task in the range")}<select class="input" data-shift-end>${options.map((task,index)=>`<option value="${esc(task.taskId)}" ${index===options.length-1?"selected":""}>#${task.ordinal} · ${esc(task.title)}</option>`).join("")}</select></label>
    <p class="degree-help">${w("选择新的起始日期和时间，再预览。每段保留原时长；未安排的部分、已完成/执行及固定时段保留。","Choose the new starting date and time, then preview. Keep session durations; unscheduled work and completed, executed or fixed sessions stay as they are.")}</p>
    <button type="button" class="btn secondary" data-shift-preview>${w("预览批量调整","Preview range adjustment")}</button>
    <div class="schedule-shift-preview" data-shift-preview-box></div>`;
  form.querySelector(".session-editor-intro").after(section);
  const targetFields=document.createElement("div");targetFields.className="shift-start-fields";
  section.querySelector("[data-shift-end]").closest("label").after(targetFields);
  const moved=["date","startTime"].map(name=>{
    const label=form.elements[name].closest("label"),marker=document.createComment("normal-session-field");
    const caption=label.firstChild,normalCaption=caption.textContent;
    label.before(marker);return {label,marker,caption,normalCaption,name};
  });
  const submit=form.querySelector('[type="submit"]'),normalLabel=submit.textContent,body=section.querySelector("[data-shift-preview-box]");
  const controls=[...["taskLink","schedulingMode","executed","done","hours","endTime"].map(name=>form.elements[name]).filter(Boolean),...["task-timer","unschedule","edit-task","delete-linked-task","add-task-session","edit-source"].map(action=>form.querySelector('[data-schedule="'+action+'"]')).filter(Boolean)];
  const disabled=new Map(),draft=new Map(),baseline=new Map(controls.filter(control=>["taskLink","schedulingMode","done","executed"].includes(control.name)).map(control=>[control,{value:control.value,checked:control.checked}]));let preview=null,positions={},opening=false,protectedDraft=false,normalStart="";
  const input=()=>({entryId:entry.id,endTaskId:section.querySelector("[data-shift-end]").value,date:form.elements.date.value,startTime:form.elements.startTime.value,positions:structuredClone(positions)});
  const allow=()=>section.querySelector("[data-shift-allow]")?.checked===true;
  function lock(){
    for(const control of controls){control.disabled=true;const original=baseline.get(control);if(original&&!protectedDraft){control.value=original.value;if(control.type==="checkbox")control.checked=original.checked;}}
    const minutes=previewDuration();
    form.elements.hours.value=String(minutes/60);
    if(/^\d{2}:\d{2}$/.test(form.elements.startTime.value)){const start=Number(form.elements.startTime.value.slice(0,2))*60+Number(form.elements.startTime.value.slice(3));form.elements.endTime.value=start+minutes<1440?clock(start+minutes):"";}
  }
  function previewDuration(){return Math.round(studySessionHours(context.anchor)*60);}

  function refreshSave(){
    submit.textContent=preview?w("保存 ","Save ")+preview.changed+w(" 段调整"," adjusted sessions"):w("先预览批量调整","Preview adjustment first");
    submit.disabled=!preview||preview.invalid||!preview.changed||preview.conflicts&&!allow();
  }
  function invalidate({clearPositions=false}={}){
    if(!section.open)return;
    preview=null;if(clearPositions)positions={};body.innerHTML=`<p class="degree-help">${w("设置有变化，请重新预览。","Settings changed. Preview again.")}</p>`;lock();refreshSave();
  }
  function draw(){
    const errorCount=preview.rows.filter(row=>row.errors.length).length,overlapCount=preview.rows.filter(row=>row.conflicts.length).length;
    body.innerHTML=`<p class="shift-preview-summary">${w("将调整 ","Will move ")}<strong>${preview.changed}</strong>${w(" 段"," sessions")}${preview.retained?w("；另有 ","; ")+preview.retained+w(" 段保留。"," protected sessions stay."):""}</p>
      <div class="shift-preview-rows">${preview.rows.map(row=>`<article class="shift-preview-row ${row.errors.length||row.conflicts.length?"has-warning":""}" data-shift-row="${esc(row.entryId)}">
        <strong>#${row.ordinal} · ${esc(row.title)}</strong><small>${row.oldDate} ${row.oldStart}–${row.oldEnd}</small>
        ${row.missing?`<div class="shift-missing-position"><label>${w("补充日期","Additional date")}<input class="input" type="date" data-shift-position="date" data-shift-id="${esc(row.entryId)}"></label><label>${w("开始时间","Start time")}<input class="input" type="time" data-shift-position="startTime" data-shift-id="${esc(row.entryId)}"></label></div>`:`<b>→ ${esc(row.date||"")} ${esc(row.startTime||"")}–${esc(row.endTime||"")}</b>`}
        ${row.errors.map(error=>`<span class="shift-warning">${esc(tr(error))}</span>`).join("")}
        ${row.conflicts.length?`<span class="shift-warning">${w("与以下安排重叠：","Overlaps: ")}${esc(row.conflicts.map(item=>item.label).join(" / "))}</span>`:""}
      </article>`).join("")}</div>
      ${errorCount?`<p class="shift-warning">${w("补全或修正时间后，点上方按钮重新预览。","Complete or correct the times, then preview again.")}</p>`:""}
      ${overlapCount?`<label class="plan-check"><input type="checkbox" data-shift-allow>${w("本次保留预览中标出的重叠","Keep the overlaps shown in this preview")}</label>`:""}`;
    refreshSave();
  }
  section.addEventListener("toggle",()=>{
    if(opening===section.open)return;opening=section.open;
    if(section.open){
      normalStart=form.elements.startTime.value;
      form.classList.add("is-shift-mode");for(const item of moved){targetFields.appendChild(item.label);item.caption.textContent=item.name==="date"?w("新的起始日期","New starting date"):w("开始时间","Start time");}
      for(const control of controls){disabled.set(control,control.disabled);if(control.name)draft.set(control,{value:control.value,checked:control.checked});}
      protectedDraft=[...baseline].some(([control,original])=>control.type==="checkbox"?control.checked!==original.checked:control.value!==original.value);
      lock();refreshSave();
    }else{
      form.classList.remove("is-shift-mode");for(const item of moved){item.marker.after(item.label);item.caption.textContent=item.normalCaption;}
      for(const control of controls){control.disabled=disabled.get(control)??false;const saved=draft.get(control);if(saved){control.value=saved.value;if(control.type==="checkbox")control.checked=saved.checked;}}
      const newStart=form.elements.startTime.value,oldEnd=draft.get(form.elements.endTime)?.value;
      if(newStart!==normalStart&&/^\d{2}:\d{2}$/.test(newStart)){
        const toMinutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
        const span=oldEnd&&normalStart&&oldEnd>normalStart?toMinutes(oldEnd)-toMinutes(normalStart):Number(form.elements.hours.value)*60;
        if(span>0){form.elements.hours.value=String(span/60);form.elements.endTime.value=toMinutes(newStart)+span<1440?clock(toMinutes(newStart)+span):"";}
      }
      submit.textContent=normalLabel;submit.disabled=false;preview=null;positions={};protectedDraft=false;body.replaceChildren();
    }
  });
  section.querySelector("[data-shift-preview]").onclick=()=>{
    try{if(protectedDraft)throw new Error("请先收起批量调整，保存关联或完成状态的修改，再重新打开。");preview=previewScheduleShift(bridge.getState(),course.id,input());draw();}
    catch(error){preview=null;body.innerHTML=`<p class="shift-warning" role="alert">${esc(tr(error.message))}</p>`;refreshSave();}
  };
  section.addEventListener("change",event=>{
    if(event.target.matches("[data-shift-allow]")){refreshSave();return;}
    if(event.target.matches("[data-shift-end]")){invalidate({clearPositions:true});return;}
    if(event.target.matches("[data-shift-position]")){
      const id=event.target.dataset.shiftId;positions[id]??={};positions[id][event.target.dataset.shiftPosition]=event.target.value;
      preview=null;refreshSave();
    }
  });
  form.addEventListener("input",event=>{if(section.open&&["date","startTime"].includes(event.target.name))invalidate({clearPositions:true});});
  form.addEventListener("change",event=>{if(section.open&&["date","startTime"].includes(event.target.name))invalidate({clearPositions:true});});
  return {get active(){return section.open;},save(){
    if(!preview||preview.invalid||!preview.changed)throw new Error(w("请先预览并修正批量调整。","Preview and correct the adjustment first."));
    if(preview.conflicts&&!allow())throw new Error(w("请先调整或确认标出的重叠。","Adjust or confirm the highlighted overlaps."));
    return bridge.applyScheduleShift(course.id,input(),preview.token,{allowConflicts:allow(),anchorPatch:{title:form.elements.title.value,detail:form.elements.detail.value,period:form.elements.period.value}});
  }};
}
