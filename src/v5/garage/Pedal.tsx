import {useLayoutEffect,useRef} from "react";
import {RotateCw} from "lucide-react";
import {Plane,Raycaster,Vector2,Vector3} from "three";
import type {TestBike} from "../runtime";
import type {Projection} from "./Feel";

type Turn={id:number;start:number;last:number;angle:number;back:number;speed:number;from:Vector3};
type Props={
  b:TestBike;projection:{current?:Projection};start:()=>void;
  advance:(angle:number,dt:number)=>void;stop:(speed:number)=>void;
};

// Read angular motion on the actual crank plane. Projecting a circle into
// screen space alone reverses the gesture from the left and skews oblique views.
export function Pedal({b,projection,start,advance,stop}:Props){
  const handle=useRef<HTMLButtonElement>(null);
  const contact=useRef<Turn|undefined>(undefined),frame=useRef(0);
  const geometry=useRef({axis:new Vector3(),centre:new Vector3(),plane:new Plane(),ray:new Raycaster()});
  const {centre,axis,plane,ray}=geometry.current;
  const cancel=()=>{
    if(!frame.current&&!contact.current)return;
    cancelAnimationFrame(frame.current);frame.current=0;contact.current=undefined;stop(0);
  };
  useLayoutEffect(()=>{
    const foot=new Vector3(),projected=new Vector3(),eye=new Vector3();
    projection.current=world=>{
      const el=handle.current,m=world.get("pedals");
      if(!el||!m||!b.rig)return;
      centre.setFromMatrixPosition(m);axis.set(0,0,1).transformDirection(m);
      const edge=eye.subVectors(b.camera.position,centre).normalize().dot(axis),left=edge<0;
      if(b.frame.level==="assembly")b.rig.pedalPoint(foot,left);
      else foot.set(.23,-.23,.29).multiplyScalar(left?-1:1).applyMatrix4(m);
      centre.addScaledVector(axis,foot.dot(axis)-centre.dot(axis));
      plane.setFromNormalAndCoplanarPoint(axis,centre);
      projected.copy(foot).project(b.camera);
      const w=b.canvas.clientWidth,h=b.canvas.clientHeight;
      const x=(1+projected.x)*w/2,y=(1-projected.y)*h/2;
      el.style.left=x+"px";el.style.top=y+"px";
      el.dataset.side=left?"left":"right";
      projected.copy(centre).project(b.camera);
      el.dataset.cx=String((1+projected.x)*w/2);el.dataset.cy=String((1-projected.y)*h/2);
      // Keep pointer capture through the whole stroke at a viewport edge.
      el.hidden=!contact.current&&(Math.abs(edge)<.13||x<15||x>w-15||y<19||y>h-19||
        !!b.inspect.get("pedals").hidden);
    };
    const blur=()=>cancel();
    window.addEventListener("blur",blur);
    b.render();
    return ()=>{
      window.removeEventListener("blur",blur);projection.current=undefined;
      cancelAnimationFrame(frame.current);frame.current=0;contact.current=undefined;
    };
  },[b,projection]);
  const direction=(e:{clientX:number;clientY:number})=>{
    const r=b.canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),b.camera);
    const point=ray.ray.intersectPlane(plane,new Vector3())?.sub(centre);
    return point&&point.lengthSq()>.003?point.normalize():undefined;
  };
  function nudge(){
    cancel();start();
    const at=performance.now();let last=0;
    const paint=(now:number)=>{
      const t=Math.min(1,Math.max(last,(now-at)/300));
      advance(Math.PI/2*(t-last)*(2-t-last),.3*(t-last));last=t;
      if(t<1)frame.current=requestAnimationFrame(paint);
      else{frame.current=0;stop(0)}
    };
    frame.current=requestAnimationFrame(paint);
  }
  return <button className="gb-pedal" ref={handle} aria-label="手转脚踏" title="转动脚踏" onPointerDown={e=>{
    if(e.button||!e.isPrimary)return;
    const from=direction(e);if(!from)return;
    cancel();start();e.currentTarget.setPointerCapture(e.pointerId);
    contact.current={id:e.pointerId,from,angle:0,back:0,last:e.timeStamp,start:e.timeStamp,speed:0};
  }} onPointerMove={e=>{
    const c=contact.current;if(!c||e.pointerId!==c.id)return;
    const to=direction(e);if(!to)return;
    const delta=Math.atan2(new Vector3().crossVectors(to,c.from).dot(axis),c.from.dot(to));
    c.from=to;
    if(Math.abs(delta)>Math.PI*.8)return;
    // Motion is forward-only. Undoing a reverse stroke should not add
    // extra turns just because the pointer crossed the angle wrap.
    const da=delta+c.back;
    c.back=Math.min(0,da);
    if(da<=0)return;
    const dt=Math.max(.001,(e.timeStamp-c.last)/1000);
    c.speed=.6*c.speed+.4*Math.min(10,da/dt);c.last=e.timeStamp;c.angle+=da;
    advance(da,Math.min(.08,dt));
  }} onPointerUp={e=>{
    const c=contact.current;if(!c||c.id!==e.pointerId)return;
    contact.current=undefined;
    if(c.angle<.04&&e.timeStamp-c.start<360)nudge();
    else stop(e.timeStamp-c.last>100?0:c.speed);
  }} onPointerCancel={cancel} onLostPointerCapture={()=>{if(contact.current)cancel()}}
    onClick={e=>{if(e.detail===0)nudge()}}>
    <RotateCw/>
  </button>;
}
