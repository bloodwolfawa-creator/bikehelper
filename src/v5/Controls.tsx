import { useEffect,useState } from "react";
import { Gauge,Pause,Play,RotateCcw,LockKeyhole,UnlockKeyhole,Wrench } from "lucide-react";
import {Daylight,fill,Gauges,RouteArt} from "./scenery/Instruments";
import {measure} from "./equipment/catalog";
import { routes,clamp,combinedCentre,type Route,type Damper, type Setup } from "./physics";
import {landscapes,type Landscape} from "./scenery/landmarks";
import { SuspensionLab } from "./suspension/Lab";
import type { TestBike } from "./runtime";

export function Range({label,value,min=0,max=100,step=1,unit="",set}:{
  label:string;value:number;min?:number;max?:number;step?:number;unit?:string;set:(x:number)=>void
}){
  const n=Math.max(0,(String(step).split(".")[1]??"").length);
  return <label className="v5-range"><span>{label}</span>
    <input type="range" aria-label={label} style={fill(value,min,max)} min={min} max={max} step={step} value={value}
      onChange={e=>set(Number(e.target.value))}/>
    <output>{value.toFixed(n)} <small>{unit}</small></output></label>;
}

export function Track({b}:{b:TestBike}){
  const s=b.s;
  const set=(v:Partial<Setup>,reset=false)=>{Object.assign(s,v);if(reset)b.reset();else b.refresh()};
  const [power,setPower]=useState(190);
  const stop=s.route==="stop";
  return <>
    <div className="v5-title">试验道路
      <select aria-label="沿途风景" title="只换风景，保留路况与回放" value={b.road!.landscape}
        onChange={e=>{b.road!.landscape=e.target.value as Landscape;b.draw();b.publish()}}>
        {Object.entries(landscapes).map(([k,v])=><option value={k} key={k}>{v}</option>)}
      </select>
    </div>
    <div className="v5-routes">{(Object.keys(routes) as Route[]).map(k=>{
      return <button key={k} aria-pressed={s.route===k} onClick={()=>set({route:k},true)}><RouteArt kind={k}/>{routes[k]}</button>;
    })}</div>
    {(s.route==="hill"||s.route==="down")&&<Range label="道路坡度" value={s.grade} min={1} max={18} unit="%" set={grade=>set({grade})}/>}
    {(s.route==="bumps"||s.route==="gravel")&&<Range label={s.route==="bumps"?"凸起高度":"起伏强度"} value={s.bump} min={10} max={95} unit={s.route==="bumps"?"mm":"%"} set={bump=>set({bump})}/>}
    {stop&&<div className="v5-note">滑行 0.7 秒后自动制动。{b.f.stopping>=0?"制动距离 "+b.f.stopping.toFixed(2)+" m":""}</div>}
    <Daylight b={b}/>
    <div className="v5-title">骑行输入<button aria-pressed={s.wet} onClick={()=>set({wet:!s.wet})}>{s.wet?"湿路":"干路"}</button></div>
    <Range label="初速度" value={s.start} max={55} unit="km/h" set={start=>set({start},true)}/>
    {!stop&&<>
      <Range label="踩踏功率" value={s.power} max={600} step={5} unit="W" set={power=>set({power})}/>
      <div className="v5-row">{[100,200,400].map(p=><button key={p} aria-pressed={s.power===p} onClick={()=>set({power:p})}>{p} W</button>)}
        <button aria-pressed={!s.power} onClick={()=>{if(s.power)setPower(s.power);set({power:s.power?0:power})}}>{s.power?"滑行":"恢复踩踏"}</button></div>
    </>}
    <div className="v5-row">
      <button aria-pressed={!s.frontPressure} onClick={()=>set({frontPressure:0})}>前后同压</button>
      <button aria-pressed={!!s.frontPressure} onClick={()=>set({frontPressure:s.frontPressure||s.pressure})}>分开调压</button>
    </div>
    {!!s.frontPressure&&<Range label="前胎压" value={s.frontPressure} min={s.road?2:.8} max={s.road?8:3.8} step={.1} unit="bar" set={frontPressure=>set({frontPressure})}/>}
    <Range label={s.frontPressure?"后胎压":"胎压"} value={s.pressure} min={s.road?2:.8} max={s.road?8:3.8} step={.1} unit="bar" set={pressure=>set({pressure})}/>
    <Range label="逆风" value={s.wind} min={-30} max={45} unit="km/h" set={wind=>set({wind})}/>
    <Range label="侧风" value={s.sideWind} min={-40} max={40} unit="km/h" set={sideWind=>set({sideWind})}/>
    <div className="v5-title">制动力 <small>按住下方刹把可全力制动</small></div>
    <Range label="前刹力度" value={Math.round(100*s.front)} unit="%" set={v=>set({front:v*.01})}/>
    <Range label="后刹力度" value={Math.round(100*s.rear)} unit="%" set={v=>set({rear:v*.01})}/>
  </>;
}
function Spring({b,rear}:{b:TestBike;rear:boolean}){
  const d=rear?b.s.rearDamper:b.s.frontDamper;
  const set=(p:Partial<Damper>)=>{
    if(rear)b.s.rearDamper={...d,...p};else b.s.frontDamper={...d,...p};
    b.refresh();
  };
  const title=rear?"后胆":"前叉";
  const f=b.f;
  return <>
    <div className="v5-title">{title} · {(rear?b.link(f.rear).shockMm:f.front).toFixed(1)} mm
      <button aria-pressed={d.locked} onClick={()=>set({locked:!d.locked})}>{d.locked?<LockKeyhole/>:<UnlockKeyhole/>}{d.locked?"已锁死":"开放"}</button></div>
    {(rear||!b.s.coil)&&<>
      <Range label={title+"气压"} value={d.psi} min={rear?85:35} max={rear?280:145} unit="psi" set={psi=>set({psi})}/>
      <Range label="负气室比例" value={d.negative} min={65} max={115} unit="%" set={negative=>set({negative})}/>
    </>}
    <Range label={title+"回弹阻尼"} value={d.rebound} set={rebound=>set({rebound})}/>
    <Range label="低速压缩" value={d.low} set={low=>set({low})}/>
    <Range label="高速压缩" value={d.high} set={high=>set({high})}/>
    <div className="v5-row">{[12,44,94].map((v,i)=><button aria-pressed={v===d.rebound} key={v} onClick={()=>set({rebound:v})}>{["快回弹","标准","慢回弹"][i]}</button>)}</div>
  </>;
}
export function Suspension({b}:{b:TestBike}){
  const s=b.s;
  return <>
    {s.rigid?<div className="v5-note">当前是硬叉。选择软尾山地车可试骑前后避震。</div>:<Spring b={b} rear={false}/>}
    {!s.soft?<div className="v5-note">当前车架没有后胆。</div>:<>
      <Spring b={b} rear/>
      <SuspensionLab design={b.config.design} onChange={design=>{b.config.design=design;b.refresh()}}
        travelMm={b.f.rear} ring={s.ring} cog={s.cog} cogHeightMm={s.comY*1000}
        onTravel={v=>{b.pause();b.takeControl();b.f.rear=v;b.f.w=0;b.draw();b.publish()}}/>
    </>}
    <p className="v5-note">阻尼数值越大，运动阻力越大。前叉沿用 60 mm 可视行程，软尾后轮有 120 mm 竖向行程。气压只用于本模型。</p>
  </>;
}
export function Readings({b}:{b:TestBike}){
  const {f,s}=b,kit=b.config.plan?.kit,cg=combinedCentre(s);
  const rows=[
    ["前轮载荷",f.frontLoad,"N"],["后轮载荷",f.rearLoad,"N"],["链条张力",f.tension,"N"],["侧向风力",f.side,"N"],
    ["驱动力",f.push,"N"],["空气阻力",f.drag,"N"],["制动力",f.brake,"N"],["滚阻与摩擦",f.roll,"N"],
    ["前胎压扁",f.frontFlat*1000,"mm"],["后胎压扁",f.rearFlat*1000,"mm"],["输入功",f.energy,"J"],["动能",f.kinetic,"J"],
    ["整车含货",s.mass,"kg"],["行李与水",kit?measure(kit).load:0,"kg"],
    ["人车总重",s.body+s.mass,"kg"],["重心距后轴",cg.x*100,"cm"],
    ["重心高度",cg.y*100,"cm"],[cg.z<0?"重心偏左":cg.z>0?"重心偏右":"横向偏移",Math.abs(cg.z)*1000,"mm"],
    ["制动热",f.heat,"J"],["势能变化",f.climb,"J"],["前叉峰值",f.peakFront,"mm"],["后轮峰值",f.peakRear,"mm"]
  ] as const;
  return <><div className="v5-title">力与能量<button aria-pressed={b.forces} onClick={()=>{b.forces=!b.forces;b.draw();b.publish()}}>受力箭头</button></div>
    {b.forces&&<p className="v5-note">橙色为支撑力，深灰为重力，青色为驱动，蓝色为风阻，红色为制动。箭头长度经缩放。</p>}
    <div className="v5-readings">{rows.map(([k,v,u])=><div key={k}><span>{k}</span><b>{v.toFixed(1)}</b> {u}</div>)}</div>
    <div className="v5-note">教学模型 · 仅用于同条件对照。未按具体实车标定，不可据此设定实车胎压、避震或安全制动距离。</div></>;
}
function Shift({b}:{b:TestBike}){
  const g=b.gear;
  if(!g)return null;
  const idx=g.options.indexOf(g.target),many=g.options.length>1;
  const shift=(v:number)=>{
    const d=b.body!.drive;
    b.takeControl();
    if(!b.running&&!b.shifting)d.setTeeth(v);else d.shiftTo(v);
    if(b.gear){b.s.cog=b.gear.teeth;b.s.ring=b.gear.ring}
    b.draw();b.publish();
  };
  return <div className="v5-shift">
    <button disabled={!many||idx<=0} onClick={()=>shift(g.options[idx-1])} aria-label="轻一挡">−</button>
    <select aria-label="后飞轮" value={g.target} disabled={!many} onChange={e=>shift(Number(e.target.value))}>{g.options.map(n=><option key={n} value={n}>{n}T</option>)}</select>
    <button disabled={!many||idx>=g.options.length-1} onClick={()=>shift(g.options[idx+1])} aria-label="重一挡">+</button>
    {g.rings.length>1&&<button onClick={()=>{
      b.takeControl();const d=b.body!.drive,n=g.rings.find(n=>n!==g.ring)!;
      if(!b.running)d.setRing(n);else d.shiftRingTo(n);
      b.s.ring=g.ring;b.draw();b.publish();
    }}>前 {g.ring}T</button>}
  </div>;
}
function Brake({b,side}:{b:TestBike;side:"front"|"rear"}){
  const set=(v:number)=>{b.takeControl();b.s[side]=v;b.refresh()};
  return <button className="v5-brake" aria-pressed={b.s[side]>0}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);set(1)}}
    onLostPointerCapture={()=>set(0)} onPointerUp={()=>set(0)} onPointerCancel={()=>set(0)}
    onKeyDown={e=>{if(e.key===" "||e.key==="Enter")set(1)}}
    onKeyUp={()=>set(0)} onBlur={()=>{if(b.s[side])set(0)}}>{side==="front"?"前刹":"后刹"}</button>;
}
export function Dock({b,service}:{b:TestBike;service?:{label:string;open:()=>void}}){
  useEffect(()=>{
    const pause=()=>{if(document.hidden){b.pause();b.publish()}};
    const key=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement).matches("button, input, select, textarea"))return;
      if(e.code==="Space"){e.preventDefault();if(!e.repeat)b.toggle()}
    };
    document.addEventListener("visibilitychange",pause);document.addEventListener("keydown",key);
    return ()=>{document.removeEventListener("visibilitychange",pause);document.removeEventListener("keydown",key)};
  },[b]);
  return <div className="v5-dock">
    <div className="v5-timeline"><span>{b.f.t.toFixed(1)} s</span>
      <input aria-label="试骑回放" type="range" style={fill(b.cursor,0,Math.max(1,b.history.length-1))} min={0} max={Math.max(1,b.history.length-1)} value={clamp(b.cursor,0,b.history.length)} onChange={e=>b.seek(+e.target.value)}/>
      {service&&<button className="v5-road-tools" onClick={service.open} aria-label={service.label} title={service.label}>
        <Wrench aria-hidden="true"/>{service.label}</button>}
      <button className="v5-text" disabled={b.history.length<2} onClick={()=>{b.seek(0);b.toggle()}}>回放</button>
      <select aria-label="播放速度" value={b.speed} onChange={e=>{b.speed=+e.target.value;b.publish()}}>{[.1,.25,.5,1].map(v=><option key={v} value={v}>{v}×</option>)}</select>
    </div>
    <div className="v5-actions">
      <button className="v5-cta" onClick={()=>b.toggle()}>{b.running?<Pause/>:<Play/>}{b.running?"暂停":b.replay?"继续回放":b.f.t?"继续":"开始试骑"}</button>
      <button aria-label="回到起点" onClick={()=>b.reset()}><RotateCcw/></button>
      <Shift b={b}/>
      <div className="v5-brakes"><Brake b={b} side="front"/><Brake b={b} side="rear"/></div>
    </div>
  </div>;
}
export function Readout({b,blind}:{b:TestBike;blind:boolean}){
  const f=b.f,s=b.s;
  const note=b.replay?"回放":f.skid?"车轮打滑":f.impact?"避震触底":b.shifting?f.rpm?"换挡中":"踩踏后换挡":s.route==="stop"&&f.stopping>=0?"制动 "+f.stopping.toFixed(2)+" m":blind?"":b.body?.drive.symptom||b.motion?.rolling.symptom||(f.slipping?"传动打滑":f.shiftShock>.45?"带载冲击":"");
  return <>
    <Gauges b={b}/>
    {note&&<div className="v5-alert" role="status"><Gauge/>{note}</div>}
  </>;
}
