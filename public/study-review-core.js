import {studyTaskItems,studyScheduleEntries,studySchedulePeriod,studySessionHours,addPlanDays,validPlanDate} from "./study-plan-core.js";
const dayKey=now=>{const d=new Date(now);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
export function reviewRange(period,date,now=Date.now()){
  date=validPlanDate(date)?date:dayKey(now);
  return period==="stage"?{first:"0001-01-01",last:"9999-12-31",from:-Infinity,until:Infinity,date}:
    (()=>{const {first,last}=studySchedulePeriod(date,["day","month"].includes(period)?period:"week");return {first,last,from:new Date(first+"T00:00:00").getTime(),until:new Date(addPlanDays(last,1)+"T00:00:00").getTime(),date};})();
}
const overlap=(a,b,from,until)=>Math.max(0,Math.min(b,until)-Math.max(a,from));
export function reviewRecordMs(record,from,until,now=Date.now()){
  until=Math.min(until,now);
  const segments=(record.segments||[]).filter(s=>Number(s.startAt)&&Number(s.endAt)>Number(s.startAt));
  const duration=Math.max(0,Number(record.durationMs)||0);
  if(segments.length){const total=segments.reduce((n,s)=>n+s.endAt-s.startAt,0),inside=segments.reduce((n,s)=>n+overlap(s.startAt,s.endAt,from,until),0);return total?duration*inside/total:0;}
  const span=Number(record.endAt)-Number(record.startAt);
  return span>0?duration*overlap(record.startAt,record.endAt,from,until)/span:0;
}
export function reviewActiveMs(active,from,until,now=Date.now()){
  if(!active)return 0;until=Math.min(until,now);
  if(active.segments?.length)return active.segments.reduce((n,s)=>n+(Number(s.startAt)?overlap(Number(s.startAt),s.endAt?Number(s.endAt):active.status==="running"?now:Number(s.startAt),from,until):0),0);
  const elapsed=Math.max(0,Number(active.elapsedMs)||0)+(active.status==="running"&&active.resumedAt?Math.max(0,now-active.resumedAt):0);
  return reviewRecordMs({startAt:Number(active.startedAt),endAt:now,durationMs:elapsed},from,until,now);
}
export function reviewMembership(state,stageId=""){
  const courseStages=new Map(),taskStages=new Map();
  for(const stage of state.semesters||[])for(const course of stage.courses||[]){
    courseStages.set(course.id,stage.id);for(const cat of course.categories||[])for(const task of cat.tasks||[])taskStages.set(task.id,stage.id);
  }
  return {stageId,courseStages,taskStages};
}
export function reviewRecordMatches(record,membership){
  return !membership.stageId||[record.semesterId,membership.courseStages.get(record.courseId),membership.taskStages.get(record.taskId)].find(Boolean)===membership.stageId;
}
export function reviewSessionStatus(entry,now=Date.now()){
  if(entry.executed)return "complete";
  const date=entry.date;
  const boundary=entry.endTime?new Date(date+"T"+entry.endTime).getTime():
    entry.startTime&&studySessionHours(entry)>0?new Date(date+"T"+entry.startTime).getTime()+studySessionHours(entry)*3600000:
    new Date(addPlanDays(date,1)+"T00:00:00").getTime();
  return boundary<now?"missed":date>dayKey(now)||entry.startTime&&new Date(date+"T"+entry.startTime).getTime()>now?"future":"pending";
}
// A read-only view of canonical tasks, their planned sessions and actual records.
export function studyReviewSnapshot(state,{stageId="",period="week",date=""}={},now=Date.now()){
  const range=reviewRange(period,date,now),membership=reviewMembership(state,stageId);
  const belongs=course=>!stageId||membership.courseStages.get(course.courseId)===stageId;
  const sessions=studyScheduleEntries(state,range.first,range.last).filter(e=>e.date&&belongs(e.course)&&(e.kind==="task"||["study","class","workshop"].includes(e.type)));
  const actualByTask=new Map();let recordedMs=0;
  for(const record of state.timer?.sessions||[]){if(!reviewRecordMatches(record,membership))continue;const ms=reviewRecordMs(record,range.from,range.until,now);recordedMs+=ms;if(record.taskId&&ms)actualByTask.set(record.taskId,(actualByTask.get(record.taskId)||0)+ms);}
  const active=state.timer?.active,activeMatches=!!active&&reviewRecordMatches(active,membership),activeMs=activeMatches?reviewActiveMs(active,range.from,range.until,now):0;
  if(activeMs&&active.taskId)actualByTask.set(active.taskId,(actualByTask.get(active.taskId)||0)+activeMs);
  const allTasks=studyTaskItems(state,range.first,range.last).filter(t=>belongs(t.course)),linked=new Set(sessions.map(e=>e.taskId).filter(Boolean));
  const tasks=allTasks.filter(t=>period==="stage"||linked.has(t.taskId)||actualByTask.has(t.taskId)||activeMatches&&active.taskId===t.taskId&&(activeMs>0||now>=range.from&&now<range.until)||
    (t.deadline&&t.deadline>=range.first&&t.deadline<=range.last)||
    (t.window.start?t.window.start<=range.last&&(!t.window.end||t.window.end>=range.first):t.window.end&&t.window.end>=range.first&&t.window.end<=range.last));
  const byId=new Map(allTasks.map(t=>[t.taskId,t]));
  for(const e of sessions){e.reviewTask=byId.get(e.taskId)||null;e.reviewStatus=reviewSessionStatus(e,now);}
  sessions.sort((a,b)=>(a.reviewStatus==="missed"?0:a.executed?2:1)-(b.reviewStatus==="missed"?0:b.executed?2:1)||a.date.localeCompare(b.date)||(a.startTime||"").localeCompare(b.startTime||""));
  tasks.sort((a,b)=>Number(a.done)-Number(b.done)||(a.deadline||a.window.end||"9999").localeCompare(b.deadline||b.window.end||"9999")||a.course.name.localeCompare(b.course.name));
  return {range,membership,stageId,period,sessions,tasks,allTasks,actualByTask,recordedMs,activeMs,activeMatches,
    executed:sessions.filter(s=>s.executed).length,plannedMs:sessions.reduce((n,e)=>n+studySessionHours(e)*3600000,0),
    executedMs:sessions.filter(e=>e.executed).reduce((n,e)=>n+studySessionHours(e)*3600000,0),
    missed:sessions.filter(e=>e.reviewStatus==="missed").length,completed:tasks.filter(t=>t.done).length,
    unscheduled:allTasks.filter(t=>!t.done&&!t.allocations.length).length};
}
