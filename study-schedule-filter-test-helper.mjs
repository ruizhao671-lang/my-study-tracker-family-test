export async function setScheduleFilter(page,id=""){
 const picker=page.locator("[data-schedule-filter]");
 if(!await picker.getAttribute("open").then(value=>value!==null))await picker.locator("summary").first().click();
 await picker.locator(id?"[data-course-filter-none]":"[data-course-filter-all]").click();
 if(id){const target=picker.locator('[data-course-choice][value="'+id+'"]').first();await target.evaluate(el=>{for(let node=el.parentElement;node;node=node.parentElement)if(node.tagName==="DETAILS")node.open=true;});await target.check();}
 await picker.locator("summary").first().click();
}
export async function scheduleFilterValue(page){
 const ids=JSON.parse(await page.locator("[data-schedule-filter]").getAttribute("data-selection"));
 return ids===null?"":ids.length===1?ids[0]:ids.join(",");
}
