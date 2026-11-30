// Browser navigation stores view locations only. Task undo/redo remains in the app data history.
export function createStudyNavigation({read,apply,window:win=window}){
  const key="studyTrackerNavigation";
  let restoring=false,current=null,scroll={x:win.scrollX,y:win.scrollY},pending=0,scrollSave=0;
  const previousScrollRestoration=win.history.scrollRestoration;win.history.scrollRestoration="manual";
  const signature=route=>JSON.stringify(route);
  function payload(route,position=scroll){return {...win.history.state,[key]:{route,scroll:position}};}
  function sync(){
    if(restoring)return;
    const next=read();if(!next)return;
    if(!current){current=next;win.history.replaceState(payload(next), "");return;}
    if(signature(next)===signature(current))return;
    win.history.replaceState(payload(current),"");
    current=next;scroll={x:win.scrollX,y:win.scrollY};
    win.history.pushState(payload(next),"");
  }
  async function restore(saved){
    if(!saved?.route)return;
    const token=++pending;clearTimeout(scrollSave);restoring=true;current=saved.route;
    try{
      apply(saved.route);current=read()||saved.route;win.history.replaceState(payload(current,saved.scroll||{x:0,y:0}),"");
      await new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve)));
      if(token!==pending)return;
      scroll=saved.scroll||{x:0,y:0};win.scrollTo(scroll.x,scroll.y);
    }finally{if(token===pending)restoring=false;}
  }
  const onScroll=()=>{if(!restoring){scroll={x:win.scrollX,y:win.scrollY};clearTimeout(scrollSave);scrollSave=setTimeout(()=>{if(current&&!restoring)win.history.replaceState(payload(current),"");},200);}};
  const onPop=e=>restore(e.state?.[key]);
  win.addEventListener("scroll",onScroll,{passive:true});win.addEventListener("popstate",onPop);
  const initial=win.history.state?.[key];
  if(initial)restore(initial);else sync();
  return {sync,restoring:()=>restoring,dispose(){clearTimeout(scrollSave);win.history.scrollRestoration=previousScrollRestoration;win.removeEventListener("scroll",onScroll);win.removeEventListener("popstate",onPop);}};
}
