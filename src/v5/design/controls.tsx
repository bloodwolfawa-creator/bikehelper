import {Reference} from "./Reference";
import {useState} from "react";
import {Check,ChevronDown,ChevronUp,Pause,Play,RotateCcw,Save,Trash2} from "lucide-react";
import {combinedCentre,routes,type Route} from "../physics";
import {loads,settings} from "./analysis";
import {colors,cuts,fields,linkage,parseCogs,presets,rims,zones,type Cut,type Key,type Zone} from "./geometry";
import {controls,type Reading} from "./mechanisms";
import {group,type Studio} from "./studio";

export type Panel={s:Studio};
export function Options<T extends string>({list,value,set,name}:{list:Record<T,string>;value:T;set:(x:T)=>void;name:string}){
  return <div className="ds-options" role="group" aria-label={name}>{(Object.keys(list) as T[]).map(k=>
    <button key={k} aria-pressed={value===k} onClick={()=>set(k)}>{list[k]}</button>)}</div>;
}
export function Slider({name,unit,value,min,max,step=1,set,numeric=false,focus}:{name:string;unit:string;value:number;
  min:number;max:number;step?:number;set:(v:number)=>void;numeric?:boolean;focus?:()=>void}){
  const [text,type]=useState<string>();
  return <div className="ds-field" onFocus={focus}>
    <div><span>{name}</span>
      {numeric?<input aria-label={name+"数值"} type="number" step={step} value={text??value} min={min} max={max}
        onFocus={e=>e.currentTarget.select()} onChange={e=>{type(e.target.value);const n=e.target.valueAsNumber;if(n>=min&&n<=max)set(n)}}
        onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))set(n);type(undefined)}}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/>:<strong>{value}</strong>}
      <small>{unit}</small></div>
    <input type="range" aria-label={name} value={value} min={min} max={max} step={step} onChange={e=>set(e.target.valueAsNumber)}/>
  </div>;
}
function Dial({s,id}:{s:Studio;id:Key}){
  const [name,min,max,step,unit]=fields[id];
  return <Slider {...{name,min,max,step,unit}} value={s.drawing[id]} numeric focus={()=>{s.current=id}} set={v=>s.set(id,v)}/>;
}
export function Stats({list}:{list:Reading[]}){
  return <div className="ds-stats">{list.map(([k,v,u])=><div key={k}><small>{k}</small><b>{v}<em>{u}</em></b></div>)}</div>;
}
function Cassette({s}:Panel){
  const d=s.drawing;
  const [custom,edit]=useState<string>();
  const list=parseCogs(custom??"");
  return <div className="ds-cogs">
    <div className="ds-name">飞轮齿数组合 <span>{d.cogs.length} 速</span></div>
    <div className="ds-options">{Object.entries(presets).map(([name,cogs])=><button key={name} aria-pressed={String(cogs)===String(d.cogs)}
      onClick={()=>{edit(undefined);s.edit({cogs})}}>{name}</button>)}</div>
    <div className="ds-inline">
      <input aria-label="自定义飞轮齿数" type="text" value={custom??d.cogs.join(" ")} onChange={e=>edit(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"&&list){s.edit({cogs:list});edit(undefined)}}}/>
      <button disabled={!list} aria-label="应用齿组" onClick={()=>{if(list)s.edit({cogs:list});edit(undefined)}}><Check/></button>
    </div>
    {custom!==undefined&&!list&&<small className="ds-bad">每片 9–60 齿，从小到大输入，最多 14 片</small>}
    <label className="ds-row"><input type="checkbox" checked={d.auto} onChange={e=>s.edit({auto:e.target.checked})}/>按行程自动配链 <span>{d.links} 节</span></label>
    {!d.auto&&<Dial s={s} id="links"/>}
  </div>;
}
export function Library({s}:Panel){
  const [name,type]=useState(""),[remove,confirm]=useState(-1);
  const copies=s.data.copies;
  const save=()=>{
    if(copies.length>=12)return;
    copies.unshift({name:name.trim()||"方案 "+(copies.length+1),drawing:s.drawing});
    type("");confirm(-1);s.save();s.change();
  };
  return <div className="ds-library">
    <div className="ds-inline"><input type="text" aria-label="方案名" placeholder="给这辆车起名" maxLength={26}
      value={name} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")save()}}/>
      <button aria-label="存入方案" disabled={copies.length>=12} onClick={save}><Save/> 保存</button></div>
    {copies.map((p,i)=><div className="ds-inline" key={i}>
      <button onClick={()=>{s.edit(p.drawing);confirm(-1)}}>{p.name}<small>{p.drawing.wheelbase} mm · {p.drawing.ring}T</small></button>
      <button aria-label={"删除"+p.name} onClick={()=>{
        if(remove!==i){confirm(i);return}copies.splice(i,1);confirm(-1);s.save();s.change();
      }}>{remove===i?"确认删除":<Trash2/>}</button>
    </div>)}
    <small>当前配置 · {copies.length} / 12 份{s.written?"":" · 仅本窗口有效"}</small>
    <button onClick={()=>s.edit(s.stock)}><RotateCcw/> 恢复初始设计</button>
  </div>;
}
export function Geometry({s}:Panel){
  const {zone:z,drawing:d,review:r,datums:g}=s;
  const setup=settings(d,s.bench?.setup??s.b.s,s.cog),cg=combinedCentre(setup);
  const k=linkage(d,g),run=k.sample(s.stroke*120),load=loads(d);
  const metrics:Record<Zone,Reading[]>={
    frame:[["后中心",Math.round(g.bb[0]).toString(),"mm"],["拖曳距",g.trail.toFixed(1),"mm"],["整车含货",setup.mass.toFixed(1),"kg"]],
    wheel:[["轮径",String(g.r*2),"mm"],["估算辐长",r.spokeLength.toFixed(1),"mm"],["胎间隙",Math.floor(Math.min(r.lower,r.clearance,r.forkGap)).toString(),"mm"]],
    drive:[["速比",(d.ring/s.cog).toFixed(2)],["每圈推进",(g.r*Math.PI*.002*d.ring/s.cog).toFixed(2),"m"],["可用链长",r.gear.max>=r.gear.min?r.gear.min+"–"+r.gear.max:"无交集","节"]],
    link:[["轮端行程",(s.stroke*120).toFixed(0),"mm"],["后胆行程",run.compression.toFixed(1),"mm"],["杠杆比",run.leverage.toFixed(2)]],
    cockpit:[["拖曳距",g.trail.toFixed(1),"mm"],["把高",Math.round(g.bar[1]).toString(),"mm"],["前轮载荷",(cg.x*100/setup.wheelbase!).toFixed(1),"%"]],
    rack:[["前载",load.front.toFixed(1),"kg"],["左后",load.left.toFixed(1),"kg"],["右后",load.right.toFixed(1),"kg"]],
  };
  return <>
    <nav className="ds-groups">{(Object.keys(zones) as Zone[]).map(id=>
      <button key={id} onClick={()=>s.select(id)} aria-pressed={id===z}>{zones[id]}</button>)}</nav>
    <div className="gb-scroll" key={z}>
      <Stats list={metrics[z==="link"&&d.suspension!=="full"?"cockpit":z]}/>
      {z==="frame"&&<div className="ds-colors">{colors.map((c,i)=>
        <button key={c} style={{backgroundColor:c}} aria-label={"车架涂装"+(i+1)} aria-pressed={c===d.paint}
          onClick={()=>s.edit({paint:c})}>{c===d.paint&&<Check/>}</button>)}</div>}
      {z==="wheel"&&<label className="ds-row">轮圈直径<select value={d.rim} onChange={e=>s.set("rim",Number(e.target.value))}>
        {rims.map(n=><option key={n} value={n}>{n} mm</option>)}</select></label>}
      {z==="cockpit"&&<Options name="车把" value={d.bars} list={{drop:"弯把",flat:"平把"}} set={bars=>s.edit({bars,bar:bars==="flat"?720:420})}/>}
      {z==="drive"&&<Cassette s={s}/>}
      {z==="link"&&<>
        <Options name="悬架形式" value={d.suspension} list={{full:"软尾",front:"硬尾",rigid:"全硬"}} set={suspension=>{s.stroke=0;s.spring=false;s.edit({suspension})}}/>
        {d.suspension!=="rigid"&&<div className="ds-inline">
          <button aria-label="循环压缩" aria-pressed={s.spring} onClick={()=>{s.spring=!s.spring;s.clock=0;s.change()}}>{s.spring?<Pause/>:<Play/>} 压缩</button>
          <input type="range" aria-label="悬架行程" min={0} max={100} value={Math.round(s.stroke*100)} onChange={e=>{s.spring=false;s.stroke=e.target.valueAsNumber/100;s.change()}}/>
        </div>}
        {d.suspension==="full"&&<small>连杆 {k.link.toFixed(1)} mm · 后胆眼距 {run.shock.toFixed(1)} mm</small>}
      </>}
      {z==="rack"&&<Options name="货架结构" list={{none:"无货架",stay:"后叉支撑",post:"座杆悬臂"}} value={d.rack}
        set={rack=>s.edit({rack,...(rack==="post"&&d.suspension==="full"&&d.rackY<128?{rackY:148}:{})})}/>}
      {z==="rack"&&d.rack==="none"?<small>可安装后叉式或座杆式货架</small>:
        (z==="link"&&d.suspension!=="full"?["offset" as const]:group[z]).filter(k=>k!=="links").map(k=><Dial key={k} id={k} s={s}/>)}
      {z==="rack"&&d.rack!=="none"&&<small>载荷含把包和左右驮包 · 横向重心偏移 {(cg.z*1000).toFixed(1)} mm</small>}
      <small>参数化样车 · 采用本车选型和调校，尺寸与载荷用于模拟对照。</small>
      <Reference section={s.zone}/>
    </div>
  </>;
}
export function CheckList({s}:Panel){
  const {review:r}=s;
  const [all,expand]=useState(false);
  if(!r.issues.length)return null;
  return <div className={"ds-problems"+(r.closed?"":" stop")}>
    {(all?r.issues:r.issues.slice(0,1)).map(({zone,message,stop})=><button key={message} onClick={()=>s.select(zone)}>{stop?"干涉":"注意"} · {message}</button>)}
    {r.issues.length>1&&<button onClick={()=>expand(!all)}>{all?<ChevronDown/>:<ChevronUp/>}{r.issues.length} 项</button>}
  </div>;
}
const clarifications:Record<Cut,string>={
  hub:"三棘爪塔基 · 滑行时外圈越过棘爪。三爪均分载荷属于理想化假设。",
  brake:"双活塞夹器 · 片隙作放大显示。油液近似不可压缩，气泡按等温压缩计算。",
  shock:"气弹簧与油路联合剖面 · 正气室按多方压缩计算，流向随活塞反向。",
  bearing:"外圈固定 · 轴心偏移、滚珠弹性形变作放大显示。接触载荷采用简化赫兹模型。",
  chain:"销轴、滚子与齿槽 · 局部隐去外链板。按节距伸长估算滚子的接触半径。",
};
export function Internals({s}:Panel){
  const {params:p,cut}=s;
  const adjust=(key:keyof typeof p,n:number)=>{Object.assign(p,{[key]:n});s.change()};
  const knob=(i:0|1)=>{
    const [name,unit,min,max,step]=controls[cut][i],key=i?"wear":"force";
    return <Slider {...{name,unit,min,max,step}} value={p[key]} set={v=>adjust(key,v)}/>;
  };
  return <>
    <nav className="ds-groups cut">{(Object.keys(cuts) as Cut[]).map(k=>
      <button key={k} aria-pressed={cut===k} onClick={()=>s.choose(k)}>{cuts[k]}</button>)}</nav>
    <div className="gb-scroll" key={cut}>
      <Stats list={s.info.readings}/>
      {cut==="hub"&&<Options name="塔基状态" list={{drive:"踩踏啮合",coast:"停止踩踏"}} value={p.drive?"drive":"coast"}
        set={v=>{p.drive=v==="drive";s.clock=0;s.change()}}/>}
      {cut==="chain"&&<label className="ds-row">观察齿片<select value={p.cog} onChange={e=>adjust("cog",+e.target.value)}>
        {s.drawing.cogs.map(t=><option key={t} value={t}>{t} T</option>)}</select></label>}
      {knob(0)}
      {cut==="bearing"&&<Slider name="径向游隙" unit="µm" min={0} max={40} value={p.clearance} set={v=>adjust("clearance",v)}/>}
      {cut==="shock"&&<Slider name="初始表压" unit="psi" min={20} max={320} value={p.air} set={v=>adjust("air",v)}/>}
      {knob(1)}
      <Slider name="剖面展开" unit="%" min={0} max={100} value={p.split} set={v=>adjust("split",v)}/>
      <div className="ds-options"><button aria-pressed={p.arrows} onClick={()=>{p.arrows=!p.arrows;s.change()}}>受力与流向</button>
        <button aria-pressed={s.labels} onClick={()=>{s.labels=!s.labels;s.change()}}>零件标注</button>
        <button onClick={()=>s.choose(cut)}>复位</button></div>
      <small>{clarifications[cut]}</small>
      <small>原理剖视 · 本页试验不改写实车配置，示意数值不作检修标准。</small>
      <Reference section={cut}/>
    </div>
  </>;
}

export function Gears({s}:Panel){
  const gear=s.riding?s.trial!.request:s.mode==="free"&&s.bench?s.bench.s.aim:s.gear,n=s.drawing.cogs.length;
  const b=s.bench,front=s.riding?s.trial!.innerTarget:+!!b?.s.small;
  return <div className="ds-shift">
    {b&&b.w.rings.length===2&&(s.mode==="free"||s.riding)&&<button className="fw-double" aria-label="前盘换挡" onClick={()=>{
      if(s.riding){s.trial!.front();s.change()}
      else b.changeRing();
    }}>{b.w.rings[front]}T</button>}
    <button aria-label="设计车轻一挡" disabled={gear===n-1} onClick={()=>s.shift(gear+1)}>−</button>
    <select aria-label="设计车飞轮" value={gear} onChange={e=>s.shift(+e.target.value)}>
      {s.drawing.cogs.map((t,i)=><option key={t} value={i}>{t} T</option>)}</select>
    <button aria-label="设计车重一挡" disabled={!gear} onClick={()=>s.shift(gear-1)}>+</button></div>;
}
export function RoadPanel({s}:Panel){
  const trial=s.trial!,{s:v,f}=trial;
  const range=(label:string,key:"power"|"wind"|"grade"|"pressure"|"start"|"bump",u:string,a:number,b:number,step=1)=>
    <Slider name={label} min={a} max={b} step={step} value={v[key]} unit={u} set={x=>{v[key]=x;if(key==="start")trial.reset();s.change()}}/>;
  const keys=Object.keys(routes) as Route[];
  return <div className="gb-scroll">
    <Stats list={[["时速",(f.v*3.6).toFixed(1),"km/h"],["踏频",Math.round(f.rpm).toString(),"rpm"],["已骑",f.x.toFixed(1),"m"]]}/>
    <div className="ds-route">{keys.map(k=><button key={k} aria-pressed={v.route===k} onClick={()=>{v.route=k;trial.reset();s.change()}}>{routes[k]}</button>)}</div>
    {range("踩踏功率","power","W",0,650,5)}
    {v.route==="hill"||v.route==="down"?range("坡度","grade","%",0,20):v.route==="bumps"||v.route==="gravel"?range("起伏","bump","mm",0,88):null}
    {s.bench?<small>胎压 · 前 {v.frontPressure.toFixed(2)} / 后 {v.pressure.toFixed(2)} bar</small>:range("胎压","pressure","bar",.6,8,.1)}
    {trial.upkeep?.halted&&<div role="status" className="fw-warning">{trial.upkeep.halted}</div>}
    {s.bench&&<Stats list={[["前碟",s.bench.s.life.front.temperature.toFixed(0),"°C"],["后碟",s.bench.s.life.rear.temperature.toFixed(0),"°C"],
      ["累计",s.bench.s.life.km.toFixed(2),"km"]]}/>}
    {s.bench?.text&&s.bench.notices.notes.map(n=><small key={n} className="fw-warning">{n}</small>)}
    {range("迎风","wind","km/h",-30,55)}
    {range("起步速度","start","km/h",0,55)}
    <div className="ds-options"><button aria-pressed={trial.axes} onClick={()=>{trial.axes=!trial.axes;s.change()}}>受力</button>
      <button aria-pressed={v.wet} onClick={()=>{v.wet=!v.wet;s.change()}}>湿路</button>
      <button onClick={()=>{trial.reset();s.change()}}><RotateCcw/> 回起点</button></div>
    <Stats list={[["前轮",f.frontLoad.toFixed(0),"N"],["后轮",f.rearLoad.toFixed(0),"N"],["链条",f.tension.toFixed(0),"N"]]}/>
    <small>前叉 {f.front.toFixed(1)} mm · 后轮行程 {f.rear.toFixed(1)} mm · 模拟整车 {v.mass.toFixed(1)} kg</small>
    <small>共用试骑路面与纵向动力学。载荷、抓地和悬架均为教学近似。</small>
  </div>;
}
