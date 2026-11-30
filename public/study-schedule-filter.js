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
export function scheduleCourseGroups(state){
  const courses=scheduleCourses(state),assigned=new Set(),groups=[];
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
export function renderScheduleCourseFilter(state,selection,open=false){
  const courses=scheduleCourses(state),groups=scheduleCourseGroups(state),chosen=courses.filter(c=>matchesScheduleCourses(selection,c.id));
  const label=selection===null?w("全部课程","All courses"):chosen.length===1?chosen[0].name:w("已选 "+chosen.length+" 门课",chosen.length+" courses selected");
  return `<div class="schedule-filter-field"><span>${w("课程 / 时间块","Courses / periods")}</span><details class="schedule-course-filter" data-schedule-filter data-selection="${esc(JSON.stringify(selection))}" ${open?"open":""}>
    <summary class="input" title="${esc(label)}"><span data-course-filter-label>${esc(label)}</span><span aria-hidden="true">⌄</span></summary>
    <div class="schedule-course-menu" data-course-filter-menu>
      <div class="schedule-course-tools"><button class="btn secondary" type="button" data-course-filter-all>${w("全选","Select all")}</button><button class="btn secondary" type="button" data-course-filter-none>${w("清空","Clear")}</button></div>
      <label class="schedule-course-search">${w("搜索课程","Search courses")}<input class="input" type="search" data-course-filter-search placeholder="${w("课程名或编号","Course name or code")}"></label>
      <div class="schedule-course-groups">${groups.filter(group=>group.courses.length).map(group=>`<section class="schedule-course-group" data-course-filter-group="${esc(group.id)}">
        <label class="schedule-course-group-title"><input type="checkbox" data-course-group-choice value="${esc(group.id)}" ${group.courses.length&&group.courses.every(c=>matchesScheduleCourses(selection,c.id))?"checked":""} ${group.courses.length?"":"disabled"}><span>${esc(group.block?schedulePeriodName(group.block,en()):w("未分配时间块","No assigned period"))}<small>${group.block?esc(group.block.start+" — "+group.block.end)+" · ":""}${group.courses.length} ${w("门课","courses")}</small></span></label>
        ${group.courses.map(course=>`<label class="schedule-course-choice" data-course-filter-row data-search="${esc([course.name,course.code].filter(Boolean).join(" "))}"><input type="checkbox" data-course-choice value="${esc(course.id)}" ${matchesScheduleCourses(selection,course.id)?"checked":""}><span>${esc(course.name)}</span></label>`).join("")}
      </section>`).join("")||`<p class="degree-help">${w("暂无课程","No courses yet")}</p>`}</div>
      <p class="schedule-course-filter-help">${w("勾选时间块可选择整组课程，可同时选择多组。","Select a period for all its courses, or combine courses from several periods.")}</p>
    </div></details></div>`;
}
let outsideListener=null;
export function bindScheduleCourseFilter(root,state,selection,{change,toggle}){
  const picker=root.querySelector("[data-schedule-filter]");if(!picker)return;
  const groups=scheduleCourseGroups(state);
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
  const update=(next,focus)=>change(next,{scroll:picker.querySelector("[data-course-filter-menu]").scrollTop,focus,query:picker.querySelector("[data-course-filter-search]").value});
  picker.addEventListener("change",e=>{
    if(e.target.matches("[data-course-choice]"))update(toggleScheduleCourses(state,selection,[e.target.value],e.target.checked),{kind:"course",id:e.target.value});
    if(e.target.matches("[data-course-group-choice]"))update(toggleScheduleCourses(state,selection,groups.find(g=>g.id===e.target.value)?.courses.map(c=>c.id)||[],e.target.checked),{kind:"group",id:e.target.value});
  });
  picker.addEventListener("click",e=>{
    if(e.target.closest("[data-course-filter-all]"))update(null,{kind:"all"});
    if(e.target.closest("[data-course-filter-none]"))update([],{kind:"none"});
  });
  picker.addEventListener("input",e=>{
    if(!e.target.matches("[data-course-filter-search]"))return;
    const clean=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase(),query=clean(e.target.value);
    for(const row of picker.querySelectorAll("[data-course-filter-row]"))row.hidden=!clean(row.dataset.search).includes(query);
    for(const group of picker.querySelectorAll("[data-course-filter-group]"))group.hidden=!!query&&![...group.querySelectorAll("[data-course-filter-row]")].some(row=>!row.hidden);
  });
  picker.addEventListener("keydown",e=>{if(e.key==="Escape"){picker.open=false;picker.querySelector("summary").focus();e.stopPropagation();}});
  if(outsideListener)document.removeEventListener("click",outsideListener);
  outsideListener=e=>{if(e.target.isConnected&&picker.isConnected&&picker.open&&!picker.contains(e.target))picker.open=false;};
  document.addEventListener("click",outsideListener);
}
