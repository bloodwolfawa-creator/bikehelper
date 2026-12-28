import {Calendar} from "./Calendar";
import {useState} from "react";
import {Bike,ChevronRight,Clock3,History,PackagePlus,Recycle} from "lucide-react";
import {ServiceSources} from "../design/Reference";
import type {FreeBench} from "./bench";
import {compatible,describe,inspectSpare} from "./stock";
import {readings} from "./care";
import {examples} from "./secondhand";
import {fluids,supplies,type Spare} from "./life";
import {ToolIcon} from "./Glyph";

type Props={b:FreeBench};
const format=(x:number)=>x.toFixed(2).replace(/\.?0+$/,"");
const km=(n:number)=>n.toLocaleString("zh-CN",{minimumFractionDigits:1,maximumFractionDigits:2});
function spareLabel(b:FreeBench,part:Spare){
  const state=inspectSpare(b.w,part);
  if(!state)return "与当前设计不兼容";
  if(part.id==="chain"&&state.cut)return "开裂的链节";
  if(part.id.endsWith("Tube")&&state[part.id.startsWith("front")?"front":"rear"].leak)return "漏气";
  const rows=readings(b.w,state,part.id);
  if(part.id==="cassette"||part.id==="carrier")return "最大齿面磨耗 "+Math.round(Math.max(...part.values)*100)+"%";
  return rows.filter(([k])=>k!=="安装孔").slice(0,3).map(v=>v.join(" ")).join(" · ");
}
export function Exchange({b,id}:Props&{id:string}){
  const [pick,set]=useState(-1);
  const item=describe(b.w,b.s,id);
  if(!item)return null;
  const bin=b.s.life.bin;
  const matches=bin.map((p,i)=>({p,i})).filter(({p})=>compatible(item,p));
  const current=matches.some(({i})=>i===pick)?pick:-1;
  const result=b.result;
  return <div className="fw-swap">
    <small>{spareLabel(b,item)}</small>
    <div className="fw-inline">
      <select aria-label="备件来源" value={current} onChange={e=>set(+e.target.value)}>
        <option value="-1">同规格新件</option>
        {matches.map(({p,i})=><option value={i} key={i}>旧件 #{i+1} · {b.w.parts.get(p.id)?.name}</option>)}
      </select>
      <button onClick={()=>{b.renew(id,current);set(-1)}} aria-label="交换备件"><PackagePlus/>交换</button>
    </div>
    {current>=0&&<small>将取出 · {spareLabel(b,bin[current])}</small>}
    {result?.message&&result.fault&&b.text&&<small className="fw-warning">{result.message}</small>}
  </div>;
}
function Log({b}:Props){
  const l=b.s.life;
  return <>
    <div className="fw-line"><b>作业记录</b><button onClick={()=>b.rest(10)}><Clock3/>静置 10 分钟</button></div>
    {l.log.length?<div className="life-log">{l.log.map((e,i)=><div className="life-entry" key={i}>
      <small>{km(e.km)} km</small><div><strong>{e.item}</strong><small>{e.action}</small></div>
    </div>)}</div>:<small>暂无作业记录</small>}
    <ServiceSources/>
  </>;
}
export function Pantry({b}:Props){
  return <>
    <div className="fw-line"><b>车库库存</b><button onClick={()=>b.refill()}><PackagePlus/>全部补足</button></div>
    <div className="fw-list">
      <button onClick={()=>b.take("pliers")} aria-label="取用备用快扣"><ToolIcon id="pliers"/><span>备用快扣</span><small>{b.s.life.clips} / 5 对</small><ChevronRight/></button>
      {fluids.map(k=><button key={k} onClick={()=>b.take(k)} aria-label={"取用"+supplies[k][0]}>
      <ToolIcon id={k}/><span>{supplies[k][0]}</span>
      <small>{format(b.s.life.stock[k])} / {supplies[k][2]} {supplies[k][1]}</small><ChevronRight/>
    </button>)}</div>
  </>;
}
function Bin({b}:Props){
  const [sure,ask]=useState(-1);
  const bin=b.s.life.bin;
  return <>
    <div className="fw-line"><b>旧件盒</b><small>{bin.length} / 32</small></div>
    {!bin.length&&<small>交换下来的零件会保留原来的磨损与损伤。</small>}
    {bin.map((part,i)=><div className="fw-entry" key={i}>
      <button onClick={()=>b.select(part.id,true)}><span>#{i+1} · {b.w.parts.get(part.id)?.name}</span>
        <small>{part.spec}</small><small>{spareLabel(b,part)}</small></button>
      <button onClick={()=>{if(sure===i){b.discard(i);ask(-1)}else ask(i)}} aria-label={"回收旧件"+(i+1)}>{sure===i?"确认":<Recycle/>}</button>
    </div>)}
  </>;
}
function Used({b}:Props){
  const [sure,ask]=useState(-1);
  return <>
    <small>沿用当前车型与设计。二手车经历为模拟情境。</small>
    {examples.map(([title,note,n],i)=><div className="life-used" key={i}>
      <div className="fw-line"><b><Bike/>{title}</b><small>{km(n)} km</small></div>
      <p>{note}</p>
      <button className={sure===i?"fw-primary":""} onClick={()=>sure===i?b.bringIn(i):ask(i)}>
        {sure===i?b.cards.length<10?"存快照并接车":"快照已满 · 接车可撤销":"接收这辆车"}
      </button>
    </div>)}
  </>;
}
export function Upkeep({b}:Props){
  const [section,open]=useState(0);
  const l=b.s.life;
  return <>
    <div className="life-odo"><div className="fw-line"><span><History/>累计里程</span><span>{l.days?"累计 "+l.days+" 个行程日":(l.seconds/3600).toFixed(1)+" h"}</span></div>
      <strong>{km(l.km)}</strong> km
      <div className="fw-line"><span>湿路 {km(l.wetKm)} km</span><span>颠簸路 {km(l.gritKm)} km</span></div>
    </div>
    <nav className="fw-tabs">{["记录","耗材","旧件","二手车","长期"].map((t,i)=>!(b.order&&i===3)&&<button key={t} aria-pressed={i===section} onClick={()=>open(i)}>{t}</button>)}</nav>
    {section===0?<Log b={b}/>:section===1?<Pantry b={b}/>:section===2?<Bin b={b}/>:section===3?<Used b={b}/>:<Calendar b={b}/>}
  </>;
}
