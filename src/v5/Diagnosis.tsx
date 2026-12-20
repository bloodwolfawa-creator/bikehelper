import {useState} from "react";
import {ArrowRight,Check,ChevronRight,Dices,FlaskConical,Lightbulb,MapPin,Play,RotateCcw,Wrench,X} from "lucide-react";
import {choiceOrder,destination,inspection,numberOf,type Practice} from "./practice";
import {faults,repairs,type Desk,type Fault} from "./orders";
import {routeFor} from "./garage/dispatch";
import {Range} from "./Controls";
import {routes} from "./physics";
import type {TestBike} from "./runtime";
import "./diagnosis.css";

export type Journey={b:TestBike;p:Practice;move:(t:Desk)=>void;leave:()=>void;hands?:(part?:Fault)=>void};
const stations={low:"调整胎压",high:"调整胎压",frontLock:"检查前叉",frontSlow:"调整前叉回弹",frontAir:"检查前叉气压",
  rearLock:"检查后胆",rearSlow:"调整后胆回弹",rearAir:"检查后胆气压",aero:"改变姿势",wind:"无风对照",side:"无侧风对照",
  height:"检查座高",drops:"改变握姿",mechanic:"检查部件",aerobar:"切换握位",balance:"分配左右驮包",stow:"重新分装工具"};

export function Trail({b,p,move,leave,tab}:Journey&{tab:Desk}){
  const o=p.order;
  return <div className="v5-trail">
    <span>{numberOf(o)} · {o.name}</span>
    {tab!=="诊断"&&<button onClick={()=>move("诊断")}>返回诊断<ChevronRight/></button>}
    <button title="结束练习，恢复原车" aria-label="结束练习，恢复原车" onClick={leave}><X/></button>
  </div>;
}
function Calibrate({b,p,move,hands}:Journey){
  const o=p.order,part=p.picked,r=part&&repairs[part],test=inspection(o,p.edit);
  const open=(k:Fault)=>{
    p.picked=k;b.selectedPart=undefined;b.viewAt(repairs[k].focus);
  };
  const available=faults.filter(k=>!(p.single&&k==="trim")&&!(p.mechanical&&k==="circuit"));
  return <div className="v5-calibrate">
    {hands&&test.bad.length>0&&<button className="v5-cta v5-handson"
      onClick={()=>hands(part&&test.bad.includes(part)?part:test.bad[0])}><Wrench/>拿工具进车库</button>}
    <div className="v5-faults">{available.map(k=><button key={k}
      aria-pressed={part===k} onClick={()=>open(k)}>{repairs[k].label}
      {!!p.edit[k]&&<Check/>}</button>)}</div>
    {r&&part&&<>
      <div className="v5-residual"><span>{r.gauge}</span>
        <b>{test.residual(part).toFixed(r.step<1?2:0)} {r.unit}</b>
        <button onClick={()=>{if(part!==p.linked)p.draft={};p.linked=part;move("装车")}}><Wrench/>进工坊拆检</button>
      </div>
      {part==="circuit"?<button className="v5-cta" onClick={()=>p.change(part,p.edit[part]?0:100)}>{p.edit[part]?"撤回密封模拟":"恢复密封模拟"}</button>:
      <Range label="补偿量" min={r.min} max={r.max} step={r.step} value={p.edit[part]??0} set={v=>p.change(part,v)} unit={r.unit}/>}
      <small>残余偏差以零为基准。补偿仅作用于练习车。</small>
    </>}
  </div>;
}
export function Diagnosis(props:Journey){
  const {p,b,move}=props,o=p.order;
  const [category,filter]=useState("全部");
  const list=category==="全部"?p.list:p.list.filter(t=>t.category===category);
  const [more,expand]=useState(false);
  const choose=(n:number)=>{p.load(p.list.find(v=>v.id===n)!);expand(false)};
  const random=()=>{
    const rest=list.filter(t=>t!==o&&!p.passed.has(t.id));
    const options=rest.length?rest:list.filter(t=>t!==o);
    if(options.length)choose(options[Math.floor(Math.random()*options.length)].id);
  };
  const desk=destination(o);
  const test=(power:number)=>{
    b.takeControl();b.s.power=power;b.refresh();if(!b.running)b.toggle();
  };
  const evidence=!!p.before,reason=p.answer===0;
  const status=p.run==="sample"?"正在复现":p.run==="verify"?"正在验收":"";
  return <>
    <div className="v5-title">报修单 <small>{p.passed.size} / {p.list.length} 已完成{p.saved?"":" · 仅本次"}</small></div>
    <div className="v5-choose">
      <select aria-label="情境分类" value={category} disabled={!!p.run} onChange={e=>{
        const k=e.target.value;
        filter(k);
        if(k!=="全部"&&k!==o.category)choose(p.list.find(v=>v.category===k)!.id);
      }}>{["全部",...new Set(p.list.map(t=>t.category))].map(k=><option key={k}>{k}</option>)}</select>
      <select aria-label="选择报修单" value={o.id} disabled={!!p.run} onChange={e=>choose(+e.target.value)}>
        {list.map(t=><option key={t.id} value={t.id}>{numberOf(t)}　{t.name}{p.passed.has(t.id)?" ✓":""}</option>)}
      </select>
      <button aria-label="随机未完成报修单" title="随机未完成报修单" onClick={random} disabled={!!p.run||list.length<2}><Dices/></button>
    </div>
    <div className="v5-complaint">
      <small><MapPin/>{routes[o.route]} · {p.initial.s.wet?"湿路":"干路"} · {p.initial.s.start} km/h</small>
      <p>{o.text}</p>
      <div className="v5-row">
        <button aria-pressed={p.hint} onClick={()=>{p.hint=!p.hint;b.publish()}}><Lightbulb/>线索</button>
        <button disabled={!!p.run} onClick={()=>choose(o.id)}><RotateCcw/>重置本单</button>
      </div>
      {p.hint&&<p>{o.hint}</p>}
    </div>
    <div className="v5-proof" aria-label="诊断进度">
      {["复现","判断","处理","复跑"].map((v,i)=><span key={v} className={i<(p.done?4:reason?2:evidence?1:0)?"ok":""}>{i+1} {v}</span>)}
    </div>
    {p.run?<div className="v5-row v5-running">
      <b>{status} · {b.f.t.toFixed(1)} s</b>
      {!b.running&&<button onClick={()=>b.toggle()}>继续测量</button>}
      <button onClick={()=>p.cancel()}>停止测量</button>
    </div>:!evidence?<div className="v5-row">
      <button className="v5-cta" onClick={()=>p.start("sample")}><Play/>复现并采样</button>
      {o.route!=="stop"&&<button onClick={()=>expand(!more)} aria-pressed={more}>自由试车</button>}
    </div>:null}
    {more&&!p.run&&o.route!=="stop"&&<div className="v5-row"><button onClick={()=>test(250)}>发力踩踏</button><button onClick={()=>test(0)}>停踩滑行</button></div>}
    {evidence&&<div className="v5-evidence">
      <span>修前</span><b>{p.before}</b>{p.after&&<><span>复跑</span><b>{p.after}</b></>}
    </div>}
    {p.note&&<p role="status" className="v5-retry">{p.note}</p>}
    {p.done?<div className="v5-passed">
      <strong role="status"><Check/>验收通过</strong>
      <p>{o.why}</p>
      <div className="v5-row"><button onClick={()=>move("对比")}>对照修前</button>
        <button className="v5-cta" onClick={()=>{
          const rest=p.list.find(t=>!p.passed.has(t.id))??p.list[(p.list.indexOf(o)+1)%p.list.length];
          filter("全部");choose(rest.id);
        }}>下一单<ArrowRight/></button></div>
    </div>:evidence&&!reason?<div className="v5-why">
      <strong>{o.ask}</strong>
      {choiceOrder(o).map(n=><button key={n} onClick={()=>p.choose(n)} aria-pressed={p.answer===n}>{o.choices[n]}</button>)}
      {p.answer!==undefined&&<p role="status" className="v5-retry">这个推断解释不了全部现象。{o.hint}</p>}
    </div>:reason&&!p.run?<div>
      <details className="v5-deduction"><summary>判断正确 · 查看原理</summary>{o.why}</details>
      {props.hands&&routeFor[o.goal]&&<button className="v5-cta v5-handson" onClick={()=>props.hands?.()}><Wrench/>拿工具进车库</button>}
      {desk!=="诊断"&&<button className="v5-jump" onClick={()=>move(desk)}>{desk} · {stations[o.goal]}<ArrowRight/></button>}
      {o.keys.length>0&&<Calibrate {...props}/>}
      <div className="v5-row">
        <button className="v5-cta" disabled={!!p.linked} onClick={()=>p.start("verify")}><FlaskConical/>复跑验收</button>
        <button onClick={()=>move("对比")}>修前对照</button>
      </div>
      {p.linked&&<div className="v5-row">
        <button onClick={()=>move("装车")}>继续拆检</button>
        <button onClick={()=>{p.linked=undefined;p.draft={};b.publish()}}>放弃此次拆检</button>
      </div>}
    </div>:null}
    {!evidence&&!p.run&&<small className="v5-footnote">按报修条件自动试骑，记录{p.initial.s.route==="stop"?"完整停车过程":" 3 秒"}。切换报修单可换情境，进度按车型保存。</small>}
  </>;
}
