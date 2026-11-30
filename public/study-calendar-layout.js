// Allocate stable, equal-width lanes for overlapping planned and actual intervals.
export function layoutCalendarBlocks(items){
  const placed=items.map(item=>({...item})).sort((a,b)=>a.start-b.start||a.end-b.end);
  let group=[],until=-Infinity;
  for(const item of placed){
    if(item.start>=until){group=[];until=-Infinity;}
    item.lane=0;
    while(group.some(other=>(other.visualEnd??other.end)>item.start&&other.lane===item.lane))item.lane++;
    group.push(item);until=Math.max(until,item.visualEnd??item.end);
    const lanes=Math.max(...group.map(other=>other.lane))+1;
    for(const other of group)other.lanes=Math.max(other.lanes||1,lanes);
  }
  return placed;
}
