import {findScheduleCourse,scheduleCourses as scheduleCoursesForNotes} from "./study-workspace.js";
import {courseStudyTasks,studyTaskItems,studySessionHours,studyCalendarEntries,patchStudyScheduleEntry,validPlanDate,addPlanDays,planWeek} from "./study-plan-core.js";
import {captureCoursePlan,recordCoursePlanChange} from "./study-plan-history.js";
const time=value=>typeof value==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const clock=value=>String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
const stamp=(date,start)=>date+"T"+start;
const duration=entry=>Math.round(studySessionHours(entry)*60);
const sameGroup=(a,b)=>a.categoryId?b.categoryId===a.categoryId:!b.categoryId&&(b.group||"")===(a.group||"");
const eligible=(task,entry)=>!task.done&&!entry.executed&&entry.schedulingMode!=="fixed"&&validPlanDate(entry.date)&&time(entry.startTime)&&duration(entry)>0;
export function scheduleShiftContext(state,courseId,entryId){
  const course=findScheduleCourse(state,courseId);if(!course)throw new Error("课程已变化，请重新打开。");
  const items=studyTaskItems(state,"0001-01-01","9999-12-31").filter(t=>t.course.id===courseId);
  const task=items.find(t=>t.allocations.some(e=>e.id===entryId)),anchor=task?.allocations.find(e=>e.id===entryId);
  if(!task||!anchor||!eligible(task,anchor))throw new Error("请选择一个关联任务、未完成且未执行的自由时段。");
  const source=courseStudyTasks(course,state.semesters),order=new Map(source.map((t,i)=>[t.id,i]));
  const group=items.filter(t=>sameGroup(task,t)).sort((a,b)=>order.get(a.taskId)-order.get(b.taskId)).map((t,index)=>({...t,ordinal:index+1}));
  const start=group.findIndex(t=>t.taskId===task.taskId);
  return {course,task:group[start],anchor,group,start};
}
function slotsFor(context){
  const slots=new Map();
  const add=(date,startTime,endTime,minutes)=>{
    if(!validPlanDate(date)||!time(startTime)||!(minutes>0))return;
    const key=stamp(date,startTime),previous=slots.get(key);
    if(!previous||previous.minutes<minutes)slots.set(key,{date,startTime,endTime,minutes,key});
  };
  for(const task of context.group)for(const entry of task.allocations)if(eligible(task,entry))add(entry.date,entry.startTime,entry.endTime,duration(entry));
  // Reuse only explicitly saved weekly positions, inside their saved date/skip limits.
  for(const rule of context.course.weeklyRules||[]){
    if(rule.categoryId!==context.task.categoryId||!validPlanDate(rule.fromWeek)||!validPlanDate(rule.untilWeek)||!time(rule.startTime)||!time(rule.endTime)||rule.endTime<=rule.startTime)continue;
    const until=rule.untilWeek<addPlanDays(rule.fromWeek,366)?rule.untilWeek:addPlanDays(rule.fromWeek,366);
    for(let week=planWeek(rule.fromWeek);week<=until;week=addPlanDays(week,7)){
      if((rule.skipWeeks||[]).includes(week))continue;
      const date=addPlanDays(week,Number(rule.weekday)-1);if(!Number.isInteger(Number(rule.weekday))||Number(rule.weekday)<1||Number(rule.weekday)>7)continue;
      add(date,rule.startTime,rule.endTime,minute(rule.endTime)-minute(rule.startTime));
    }
  }
  return [...slots.values()].sort((a,b)=>a.key.localeCompare(b.key));
}
const overlaps=(a,b)=>a.date===b.date&&minute(a.startTime)<minute(b.endTime)&&minute(b.startTime)<minute(a.endTime);
export function previewScheduleShift(state,courseId,input,now=new Date()){
  const context=scheduleShiftContext(state,courseId,input.entryId),end=context.group.findIndex(t=>t.taskId===input.endTaskId);
  if(end<context.start)throw new Error("请选择本任务或后面的结束任务。");
  if(!validPlanDate(input.date)||!time(input.startTime))throw new Error("请在上方填写新的日期和开始时间。");
  const rows=[],retained=[],anchorKey=stamp(context.anchor.date,context.anchor.startTime);
  for(const task of context.group.slice(context.start,end+1)){
    for(const entry of [...task.allocations].sort((a,b)=>stamp(a.date,a.startTime||"").localeCompare(stamp(b.date,b.startTime||"")))){
      if(task.taskId===context.task.taskId&&entry.id!==context.anchor.id&&stamp(entry.date,entry.startTime||"")<anchorKey)continue;
      if(!eligible(task,entry)){retained.push(entry.id);continue;}
      rows.push({entryId:entry.id,taskId:task.taskId,ordinal:task.ordinal,title:task.title,oldDate:entry.date,oldStart:entry.startTime,oldEnd:entry.endTime||clock(minute(entry.startTime)+duration(entry)),minutes:duration(entry),source:entry});
    }
  }
  // The clicked part is the starting position; earlier parts of that task stay in place.
  const anchorIndex=rows.findIndex(row=>row.entryId===context.anchor.id);if(anchorIndex>0)rows.unshift(...rows.splice(anchorIndex,1));
  if(!rows.length||rows.length>200)throw new Error("请选择1至200段已有安排。");
  const slots=slotsFor(context),moving=new Set(rows.map(row=>row.entryId));let cursor="";
  for(let index=0;index<rows.length;index++){
    const row=rows[index],manual=input.positions?.[row.entryId];
    let position=index===0?{date:input.date,startTime:input.startTime}:manual?.date&&manual?.startTime?manual:null;
    if(!position)position=slots.find(slot=>slot.key>=cursor&&slot.minutes>=row.minutes);
    row.errors=[];row.conflicts=[];
    if(!position||!validPlanDate(position.date)||!time(position.startTime)){row.missing=true;row.errors.push("需要补充一个时段");continue;}
    row.date=position.date;row.startTime=position.startTime;
    const endMinute=minute(row.startTime)+row.minutes;
    if(endMinute>1440){row.errors.push("此时段跨到午夜，请另选开始时间");row.endTime="";continue;}
    row.endTime=clock(endMinute);cursor=stamp(row.date,row.endTime);
    if(index&&stamp(row.date,row.startTime)<stamp(rows[index-1].date||"",rows[index-1].endTime||""))row.errors.push("应排在上一项之后");
    if(new Date(stamp(row.date,row.startTime)).getTime()<now.getTime())row.errors.push("新安排已经过去，请选择之后的时间");
    row.changed=stamp(row.date,row.startTime)!==stamp(row.oldDate,row.oldStart)||row.endTime!==row.oldEnd;
  }
  for(const row of rows){
    if(!row.date||!row.endTime)continue;
    for(const entry of studyCalendarEntries(state,row.date,row.date)){
      if(moving.has(entry.id)||!time(entry.startTime))continue;
      const endMinute=entry.endTime&&time(entry.endTime)?minute(entry.endTime):minute(entry.startTime)+duration(entry);
      const hit=endMinute>minute(entry.startTime)?minute(entry.startTime)<minute(row.endTime)&&endMinute>minute(row.startTime):minute(entry.startTime)>=minute(row.startTime)&&minute(entry.startTime)<minute(row.endTime);
      if(hit)row.conflicts.push({id:entry.id,label:[entry.course?.name,entry.taskTitle||entry.title].filter(Boolean).join(" · ")});
    }
    for(const other of rows)if(other!==row&&other.endTime&&overlaps(row,other))row.conflicts.push({id:other.entryId,label:"#"+other.ordinal+" "+other.title});
  }
  const clean=rows.map(({source,...row})=>row),changed=clean.filter(row=>row.changed).length,invalid=clean.some(row=>row.errors.length),conflicts=clean.some(row=>row.conflicts.length);
  const token=JSON.stringify({input:{entryId:input.entryId,endTaskId:input.endTaskId,date:input.date,startTime:input.startTime,positions:input.positions||{}},order:context.group.map(t=>[t.taskId,t.done,t.schedulingMode]),sources:rows.map(row=>{const {course,...source}=row.source;return {id:row.entryId,source};}),retained,rows:clean});
  return {rows:clean,changed,invalid,conflicts,retained:retained.length,token};
}
export function applyScheduleShift(state,courseId,input,expectedToken,{allowConflicts=false,anchorPatch={},now=new Date()}={}){
  const preview=previewScheduleShift(state,courseId,input,now);
  if(preview.token!==expectedToken)throw new Error("安排或任务已变化，请重新预览。");
  if(preview.invalid)throw new Error("请先补全或修正预览中的时间。");
  if(preview.conflicts&&!allowConflicts)throw new Error("存在时间重叠，请先调整或明确确认这些重叠。");
  if(!preview.changed)throw new Error("安排时间没有变化。可收起批量调整，单独保存其他修改。");
  const draft=structuredClone(state),before=captureCoursePlan(draft,courseId);
  for(const row of preview.rows){
    if(!row.changed&&row.entryId!==input.entryId)continue;
    const metadata=row.entryId===input.entryId?Object.fromEntries(["title","detail","period"].filter(key=>Object.hasOwn(anchorPatch,key)).map(key=>[key,anchorPatch[key]])):{};
    patchStudyScheduleEntry(draft,courseId,row.entryId,row.oldDate,{...metadata,date:row.date,startTime:row.startTime,endTime:row.endTime==="24:00"?"":row.endTime,hours:row.minutes/60,viaDrag:true});
  }
  // The shared patcher normalizes course plans. Retain all original task content
  // and untouched event objects; this operation changes scheduling fields only.
  const legacyIds=new Set(preview.rows.filter(row=>row.entryId.startsWith("plan-task:")).map(row=>row.taskId));
  const standalone=findScheduleCourse(state,courseId).tasks||[],standaloneIds=new Set(standalone.map(task=>task.id));
  const rawTasks=new Map([...standalone.map(task=>[task.id,task]),...state.semesters.flatMap(stage=>stage.courses.flatMap(course=>course.categories.flatMap(category=>category.tasks.map(task=>[task.id,task]))))]);
  const keepTask=task=>{
    const original=rawTasks.get(task.id);if(!original)return task;
    return {...(standaloneIds.has(task.id)?task:{}),...structuredClone(original),...(legacyIds.has(task.id)?Object.fromEntries(["plannedDate","plannedStart","plannedEnd","plannedPeriod","scheduleHours","userScheduled"].filter(key=>Object.hasOwn(task,key)).map(key=>[key,task[key]])):{})};
  };
  for(const stage of draft.semesters)for(const course of stage.courses)for(const category of course.categories)category.tasks=category.tasks.map(keepTask);
  draft.timer=structuredClone(state.timer);
  const originalCourse=findScheduleCourse(state,courseId),target=findScheduleCourse(draft,courseId),changedIds=new Set(preview.rows.filter(row=>row.changed||row.entryId===input.entryId).map(row=>row.entryId.split(":")[1]));
  target.weeklyRules=structuredClone(originalCourse.weeklyRules||[]);
  const oldEvents=new Map((originalCourse.planEvents||[]).map(event=>[event.id,event]));
  target.planEvents=(target.planEvents||[]).map(event=>{
    const original=oldEvents.get(event.id);if(!original)return event;
    if(!changedIds.has(event.id))return structuredClone(original);
    return {...structuredClone(original),...Object.fromEntries(["date","startTime","endTime","hours","repeat","completedDates","userScheduled","title","detail","period"].filter(key=>Object.hasOwn(event,key)).map(key=>[key,structuredClone(event[key])]))};
  });
  const oldStandalone=new Map((originalCourse.tasks||[]).map(task=>[task.id,task]));
  target.tasks=(target.tasks||[]).map(task=>{const original=oldStandalone.get(task.id);return original?{...structuredClone(original),...(legacyIds.has(task.id)?Object.fromEntries(["date","startTime","endTime","scheduleHours","userScheduled","period"].filter(key=>Object.hasOwn(task,key)).map(key=>[key,task[key]])):{})}:task;});
  recordCoursePlanChange(draft,courseId,before,"批量调整安排");
  return {state:draft,changed:preview.changed,firstDate:preview.rows[0].date};
}

export function preserveScheduleShiftNotes(restored,live){
  const index=new Map();
  function visit(state,callback){
    for(const stage of state.semesters||[]){
      callback(stage,"stage");for(const course of stage.courses||[]){callback(course,"course");for(const category of course.categories||[]){callback(category,"category");for(const task of category.tasks||[])callback(task,"task");}}
    }
    for(const course of scheduleCoursesForNotes(state))for(const task of course.tasks||[])callback(task,"task");
  }
  visit(live,(item,kind)=>index.set(kind+":"+item.id,item));
  visit(restored,(item,kind)=>{const current=index.get(kind+":"+item.id);if(current)for(const key of ["note","attachments"])if(Object.hasOwn(current,key))item[key]=structuredClone(current[key]);});
  return restored;
}
