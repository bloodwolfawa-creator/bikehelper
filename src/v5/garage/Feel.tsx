import {useLayoutEffect,useRef} from "react";
import {ArrowDown,ArrowLeftRight,RotateCw} from "lucide-react";
import {Vector3,type Matrix4} from "three";
import {arrange,marker,type Markers} from "../equipment/markers";
import type {TestBike} from "../runtime";
import type {Picked} from "./catalog";
import {pressTravel} from "./loadTest";
import {limit} from "./model";

type Action="spring"|"shock"|"steer"|"front"|"rear";
const labels={spring:"压前叉",shock:"压车尾",steer:"转动车把",front:"捏前刹",rear:"捏后刹"};
export function onBike(b:TestBike,p:Picked):Action|undefined{
  if(p.station==="headset"&&b.steeringAvailable)return "steer";
  if(p.station==="fork"&&!b.s.rigid)return "spring";
  if(p.station==="shock"&&b.s.soft)return "shock";
  if(p.station==="disc"||p.station==="rim"||p.station==="tube")return p.key.startsWith("rear")?"rear":"front";
}

export type Projection=(world:Map<string,Matrix4>)=>void;
// These grips only apply load. The rider's fit, pressures and brake setup
// come from the current bike and remain unchanged after a stand test.
export function Feel({b,action,projection}:{b:TestBike;action:Action;projection:{current?:Projection}}){
  const grip=useRef<HTMLButtonElement>(null),wheel=useRef<HTMLButtonElement>(null);
  const reading=useRef<HTMLOutputElement>(null);
  const steer=action==="steer",brake=action==="front"||action==="rear";
  const spin=useRef(()=>{}),target=useRef(0),run=useRef(()=>{});
  const contact=useRef<{id:number;x:number;y:number;at:number}|undefined>(undefined);
  const delay=useRef(0);
  const release=()=>{clearTimeout(delay.current);contact.current=undefined;target.current=0;run.current()};
  const finish=()=>{
    const c=contact.current;
    if(!c)return;
    contact.current=undefined;
    // A tap shorter than one rendered frame still produces a brief pulse.
    const ms=125-(performance.now()-c.at);
    if(ms>0)delay.current=window.setTimeout(release,ms);else release();
  };
  useLayoutEffect(()=>{
    const view=b.scope!,d=b.body!,rear=action==="rear"||action==="shock";
    const {front,frontPull,rear:back,rearPull}=b.f;
    let prev=0,frame=0,speed=0,amount=0,used=false;
    const pos=new Vector3(),end=new Vector3();
    projection.current=world=>{
      if(!grip.current)return;
      const w=b.canvas.clientWidth,h=b.canvas.clientHeight,compact=w<550||h<360;
      const nodes:Markers=[];
      const handle=world.get(action==="shock"?"saddle":"handlebar_grips");
      const axle=world.get((rear?d.ground.rear:d.ground.front).id);
      if(!handle||!axle)return;
      pos.setFromMatrixPosition(handle);
      if(action==="spring")pos.lerp(end.setFromMatrixPosition(axle),.24);
      pos.project(b.camera);
      marker(grip.current,pos,w,h,nodes,pos.x<0?-w*.15:w*.15,compact?26:-12,compact?50:60,26,()=>compact?75:99);
      if(wheel.current){
        end.setFromMatrixPosition(axle).project(b.camera);
        marker(wheel.current,end,w,h,nodes,end.x<0?-w*.14:w*.14,h*.11,50,22,()=>74);
      }
      arrange(nodes,[{left:0,right:70,top:h*.5-45,bottom:h*.5+45}]);
    };
    const paint=(now:number)=>{
      frame=0;
      if(!b.body||b.scope!==view||view.separate||b.workDisplay)return;
      const dt=prev?limit((now-prev)/1000,.001,.06):1/60;
      prev=now;
      const damper=rear?b.s.rearDamper:b.s.frontDamper;
      const tau=target.current||brake||steer?.038:.05+.18*Math.pow(damper.rebound/100,1.6);
      amount+=(target.current-amount)*(1-Math.exp(-dt/tau));
      if(Math.abs(target.current-amount)<.002)amount=target.current;
      const travel=brake||steer||!amount?0:pressTravel(b,rear,amount);
      const pull=brake?amount*limit(1-b.s.brakeLoss,0,1):0;
      speed=Math.max(0,speed-dt*(1.7+1.9*b.s.rub+44*pull));
      if(!rear)b.f.frontAngle-=speed*dt;
      if(steer)b.front.angleDeg=amount*40;
      b.probe(dt,0,rear?speed*dt:0,rear&&brake?pull:rearPull,
        action==="spring"?travel:front,action==="shock"?travel:back,!rear&&brake?pull:frontPull);
      if(reading.current)reading.current.textContent=steer?Math.round(b.actual.angleDeg)+"°":
        brake?Math.round(pull*100)+"% · "+Math.round(speed*60/(Math.PI*2))+" rpm":travel.toFixed(0)+" mm";
      if(speed>0||amount!==target.current)frame=requestAnimationFrame(paint);
      else prev=0;
    };
    run.current=()=>{used=true;if(!frame)frame=requestAnimationFrame(paint)};
    spin.current=()=>{speed=Math.min(speed+9,18);run.current()};
    window.addEventListener("blur",release);
    b.render();
    return ()=>{
      window.removeEventListener("blur",release);
      clearTimeout(delay.current);projection.current=undefined;cancelAnimationFrame(frame);
      if(used&&b.scope===view)view.restoreDrive();
    };
  },[b,action,projection]);
  return <div className="gb-grips" role="group" aria-label="部件试动">
    <button ref={grip} aria-label={labels[action]} data-axis={steer?"x":"y"}
      onPointerDown={e=>{
        if(e.button||contact.current)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        clearTimeout(delay.current);
        contact.current={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now()};
        target.current=steer?.5:.7;run.current();
      }}
      onPointerMove={e=>{
        const c=contact.current;if(!c||c.id!==e.pointerId)return;
        const delta=steer?e.clientX-c.x:e.clientY-c.y;
        if(Math.abs(delta)<3)return;
        target.current=limit(delta/limit(b.canvas.clientWidth*.11,54,104),steer?-1:0,1);run.current();
      }}
      onPointerUp={finish} onLostPointerCapture={()=>{if(contact.current)release()}} onPointerCancel={release}
      onKeyDown={e=>{
        if([" ","Enter","ArrowLeft","ArrowRight","ArrowDown"].includes(e.key)){
          e.preventDefault();target.current=e.key==="ArrowLeft"&&steer?-.85:.85;run.current();
        }
      }} onKeyUp={release} onBlur={release}>
      {steer?<ArrowLeftRight/>:<ArrowDown/>}{labels[action]}
      <output ref={reading}>{steer?"0°":brake?"0% · 0 rpm":"0 mm"}</output>
    </button>
    {brake&&<button ref={wheel} onClick={()=>spin.current()}><RotateCw/>{action==="rear"?"转后轮":"转前轮"}</button>}
  </div>;
}
