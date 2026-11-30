export function normalizeCalendarZoom(value){
  const number=Number(value);
  return Number.isFinite(number)?Math.round(Math.min(2,Math.max(.5,number))*100)/100:1;
}
export function calendarElementScale(element){
  return normalizeCalendarZoom(element?.closest?.("[data-calendar-canvas]")?.dataset.calendarZoom||1);
}
export function resizedCalendarZoom(base,next){
  const width=Math.max(1,next.width)/Math.max(1,base.width),height=Math.max(1,next.height)/Math.max(1,base.height);
  const factor=Math.abs(Math.log(width))>Math.abs(Math.log(height))?width:height;
  return normalizeCalendarZoom(base.zoom*factor);
}
