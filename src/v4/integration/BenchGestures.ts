import { Box3, Vector3, type Camera, type Object3D } from "three";
import type { Unit } from "../../engine/sceneTypes";
import { selectDetail, useView } from "../../state";
import { actions, coastWheel, resistedValue, cancelReturn, handles, partAction, releaseStroke, setAction } from "../../ui/benchActions";

type Hit={id:string;key?:string};
type Drag={pointer:number;key:string;id:string;x:number;y:number;value:number;moved:boolean;time:number;prevX:number;velocity:number};
const point=new Vector3(), bounds=new Box3();
const visible=(object:Object3D)=>{
  for(let p:Object3D|null=object;p;p=p.parent)if(!p.visible||!p.layers.isEnabled(0))return false;
  return true;
};

export class BenchGestures {
  private layer=document.createElement("div");
  private pins:{key:string;label:HTMLButtonElement;line:HTMLDivElement;dot:HTMLSpanElement;
    side:string;at:number;targets:Object3D[]}[]=[];
  private drag?:Drag;
  private abort=new AbortController();
  private message=document.createElement("output");
  private lastParams?:object;
  constructor(private canvas:HTMLElement, bench:string, units:Unit[],
    private hit:(event:PointerEvent)=>Hit, private hover:(id:string,hint:string)=>void) {
    this.layer.className="tb-pins";
    const root=canvas.parentElement!;
    root.append(this.layer);
    this.message.className="tb-delta";
    this.message.hidden=true;
    root.append(this.message);
    const parts=units.flatMap(u=>[[u.id,u.mesh] as const,...(u.subParts??[]).map(s=>[s.id,s.object] as const)]);
    for(const [key,side,at] of handles[bench]){
      const a=actions[key];
      const targets=a.parts.flatMap(part=>parts.filter(([id])=>id.endsWith("."+part)).map(([,o])=>o));
      for(const u of units)u.mesh.traverse(o=>{if(o.userData.tuneKey===key)targets.unshift(o)});
      const label=document.createElement("button");
      const line=document.createElement("div");
      const dot=document.createElement("span");
      label.type="button";
      label.className="tb-pin";
      label.dataset.action=key;
      label.dataset.side=side;
      label.style.top=at*100+"%";
      label.dataset.axis=a.axis;
      label.title=a.axis==="toggle"?"点击切换":a.axis==="up"?"向上拖动，松开回弹":a.axis==="down"?"向下拖动，松开回位":"左右拖动调节，方向键微调";
      label.setAttribute("aria-label","模型操作 · "+a.title);
      const title=document.createElement("b");
      title.textContent=({toggle:"",up:"↑ ",down:"↓ ",x:"↔ ",turn:"↔ "})[a.axis]+a.title;
      label.append(title,document.createElement("small"));
      line.className="tb-lead";dot.className="tb-dot";
      this.layer.append(line,dot,label);
      this.pins.push({key,label,line,dot,side,at,targets});
      label.onkeydown=e=>{
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
        e.preventDefault();
        cancelReturn();
        const n=useView.getState().l2Params[key];
        const sign=(e.key==="ArrowRight"||e.key==="ArrowUp")?1:-1;
        setAction(key,e.key==="Home"?a.min:e.key==="End"?a.max:n+sign*a.step);
      };
      label.onclick=e=>{if(e.detail===0)this.press(key)};
    }
    // Capture only actionable parts. OrbitControls retains the background and pinch gestures.
    const signal=this.abort.signal;
    // A drag handled by the pin is never a document pan. Cancel the
    // browser's fling so a quick follow-up tap still receives its click.
    root.addEventListener("touchmove",e=>{if(this.drag&&e.cancelable)e.preventDefault()},{passive:false,signal});
    root.addEventListener("pointerdown",this.start,{capture:true,signal});
    root.addEventListener("pointermove",this.move,{capture:true,signal});
    root.addEventListener("pointerup",this.end,{capture:true,signal});
    root.addEventListener("pointercancel",this.cancel,{capture:true,signal});
    root.addEventListener("lostpointercapture",this.cancel,{capture:true,signal});
    window.addEventListener("blur",this.stop,{signal});
    root.addEventListener("pointerleave",()=>this.hover("",""),{signal});
  }
  private press(key:string){
    const a=actions[key], v=useView.getState().l2Params[key];
    cancelReturn();
    if(a.axis==="up"||a.axis==="down"){
      setAction(key,1);
      releaseStroke(key);
    }else{
      const step=a.axis==="turn"?.125:a.step===.01?.1:a.step;
      setAction(key,v>=a.max?v-step:v+step);
    }
  }
  private start=(e:PointerEvent)=>{
    if(e.button!==0||!e.isPrimary||this.drag)return;
    const pin=(e.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if(!pin&&e.target!==this.canvas)return;
    const hit=pin?{id:"",key:pin.dataset.action}:this.hit(e);
    const key=hit.key||partAction(hit.id);
    if(!key||!actions[key])return;
    e.stopPropagation();
    const target=pin??this.canvas;
    target.setPointerCapture(e.pointerId);
    cancelReturn();
    this.hover("","");
    this.drag={pointer:e.pointerId,key,id:hit.id,x:e.clientX,y:e.clientY,
      value:useView.getState().l2Params[key],moved:false,time:e.timeStamp,prevX:e.clientX,velocity:0};
    this.layer.dataset.active=key;
    this.canvas.dataset.adjust=key;
  };
  private move=(e:PointerEvent)=>{
    const d=this.drag;
    if(!d||d.pointer!==e.pointerId)return;
    e.stopPropagation();
    const a=actions[d.key],dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moved&&Math.hypot(dx,dy)<4)return;
    d.moved=true;
    const vertical=a.axis==="down"||a.axis==="up";
    const delta=vertical?dy*(a.axis==="up"?-1:1):dx;
    const width=this.canvas.clientWidth;
    const travel=vertical?Math.min(170,this.canvas.clientHeight*.29):Math.min(width*.46,265);
    let n=d.value+delta/Math.max(travel,1)*(a.max-a.min);
    if(a.axis==="turn")n-=Math.floor(n);
    if(d.key==="rimAngle"){
      const dt=e.timeStamp-d.time;
      if(dt>0){
        d.velocity=.25*d.velocity+.75*(e.clientX-d.prevX)*1000/Math.max(1,dt*travel);
        d.time=e.timeStamp;d.prevX=e.clientX;
      }
    }
    if(a.axis!=="toggle")setAction(d.key,resistedValue(d.key,n,d.value));
    const p=useView.getState().l2Params;
    this.message.hidden=false;
    this.message.textContent=d.key==="gearIndex"&&!p.cableClamped?"先锁紧夹线座":a.title+"  "+a.format(p[d.key]);
  };
  private end=(e:PointerEvent)=>{
    const d=this.drag;
    if(!d||e.pointerId!==d.pointer)return;
    e.stopPropagation();
    this.stop();
    if(d.moved){
      if(d.key==="rimAngle"&&e.timeStamp-d.time<110)coastWheel(d.velocity);
      return;
    }
    if(actions[d.key].axis==="toggle"||!d.id)this.press(d.key);
    else selectDetail(d.id);
  };
  private cancel=(e:PointerEvent)=>{if(this.drag?.pointer===e.pointerId)this.stop()};
  private stop=()=>{
    const d=this.drag;
    if(!d)return;
    this.drag=undefined;
    delete this.canvas.dataset.adjust;
    delete this.layer.dataset.active;
    this.message.hidden=true;
    if(d.moved)releaseStroke(d.key);
  };
  project(camera:Camera,width:number,height:number){
    const p=useView.getState().l2Params;
    for(const {key,label,line,dot,side,at,targets} of this.pins){
      const a=actions[key];
      if(this.lastParams!==p){
        label.lastElementChild!.textContent=a.format(p[key]);
        label.disabled=key==="gearIndex"&&!p.cableClamped;
        if(a.axis==="toggle")label.setAttribute("aria-pressed",String(!!p[key]));
      }
      const target=targets.find(visible);
      if(target){
        if(key==="crank_phase"){
          point.set(0,.62,.345).applyMatrix4(target.matrixWorld);
        }else if(key==="rimAngle"||key==="leftNippleTurns"||key==="rightNippleTurns"){
          // Anchor to the rim and the two spoke holes beside the truing gauge.
          const theta=key==="rimAngle"?.9:-Math.PI/2+(key==="leftNippleTurns"?-2:1)*Math.PI/16;
          const radius=key==="rimAngle"?.759:.722;
          point.set(Math.cos(theta)*radius,Math.sin(theta)*radius,0).applyMatrix4(target.matrixWorld);
        }else bounds.setFromObject(target).getCenter(point);
        point.project(camera);
      }
      const off=!target||Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1;
      line.hidden=dot.hidden=off;
      if(off)continue;
      const x=(point.x+1)*width/2, y=(1-point.y)*height/2;
      const edge=width<540?68:92;
      const x0=side==="left"?edge:width-edge, y0=at*height;
      dot.style.transform="translate("+x+"px,"+y+"px)";
      line.style.transform="translate("+x0+"px,"+y0+"px) rotate("+Math.atan2(y-y0,x-x0)+"rad) scaleX("+Math.hypot(x-x0,y-y0)+")";
    }
    this.lastParams=p;
  }
  destroy(){this.abort.abort();this.layer.remove();this.message.remove();this.drag=undefined}
}
