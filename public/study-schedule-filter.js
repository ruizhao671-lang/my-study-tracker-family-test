import {scheduleCourses} from "./study-workspace.js";
import {courseStudyTasks} from "./study-plan-core.js";
const en=()=>window.studyI18n?.getLanguage?.()==="en";
const w=(zh,english)=>en()?english:zh;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function schedulePeriodName(block,english=false){
  if(block.kind==="lecture"&&block.name?.endsWith(" · Vorlesungszeit"))return block.name.replace("Vorlesungszeit",english?"Teaching period":"上课期间");
  if(block.kind==="break"&&block.name?.endsWith(" · Vorlesungsfreie Zeit"))return block.name.replace("Vorlesungsfreie Zeit",english?"Semester break":"假期");
  return block.name||"";
}
// A read-only projection. Selecting a period selects its courses, not new dates.
export function scheduleCourseGroups(state,grouping="period"){
  const courses=scheduleCourses(state),assigned=new Set(),groups=[];
  if(grouping==="stage"){
    for(const stage of state.semesters||[]){
      const sourceIds=new Set((stage.courses||[]).map(c=>c.id)),children=courses.filter(c=>sourceIds.has(c.courseId));
      children.forEach(c=>assigned.add(c.id));
      const references=(state.degreePlan?.blocks||[]).filter(block=>children.some(course=>course.blockId===block.id||courseStudyTasks(course,state.semesters||[]).some(t=>t.blockId===block.id)));
      if(children.length)groups.push({id:"stage:"+stage.id,stage,block:null,references,courses:children});
    }
    const other=courses.filter(c=>!assigned.has(c.id));
    if(other.length)groups.push({id:"__unassigned",block:null,pool:true,courses:other});
    return groups;
  }
  for(const block of state.degreePlan?.blocks||[]){
    const children=courses.filter(course=>course.blockId===block.id||courseStudyTasks(course,state.semesters||[]).some(t=>t.blockId===block.id));
    children.forEach(c=>assigned.add(c.id));
    groups.push({id:block.id,block,courses:children});
  }
  const other=courses.filter(c=>!assigned.has(c.id));
  if(other.length)groups.push({id:"__unassigned",block:null,courses:other});
  return groups;
}
export const matchesScheduleCourses=(selection,id)=>selection===null||selection.includes(id);
export function normalizeScheduleSelection(state,selection){
  if(selection===null)return null;
  const available=new Set(scheduleCourses(state).map(c=>c.id));
  return [...new Set(selection)].filter(id=>available.has(id));
}
export function toggleScheduleCourses(state,selection,ids,checked){
  const all=scheduleCourses(state).map(c=>c.id),selected=new Set(selection===null?all:normalizeScheduleSelection(state,selection));
  for(const id of ids)if(all.includes(id)){if(checked)selected.add(id);else selected.delete(id);}
  return selected.size===all.length?null:all.filter(id=>selected.has(id));
}
export function renderScheduleCourseFilter(state,selection,open=false,grouping="stage",extrasOpen=false){
  const courses=scheduleCourses(state),groups=scheduleCourseGroups(state,grouping),chosen=courses.filter(c=>matchesScheduleCourses(selection,c.id));
  const label=selection===null?w("全部课程","All courses"):chosen.length===1?chosen[0].name:w("已选 "+chosen.length+" 门课",chosen.length+" courses selected");
  const renderGroup=group=>{
    const title=group.stage?(group.stage.name||w("未命名学习阶段","Unnamed study stage")):group.block?schedulePeriodName(group.block,en()):group.pool?w("整组选择","Select group"):w("未分配时间块","No assigned period");
    const reference=group.references?.map(b=>schedulePeriodName(b,en())).join(" / ");
    const meta=group.stage?group.courses.length+" "+w("门课","courses")+(reference?" · "+w("参考：","Reference: ")+reference:""):
      (group.block?group.block.start+" — "+group.block.end+" · ":"")+group.courses.length+" "+w("门课","courses");
    return `<section class="schedule-course-group" data-course-filter-group="${esc(group.id)}">
      <label class="schedule-course-group-title"><input type="checkbox" data-course-group-choice value="${esc(group.id)}" ${group.courses.every(c=>matchesScheduleCourses(selection,c.id))?"checked":""}><span>${esc(title)}<small>${esc(meta)}</small></span></label>
      ${group.courses.map(course=>`<label class="schedule-course-choice" data-course-filter-row data-search="${esc([course.name,course.code].filter(Boolean).join(" "))}"><input type="checkbox" data-course-choice value="${esc(course.id)}" ${matchesScheduleCourses(selection,course.id)?"checked":""}><span>${esc(course.name)}</span></label>`).join("")}
    </section>`;
  };
  return `<div class="schedule-filter-field"><span>${w("课程 / 学习阶段","Courses / study stages")}</span><details class="schedule-course-filter" data-schedule-filter data-selection="${esc(JSON.stringify(selection))}" data-grouping="${grouping}" ${open?"open":""}>
    <summary class="input" title="${esc(label)}"><span data-course-filter-label>${esc(label)}</span><span aria-hidden="true">⌄</span></summary>
    <div class="schedule-course-menu" data-course-filter-menu>
      <div class="schedule-course-grouping" role="group" aria-label="${w("课程分组方式","Group courses by")}">${[["stage",w("我的学习阶段","My study stages")],["period",w("毕业规划时间块","Degree plan periods")]].map(([value,name])=>`<button class="btn secondary" type="button" data-course-grouping="${value}" value="${value}" aria-pressed="${grouping===value}">${name}</button>`).join("")}</div>
      <div class="schedule-course-tools"><button class="btn secondary" type="button" data-course-filter-all>${w("全选","Select all")}</button><button class="btn secondary" type="button" data-course-filter-none>${w("清空","Clear")}</button></div>
      <label class="schedule-course-search">${w("搜索课程","Search courses")}<input class="input" type="search" data-course-filter-search placeholder="${w("课程名或编号","Course name or code")}"></label>
      <div class="schedule-course-groups">${groups.filter(group=>group.courses.length).map(group=>group.pool?`<details class="schedule-course-extra" data-course-extra ${extrasOpen?"open":""}><summary>${w("毕业规划中的其他课程","Other degree-plan courses")} · ${group.courses.length}</summary><p class="degree-help">${w("这些课程尚未关联到你的学习阶段，包含毕业模板中的待规划课程。","These courses have no linked study stage, including courses from the degree template.")}</p>${renderGroup(group)}</details>`:renderGroup(group)).join("")||`<p class="degree-help">${w("暂无课程","No courses yet")}</p>`}</div>
      <p class="schedule-course-filter-help">${grouping==="stage"?w("勾选阶段可选择整组课程。归组与实际学习、考试日期独立，允许跨期安排。","Select a stage for all its courses. Study and exam dates may fall outside the reference period."):w("勾选时间块可选择整组课程，可同时选择多组。","Select a period for all its courses, or combine courses from several periods.")}</p>
    </div></details></div>`;
}
let outsideListener=null;
export function bindScheduleCourseFilter(root,state,selection,{change,toggle,grouping="stage"}){
  const picker=root.querySelector("[data-schedule-filter]");if(!picker)return;
  const groups=scheduleCourseGroups(state,grouping);
  for(const input of picker.querySelectorAll("[data-course-group-choice]")){
    const ids=groups.find(g=>g.id===input.value)?.courses.map(c=>c.id)||[],count=ids.filter(id=>matchesScheduleCourses(selection,id)).length;
    input.indeterminate=count>0&&count<ids.length;
  }
  const position=()=>{
    const menu=picker.querySelector("[data-course-filter-menu]");menu.style.transform="";
    if(picker.open){const rect=menu.getBoundingClientRect(),offset=Math.min(0,window.innerWidth-14-rect.right);if(offset)menu.style.transform="translateX("+Math.max(14-rect.left,offset)+"px)";}
  };
  picker.addEventListener("toggle",()=>{if(picker.isConnected){toggle(picker.open);position();}});
  position();
  const update=(next,focus,extra={})=>change(next,{scroll:picker.querySelector("[data-course-filter-menu]").scrollTop,focus,query:picker.querySelector("[data-course-filter-search]").value,extrasOpen:picker.querySelector("[data-course-extra]")?.open===true,...extra});
  picker.addEventListener("change",e=>{
    if(e.target.matches("[data-course-choice]"))update(toggleScheduleCourses(state,selection,[e.target.value],e.target.checked),{kind:"course",id:e.target.value});
    if(e.target.matches("[data-course-group-choice]"))update(toggleScheduleCourses(state,selection,groups.find(g=>g.id===e.target.value)?.courses.map(c=>c.id)||[],e.target.checked),{kind:"group",id:e.target.value});
  });
  picker.addEventListener("click",e=>{
    const mode=e.target.closest("[data-course-grouping]");if(mode&&mode.dataset.courseGrouping!==grouping)update(selection,{kind:"grouping",id:mode.dataset.courseGrouping},{grouping:mode.dataset.courseGrouping,scroll:0,extrasOpen:false});
    if(e.target.closest("[data-course-filter-all]"))update(null,{kind:"all"});
    if(e.target.closest("[data-course-filter-none]"))update([],{kind:"none"});
  });
  picker.addEventListener("input",e=>{
    if(!e.target.matches("[data-course-filter-search]"))return;
    const clean=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase(),query=clean(e.target.value);
    for(const row of picker.querySelectorAll("[data-course-filter-row]"))row.hidden=!clean(row.dataset.search).includes(query);
    for(const group of picker.querySelectorAll("[data-course-filter-group]"))group.hidden=!!query&&![...group.querySelectorAll("[data-course-filter-row]")].some(row=>!row.hidden);
    const extra=picker.querySelector("[data-course-extra]");if(extra){extra.hidden=!!query&&![...extra.querySelectorAll("[data-course-filter-row]")].some(row=>!row.hidden);if(query&&!extra.hidden)extra.open=true;}
  });
  picker.addEventListener("keydown",e=>{if(e.key==="Escape"){picker.open=false;toggle(false);picker.querySelector("summary").focus();e.stopPropagation();}});
  if(outsideListener)document.removeEventListener("click",outsideListener);
  outsideListener=e=>{if(e.target.isConnected&&picker.isConnected&&picker.open&&!picker.contains(e.target)){picker.open=false;toggle(false);}};
  document.addEventListener("click",outsideListener);
}
