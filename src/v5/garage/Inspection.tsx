import {useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Vector3} from "three";
import {Check,ChevronLeft,ClipboardList,Focus,Rotate3D,ShieldCheck,ShieldAlert,Wrench,X} from "lucide-react";
import {arrange,marker,type Markers} from "../equipment/markers";
import {inventory} from "../workshop/mount";
import type {GarageProps} from "./Garage";
import {byStation,lookup} from "./jobs";
import {directProbe,handTests,LoadTest,pressTravel,stackStroke} from "./loadTest";
import {condition,observation,tasks} from "./stand";
import {limit,titles,type Station} from "./model";
import {type Intake,probes,type Probe} from "./calls";
import "./inspection.css";

type Props=GarageProps&{change:()=>void;call:Intake};
type Pin=[Probe,string,number,number];
// When the bicycle is narrow the four contacts around the rear axle
// compete for the same margin. Fan them above and below the rear wheel.
const portraitOffset:Record<Probe,[number,number]>={
  rim:[-.113,-.158],stack:[-.208,-.144],axle:[.015,.164],pressure:[-.056,.213],
  change:[.138,.22],drive:[.175,.167],brake:[.143,-.145],head:[-.07,-.152],
  spring:[.151,-.116],shock:[-.049,-.17],seat:[-.061,-.19]
};
type Panel="notes"|"choose"|"release"|"exit";
function probePart(id:string):Probe{
  if(/Brake|brake|Lever/.test(id))return "brake";
  if(/Tyre|tyre/.test(id))return "pressure";
  if(id==="shock")return "shock";
  if(/fork|crown/.test(id))return "spring";
  if(/rd|derailleur|shifter/.test(id))return "change";
  if(/saddle|seatpost|^post$/.test(id))return "seat";
  if(/cassette/.test(id))return "stack";
  if(/Axle|hub/.test(id))return "axle";
  if(/Rim|wheel|Disc/.test(id))return "rim";
  if(/crank|chain|bb|pedal/.test(id))return "drive";
  return "head";
}
export function Inspection({b,plan,service:s,call:c,change,move}:Props){
  const [panel,show]=useState<Panel>();
  const pins=useRef<HTMLDivElement>(null),heading=useRef<HTMLDivElement>(null);
  const bar=useRef<HTMLDivElement>(null);
  const frame=useRef(0),active=useRef<Probe|undefined>(undefined);
  const stage=b.canvas.parentElement!;
  const {ticket,selected,personal}=c;
  const held=useRef<number|undefined>(undefined),pull=useRef<LoadTest|undefined>(undefined);
  const readout=useRef<HTMLOutputElement>(null);
  const signs=personal?condition(b):undefined;
  const candidates=tasks(b,selected);
  const rear=b.body!.ground.rear,front=b.body!.ground.front;
  const points:Pin[]=[
    ["rim",rear.id,-.084,-.15],["axle",rear.id,-.11,.11],
    ["drive","frame.bottom_bracket_shell",.062,.167],["pressure",rear.id,-.092,.054],
    ["brake","handlebar_grips",.113,-.1],["head","handlebar_grips",-.128,-.105],
  ];
  if(b.gear&&b.gear.options.length>1)points.push(["change",rear.id,-.008,.175]);
  if(!b.s.rigid&&!b.s.coil)points.push(["spring",front.id,.098,-.151]);
  if(b.s.soft)points.push(["shock","rear_shock",-.055,-.155]);
  points.push(["seat","saddle",-.104,-.115]);
  if(b.gear&&b.gear.options.length>1)points.push(["stack",rear.id,.063,-.134]);
  // Isolate the fixture. Even a hand-crank test changes the drive's chain
  // phase, so it must be restored before a recording, order or comparison.
  useLayoutEffect(()=>{
    s.onStand(b,plan);
    const inv=inventory(b),p=new Vector3(),q=new Vector3();
    // Rider descriptions wrap differently at each width. Reserve the
    // measured caption instead of measuring layout during every drag.
    const header=heading.current!;
    let bottom=header.offsetTop+header.offsetHeight;
    const bounds=new ResizeObserver(()=>{
      const next=header.offsetTop+header.offsetHeight;
      if(next!==bottom&&s.offStand){bottom=next;b.draw()}
    });
    bounds.observe(header);
    b.onMount=id=>{
      const group=inv.keys.get(id)??id;
      const test=probePart(group);
      if(test==="pressure")c.wheel=group==="frontTyre"?1:2;
      const key=points.find(a=>a[0]===test)?.[0];
      if(key&&!pull.current)begin(key);
    };
    b.onPlace=world=>{
      const el=pins.current;if(!el||!world.has(front.id)||!world.has(rear.id))return;
      const width=b.canvas.clientWidth,height=b.canvas.clientHeight,small=width<760||height<396;
      el.classList.toggle("eq-compact",small);
      const placed:Markers=[];
      const dir=p.setFromMatrixPosition(world.get(front.id)!).project(b.camera).x<q.setFromMatrixPosition(world.get(rear.id)!).project(b.camera).x?-1:1;
      points.forEach(([name,anchor,dx,dy],i)=>{
        const node=el.children[i] as HTMLElement,m=world.get(anchor);
        if(!node)return;
        if(!m&&name!=="shock"){node.hidden=true;return}
        if(m)p.setFromMatrixPosition(m);
        else p.setFromMatrixPosition(world.get(rear.id)!).lerp(q.setFromMatrixPosition(world.get("handlebar_grips")!),.43);
        if(name==="stack")p.add(q.set(.101,.055,.193));
        if(name==="change")p.add(q.set(-.065,-.271,.19));
        if(name==="pressure")p.add(q.set(-rear.radius*.83,-rear.radius*.495,0));
        if(name==="rim")p.add(q.set(-rear.radius*.46,rear.radius*.78,0));
        if(name==="head")p.add(q.set(-.13,-.098,0));
        if(name==="brake")p.add(q.set(.038,-.063,.45));
        if(name==="spring"&&world.has("handlebar_grips"))p.lerp(q.setFromMatrixPosition(world.get("handlebar_grips")!),.49);
        p.project(b.camera);
        if(small&&height>width)[dx,dy]=portraitOffset[name];
        marker(node,p,width,height,placed,dir*dx*width,dy*height,small?37:58,small?18:23,()=>bottom+(small?22:27));
      });
      arrange(placed);
      el.classList.toggle("pt-fitting",b.seatCheck);
      if(readout.current){
        const i=points.findIndex(([name])=>name===active.current);
        const node=el.children[i] as HTMLElement|undefined;
        readout.current.hidden=!node||node.hidden;
        if(node&&!node.hidden){
          const x=Number(node.dataset.anchorX),y=Number(node.dataset.anchorY);
          readout.current.style.left=limit(x+(x<width/2?74:-74),72,width-72)+"px";
          readout.current.style.top=limit(y+(y<height/2?72:-68),79,height-27)+"px";
        }
      }
    };
    const abort=()=>{
      held.current=undefined;
      const contact=pull.current;
      if(contact&&!contact.once)releaseTouch(contact.pointer,true);
    };
    const hide=()=>{if(document.hidden)abort()};
    window.addEventListener("blur",abort);
    document.addEventListener("visibilitychange",hide);
    b.viewAt("侧面");
    return ()=>{
      window.removeEventListener("blur",abort);
      document.removeEventListener("visibilitychange",hide);
      bounds.disconnect();cancelAnimationFrame(frame.current);pull.current=undefined;
      if(active.current){
        c.line="检查已中断，点原来的检查点重做。";
        active.current=undefined;held.current=undefined;
      }
      s.offStand?.();
    };
  },[b,c]);
  function begin(test:Probe){
    if(active.current||c.released||!s.offStand)return;
    active.current=test;
    c.selected=test;c.line="正在"+probes[test]+"…";
    let t=performance.now();
    const initial=b.f.front,initialRear=b.f.rear,g=b.gear;
    const fault=(id:string,own:boolean)=>personal?own:c.has(id);
    const seated=test==="seat",rearDamper=test==="shock";
    b.seatCheck=seated;
    const slow=(rearDamper?b.s.rearDamper:b.s.frontDamper).rebound>72;
    if(test==="change"&&g&&g.options.length>1){
      const i=g.options.indexOf(g.target);
      b.body!.drive.shiftTo(g.options[i>0?i-1:1]);
    }
    let prev=0;
    const duration=seated?1750:test==="rim"||test==="drive"||test==="change"?1100:850;
    const tick=(now:number)=>{
      if(!b.body||!s.offStand)return;
      const f=limit((now-t)/duration,0,1),dt=(f-prev)*duration/1000;
      const movement=Math.sin(f*Math.PI),feedback=Math.abs(Math.sin(f*2*Math.PI));
      const spin=(v:number)=>v*(2-v);
      const rotation=(spin(f)-spin(prev))*Math.PI*2;
      const step=seated||test==="drive"||test==="change"?f-prev:0;
      const bad=(fault("pawl",b.s.slip>.01)||fault("index",b.s.index>.55)&&test==="change")&&f>.37&&f<.65;
      let wheel=test==="rim"?rotation*(fault("center",b.s.rub>.01)||c.has("axle")?1.02:2.85):0;
      if(seated||test==="drive"||test==="change")wheel=bad?0:step*Math.PI*2*(g?g.ring/g.teeth:1);
      const brake=test==="brake"?Math.min(1,movement*2)*(fault("leak",b.s.brakeLoss>.01)?1-.82*f:1):0;
      const load=(slow&&f>.5?.64:1)*feedback+(slow?.34*movement:0);
      const sag=load>0&&(test==="spring"||test==="shock")?pressTravel(b,rearDamper,load):0;
      b.stackPlay=test==="stack"&&f<1?stackStroke(c.has("spacer"),Math.sin(f*Math.PI*4)):0;
      const travel=test==="spring"?sag:test==="head"?feedback*(fault("play",b.s.head>.01)?12:4):0;
      b.probe(dt,step,wheel,brake,initial+travel,initialRear+(test==="shock"?sag:0),test==="head"?movement:0);
      if(readout.current){
        const isFront=personal&&c.wheel===1;
        const bar=isFront?b.s.frontPressure||b.s.pressure:b.s.pressure;
        const measured=bar+(c.has("thorn")?(b.s.road?2.7:1.1)*Math.max(0,1-f*1.15):0);
        readout.current.textContent=seated?(b.currentLegGap>1?"缺口 "+b.currentLegGap.toFixed(1)+" mm":"座高 "+b.config.fit.saddle+" mm"):
          test==="stack"?(c.has("spacer")?"片组窜动":"对照轴肩"):
          test==="pressure"?(isFront?"前 ":"后 ")+measured.toFixed(1)+" bar":
          test==="axle"?(c.has("axle")&&feedback>.55?"轴肩移动":"检查轴肩"):
          test==="brake"?"阻力 "+Math.round(brake*100)+"%":
          test==="spring"||test==="shock"?(test==="spring"?"前叉 "+b.f.front.toFixed(0):"后轮 "+b.f.rear.toFixed(0))+" mm":
          test==="head"?(fault("play",b.s.head>.01)?"有间隙或阻滞":"复查间隙"):
          test==="rim"?(c.has("rotor")&&f>.43&&f<.67?"局部擦响":wheel>0?"后轮滑行":"转轮"):
          bad?"驱动不连续":(g?.teeth??b.s.cog)+"T · "+(test==="drive"?"试转":"换挡");
      }
      prev=f;
      if(bar.current)bar.current.style.width=100*f+"%";
      if(f>=1&&held.current!==undefined&&(test==="rim"||test==="drive")){
        t=now;prev=0;frame.current=requestAnimationFrame(tick);
      }else if(f<1)frame.current=requestAnimationFrame(tick);
      else{
        active.current=undefined;
        if(seated){b.seatCheck=false;b.draw()}
        if(readout.current)readout.current.hidden=true;
        c.inspect(test,personal?observation(b,test):undefined);change();
      }
    };
    frame.current=requestAnimationFrame(tick);change();
  }
  const exit=()=>{s.close();if(c.road)move("试骑");else change()};
  const backText=c.changed?"原路复骑":"返回试骑";
  const tune=(station:Station)=>{
    if(!personal||active.current)return;
    c.revisit=selected;
    s.offStand?.();s.count=1;
    s.open(b,plan,station==="tube"?lookup("airLow"):byStation(station)[0],true);
    if(station==="tube")s.tyre(b,c.wheel);
    change();
  };
  function handContact(contact:LoadTest){
    const key=contact.key;
    active.current=key;c.selected=key;c.line=handTests[key]+"…";
    const tick=()=>{
      if(!b.body||!s.offStand||pull.current!==contact)return;
      const {label,progress,complete,record}=contact.tick(b,c.has("spacer"),personal?b.s.brakeLoss>.01:c.has("leak"),personal?b.s.head>.01:c.has("play"));
      if(bar.current)bar.current.style.width=100*progress+"%";
      if(readout.current)readout.current.textContent=label;
      if(!complete){frame.current=requestAnimationFrame(tick);return}
      active.current=undefined;pull.current=undefined;
      if(readout.current)readout.current.hidden=true;
      if(record)c.inspect(key,personal?observation(b,key):undefined);
      else c.line="尚未取得读数。"+handTests[key]+"，也可以轻点做一次示范。";
      change();
    };
    frame.current=requestAnimationFrame(tick);change();
  }
  const releaseTouch=(id:number,cancel=false)=>{
    if(held.current===id)held.current=undefined;
    const contact=pull.current;
    if(!contact||contact.pointer!==id||contact.once)return;
    if(contact.moved)contact.finish(cancel);
    else{pull.current=undefined;if(!cancel)begin(contact.key)}
  };
  const choose=(id:string)=>{
    show(undefined);
    if(c.attempt(id)){s.offStand?.();s.count=1;s.open(b,plan,lookup(id))}
    change();
  };
  const prompt=panel==="notes"?"检查记录":panel==="choose"?personal?"选择本车调校":"根据证据选项目":panel==="release"?"交接判断":"结束接车";
  const headline=c.released?(c.stop?"已隔离送修":"已交回领队复核"):prompt;
  return <>
    <div ref={heading} className="pt-header">
      <button aria-label={c.road?backText:personal?"结束本车检查":"退出接车"} onClick={()=>personal?exit():show("exit")}><ChevronLeft/>{c.road?backText:"车库"}</button>
      <div><b>{c.road?"停车检修":ticket.name}</b><span>{c.road?c.road+(c.changed?" · 已调校，回起点复跑":" · 已暂停，记录保留"):ticket.line}</span></div>
      <button aria-label="翻到另一侧" onClick={()=>{b.otherSide=!b.otherSide;b.viewAt("侧面")}}><Rotate3D/></button>
      <button aria-label="定位全车" onClick={()=>b.viewAt("侧面")}><Focus/></button>
    </div>
    <output ref={readout} className="pt-readout" hidden aria-hidden="true"/>
    <div className="eq-pins pt-pins" ref={pins} hidden={!!panel||c.released}>
      {points.map(([k])=><button key={k} aria-label={probes[k]} data-tested={c.tested.has(k)}
        aria-pressed={selected===k} data-again={personal?c.revisit===k||signs?.has(k):c.review.some(v=>v.after===k)}
        onPointerDown={e=>{
          if(e.button||active.current||pull.current)return;
          e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);held.current=e.pointerId;
          if(directProbe(k)){
            pull.current=new LoadTest(k,e.pointerId,e.clientX,e.clientY,b.canvas.clientWidth);
            return;
          }
          if(k==="pressure")c.wheel=2;
          begin(k);
        }}
        title={directProbe(k)?handTests[k]+" · 轻点示范":k==="rim"||k==="drive"?"按住连续试转":probes[k]}
        data-direct={directProbe(k)?"hand":undefined}
        onPointerMove={e=>{
          const contact=pull.current;
          if(contact?.pointer!==e.pointerId||contact.once)return;
          contact.change(e.clientX,e.clientY);
          if(!active.current&&contact.moved)handContact(contact);
        }}
        onPointerUp={e=>releaseTouch(e.pointerId)} onPointerCancel={e=>releaseTouch(e.pointerId,true)}
        onLostPointerCapture={e=>releaseTouch(e.pointerId,true)}
        onClick={e=>{if(!e.detail&&!pull.current)begin(k)}}>
        {c.tested.has(k)&&<Check/>}{probes[k]}<i aria-hidden="true"/></button>)}
    </div>
    {createPortal(<div className="pt-controls">
      <div className="pt-meter"><div ref={bar}/></div>
      <div role="status"><b>{selected?probes[selected]:personal?"检查本车":"整车盲检"}</b><span>{c.line}</span></div>
      <div className="pt-actions">
        <button aria-label="检查记录" onClick={()=>show("notes")}><ClipboardList/>{c.previous.size?"修前对照":"检查记录"} {c.tested.size}</button>
        {personal?<button className="v5-cta" disabled={!!active.current}
          onClick={()=>candidates.length===1?tune(candidates[0]):show("choose")}><Wrench/>{candidates.length===1?"调"+(candidates[0]==="tube"?"胎压":titles[candidates[0]]):"拿工具调校"}</button>:<>
          <button className={c.ready?"":"v5-cta"} onClick={()=>show("choose")} disabled={!!active.current}><Wrench/>拿工具维修</button>
          <button onClick={()=>show("release")} className={c.ready?"v5-cta":""} disabled={!!active.current}>交接判断</button>
        </>}
      </div>
    </div>,stage.parentElement!)}
    {(panel||c.released)&&<div className="gr-scrim" onClick={()=>{if(!c.released)show(undefined)}}>
      <section role="dialog" aria-label={headline} className="gr-list" onClick={e=>e.stopPropagation()}>
        <div><b>{headline}</b>{!c.released&&<button aria-label="继续检查" onClick={()=>show(undefined)}><X/></button>}</div>
        {c.released?<><p>{ticket.name} · {ticket.issues.map(t=>lookup(t.id).name).join("、")}</p>
          <small>{c.operations} 次工位操作 · {c.mistakes} 次纠正{!c.storage?" · 仅本次有效":""}</small>
          <button className="v5-cta" onClick={exit}>回到车库</button></>:
        panel==="exit"?<><p>结束这次接车，清除当前记录并还原原车。已通过的零件练习仍保留。</p>
          <button onClick={exit}>确认结束接车</button></>:
        panel==="notes"?<>
          {Array.from(new Set([...c.tested.keys(),...c.previous.keys()])).map(k=>
            <div key={k} className="pt-log"><b>{probes[k]}</b>
              <div>{c.previous.has(k)?<><div className="pt-before">上次　{c.previous.get(k)}</div>
                <div>复查　{c.tested.get(k)||"待检查"}</div></>:c.tested.get(k)}</div>
            </div>)}
          {!c.previous.size&&!c.tested.size&&<small>还没有记录。点选整车上的检查点或实际部件试试。</small>}
          {Array.from(c.fixed).map(id=><small key={id}>{lookup(id).name} · {c.verified.has(id)?"已核对":"等待整车复查"}</small>)}
        </>:panel==="release"?<>
          <small>本次检查与修复能否交接？实车需要由合格人员确认安全。</small>
          <button onClick={()=>{c.release(false);show(undefined);change()}}><ShieldCheck/>交回领队复核</button>
          <button onClick={()=>{c.release(true);show(undefined);change()}}><ShieldAlert/>停用并送修</button>
          <button onClick={()=>show(undefined)}>还需要检查</button>
        </>:personal?<>
          <small>{selected?c.line:"工具会按本车配置筛选。保存后可在架上复查。"}</small>
          <div className="gr-catalog">{(candidates.length?candidates:tasks(b)).map(station=><button key={station}
            onClick={()=>tune(station)}><Wrench/>动手调{station==="tube"?"胎压":titles[station]}</button>)}</div>
        </>:<>
          <small>对照整车上的现象。一次只处理一个问题。</small>
          <div className="gr-catalog">{ticket.choices.map(id=>{
            const j=lookup(id);
            return <button key={id} disabled={c.fixed.has(id)} aria-label={"维修"+j.name} onClick={()=>choose(id)}>
              <span>{titles[j.station]}</span><div><b>{j.name}</b><small>{j.brief}</small></div>{c.fixed.has(id)&&<Check/>}</button>;
          })}</div>
        </>}
      </section>
    </div>}
  </>;
}
