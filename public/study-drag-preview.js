import {calendarElementScale} from "./study-calendar-zoom.js";
const PIXELS_PER_HOUR=56;
const clock=minutes=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
// Preview and drop share this calculation; hover never writes study data.
export function scheduleDropTime({startHour,pointerOffset,grabOffset=0,hours,scale=1}){
  const startMinute=Math.max(startHour*60,Math.min(1425,Math.round((startHour*60+(pointerOffset-grabOffset)*60/(PIXELS_PER_HOUR*(scale>0?scale:1)))/15)*15));
  const duration=Math.round(hours*60),endMinute=startMinute+duration;
  return {startMinute,endMinute,startTime:clock(startMinute),endTime:endMinute<1440?clock(endMinute):"",
    endLabel:endMinute<=1440?clock(endMinute):clock(endMinute%1440),crossesMidnight:endMinute>1440,
    top:(startMinute-startHour*60)*PIXELS_PER_HOUR/60,height:Math.min(duration,1440-startMinute)*PIXELS_PER_HOUR/60};
}
export function createScheduleDragFeedback(root){
  let preview=null,source=null,ghost=null,grabOffset=0;
  const heights=new Map(),extraTicks=[];
  function clear(){
    preview?.remove();preview=null;
    root.querySelectorAll(".schedule-drop-over").forEach(el=>el.classList.remove("schedule-drop-over"));
  }
  function expandTimeline(endMinute){
    if(!root.querySelector(".schedule-day-grid"))return;
    const grid=root.querySelector(".schedule-day-grid"),start=Number(grid.dataset.startHour),required=Math.ceil(Math.min(1440,endMinute)/60),needed=(required-start)*PIXELS_PER_HOUR;
    const axis=root.querySelector(".schedule-hours"),original=Number(heights.get(grid)?.replace("px","")||grid.style.height.replace("px",""));
    if(needed<=Number(grid.style.height.replace("px","")))return;
    for(const el of root.querySelectorAll(".schedule-day-grid,.schedule-hours")){
      if(!heights.has(el))heights.set(el,el.style.height);
      el.style.height=needed+"px";
    }
    const previousEnd=start+original/PIXELS_PER_HOUR;
    for(let hour=previousEnd;hour<required;hour++){
      if(axis.querySelector('[data-drag-hour="'+hour+'"]'))continue;
      const tick=document.createElement("span");tick.dataset.dragHour=hour;tick.style.top=(hour-start)*PIXELS_PER_HOUR+"px";tick.textContent=clock(hour*60);axis.appendChild(tick);extraTicks.push(tick);
    }
  }
  function finish(){
    clear();source?.classList.remove("is-drag-source");source=null;ghost?.remove();ghost=null;grabOffset=0;
    for(const [el,height]of heights)el.style.height=height;heights.clear();for(const tick of extraTicks)tick.remove();extraTicks.length=0;
  }
  return {
    get grabOffset(){return grabOffset;},
    start(event,element,{hours=0,keepGrabOffset=false}={}){
      finish();source=element;
      if(keepGrabOffset&&source)grabOffset=Math.max(0,Math.min(hours*PIXELS_PER_HOUR*calendarElementScale(source),event.clientY-source.getBoundingClientRect().top));
      source?.classList.add("is-drag-source");
      // A transparent native drag image leaves the exact calendar preview visible.
      ghost=document.createElement("canvas");ghost.width=1;ghost.height=1;ghost.className="schedule-native-drag-image";document.body.appendChild(ghost);event.dataTransfer.setDragImage(ghost,0,0);
    },
    show(cell,{date="",startTime="",endTime="",endLabel="",hours=0,title="",caption="",placement=null,invalid=false}){
      clear();
      preview=document.createElement("div");preview.className="schedule-drop-preview"+(placement?" is-timed":" is-date")+(invalid?" is-invalid":"");
      preview.dataset.dropPreview="";Object.assign(preview.dataset,{date,startTime,endTime,hours:String(hours)});
      const heading=document.createElement("strong"),dateLine=document.createElement("span"),task=document.createElement("small"),hint=document.createElement("small");
      heading.className="schedule-drop-preview-time";heading.textContent=startTime?startTime+"–"+(endLabel||endTime):caption;
      dateLine.textContent=date+(hours?" · "+new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(hours)+" h":"");
      task.className="schedule-drop-preview-title";task.textContent=title;hint.className="schedule-drop-preview-hint";hint.textContent=startTime?caption:"";
      preview.append(heading,dateLine,task,hint);
      if(placement){expandTimeline(placement.endMinute);preview.style.top=placement.top+"px";preview.style.height=placement.height+"px";preview.classList.toggle("is-short",placement.height<70);if(invalid&&placement.height<70)heading.textContent+=" · "+caption;}
      else cell.classList.add("schedule-drop-over");
      cell.appendChild(preview);
    },
    clear,finish
  };
}
