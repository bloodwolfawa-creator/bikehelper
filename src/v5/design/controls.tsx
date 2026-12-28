import {lockHead} from "./preload";
import {cassettePack} from "./gearStack";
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
export function Slider({name,unit,value,min,max,step=1,set,numeric=false,focus,begin}:{name:string;unit:string;value:number;
  min:number;max:number;step?:number;set:(v:number)=>void;numeric?:boolean;focus?:()=>void;begin?:()=>void}){
  const [text,type]=useState<string>();
  return <div className="ds-field" onFocus={focus}>
    <div><span>{name}</span>
      {numeric?<input aria-label={name+"数值"} type="number" step={step} value={text??value} min={min} max={max}
        onFocus={e=>e.currentTarget.select()} onChange={e=>{type(e.target.value);const n=e.target.valueAsNumber;if(n>=min&&n<=max)set(n)}}
        onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))set(n);type(undefined)}}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/>:<strong>{value}</strong>}
      <small>{unit}</small></div>
    <input type="range" onPointerDown={e=>{if(e.isPrimary&&e.button===0)begin?.()}} aria-label={name} value={value} min={min} max={max} step={step} onChange={e=>set(e.target.valueAsNumber)}/>
  </div>;
}
function Dial({s,id}:{s:Studio;id:Key}){
  const [name,min,max,step,unit]=fields[id];
  return <Slider {...{name,min,max,step,unit}} value={s.drawing[id]} numeric begin={()=>s.beginDimension(id)} focus={()=>{s.current=id}} set={v=>s.set(id,v)}/>;
}
export function Stats({list}:{list:Reading[]}){
  return <div className="ds-stats">{list.map(([k,v,u])=><div key={k}><small>{k}</small><b>{v}<em>{u}</em></b></div>)}</div>;
}
function Cassette({s}:Panel){
  const d=s.drawing;
  const [custom,edit]=useState<string>();
  const list=parseCogs(custom??"");
  const group=cassettePack(d.cogs);
  return <div className="ds-cogs">
    <div className="ds-name">飞轮齿数组合 <span>{d.cogs.length} 速</span></div>
    <div className="ds-options">{Object.entries(presets).map(([name,cogs])=><button key={name} aria-pressed={String(cogs)===String(d.cogs)}
      onClick={()=>{edit(undefined);s.edit({cogs})}}>{name}</button>)}</div>
    <div className="ds-inline">
      <input aria-label="自定义飞轮齿数" type="text" value={custom??d.cogs.join(" ")} onChange={e=>edit(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"&&list){s.edit({cogs:list});edit(undefined)}}}/>
      <button disabled={!list} aria-label="应用齿组" onClick={()=>{if(list)s.edit({cogs:list});edit(undefined)}}><Check/></button>
    </div>
    <small>{group.name} · {d.cogs.length>1?"片距 "+group.step.toFixed(2)+" mm":"单片定位"}{group.trail?" · 双垫圈":""}</small>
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
    wheel:[["轮径",String(g.r*2),"mm"],["辐条",d.spokes+" × Ø2","mm"],["胎间隙",Math.floor(Math.min(r.lower,r.clearance,r.forkGap)).toString(),"mm"]],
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
      {z==="wheel"&&r.wheels.map(({reference,lengths},i)=><small key={i}>
        {i?"后轮":"前轮"} · 左 / 右　{lengths.map(x=>x.toFixed(1)).join(" / ")} mm　{reference.map(Math.round).join(" / ")} N
      </small>)}
      {z==="cockpit"&&<Options name="车把" value={d.bars} list={{drop:"弯把",flat:"平把"}} set={bars=>s.edit({bars,bar:bars==="flat"?720:420})}/>}
      {z==="drive"&&<Cassette s={s}/>}
      {z==="link"&&<>
        <Options name="悬架形式" value={d.suspension} list={{full:"软尾",front:"硬尾",rigid:"全硬"}} set={suspension=>{s.stroke=0;s.spring=false;s.edit({suspension})}}/>
        {d.suspension!=="rigid"&&<div className="ds-inline">
          <button aria-label="循环压缩" aria-pressed={s.spring} onClick={()=>{s.spring=!s.spring;s.clock=0;s.change()}}>{s.spring?<Pause/>:<Play/>} 压缩</button>
          <input type="range" aria-label="悬架行程" min={0} max={100} value={Math.round(s.stroke*100)} onChange={e=>{s.spring=false;s.stroke=e.target.valueAsNumber/100;s.change()}}/>
        </div>}
        {d.suspension!=="rigid"&&<small>前叉轴向行程 {(s.stroke*s.strokeMM).toFixed(1)} / {s.strokeMM} mm</small>}
        {d.suspension==="full"&&<small>连杆 {k.link.toFixed(1)} mm · 后胆眼距 {run.shock.toFixed(1)} mm</small>}
      </>}
      {z==="rack"&&<Options name="货架结构" list={{none:"无货架",stay:"后叉支撑",post:"座杆悬臂"}} value={d.rack}
        set={rack=>s.edit({rack,...(rack==="post"&&d.suspension==="full"&&d.rackY<128?{rackY:148}:{})})}/>}
      {z==="rack"&&d.rack==="none"?<small>可安装后叉式或座杆式货架</small>:
        (z==="link"&&d.suspension!=="full"?["offset" as const]:group[z]).filter(k=>k!=="links").map(k=><Dial key={k} id={k} s={s}/>)}
      {z==="rack"&&d.rack!=="none"&&<small>载荷含把包和左右驮包 · 横向重心偏移 {(cg.z*1000).toFixed(1)} mm</small>}
      <small>参数化样车 · 采用本车选型和调校，尺寸与载荷用于模拟对照。</small>
      <Reference section={s.zone} fork={s.forkType}/>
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
  hub:"24 齿内齿圈随花鼓转动，停踩时齿坡依次压回棘爪。按三爪均载估计，失效阈值仅作示意。",
  brake:"双活塞夹器 · 片隙作放大显示。油液近似不可压缩，气泡按等温压缩计算。",
  shock:"后胆 · 油筒推动密封头压缩正气室。活塞杆固定在上端，底部浮动活塞补偿伸入油筒的杆体积。",
  bearing:"深沟球轴承 · 径向游隙为内外圈相对移动的总量。装配压减和接触形变按简化赫兹模型放大显示。",
  chain:"销轴、滚子与齿槽 · 局部隐去外链板。按节距伸长估算滚子的接触半径。",
};
export function Internals({s}:Panel){
  const {params:p,cut}=s;
  const adjust=(key:keyof typeof p,n:number)=>{Object.assign(p,{[key]:n});s.change()};
  const fork=p.fork,head=p.headset,location=head?"head":p.pedal?"pedal":p.outer?"hub":"axle";
  const knob=(i:0|1)=>{
    if(p.pedal)return i?<Slider name="距曲柄外侧" unit="mm" min={15} max={105} value={p.wear} set={v=>adjust("wear",v)}/>:
      <Slider name="脚踏压力" unit="N" min={0} max={1500} step={10} value={p.force} set={v=>adjust("force",v)}/>;
    if(head)return i?<Slider name="顶盖收紧量" unit="µm" min={0} max={240} value={p.wear} set={v=>adjust("wear",v)}/>:
      <Slider name="前叉轴向力" unit="N" min={-600} max={1200} step={10} value={p.force} set={v=>adjust("force",v)}/>;
    if(fork==="rigid")return i?
      <Slider name="制动力" unit="N" min={0} max={Math.max(600,p.wear)} value={p.wear} set={v=>adjust("wear",v)}/>:
      <Slider name="轮轴载荷" unit="N" min={0} max={Math.max(1200,p.force)} value={p.force} set={v=>adjust("force",v)}/>;
    if(p.shaftMM&&!fork&&!i)return <Slider name="压缩幅度" unit="mm" min={0} max={p.shaftMM} value={p.force} set={v=>adjust("force",v)}/>;
    if(fork&&!i)return <Slider name="压缩幅度" unit="mm" min={0} max={s.strokeMM} value={p.force} set={v=>adjust("force",v)}/>;
    const [name,unit,min,max,step]=controls[cut][i],key=i?"wear":"force";
    return <Slider {...{name,unit,min,max,step}} value={p[key]} set={v=>adjust(key,v)}/>;
  };
  return <>
    <nav className="ds-groups cut">{(Object.keys(cuts) as Cut[]).map(k=>
      <button key={k} aria-pressed={cut===k} onClick={()=>s.choose(k)}>{s.cutName(k)}</button>)}</nav>
    <div className="gb-scroll" key={cut}>
      <Stats list={s.info.readings}/>
      {cut==="shock"&&s.drawing.suspension==="full"&&<Options name="避震位置" list={{front:"前叉",rear:"后胆"}} value={p.side??"rear"} set={v=>s.choose(cut,v)}/>}
      {cut==="brake"&&<Options name="制动端" list={{front:"前刹",rear:"后刹"}} value={p.side??"rear"} set={v=>s.choose(cut,v)}/>}
      {cut==="bearing"&&<Options name="转动部位" list={{axle:"中轴 · 内圈转",hub:"花鼓 · 外圈转",head:"碗组 · 转向",pedal:"脚踏 · 滚珠"}} value={location} set={v=>s.bearing(v)}/>}
      {head&&<Options name="观察部位" list={{all:"碗组全貌",upper:"压紧环",lower:"下冠座"}} value={head.focus??"all"}
        set={v=>{head.focus=v;s.change()}}/>}
      {head&&<Options name="把立夹持" list={{clamped:"把立已夹紧",free:"把立已松开"}} value={head.locked?"clamped":"free"}
        set={v=>{lockHead(head,p.wear,v==="clamped");s.change()}}/>}
      {cut==="hub"&&<Options name="塔基状态" list={{drive:"踩踏啮合",coast:"停止踩踏"}} value={p.drive?"drive":"coast"}
        set={v=>{p.drive=v==="drive";s.clock=0;s.change()}}/>}
      {cut==="chain"&&<label className="ds-row">观察齿片<select value={p.cog} onChange={e=>adjust("cog",+e.target.value)}>
        {s.drawing.cogs.map(t=><option key={t} value={t}>{t} T</option>)}</select></label>}
      {knob(0)}
      {head&&<Slider name="轴向总间隙" unit="µm" min={0} max={75} value={p.clearance} set={v=>adjust("clearance",v)}/>}
      {cut==="bearing"&&!head&&!p.pedal&&<Slider name="径向游隙" unit="µm" min={0} max={40} value={p.clearance} set={v=>adjust("clearance",v)}/>}
      {fork==="coil"&&<Slider name="弹簧预压" unit="mm" min={0} max={10} step={.5} value={p.clearance} set={v=>adjust("clearance",v)}/>}
      {cut==="shock"&&(!fork||fork==="air")&&<Slider name="初始表压" unit="psi" min={0} max={340} value={p.air} set={v=>adjust("air",v)}/>}
      {p.cable?<>{(["wear","clearance"] as const).map((k,i)=><Slider key={k} name={i?"固定片间隙":"活动片间隙"} unit="mm" min={Math.min(0,p[k])} max={Math.max(2,p[k])} step={.01} value={p[k]} set={v=>adjust(k,v)}/>)}</>:knob(1)}
      <Slider name="剖面展开" unit="%" min={0} max={100} value={p.split} set={v=>adjust("split",v)}/>
      <div className="ds-options"><button aria-pressed={p.arrows} onClick={()=>{p.arrows=!p.arrows;s.change()}}>受力与流向</button>
        <button aria-pressed={s.labels} onClick={()=>{s.labels=!s.labels;s.change()}}>零件标注</button>
        <button onClick={()=>cut==="bearing"?s.bearing(location):s.choose(cut,p.side)}>复位</button></div>
      <small>{p.pedal?"沿脚踏轴剖开，隐去踏板框。脚向下施力，两排滚珠分担反力，负号表示反力方向向下。":head?"上下角接触轴承相向支承。轴向力取向上为正，收紧量是扣除连接件变形后的有效位移。把立夹紧后保留当时的预紧。":fork==="rigid"?"一体硬叉 · 车轮向上、制动向后。黄箭头表示前叉作用在上下碗组上的径向力，按当前车架尺寸求静力平衡。":
        fork==="air"?"气叉 · 一侧为正负气室，另一侧为油压阻尼。两侧下叉与叉桥一同运动。":
        fork==="coil"?"弹簧叉 · 预压改变起始支撑力。反向弹簧缓冲回程末端，右侧阀片调节油路。":p.cable?"单侧驱动 · 钢索拉动摇臂，滚珠沿斜坡把转动变为轴向推力。片隙和碟片挠曲已放大。":clarifications[cut]}</small>
      <small>原理剖视 · 本页试验不改写实车配置，示意数值不作检修标准。</small>
      <Reference section={cut} pedal={p.pedal} headset={!!head} fork={fork} mechanical={s.cableBrake}/>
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
  const [saved,notify]=useState("");
  function update(){
    // Test conditions follow the rider between garage, road and fit.
    // Never copy computed geometry or damage back into the stock setup.
    if(s.bench&&!s.access?.visiting){
      const {power,wind,sideWind,route,grade,bump,wet,start}=v;
      Object.assign(s.b.s,{power,wind,sideWind,route,grade,bump,wet,start});
    }
    notify("");s.change();
  }
  const range=(label:string,key:"power"|"wind"|"sideWind"|"grade"|"pressure"|"start"|"bump",u:string,a:number,b:number,step=1)=>
    <Slider name={label} min={a} max={b} step={step} value={v[key]} unit={u} set={x=>{v[key]=x;if(key==="start")trial.reset();update()}}/>;
  const keys=Object.keys(routes) as Route[];
  return <div className="gb-scroll">
    <Stats list={[["时速",(f.v*3.6).toFixed(1),"km/h"],["踏频",Math.round(f.rpm).toString(),"rpm"],["已骑",f.x.toFixed(1),"m"]]}/>
    <div className="ds-route">{keys.map(k=><button key={k} aria-pressed={v.route===k} onClick={()=>{v.route=k;trial.reset();update()}}>{routes[k]}</button>)}</div>
    {range("踩踏功率","power","W",0,650,5)}
    {v.route==="hill"||v.route==="down"?range("坡度","grade","%",0,20):v.route==="bumps"||v.route==="gravel"?range(v.route==="gravel"?"起伏强度":"凸起高度","bump",v.route==="gravel"?"%":"mm",0,95):null}
    {s.bench?<small>胎压 · 前 {v.frontPressure.toFixed(2)} / 后 {v.pressure.toFixed(2)} bar</small>:range("胎压","pressure","bar",.6,8,.1)}
    {trial.upkeep?.halted&&<div role="status" className="fw-warning">{trial.upkeep.halted}</div>}
    {s.bench&&<Stats list={[["前碟",s.bench.s.life.front.temperature.toFixed(0),"°C"],["后碟",s.bench.s.life.rear.temperature.toFixed(0),"°C"],
      ["累计",s.bench.s.life.km.toFixed(2),"km"]]}/>}
    {s.bench?.text&&s.bench.notices.notes.map(n=><small key={n} className="fw-warning">{n}</small>)}
    {range("逆风","wind","km/h",-30,55)}
    {range("侧风","sideWind","km/h",-40,40)}
    {range("起步速度","start","km/h",0,55)}
    <div className="ds-options"><button aria-pressed={trial.axes} onClick={()=>{trial.axes=!trial.axes;s.change()}}>受力</button>
      <button aria-pressed={v.wet} onClick={()=>{v.wet=!v.wet;update()}}>湿路</button>
      <button onClick={()=>{trial.reset();s.change()}}><RotateCcw/> 回起点</button></div>
    {s.bench&&s.access?.saveRide&&<div className="ds-options"><button onClick={()=>notify(s.access!.saveRide!()?"已保存到本车配置":"浏览器限制存储，仅本次有效")}><Save/>保存试验设置</button>
      {saved&&<small role="status">{saved}</small>}</div>}
    <Stats list={[["前轮",f.frontLoad.toFixed(0),"N"],["后轮",f.rearLoad.toFixed(0),"N"],["链条",f.tension.toFixed(0),"N"]]}/>
    <small>前叉 {f.front.toFixed(1)} mm · 后轮行程 {f.rear.toFixed(1)} mm · 模拟整车 {v.mass.toFixed(1)} kg</small>
    <small>共用试骑路面与纵向动力学。载荷、抓地和悬架均为教学近似。</small>
  </div>;
}
