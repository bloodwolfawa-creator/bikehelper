import {useLayoutEffect,useRef,useState,type PointerEvent as ReactPointer} from "react";
import {createPortal} from "react-dom";
import {Vector3} from "three";
import {Hand,ZoomIn,ZoomOut,Focus,Volume2,VolumeX,Vibrate} from "lucide-react";
import type {TestBike} from "../runtime";
import {canSound,canVibrate,feedback,setFeedback,stopFeedback} from "../../ui/benchFeedback";
import {arrange,marker,type Markers} from "../equipment/markers";
import {action,commitTravel,clockwise,direction,gestures,limit,note,symbols,toolNames,type Board,type Operation,type Tool,type Work} from "./model";
import {expose} from "./board";
import {Rig} from "./rig";
import {ToolIcon} from "./ToolIcon";

type Drag={pointer:number;x:number;y:number;start:number;id?:string;op?:Operation;tool?:Tool;cx:number;cy:number;last:number;angle:number;range:number;previousRange:number;reach:number;travel:number;yaw:number;pitch:number;releasedAt?:number;supported?:boolean;slip?:boolean;ratchet?:boolean;ratchetAngle?:number;pan?:boolean;px:number;py:number;direct?:boolean};
type Props={hands:(value:boolean)=>void;b:TestBike;w:Work;board:Board;change:()=>void;container:HTMLElement};
const reciprocating=(g:string)=>["rock","pump","scrub","plunge"].includes(g);
const turns=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));

export function Canvas({b,w,board,change,container,hands}:Props){
  const area=useRef<HTMLDivElement>(null),pins=useRef<HTMLDivElement>(null),bubble=useRef<HTMLDivElement>(null);
  const rig=useRef<Rig|undefined>(undefined),drag=useRef<Drag|undefined>(undefined);
  const rebound=useRef<{travel:number;peak:number;work:Work;scene:string}|undefined>(undefined);
  const eye=useRef({yaw:0,pitch:0,zoom:1,x:0,y:0});
  const [orientation,rotate]=useState(0);
  const fingers=useRef(new Map<number,{x:number;y:number}>());
  const pinch=useRef<{x:number;y:number;size:number}|undefined>(undefined);
  const ghost=useRef<HTMLDivElement>(null);
  const [over,hover]=useState("");
  const [sound,audio]=useState(false),[touch,pulse]=useState(false);
  const hold=useRef(0),clicks=useRef(0);
  const brace=useRef<HTMLButtonElement>(null),grip=useRef<number|"space"|undefined>(undefined);
  const support=w.both?board.support:undefined;
  const dual=w.job.station==="cassette"&&w.v.family!==1||w.job.station==="disc"&&!w.bike.mechanical&&w.v.disc!==4;
  function cancelStroke(){
    const d=drag.current;
    drag.current=undefined;cancelAnimationFrame(hold.current);
    if(ghost.current)ghost.current.hidden=true;
    if(bubble.current)bubble.current.hidden=true;
    if(d?.id&&d.op&&rig.current){
      if(support){
        rig.current.holding=grip.current!==undefined;
        rig.current.brace?.(rig.current.holding);
      }
      rig.current.drag(d.id,d.op.gesture,0);
      if(d.id==="crown")rig.current.spring?.reset();
      b.workDisplay?.();
    }
  }
  function gripTool(hold?:number|"space"){
    const d=drag.current;
    if(d?.supported&&hold===undefined)d.slip=true;
    grip.current=hold;
    const active=hold!==undefined;
    brace.current?.setAttribute("aria-pressed",String(active));
    if(active&&support&&w.message.kind==="wrong"){
      note(w,support.name+"已扶稳。保持到施力结束。","info");change();
    }
    const m=rig.current;
    if(m&&m.brace){
      m.holding=active&&!d?.slip;m.brace(m.holding);
      b.workDisplay?.();
      feedback(active?"brake":"click",.3);
    }
  }
  useLayoutEffect(()=>{
    if(!support)return;
    const key=(e:KeyboardEvent)=>{
      if(e.code!=="Space"||e.metaKey||e.altKey||e.ctrlKey||e.target instanceof HTMLInputElement||
        e.target instanceof HTMLSelectElement||document.querySelector(".gr-scrim,.v5-shade"))return;
      e.preventDefault();
      if(!e.repeat&&grip.current===undefined)gripTool("space");
    };
    const release=(e:KeyboardEvent)=>{if(e.code==="Space"&&grip.current==="space")gripTool()};
    window.addEventListener("keydown",key);window.addEventListener("keyup",release);
    return ()=>{
      window.removeEventListener("keydown",key);window.removeEventListener("keyup",release);
      grip.current=undefined;
    };
  },[w,support?.id]);
  useLayoutEffect(()=>{
    const abort=()=>{
      cancelStroke();fingers.current.clear();pinch.current=undefined;hover("");
      if(grip.current!==undefined)gripTool();
    };
    const hide=()=>{if(document.hidden)abort()};
    const escape=(e:KeyboardEvent)=>{
      if(e.key!=="Escape"||!drag.current)return;
      e.stopPropagation();e.preventDefault();abort();
    };
    window.addEventListener("keydown",escape,true);
    window.addEventListener("blur",abort);document.addEventListener("visibilitychange",hide);
    return ()=>{
      window.removeEventListener("keydown",escape,true);
      window.removeEventListener("blur",abort);document.removeEventListener("visibilitychange",hide);
      // Undo, a new operation or a changed layout invalidates the old
      // pointer's projection. Never commit it against the new workpiece.
      cancelStroke();fingers.current.clear();pinch.current=undefined;
    };
  },[b,w,w.counter,w.hints,w.done,w.both,board.scene,orientation]);
  useLayoutEffect(()=>()=>{cancelAnimationFrame(hold.current);stopFeedback()},[]);
  const doAction=(id:string,amount:number,withSupport=grip.current!==undefined)=>{
    const tool=w.tool;
    action(w,board,id,amount,withSupport);
    if(w.message.kind==="wrong")feedback("knock",.89);
    else if(tool==="torque")feedback("click",1);
    else if(board.scene==="disc")feedback("brake",.52);
    else if(board.scene==="shift"||board.scene==="chain")feedback("shift",.61);
    else if(board.scene==="rim")feedback("spoke",.71);
    else if(board.scene==="fork"||board.scene==="shock")feedback("spring",.64);
    else feedback("click",.61);
    change();
  };
  const current=board.ops[0];
  const display=board.ops.filter((a,i,list)=>list.findIndex(b=>b.id===a.id)===i);
  function changeView(factor:number,cx=0,cy=0,dx=0,dy=0){
    const e=eye.current,canvas=b.canvas;
    const z=limit(e.zoom*factor,.75,2.55);
    const edge=(length:number)=>length*(.18+.46*Math.max(0,z-1));
    e.x=limit(cx+(e.x-cx)*z/e.zoom+dx,-edge(canvas.clientWidth),edge(canvas.clientWidth));
    e.y=limit(cy+(e.y-cy)*z/e.zoom+dy,-edge(canvas.clientHeight),edge(canvas.clientHeight));
    e.zoom=z;b.workDisplay?.();
  }
  function center(){eye.current={yaw:0,pitch:0,zoom:1,x:0,y:0};b.workDisplay?.()}
  useLayoutEffect(()=>{eye.current={yaw:0,pitch:0,zoom:1,x:0,y:0}},[board.scene,w,orientation]);
  useLayoutEffect(()=>{
    const m=rig.current=new Rig(b);
    expose(m,w,board);
    const last=rebound.current;
    if(last?.work===w&&last.scene===board.scene&&w.v.step>1)m.spring?.carry(last);
    rebound.current=undefined;
    let raf=0;
    m.holding=!support||grip.current!==undefined;
    m.brace?.(m.holding);
    const vector=new Vector3();
    const layout=()=>{
      const e=eye.current;m.lay(e.yaw,e.pitch,e.zoom,e.x,e.y);
      m.paint();
      if(m.returning&&!raf)raf=requestAnimationFrame(()=>{raf=0;layout()});
      if(!pins.current)return;
      const width=b.canvas.clientWidth,height=b.canvas.clientHeight;
      const compact=width<670||height<378;
      pins.current.classList.toggle("eq-compact",compact);
      const placed:Markers=[];
      const points=support?[...display,support]:display;
      points.forEach((a,i)=>{
        const pin=pins.current!.children[i] as HTMLButtonElement|undefined,p=m.screen(a.id);
        if(!pin)return;
        if(!p){pin.hidden=true;return}
        const dx=p.offset[0]*(compact?.49:1),dy=p.offset[1]*(compact?.57:1);
        vector.set(2*p.x/width-1,1-2*p.y/height,p.z);
        const pivot=m.pivot(a.id);
        pin.dataset.pivotX=String(pivot?.x??p.x);pin.dataset.pivotY=String(pivot?.y??p.y);
        marker(pin,vector,width,height,placed,dx,dy,compact?19:67,compact?19:23,()=>compact?48:70);
      });
      arrange(placed);
    };
    b.workDisplay=layout;layout();
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();const r=node.getBoundingClientRect();
      changeView(Math.exp(-.0013*e.deltaY),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2);
    };
    const node=area.current!;
    node.addEventListener("wheel",wheel,{passive:false});
    const watch=new ResizeObserver(()=>{
      if(!node.clientHeight||!node.clientWidth)return;
      if(m.portrait!==m.isPortrait()){rotate(v=>v+1);return}
      layout();
    });watch.observe(node);
    return ()=>{
      watch.disconnect();node.removeEventListener("wheel",wheel);cancelAnimationFrame(raf);
      if(m.spring)rebound.current={travel:m.spring.travel,peak:m.spring.peak,work:w,scene:board.scene};
      if(b.workDisplay===layout)b.workDisplay=undefined;
      m.dispose();rig.current=undefined;
    };
  },[b,w,w.counter,w.tool,w.hints,w.done,w.both,board.scene,orientation]);
  useLayoutEffect(()=>()=>{if(b.body&&!b.workDisplay)b.draw()},[b]);
  const locate=(x:number,y:number,hit?:string)=>{
    if(hit)return hit;
    const model=rig.current!;
    let id="",distance=Infinity,nearest="",range=Infinity;
    for(const [part] of model.points){
      const p=model.screen(part)!;
      const d=Math.hypot(p.x-x,p.y-y);
      const active=support?.id===part||board.ops.some(a=>a.id===part);
      if(p.z < -1||p.z>1)continue;
      if(active&&d<Math.max(28,p.radius)&&d<range){nearest=part;range=d}
      if(d<Math.max(16,p.radius)&&d<distance){id=part;distance=d}
    }
    if(range<=16)return nearest;
    const direct=model.hit(x,y);
    if(direct&&(direct===support?.id||board.ops.some(a=>a.id===direct)))return direct;
    // Nearby fully seated parts can be in front of the bolt on small
    // screens. Give the active interface a finger-sized contact area.
    if(range<=24)return nearest;
    return distance<=16?id:nearest||id||direct||"";
  };
  const pick=(id:string)=>board.ops.find(a=>a.id===id&&a.tool===w.tool)??board.ops.find(a=>a.id===id);
  function cue(x:number,y:number,text:string,ratio=0){
    const el=bubble.current;if(!el)return;
    el.hidden=false;el.textContent=text;
    el.style.setProperty("--charge",(100*limit(ratio,0,1))+"%");
    el.style.left=limit(x,80,area.current!.clientWidth-80)+"px";
    el.style.top=limit(y-48,36,area.current!.clientHeight-20)+"px";
  }
  function start(e:ReactPointer<HTMLElement>,tool?:Tool){
    if(w.done||e.button!==0||!rig.current||!area.current)return;
    if((e.target as Element).closest(".mc-camera"))return;
    const rect=area.current.getBoundingClientRect();
    const x=e.clientX-rect.x,y=e.clientY-rect.y;
    const target=(e.target as Element).closest<HTMLButtonElement>("[data-contact]")?.dataset.contact;
    const id=tool||e.shiftKey?undefined:locate(x,y,target);
    // The support hand is separate from the manipulating pointer. A
    // second finger away from the support still initiates a camera pinch.
    if(support&&!tool&&!e.shiftKey&&(id===support.id||(e.target as Element).closest("[data-support]"))){
      if(grip.current===undefined){
        e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
        gripTool(e.pointerId);
      }
      return;
    }
    if(!tool&&e.pointerType==="touch"){
      const f=fingers.current;
      f.set(e.pointerId,{x,y});
      if(f.size>1){
        e.currentTarget.setPointerCapture(e.pointerId);
        cancelStroke();
        const [a,z]=[...f.values()];
        pinch.current={x:(a.x+z.x)/2,y:(a.y+z.y)/2,size:Math.max(1,Math.hypot(z.x-a.x,z.y-a.y))};
        return;
      }
    }
    if(drag.current)return;
    const op=id?pick(id):undefined,axis=op?.pivot||id||"";
    const p=rig.current.screen(axis);
    // Grab a rim by the tyre or a tool by the handle. In either case the
    // centre of rotation belongs to the object, not to the initial contact.
    const origin=!target&&op&&clockwise(op.gesture)?rig.current.pivot(axis):undefined;
    const cx=origin?.x??p?.x??x,cy=origin?.y??p?.y??y;
    const d=drag.current={pointer:e.pointerId,x,y,start:performance.now(),id,op,tool,cx,cy,last:Math.atan2(y-cy,x-cx),
      px:eye.current.x,py:eye.current.y,pan:e.shiftKey,direct:!!origin,
      angle:0,reach:0,travel:0,previousRange:Math.hypot(y-cy,x-cx),range:Math.hypot(y-cy,x-cx),yaw:eye.current.yaw,pitch:eye.current.pitch};
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    clicks.current=0;
    if(tool){
      w.tool=tool;feedback("click",.4);
      const verb=tool==="hand"?"已放下工具。":"已拿起"+toolNames[tool]+"。";
      note(w,verb+(!w.hints?"对准部件试试。":current?.tool===tool?"对准接触点再施力。":"检查接口和工具是否匹配。"),"info");
      change();
    }else if(d.id&&d.op?.gesture==="tap"&&d.op.tool===w.tool&&["upOne","downOne"].includes(d.id)){
      rig.current.drag(d.id,"tap",1);b.workDisplay?.();
    }else if(d.op&&d.op.gesture!=="tap"){
      cue(x,y,gestures[d.op.gesture]);
      if(d.op.gesture==="press"&&d.op.tool===w.tool){
        const push=()=>{
          if(drag.current!==d||!rig.current||!d.id)return;
          const t=limit((performance.now()-d.start)/400,0,1);
          rig.current.drag(d.id,"press",t);b.workDisplay?.();
          cue(x,y,t>=1?"松手 · 已按住":"按压 "+Math.floor(t*100)+"%",t);
          if(t<1)hold.current=requestAnimationFrame(push);
        };
        hold.current=requestAnimationFrame(push);
      }
    }
  }
  function move(e:ReactPointer<HTMLElement>){
    const m=rig.current,d=drag.current;if(!m||!area.current||e.pointerId===grip.current)return;
    const rect=area.current.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    const touches=fingers.current,prior=pinch.current;
    if(touches.has(e.pointerId))touches.set(e.pointerId,{x,y});
    if(prior&&touches.size>1){
      const [a,z]=[...touches.values()],cx=(a.x+z.x)/2,cy=(a.y+z.y)/2;
      const size=Math.max(1,Math.hypot(z.x-a.x,z.y-a.y));
      changeView(size/prior.size,prior.x-rect.width/2,prior.y-rect.height/2,cx-prior.x,cy-prior.y);
      pinch.current={x:cx,y:cy,size};return;
    }
    if(!d){
      if(e.pointerType==="mouse"&&!e.buttons&&e.currentTarget===area.current){
        const id=locate(x,y);
        if(id!==over)hover(id);
        area.current.style.cursor=id?"grab":"move";
      }
      return;
    }
    if(d.pointer!==e.pointerId)return;
    const dx=x-d.x,dy=y-d.y;
    if(d.tool){
      if(Math.hypot(dx,dy)>5){
        const id=locate(x,y);hover(id);
        if(ghost.current){
          const el=ghost.current;el.hidden=false;
          el.style.transform="translate("+x+"px,"+y+"px)";
          el.classList.toggle("mc-catch",!!id&&pick(id)?.tool===w.tool&&w.hints);
        }
        cue(x,y-28,toolNames[d.tool]+(id&&pick(id)?" · "+pick(id)!.name:""));
      }
      return;
    }
    if(d.pan){
      eye.current.x=d.px;eye.current.y=d.py;changeView(1,0,0,dx,dy);return;
    }
    // A tool dragged from the toolbar has its own docking path above.
    // On the model itself, moving away from a tap target is an orbit,
    // even when the pointer later crosses back over the same object.
    if(d.id&&(!d.op||d.op.gesture==="tap")&&Math.hypot(dx,dy)>11){
      if(d.op)m.drag(d.id,"tap",0);
      d.id=undefined;d.op=undefined;
    }
    if(d.op?.gesture==="press"&&Math.hypot(dx,dy)>36){cancelStroke();return}
    if(!d.id){
      eye.current.yaw=limit(d.yaw+dx*.005,-.89,.89);
      eye.current.pitch=limit(d.pitch+dy*.005,-.66,.66);
      b.workDisplay?.();return;
    }
    if(!d.op||d.op.tool!==w.tool)return;
    const g=d.op.gesture,scale=d.op.scale??1;
    if(g==="tap")return;
    const span=limit(rect.width*.092,41,77);
    let q=0;
    if(clockwise(g)){
      const a=Math.atan2(y-d.cy,x-d.cx);
      const arm=Math.hypot(x-d.cx,y-d.cy),arc=turns(a-d.last);
      // A drag through the centre has no lever arm. In particular it is
      // not a half-turn when the pointer emerges on the opposite side.
      if(arm>11&&d.previousRange>11&&Math.abs(arc)<Math.PI*.85)d.angle+=arc;
      d.last=a;d.previousRange=arm;
      // A small screw may be grabbed directly on its axis. In this case
      // use horizontal motion as a short ratchet stroke.
      const radius=d.direct?limit(d.range,25,184):0;
      q=d.range<16?dx/span:d.angle/1.13;
      if(d.op.radians)q=d.range<16?dx/span:d.angle;
      else if(d.direct&&d.range>=16){
        const arc=d.angle*radius/span;
        if(Math.abs(arc)>Math.abs(q))q=arc;
        if(g==="spin"&&Math.abs(dx)>Math.abs(dy)*2&&Math.abs(dx/span)>Math.abs(q)){
          // A quick left/right flick can spin a free wheel from either
          // shoulder. A keyed interface still respects its turning sense.
          q=q?Math.sign(q)*Math.abs(dx/span):dx/span;
        }
      }
    }else if(g==="press")q=(performance.now()-d.start)/400;
    else if(reciprocating(g)){
      const t=(g==="pump"?dy:dx)/span;
      // Compress first, then return. Oscillating around rest cannot
      // accumulate pressure, and a pull on a hard stop does no work.
      const pump=g==="pump"||g==="plunge";
      if(pump)d.reach=Math.max(t,d.reach);
      else if(Math.abs(t)>Math.abs(d.reach))d.reach=t;
      const peak=Math.min(1,Math.abs(d.reach));
      q=Math.max(0,peak-Math.max(0,Math.sign(d.reach)*t));
    }else q=(g==="left"||g==="right"||g==="slide"?dx:dy)/span;
    // A counterhold must be continuous while the wrench is loaded.
    // Re-gripping mid-stroke cannot retroactively hold a slipping tool.
    if(support&&Math.abs(q)>.06&&grip.current===undefined)d.slip=true;
    if(w.tool==="torque"&&clockwise(g)&&(!support||grip.current!==undefined&&!d.slip)){
      if(q>=commitTravel*scale&&!d.ratchet){
        d.ratchet=true;feedback("click",1);
      }
      if(d.ratchet)q=.68*scale;
    }
    d.travel=d.op.radians?limit(q,-2.5,2.5):limit(q/scale,-4,4);
    d.releasedAt=undefined;
    d.supported=grip.current!==undefined&&!d.slip;
    // Threshold is travel along the arc. Draw the true angular motion of
    // a grabbed wrench, so a longer handle stays under the finger.
    const arc=d.direct&&d.range>25&&Math.abs(d.angle)>.06&&g!=="spin"&&clockwise(g);
    const motion=arc?d.angle:reciprocating(g)?(g==="pump"?dy:dx)/span:d.travel;
    if(d.ratchetAngle===undefined&&d.ratchet)d.ratchetAngle=motion;
    m.drag(d.id,g,limit(d.ratchetAngle??motion,-2.5,2.5));
    const ticks=Math.floor(Math.abs(q)*6);
    if(ticks!==clicks.current&&clockwise(g)){
      clicks.current=ticks;feedback(d.id==="hub"||d.id==="sprocket"||w.tool==="torque"?"ratchet":"click",.26);
    }
    b.workDisplay?.();
    const wrong=["cw","ccw","up","down","left","right"].includes(g)&&Math.sign(q)!==direction(g);
    const complete=Math.min(1,Math.abs(d.travel)/(d.op.minimum??commitTravel));
    if(m.feedback){cue(x,y,m.feedback,complete);return}
    if(support&&(!d.supported||d.slip)){cue(x,y,d.slip&&grip.current!==undefined?"已打滑 · 松手重试":support.id==="brace"?"空转 · 扶住链鞭":"松脱 · 捏住刹把");return}
    cue(x,y,d.ratchet?"咔嗒 · 已到预设值":wrong&&q?"反向":complete>=1?"松手 · "+d.op.name:gestures[g]+" "+Math.floor(complete*100)+"%",wrong?0:complete);
  }
  function end(e:ReactPointer<HTMLElement>,cancel=false){
    if(grip.current===e.pointerId){
      // A single two-finger lift dispatches two pointerups. Only count
      // this frame if the work stroke was completed under load, with
      // no later pointer motion, cancellation or keyboard release.
      const moving=drag.current;
      if(!cancel&&moving?.supported&&Math.abs(moving.travel)>=commitTravel&&e.pointerType==="touch")moving.releasedAt=e.timeStamp;
      gripTool();return;
    }
    fingers.current.delete(e.pointerId);
    if(fingers.current.size<2)pinch.current=undefined;
    const d=drag.current;if(!d||e.pointerId!==d.pointer)return;
    drag.current=undefined;cancelAnimationFrame(hold.current);hover("");
    if(ghost.current)ghost.current.hidden=true;
    if(bubble.current)bubble.current.hidden=true;
    const restore=()=>{
      const m=rig.current;if(!m||!d.id||!d.op)return;
      if(support){m.holding=grip.current!==undefined;m.brace?.(m.holding)}
      m.drag(d.id,d.op.gesture,0);
      if(d.id==="crown")m.spring?.reset();
      b.workDisplay?.();
    };
    if(cancel||!rig.current){restore();return}
    const rect=area.current!.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    let id=d.id;
    if(d.tool){
      if(y<0||y>rect.height||Math.hypot(x-d.x,y-d.y)<9)return;
      const node=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>("[data-contact]");
      id=locate(x,y,node?.dataset.contact);
      if(!id){note(w,"工具没有接触到零件，试着靠近接口。","info");change();return}
    }
    if(!id)return;
    const a=pick(id);
    if(a?.tool===w.tool&&a.gesture!=="tap"){
      if(d.tool){note(w,a.name+" · 已对准，"+gestures[a.gesture]+"。","info");change();return}
      if(a.gesture==="press")d.travel=performance.now()-d.start>=400?1:0;
      if(Math.abs(d.travel)<(a.minimum??commitTravel)){
        restore();
        note(w,gestures[a.gesture]+(clockwise(a.gesture)?"，沿圆弧施力，也可以在轴心处横拖。":reciprocating(a.gesture)?"，推过去再拉回来。":"，到标记满格再松手。"),"info");change();return;
      }
    }
    const simultaneous=e.pointerType==="touch"&&d.releasedAt!==undefined&&Math.abs(e.timeStamp-d.releasedAt)<50;
    // Accepted actions replace the rig in the same layout pass. Painting
    // its previous rest pose here would flash a just-removed part back in.
    doAction(id,d.travel||1,!support||!!d.supported&&(!d.slip&&grip.current!==undefined||simultaneous));
  }
  const handlers={onPointerMove:move,onPointerUp:(e:ReactPointer<HTMLElement>)=>end(e),onPointerCancel:(e:ReactPointer<HTMLElement>)=>end(e,true),onLostPointerCapture:(e:ReactPointer<HTMLElement>)=>end(e,true)};
  return <>
    <div className="mc-touch" ref={area} onPointerDown={e=>start(e)} {...handlers} onPointerLeave={()=>{if(!drag.current)hover("")}}>
      <div className="mc-camera">
        {dual&&<button className="mc-dual" aria-pressed={!!w.both} aria-label="双手操作"
          title="用另一根手指或空格键持续扶住链鞭或刹把" onClick={()=>{
            hands(w.both=!w.both);
            note(w,w.both?"双手操作已开启。需要固定时，按住链鞭或刹把。键盘可按住空格。":"已恢复辅助固定。工具仍需自己装上。","info");
            change();
          }}><Hand/>双手操作</button>}
        {canSound&&<button aria-label="工具音效" title="工具音效" aria-pressed={sound} onClick={()=>{
          audio(!sound);setFeedback(!sound,touch);if(!sound)feedback("click");
        }}>{sound?<Volume2/>:<VolumeX/>}</button>}
        {canVibrate&&<button aria-label="工具振动" title="工具振动" aria-pressed={touch} onClick={()=>{
          pulse(!touch);setFeedback(sound,!touch);if(!touch)feedback("click");
        }}><Vibrate/></button>}
        <button aria-label="缩小零件" onClick={()=>changeView(.88)}><ZoomOut/></button>
        <button aria-label="复位零件视角" onClick={center}><Focus/></button>
        <button aria-label="放大零件" onClick={()=>changeView(1.14)}><ZoomIn/></button>
      </div>
      <div className="eq-pins mc-pins" ref={pins} data-coach={w.hints}>
        {display.map((a,i)=><button key={a.id} data-contact={a.id} aria-label={"操作"+a.name}
          className={(over===a.id?"eq-hover ":"")+(a.optional?"mc-extra":"")} aria-pressed={a.tool===w.tool}
          onClick={e=>{if(!e.detail){const t=pick(a.id)!;doAction(a.id,direction(t.gesture))}}}
          onKeyDown={e=>{if(e.key.startsWith("Arrow")){e.preventDefault();doAction(a.id,e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:1)}}}
          title={w.hints?a.instruction:a.name}>
          <span>{a.id.startsWith("tray")?Number(a.id.slice(4))+1:symbols[a.gesture]}</span>
          <b>{a.name}</b>
        </button>)}
        {support&&<button type="button" ref={brace} className="mc-grip" aria-label={"按住"+support.name}
          aria-pressed={grip.current!==undefined} data-support={support.id} title="手指持续按住，或按住空格键">
          <span><Hand/></span><b>按住{support.name}</b>
        </button>}
      </div>
      <div className="mc-ghost" ref={ghost} hidden><ToolIcon tool={w.tool}/></div>
      <div className="mc-float" ref={bubble} hidden/>
    </div>
    {createPortal(<div className="mc-tools" role="group" aria-label="工具盘">
      <span><Hand/>工具盘</span>
      {board.tools.map(t=><button key={t} aria-label={"拿取"+toolNames[t]} aria-pressed={w.tool===t}
        title={toolNames[t]} className={w.hints&&current?.tool===t?"mc-suggested":""} onPointerDown={e=>start(e,t)} {...handlers}
        onClick={e=>{if(!e.detail){w.tool=t;change()}}}>
        <ToolIcon tool={t}/><b>{toolNames[t]}</b></button>)}
    </div>,container)}
  </>;
}
