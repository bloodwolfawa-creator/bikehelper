import {useLayoutEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight,Disc3,Pause,Play,RotateCcw} from "lucide-react";
import {Pedal} from "./Pedal";
import type {Projection} from "./Feel";
import type {TestBike} from "../runtime";

// Run the real chain model on a stand. Never advance the road clock or
// record a sample. A held brake cuts the drive before the wheel stops.
export function Roller({b,projection}:{b:TestBike;projection?:{current?:Projection}}){
  const [hand,grab]=useState(false);
  useLayoutEffect(()=>{if(!projection)grab(false)},[projection]);
  const [spin,turn]=useState(false),[hold,pull]=useState(false);
  const [gear,refresh]=useState("");
  const velocity=useRef(0),touched=useRef(false);
  const g=b.gear;
  useLayoutEffect(()=>{
    const scope=b.scope;
    return ()=>{if(touched.current)(scope??b.scope)?.restoreDrive()};
  },[b]);
  useLayoutEffect(()=>{
    if(!g||hand||(!spin&&!hold&&!touched.current))return;
    const release=()=>pull(false);
    const pause=()=>{turn(false);pull(false)};
    let frame=0,t=performance.now(),last="";
    const tick=(now:number)=>{
      if(!b.body||!b.scope||b.workDisplay)return;
      const dt=Math.min(.06,(now-t)/1000);t=now;
      const cadence=spin&&!hold?.95:0;
      velocity.current=hold?Math.max(0,velocity.current-58*dt):
        cadence?cadence*Math.PI*2*g.ring/g.teeth:Math.max(0,velocity.current-9*dt);
      b.probe(dt,dt*cadence,velocity.current*dt,hold?1:0,b.f.front,b.f.rear);
      const text=g.ring+" / "+g.teeth+"T"+(g.shifting?" …":"");
      if(last!==text){last=text;refresh(text)}
      if(spin||velocity.current>0)frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    window.addEventListener("blur",pause);
    window.addEventListener("pointerup",release);
    window.addEventListener("pointercancel",release);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("blur",pause);
      window.removeEventListener("pointerup",release);
      window.removeEventListener("pointercancel",release);
    };
  },[b,spin,hold,g,hand]);
  if(!g)return null;
  function shift(target:number,front=false){
    const d=b.body!.drive;
    if(front?d.shiftRingTo(target):d.shiftTo(target)){
      touched.current=true;turn(true);refresh(g!.ring+" / "+g!.teeth+"T …");
    }
  }
  const options=[...g.options].sort((a,c)=>a-c),idx=options.indexOf(g.target);
  return <>
    {projection&&!hold&&<Pedal {...{b,projection}}
      start={()=>{touched.current=true;turn(false);grab(true);velocity.current=0}}
      advance={(angle,dt)=>{
        if(!b.scope||b.frame.progress||b.workDisplay||angle<=0)return;
        b.probe(dt,angle/(Math.PI*2),angle*g.ring/g.teeth,0,b.f.front,b.f.rear);
        refresh(g.ring+" / "+g.teeth+"T"+(g.shifting?" …":""));
      }}
      stop={speed=>{velocity.current=speed*g.ring/g.teeth;grab(false)}}/>}
    <div className="gb-roller" role="group" aria-label="传动试转">
    <button className="gb-start" aria-label="转动曲柄" disabled={hand} aria-pressed={spin} onClick={()=>{touched.current=true;turn(!spin)}}>
      {spin?<Pause/>:<Play/>}{spin?"停踩":"踩踏"}</button>
    {g.rings.length>1&&<button aria-label="切换前盘" disabled={hand||hold||g.shifting} onClick={()=>shift(g.rings.find(r=>r!==g.ring)!,true)}>前盘</button>}
    {options.length>1&&<button aria-label="换小飞" title="换小飞" disabled={hand||hold||idx<=0} onClick={()=>shift(options[idx-1])}><ChevronLeft/></button>}
    <output aria-label="当前齿数">{gear||g.ring+" / "+g.teeth+"T"}</output>
    {options.length>1&&<button aria-label="换大飞" title="换大飞" disabled={hand||hold||idx>=options.length-1} onClick={()=>shift(options[idx+1])}><ChevronRight/></button>}
    <button aria-label="按住后刹" title="按住后刹" disabled={hand} className="gb-brake" aria-pressed={hold}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);touched.current=true;pull(true)}}
      onLostPointerCapture={()=>pull(false)} onKeyDown={e=>{if([" ","Enter"].includes(e.key)){touched.current=true;pull(true)}}}
      onKeyUp={()=>pull(false)} onBlur={()=>pull(false)}><Disc3/>后刹</button>
    {touched.current&&<button aria-label="复位传动" title="复位传动" disabled={hand} onClick={()=>{
      turn(false);pull(false);touched.current=false;velocity.current=0;b.scope?.restoreDrive();refresh("");
    }}><RotateCcw/></button>}
    </div>
  </>;
}
