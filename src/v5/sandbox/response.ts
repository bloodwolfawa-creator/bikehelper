import {clamp,damperLoss,spring,shockDrag,shockGas,step} from "../physics";
import {forkStroke,linkage,type Design} from "../design/geometry";
import {held,inPlace,type State,type World} from "./state";
import type {Side} from "./kit";

export function suspensionContact(id:string):Side|undefined{
  if(id==="fork"||id==="lowers")return "front";
  if(id==="shock"||id==="rocker"||id==="swing"||id==="link"||id==="leftLink")return "rear";
}
export function supported(w:World,s:State,side:Side){
  const rear=side==="rear";
  if(rear?w.d.suspension!=="full":w.d.suspension==="rigid")return false;
  const parts=rear?["shock","link","leftLink","leftSwingEye","leftRockerEye","rocker","swing","rockerEye","swingEye","mainPivot","shockFoot","shockEye","rockerPivot"]:
    ["fork","lowers","leftFoot","rightFoot"];
  return parts.every(k=>inPlace(w,s,k)&&(!w.bolts.has(k)||held(w,s,k)));
}

// Incremental displacement under a local hand load, measured from the
// unloaded workstand pose. Travel is in metres internally, mm at the mesh.
// Distinct from the riding solver, which also includes weight transfer,
// terrain, tyre deflection and the static sag of the loaded bike.
const unloaded=()=>({q:0,v:0,peak:0});
export class HandLoad{
  front=unloaded();
  rear=unloaded();
  private d?:Design;
  private rig?:ReturnType<typeof linkage>;
  get moving(){return !!(this.front.v||this.rear.v)}
  clear(){this.front=unloaded();this.rear=unloaded()}
  step(w:World,s:State,dt:number,side?:Side,press=0){
    if(this.d!==w.d){this.d=w.d;this.rig=linkage(w.d);this.clear()}
    const count=Math.ceil(dt/step),h=dt/count;
    if(!count||dt<0)return;
    for(const key of ["front","rear"] as const){
      const f=this[key],active=key===side;
      if(!active&&!f.q&&!f.v)continue;
      if(!supported(w,s,key)){this[key]=unloaded();continue}
      const rear=key==="rear",coil=w.build.coil&&!rear,stroke=forkStroke(w.d,coil),max=rear?.12:stroke*.001;
      const damper={...w.base[rear?"rearDamper":"frontDamper"],psi:s[key].gas,locked:s[key].locked,rebound:s[key].rebound};
      const force=active?clamp(press,0,1.65)*(rear?605:475):0;
      for(let i=0;i<count;i++){
        const arm=rear?this.rig!.sample(f.q*1000):null;
        const leverage=arm?clamp(arm.ratio,.125,1/.85):1;
        const loss=(rear?shockDrag:damperLoss)(damper,f.v*leverage,s.life[key].seal)*leverage;
        const support=arm?shockGas(arm.compression*.001,damper).load:
          spring(f.q,damper,false,coil,stroke,s[key].preload);
        const net=force-support*leverage-loss;
        f.v+=net*h/(rear?22:16);
        f.q+=f.v*h;
        if(f.q<=0||f.q>=max){f.q=clamp(f.q,0,max);f.v=0}
        if(Math.abs(f.v)<.00005&&Math.abs(net)<.25)f.v=0;
        if(!active&&f.q<.00002&&Math.abs(f.v)<.001){f.q=0;f.v=0}
        f.peak=Math.max(f.peak,f.q);
      }
    }
  }
}
