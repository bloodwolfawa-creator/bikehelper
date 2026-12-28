import {suspensionContact} from "./response";
import {budget,isLead,steeringHand} from "./routing";
import {ImportBike,Share,Shelf} from "./Bays";
import {Generate,Exam} from "./Challenge";
import {Upkeep,Exchange} from "./Upkeep";
import {readings} from "./care";
import {supplies,supply} from "./life";
import {AssemblyView} from "./AssemblyView";
import {useRef,useState,type PointerEvent} from "react";
import {ArrowLeft,ArrowUpFromLine,Check,ChevronRight,CircleDashed,CircleHelp,ClipboardList,Focus,Hand,
  Layers,Microscope,NotebookTabs,PackageOpen,Pause,PenTool,Play,Redo2,Rotate3D,RotateCcw,RotateCw,Save,ScanSearch,Settings2,
  FolderOpen,Share2,Trash2,TriangleAlert,Undo2,Wrench,X} from "lucide-react";
import {canSound,canVibrate} from "../../ui/benchFeedback";
import {Gears} from "../design/controls";
import {zones,type Zone} from "../design/geometry";
import {Reference} from "../design/Reference";
import {favorites,tools,sizeName,sections,sideOf,type Tool} from "./kit";
import {boltIn,gapAt,hostInTray,parked,thread} from "./state";
import {ToolIcon} from "./Glyph";
import type {FreeBench,Drawer} from "./bench";
import "./free.css";
import "./upkeep.css";
import "./bay.css";

type Props={b:FreeBench};
const drawerNames:Record<Drawer,string>={jobs:"故障诊断",assembly:"装车挑战",shelf:"车辆收藏",share:"分享",import:"导入车辆",exam:"维修工单",tools:"工具箱",parts:"整车零件",snapshots:"整车快照",settings:"反馈设置",
  care:"养护与翻新",tray:"零件盘",details:"接触与测量",issues:"无法支承试骑"};
const options=(b:FreeBench)=>[...b.w.parts.values()];
const title=(b:FreeBench,id:string)=>b.w.parts.get(id)?.name??"";
const actual=(b:FreeBench,id:string)=>b.w.parts.get(boltIn(b.s,id));
function Tool({b,id}:{b:FreeBench;id:Tool}){
  return <button aria-pressed={b.grip.tool===id} title={tools[id].name} aria-label={"拿取"+tools[id].name} onClick={()=>b.take(id)}>
    <ToolIcon id={id}/><span>{tools[id].name}</span>
    {b.layer==="tools"&&supply(id)&&<small>{Number(b.s.life.stock[id].toFixed(2))} {supplies[id][1]}</small>}
  </button>;
}
function Tools({b}:Props){
  const visible=b.category==="常用"?favorites:(Object.keys(tools) as Tool[]).filter(t=>tools[t].category===b.category);
  return <>
    <nav className="fw-tabs">{sections.map(c=><button key={c} aria-pressed={c===b.category} onClick={()=>{b.category=c;b.touch()}}>{c}</button>)}</nav>
    <div className="fw-assortment">{visible.map(id=><Tool key={id} b={b} id={id}/>)}</div>
    {b.category==="养护"&&<button onClick={()=>b.refill()}>补足全部耗材</button>}
  </>;
}
function Parts({b}:Props){
  const [q,search]=useState("");
  const [zone,choose]=useState<Zone|undefined>();
  const parts=options(b).filter(p=>(!zone||p.zone===zone)&&(p.name+" "+p.id+" "+(p.size??"")).toLowerCase().includes(q.trim().toLowerCase()));
  return <>
    <input autoFocus type="search" aria-label="搜索车上零件" placeholder="名称、尺寸" value={q} onChange={e=>search(e.target.value)}/>
    <nav className="fw-tabs"><button aria-pressed={!zone} onClick={()=>choose(undefined)}>全部</button>
      {(Object.keys(zones) as Zone[]).map(z=><button key={z} aria-pressed={z===zone} onClick={()=>choose(z)}>{zones[z]}</button>)}</nav>
    <div className="fw-list">{parts.map(({id,name,size})=><button aria-label={"定位"+name} key={id} onClick={()=>b.select(id,true)} aria-pressed={b.selected===id}>
      <span>{name}</span><small>{hostInTray(b.w,b.s,id)?"盘中":size}</small><ChevronRight/>
    </button>)}</div>
    {!parts.length&&<small>这辆车上没有相符的零件</small>}
  </>;
}
function Tray({b}:Props){
  const ref=useRef<HTMLDivElement>(null);
  const moving=useRef<{id:string;x:number;y:number;drag:boolean}|undefined>(undefined);
  const [id,choose]=useState(Object.keys(b.s.tray).at(-1)??"");
  const [slot,target]=useState("");
  const keys=Object.keys(b.s.tray),current=parked(b.s,id)?id:keys.at(-1)??"";
  const open=keys.filter(k=>k!==current&&b.w.bolts.has(k));
  const dest=open.includes(slot)?slot:open[0];
  const onMove=(e:PointerEvent,finish=false)=>{
    const m=moving.current;
    if(!m||!ref.current)return;
    const box=ref.current.getBoundingClientRect();
    const x=(e.clientX-box.x)*100/box.width,y=(e.clientY-box.y)*100/box.height;
    m.drag=m.drag||Math.hypot(e.clientX-m.x,e.clientY-m.y)>4;
    if(m.drag){
      const target=e.currentTarget as HTMLElement;
      target.style.left=x+"%";target.style.top=y+"%";
      if(finish)b.placeInTray(m.id,x,y);
    }
    if(finish)moving.current=undefined;
  };
  if(!keys.length)return <div className="fw-empty"><PackageOpen/><b>盘里还没有零件</b></div>;
  return <>
    <div className="fw-tray" ref={ref}>
      {keys.map(k=>{
        const v=b.s.tray[k];
        return <button key={k} aria-label={"盘中"+actual(b,k)?.name} title={actual(b,k)?.name} style={{left:v.x+"%",top:v.y+"%"}} aria-pressed={k===current}
          onClick={()=>choose(k)} onPointerDown={e=>{
            moving.current={id:k,x:e.clientX,y:e.clientY,drag:false};choose(k);
            e.currentTarget.setPointerCapture(e.pointerId);
          }} onPointerMove={e=>onMove(e)} onPointerUp={e=>onMove(e,true)} onPointerCancel={()=>{moving.current=undefined;choose(k)}}>
          <span style={{transform:"rotate("+v.angle+"deg)"}}>{/cog|carrier|cassette/.test(k)?<CircleDashed/>:/Wheel|Rim|Tyre|spacer/.test(k)?<Rotate3D/>:b.w.bolts.has(k)?<Wrench/>:<PackageOpen/>}</span>
          <small>{actual(b,k)?.name}</small>
        </button>;
      })}
    </div>
    <div className="fw-inline"><select aria-label="盘中零件" value={current} onChange={e=>choose(e.target.value)}>
      {keys.map(k=><option key={k} value={k}>{actual(b,k)?.name}</option>)}</select>
      <button aria-label="盘中旋转" onClick={()=>{b.take("hand");b.stroke(current,1);b.layer="tray";b.touch()}}><RotateCw/></button>
      <button aria-label="对比零件" aria-pressed={b.compare===current} onClick={()=>{b.compare=b.compare===current?"":current;b.touch()}}>比较</button></div>
    {Array.from(new Set([current,b.compare])).filter(k=>k&&keys.includes(k)).map(k=>
      <div key={k} className="fw-line"><b>{actual(b,k)?.name}</b><span>{actual(b,k)?.size??"组件"}</span></div>)}
    <div className="fw-inline"><button onClick={()=>b.isolate(current)}><Focus/>单独查看</button>
      <button onClick={()=>b.pickup(current)}><Hand/>拿起</button>
      <button className="fw-primary" onClick={()=>{b.layer=undefined;b.install(current)}}>装回原位</button></div>
    <Exchange b={b} id={current} key={current}/>
    {b.w.bolts.has(current)&&open.length>0&&<div className="fw-inline">
      <select aria-label="替换孔位" value={dest} onChange={e=>target(e.target.value)}>
        {open.map(k=><option key={k} value={k}>{title(b,k)}孔</option>)}
      </select>
      <button onClick={()=>{b.layer=undefined;b.install(current,dest)}}>换孔试装</button>
    </div>}
    <div className="fw-list">{keys.map(k=><button key={k} onClick={()=>b.isolate(k)} aria-label={"查看盘中"+actual(b,k)?.name}>
      <span>{actual(b,k)?.name}</span><small>{actual(b,k)?.size}</small><Focus/></button>)}</div>
  </>;
}
function Cards({b}:Props){
  const [name,edit]=useState("");
  const [erase,ask]=useState(-1);
  return <>
    <div className="fw-inline"><input aria-label="快照名" placeholder="快照名" maxLength={26} value={name} onChange={e=>edit(e.target.value)}/>
      <button className="fw-primary" onClick={()=>{b.snapshot(name);edit("");ask(-1)}}><Save/>保存快照</button></div>
    <div className="by-actions"><button onClick={()=>b.open("shelf")}><FolderOpen/>车辆收藏</button><button onClick={()=>b.open("share")}><Share2/>分享车辆</button></div>
    <div className="fw-line"><small>{b.cards.length} / 10 · 含设计、机械状态与盘中零件</small>
      <button onClick={()=>b.newBuild()}><RotateCcw/>{b.order?"恢复题目":"复原机械"}</button></div>
    {b.cards.map(({name,time,state},i)=><div className="fw-entry" key={time}>
      <button aria-label={"恢复"+name} onClick={()=>b.load(b.cards[i])}><span>{name}</span>
        <small>{new Date(time).toLocaleString("zh-CN")} · 盘中 {Object.keys(state.tray).length} 件</small></button>
      <button aria-label={"移除"+name} onClick={()=>{if(erase===i){b.forget(i);ask(-1)}else ask(i)}}>{erase===i?"确认":<Trash2/>}</button>
    </div>)}
  </>;
}
function Readings({b}:Props){
  const id=b.selected,w=b.w,p=b.context,r=b.result;
  const j=w.bolts.get(id),q=j?thread(w,b.s,id):undefined;
  const cut=b.cut;
  const row=(k:string,v:string)=><div className="fw-line"><span>{k}</span><strong>{v}</strong></div>;
  return <>
    {p&&<h3>{p.name}</h3>}
    {r?.message&&<div className={r.fault?"fw-warning":""}>{r.message}</div>}
    {r?.detail&&<p>{r.detail}</p>}
    {b.s.exchange[id]&&row("现装",actual(b,id)!.name)}
    {actual(b,id)?.size&&row("规格",actual(b,id)!.size!)}
    {j&&q&&<>{row("螺纹",j.hand===1?"右旋":"左旋")}{row("啮合",Math.round(q.engagement*100)+"%")}{row("退出距离",q.clearance.toFixed(2)+" mm")}
      {row("扭矩",q.torque.toFixed(2)+" N·m")}{row("估算预紧力",Math.round(q.load)+" N")}
      <small>预紧是等效刚度模型的计算值，仅用于仿真。</small></>}
    {readings(b.w,b.s,id).map(([k,v])=><div key={k} className="fw-line"><span>{k}</span><strong>{v}</strong></div>)}
    {id.endsWith("Caliper")&&row("最小侧隙",gapAt(b.s,sideOf(id)).toFixed(2)+" mm")}
    {p?.host&&row("连接到",title(b,p.host))}
    {cut&&<button onClick={()=>b.owner.go("inside",cut)}><Microscope/>{b.owner.cutName(cut)}内部</button>}
    {p&&<Reference section={cut??p.zone} fork={/^(shock|rear)/.test(id)?undefined:b.owner.forkType} mechanical={b.w.build.mechanical}/>}
  </>;
}
function Settings({b}:Props){
  return <div className="fw-list">
    {([["显示错误原因",b.text,()=>{b.text=!b.text;b.touch()},true],["零件标记",b.labels,()=>{b.labels=!b.labels;b.touch()},true],
      ["机械声音",b.sound,()=>b.setSound(!b.sound,b.haptic),canSound],["触觉反馈",b.haptic,()=>b.setSound(b.sound,!b.haptic),canVibrate]] as const)
      .map(([name,value,action,available])=><button key={name} aria-label={name} disabled={!available} aria-pressed={value} onClick={action}>
        <span>{name}</span><small>{available?value?"开":"关":"设备不支持"}</small></button>)}
    <small>教学仿真 · 载荷、扭矩和磨损数值不能直接作为实车维修标准。</small>
  </div>;
}
function DrawerBody({b}:Props){
  const name=b.layer!;
  return <aside className="fw-drawer" aria-label={drawerNames[name]}>
    <header><b>{drawerNames[name]}</b><button aria-label="收起抽屉" onClick={()=>b.toggle()}><X/></button></header>
    <div className="fw-scroll" key={name}>
      {name==="shelf"?<Shelf b={b}/>:name==="share"?<Share b={b}/>:name==="import"?<ImportBike b={b}/>:name==="jobs"||name==="assembly"?<Generate b={b}/>:name==="exam"&&b.order?<Exam b={b}/>:name==="care"?<Upkeep b={b}/>:name==="tools"?<Tools b={b}/>:name==="parts"?<Parts b={b}/>:name==="tray"?<Tray b={b}/>:name==="details"?<Readings b={b}/>:
        name==="snapshots"?<Cards b={b}/>:name==="settings"?<Settings b={b}/>:
        b.notices.stop.map(t=><div key={t} className="fw-warning"><TriangleAlert/>{t}</div>)}
    </div>
  </aside>;
}
const neighbours=(b:FreeBench,id:string)=>{
  const side=sideOf(id);
  if(b.w.d.bars==="drop"&&/(Plug|Hood|Grip|Lever|Band)(Bolt)?$/.test(id)){
    const left=/^(left|front)/.test(id),k=left?"left":"right",tag=left?"front":"rear";
    return [k+"Grip",k+"Plug",k+"PlugBolt",tag+"Hood",tag+"LeverBolt",tag+"Lever",tag+"Band",tag+"Hose",left?"fdCable":"shiftCable","bar"];
  }
  if(/(Wheel|Rotor|Rim|Spokes|Tyre|Hub|Valve|Axle|Tube|Nut|Tape)$/.test(id)&&!["airValve","shockValve"].includes(id))
    return ["Wheel","Axle","Nut","Valve","Spokes","Tyre","Tube","Tape","Caliper","Rotor"].map(i=>side+i).concat(side==="rear"?["lockring","cassette","carrier","derailleur"]:[]);
  if(/(Caliper.?|Lever|Pads|Block)$/.test(id))return ["Caliper","Caliper0","Caliper1","Lever","Pads","Wheel","Block"].map(i=>side+i);
  if(/cog|carrier|spacer|cassette|lockring|driver/.test(id))return ["rearWheel","lockring","cassette",...b.w.outer,"driver","rearHub"];
  if(/saddle|post|seatClamp|^jaw|Cradle|^drop|^remoteBolt/.test(id))return ["saddle","saddleBolt","saddleFrontBolt","upperCradle","lowerCradle","jawL","jawR","post","seatClamp","postBolt","dropRemote","dropWire","dropAnchor"];
  if(/fork|lowers|[lL]ink|[rR]ocker|shock|[sS]wing|Valve/.test(id))return ["fork","lowers","airValve","shock","shockValve","rocker","link","leftLink"];
  if(/shifter|barrel|derailleur|cage|Pulley|clamp|^[HLB]$/.test(id))
    return ["derailleur","barrel","B","H","L","clamp","shifter","cage","upperPulley","lowerPulley","lockring"];
  if(/Arm|Pedal|bb|crank|chain|quickLink/.test(id))return ["chain","quickLink","chainring","rightArm","leftArm","crank","bb","derailleur"];
  const host=b.context?.host;
  return [id,...options(b).filter(o=>o.host===id||o.id===host||o.host===host).map(o=>o.id)];
};
const nearby=(b:FreeBench)=>[...new Set([b.selected,...options(b).filter(p=>p.host===b.selected&&
  !/(Spoke|Nipple)\d+/.test(p.id)).map(p=>p.id),b.context?.host??"",...neighbours(b,b.selected)])].filter(k=>b.w.parts.has(k)&&
  (!hostInTray(b.w,b.s,k)||hostInTray(b.w,b.s,k)===b.isolated||k===b.selected)&&(!k.endsWith("Block")||b.s[sideOf(k)].block));
function force(b:FreeBench){
  const id=b.selected;
  if(b.grip.tool==="cutters"||b.grip.tool==="hoseTool")return [isLead(id)&&!b.s.lines[id].fitted?"压入衬芯":"量取","裁切"];
  if(b.grip.tool==="hand"){
    if(parked(b.s,id))return ["向左转动","向右转动"];
    if((id==="quickLink"||id==="chain")&&b.s.open)return ["分开两端","对接两端"];
    if(b.w.d.bars==="drop"&&id.endsWith("Grip"))return ["退绕","缠绕"];
    if(id.endsWith("Hood"))return ["扣回","翻起"];
    if(steeringHand(id))return ["右转","左转"];
    if(id==="forkLock")return ["开启","锁定"];
    if(id==="forkPreload")return ["减小预压","增加预压"];
    if(id.endsWith("Rebound"))return ["回弹加快","回弹减慢"];
    if(id==="frontHose")return ["原位检查",b.w.d.suspension==="rigid"?"测量弯曲":"压缩检查"];
    if(isLead(id))return ["收进","放出"];
    if(id.endsWith("Lever"))return ["松开","捏闸"];
    if(id==="safetyPlate")return ["抬起","扣下"];
    if(id==="fd"||id==="fdGuard"||id==="leftShift")return ["内移","外移"];
    if(id.endsWith("Axle")&&b.w.build.quick)return ["掀起","合拢"];
    if(["fork","lowers","shock","swing","rocker","link","leftLink"].includes(id))return ["轻压","按压"];
    if(id==="dropRemote")return ["按住卸重","按住压座"];
    if(id==="post"||id==="saddle")return ["下压","上提"];
    if(["barrel"].includes(id)||id.endsWith("Nut"))return ["逆时针","顺时针"];
    if(/derailleur|shifter|cage/.test(id))return ["外移","内移"];
    if(id.endsWith("Wheel"))return ["倒转","正转"];
  }
  if(b.grip.tool==="bleed")return id.endsWith("Lever")?["拆油杯","接油杯"]:["回抽","推注"];
  if(b.grip.tool==="block")return ["取下","放入"];
  if(b.grip.tool==="hangerGauge")return ["向外校","向内校"];
  if(b.grip.tool==="pullBolt")return ["反向取出","退出刃口"];
  if(supply(b.grip.tool))return ["收回","使用"];
  const spec=tools[b.grip.tool];
  return spec.shape==="pump"?["放气","打气"]:b.grip.tool==="pliers"?["打开","闭合"]:b.rotatable?["逆时针","顺时针"]:["反向","施力"];
}
function Contact({b}:Props){
  const {selected:id,grip:g}=b;
  const j=b.w.bolts.get(id);
  if(!id&&!tools[g.tool].sizes?.length&&g.tool==="hand"&&!b.s.whip)return null;
  const [negative,positive]=force(b);
  const choices=id?nearby(b):[];
  const route=isLead(id)?budget(b.w.d,id,b.s.lines[id]):undefined;
  const amount=(supply(g.tool)||g.tool==="hangerGauge"?1:j?2.25:g.tool==="driver"||g.tool==="nipple"||id==="barrel"?.5:1)*b.reach;
  const apply=(v:number)=>{if(id.endsWith("Lever")&&g.tool==="hand"&&v<0){b.response({message:"松开",feel:"free"});return}
    if(g.tool==="hand"&&negative==="轻压"&&v<0)v=.4;
    b.stroke(id,g.tool==="hand"&&parked(b.s,id)?v:v*amount,positive==="对接两端"?"shake":undefined)};
  return <div className="fw-pick">
    {b.spare?<><b>手中 · {title(b,b.spare)}</b><button onClick={()=>b.install(b.spare)}>装回原位</button>
      <button onClick={()=>b.resetSelection()}>放回盘中</button></>:<>
      <div className="fw-line">
        {id&&<>
          <select aria-label="接触零件" value={id} onChange={e=>b.select(e.target.value,true)}>
            {choices.map(k=><option key={k} value={k}>{title(b,k)}</option>)}
          </select>
          <button title="放大到安装位" aria-label="放大到安装位" onClick={()=>b.focus(id)}><Focus/></button>
          <button title="接触详情" aria-label="接触详情" onClick={()=>b.toggle("details")}><CircleHelp/></button>
        </>}
        {g.tool==="pliers"&&b.s.open&&(id==="chain"||id==="quickLink")&&
          <button title="补足专用快扣" aria-label="补足备用快扣" onClick={()=>b.refill("clips")}>备用 {b.s.life.clips} 对 ＋</button>}
        {route&&<strong className={route.reserve<0?"fw-taut":""} title="车把至首个夹点的线长和转向余量">外露 {route.length} · 余量 {Math.floor(route.reserve)} mm</strong>}
        {b.s.whip&&<button className="fw-hold" onClick={()=>{const g=b.grip;b.grip={tool:"whip",size:0,limit:0};b.stroke("cassette",1);b.grip=g;b.touch()}}>解除反持</button>}
        {tools[g.tool].sizes?<select aria-label="工具尺寸" value={g.size} onChange={e=>b.size(+e.target.value)}>
          {tools[g.tool].sizes!.map(x=><option key={x} value={x}>{sizeName({...g,size:x})}</option>)}</select>:
          g.tool!=="hand"&&<strong>{tools[g.tool].name}</strong>}
        {supply(g.tool)&&<button className="fw-dose" aria-label="补足当前耗材" title="补足当前耗材" onClick={()=>supply(g.tool)&&b.refill(g.tool)}>
          {Number(b.s.life.stock[g.tool].toFixed(2))} {supplies[g.tool][1]} ＋</button>}
        {g.tool==="torque"&&<label><input aria-label="预置扭矩" type="number" min={1} max={50} value={g.limit}
          onChange={e=>{g.limit=Math.min(50,Math.max(1,+e.target.value));b.touch()}}/> N·m</label>}
        {id&&<button title="取消选取" aria-label="取消选取" onClick={()=>b.resetSelection()}><X/></button>}
      </div>
      {id&&<div className="fw-line">
        {/Spokes|Rim/.test(id)&&<select aria-label="辐条位置" value={b.spoke} onChange={e=>{b.spoke=+e.target.value;b.touch()}}>
          {b.s[sideOf(id)].spokes.map((_,i)=><option key={i} value={i}>#{i+1}</option>)}</select>}
        {g.tool==="hand"&&!parked(b.s,id)&&<button onClick={()=>b.stroke(id,1,"lift")}><ArrowUpFromLine/>取下</button>}
        {parked(b.s,id)&&<button onClick={()=>b.install(id)}>装回</button>}
        {steeringHand(id)&&g.tool==="hand"&&!parked(b.s,id)&&<button aria-label="回正" onClick={()=>b.stroke(id,1,"slide")}>{b.s.steer>0?"左":b.s.steer<0?"右":""}{Math.abs(b.s.steer)}° · 回正</button>}
        {isLead(id)&&id!=="frontHose"&&g.tool==="hand"&&<button onClick={()=>b.stroke(id,1,"slide")}>{b.s.lines[id].cross?"改走同侧":"改走对侧"}</button>}
        {id==="chain"&&g.tool==="hand"&&!parked(b.s,id)&&!b.s.open&&<button onClick={()=>b.stroke(id,1,"slide")}>{b.s.unshipped?"挂链":"移开链条"}</button>}
        {id==="saddle"&&g.tool==="hand"&&!parked(b.s,id)&&<>
          {b.w.build.dropper&&<><button onClick={()=>b.stroke(id,1,"remote")}>联按降座</button><button onClick={()=>b.stroke(id,-1,"remote")}>联按升座</button></>}
          <button onClick={()=>b.stroke(id,-.5,"rail")}>后移座弓</button><button onClick={()=>b.stroke(id,.5,"rail")}>前移座弓</button>
          <button onClick={()=>b.stroke(id,-.2,"slide")}>压低鼻头</button><button onClick={()=>b.stroke(id,.2,"slide")}>抬高鼻头</button></>}
        {g.tool==="hand"&&id.endsWith("Wheel")&&<button onClick={()=>b.stroke(id,1,"shake")}>摇晃</button>}
        {b.rotatable&&<select aria-label="施力幅度" value={b.reach} onChange={e=>{b.reach=+e.target.value;b.touch()}}>
          <option value={.2}>微调</option><option value={1}>常规</option><option value={4}>连续</option>
        </select>}
        {g.tool==="hangerGauge"&&id==="hanger"&&<><button onClick={()=>{b.indicator=(b.indicator+1)%4;b.touch()}}>转 90°</button>
          <button onClick={()=>b.stroke(id,0)}>读差</button></>}
        {(["chainGauge","caliper","thermometer","leakTest","tension","gauge"] as Tool[]).includes(g.tool)?
          <button aria-label="测量" className="fw-primary" onClick={()=>apply(1)}><ScanSearch/>测量</button>:
          <>{g.tool==="block"?<button onClick={()=>apply(1)}>{b.s[sideOf(id)].block?"取出垫块":"放入垫块"}</button>:<>{!supply(g.tool)&&<button aria-label={negative} onClick={()=>apply(-1)}><RotateCcw/>{negative}</button>}
          <button aria-label={positive} className="fw-primary" onClick={()=>apply(1)}><RotateCw/>{positive}</button></>}</>}
      </div>}
    </>}
  </div>;
}
export function Workbench({b}:Props){
  const s=b.owner;
  if(b.exploded)return <AssemblyView a={b.exploded}/>;
  const {selected:id,result:r}=b;
  const count=Object.keys(b.s.tray).length;
  const label=(layer:Drawer)=>()=>b.toggle(layer);
  const links=id&&b.labels&&!b.spare&&!b.layer?[id,...nearby(b).filter(k=>k!==id&&b.w.bolts.has(k)).slice(0,2)]:[];
  const names=favorites.includes(b.grip.tool)?favorites:[...favorites.slice(0,7),b.grip.tool,...favorites.slice(8)];
  return <div className="fw-ui">
    <div className="fw-top">
      <button className={"fw-name"+(b.guest?" by-selected":"")} onClick={label(b.order?"exam":"shelf")} aria-label={b.order?"查看维修工单":"车辆收藏"} title={b.order?"查看维修工单":"车辆收藏与分享"}><b>{b.isolated?title(b,b.isolated):b.guest?.origin.label??s.b.config.plan?.family}</b>
        <small>{b.isolated?"零件盘 · 单独查看":b.order?(b.guest?.complete?"验收通过 · 工单":"检修中 · 查看工单"):b.written?(b.s.life.km>.004?<><span>自由维修 · </span>{b.s.life.km.toFixed(b.s.life.km<100?2:0)} km</>:"自由维修"):"当前操作未保存"}</small></button>
      <div className="fw-row fw-history">
        <button onClick={()=>b.undo()} disabled={!b.history.length} aria-label="撤销操作" title="撤销"><Undo2/></button>
        <button onClick={()=>b.undo(true)} disabled={!b.future.length} aria-label="重做操作" title="重做"><Redo2/></button>
        <button onClick={label("snapshots")} aria-label="整车快照" title="整车快照"><Save/></button>
        <button onClick={label("share")} aria-label="分享车辆" title="分享车辆"><Share2/></button>
        <button onClick={label("settings")} aria-label="反馈设置" title="反馈设置"><Settings2/></button>
      </div>
      <div className="fw-row fw-lens">
        <button aria-label="翻面" title="翻面" onClick={()=>s.camera("reverse")}><Rotate3D/></button>
        <button aria-label="全景复位" title="全景复位" onClick={()=>s.camera("whole")}><Focus/></button>
      </div>
      <button className="fw-primary fw-ride" onClick={()=>s.go("ride")} aria-label="出库试骑"><Play/><span>试骑</span></button>
    </div>
    <nav className="fw-rail">
      <button onClick={label("parts")} aria-label="整车零件" title="整车零件"><ScanSearch/><span>零件</span></button>
      <button onClick={()=>b.explore()} aria-label="多级分解"><Layers/><span>分解</span></button>
      <button onClick={()=>s.go("design")} aria-label="自由设计"><PenTool/><span>设计</span></button>
      <button onClick={()=>s.go("inside",b.cut)} aria-label="零件内部"><Microscope/><span>内部</span></button>
      <button onClick={label("care")} aria-label="养护与翻新"><NotebookTabs/><span>养护</span></button>
      {b.guest?<button onClick={()=>b.open(b.order?"exam":"shelf")} aria-label={b.order?"验收维修":"切换车辆"}><ClipboardList/><span>{b.order?"验收":"收藏"}</span></button>:
        <button onClick={()=>s.close()} aria-label="整车工作台" title="精调、练习与维修记录"><ClipboardList/><span>工位</span></button>}
    </nav>
    <div className="ds-markers fw-marks">{links.map(k=><button key={k} data-joint={k} aria-label={"接触"+title(b,k)}
      aria-pressed={k===id} onClick={()=>b.select(k,true)}>{title(b,k)}</button>)}</div>
    {r?.message&&(!r.fault||b.text)&&<button className={"fw-toast"+(r.fault?" fw-error":"")} role="status" onClick={label("details")}>
        {r.fault?<TriangleAlert/>:<Check/>}<span>{r.message}{r.feel==="press"&&suspensionContact(id)?" "+(b.deflection[suspensionContact(id)!].q*1000).toFixed(1)+" mm":""}</span>{r.detail&&<b>为什么</b>}</button>}
    <div className="fw-bottom">
      {b.isolated&&<button className="fw-return" onClick={()=>b.resetSelection()}><ArrowLeft/>回到整车</button>}
      <Contact b={b}/>
      <div className="fw-play">
        <button aria-label={s.spinning?"停止踩踏":"踩踏"} aria-pressed={s.spinning} onClick={()=>s.toggle()}>{s.spinning?<Pause/>:<Play/>}踩踏</button>
        {Math.abs(b.s.aim-b.s.guide)>.01&&<small className="fw-pending" aria-label="当前齿片">{s.cog} T →</small>}
        <Gears s={s}/>
        <button className="fw-box" onClick={label("tray")} aria-label="零件盘"><PackageOpen/>零件盘 <i>{count}</i></button>
      </div>
      <div className="fw-dock">
        <button className="fw-more" aria-label="工具箱" onClick={label("tools")}><Wrench/><span>工具箱</span></button>
        <div className="fw-belt">{names.map(k=><Tool b={b} key={k} id={k}/>)}</div>
      </div>
    </div>
    {b.layer&&<><button className="fw-scrim" aria-label="关闭浮层" onClick={()=>b.toggle()}/><DrawerBody b={b}/></>}
  </div>;
}
