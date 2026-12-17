import {breakpointFor,designLayout,MIN_SAFE_HEIGHT,sideInset} from "../layout";
import type {U1LayoutReport} from "../measure";

// Chrome lives in sibling grid tracks. Never pass U1's design floor to the r5 camera.
export function measureU2(stage: HTMLElement): U1LayoutReport {
  const {x,y,width,height}=stage.getBoundingClientRect();
  const viewport={width:innerWidth,height:innerHeight};
  const dx=sideInset(width),dy=Math.min(20,Math.ceil(height*.04));
  const safeArea={x:dx,y:dy,width:Math.max(0,width-2*dx),height:Math.max(0,height-2*dy)};
  const area=Math.max(1,innerWidth*innerHeight);
  return {viewport,breakpoint:breakpointFor(innerWidth),compact:true,
    canvas:{x,y,width,height},safeArea,occlusions:[],
    design:designLayout(innerWidth,innerHeight),shed:[],insufficient:safeArea.height<MIN_SAFE_HEIGHT,
    coverage:{canvas:width*height/area,safe:safeArea.width*safeArea.height/area}};
}
export function observeU2(stage:HTMLElement, report:(r:U1LayoutReport)=>void) {
  let key="";
  function measure(){
    const next=measureU2(stage);
    const signature=JSON.stringify([next.canvas,next.viewport]);
    if(next.canvas.width && next.canvas.height && key!==signature){
      key=signature;
      report(next);
    }
  }
  const resize=new ResizeObserver(measure);
  resize.observe(stage);
  window.addEventListener("resize",measure);
  window.addEventListener("scroll",measure,true);
  measure();
  return ()=>{resize.disconnect();window.removeEventListener("resize",measure);
    window.removeEventListener("scroll",measure,true)};
}