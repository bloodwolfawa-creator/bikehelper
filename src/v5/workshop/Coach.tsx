import {Check,ChevronRight,ClipboardCheck,Target} from "lucide-react";
import {inspection} from "../practice";
import {repairs,type Fault,type Order} from "../orders";
import {bandFor,inBand,type reasonFor} from "./reason";
import type {Build} from "./assembly";
import "./coach.css";

export type Repair={fault:Fault;order:Order;adjust:number;draft:{build?:Build;value?:number};accept:(v:number)=>void};
export function Decision({card,answer,select}:{card:ReturnType<typeof reasonFor>;answer?:number;select:(i:number)=>void}){
  const choice=answer===undefined?null:card.choices[answer];
  return choice?.correct?<details className="ws-learned">
    <summary><Check/> 判断正确 · 查看原理</summary>{card.why}
  </details>:<div className="ws-reason">
    <strong>{card.question}</strong>
    {card.choices.map((item,i)=><button type="button" key={i} aria-pressed={i===answer}
      onClick={()=>select(i)}><span>{"ABC"[i]}</span>{item.label}</button>)}
    {choice&&<p role="status">{card.why} 再判断一次。</p>}
  </div>;
}

export function quickPhase(value:number,removing:boolean){
  const stops=removing?[24,42,65,100]:[35,58,76,100];
  const steps=removing?["打开手柄","退出螺母","抽出快拆杆","下移轮组"]:["对正轮组","穿入快拆杆","旋上调节螺母","合上手柄"];
  const n=stops.findIndex(v=>v>value);
  return {next:stops[n],label:n<0?removing?"已释放":"已合上":steps[n],number:n<0?4:n+1};
}
export function Effort({id,value,seat,quick,removing,change}:{id:string;value:number;seat:boolean;quick:boolean;removing:boolean;change:(value:number)=>void}){
  const [lo,hi]=quick?[97,100]:seat?[82,100]:bandFor(id);
  const label=quick?"快拆行程":seat?"推入位置":id==="preload"?"预紧程度":"扳手行程";
  const phase=quickPhase(value,removing);
  const state=quick?phase.number+" / 4 · "+phase.label:seat?value>=lo?"已对位":"继续推入":inBand(id,value)?id==="preload"?"无间隙 · 转向顺滑":"进入目标区":
    value<lo?id==="preload"?"仍有旷量":"夹持不足":id==="preload"?"转向发涩":"超过目标区";
  return <div className="ws-effort">
    <div><b><Target/>{label}</b><span>{state}</span></div>
    <label>
      <i style={{left:lo+"%",width:hi-lo+"%"}}/>
      <input type="range" min={0} max={100} step={1} value={value} onChange={e=>change(+e.target.value)} aria-label={label}/>
    </label>
    <small>{quick?"拖动滑杆观察两侧配合，或按下方按钮逐步操作。":seat?"沿箭头拖动零件标记，或推滑杆到绿色区域。":"拖动画面标记或滑杆，在绿色区域停止。模拟量不代表实车扭矩。"}</small>
  </div>;
}

export function Calibration({link,value,change}:{link:Repair;value:number;change:(v:number)=>void}){
  const k=link.fault,r=repairs[k];
  const residual=inspection(link.order,{[k]:value}).residual(k);
  return <div className="ws-service">
    <strong><ClipboardCheck/>拆检完成 · {r.label}</strong>
    <label className="ws-cal"><span>补偿</span>
      <input type="range" aria-label="拆检补偿" min={r.min} max={r.max} step={r.step} value={value}
        onChange={e=>change(+e.target.value)}/>
      <b>{value} {r.unit}</b>
    </label>
    <span>剩余偏差 {residual.toFixed(r.step<1?2:0)} {r.unit} · 目标 0</span>
    <button className="ws-ride" onClick={()=>link.accept(value)}>带回并复跑<ChevronRight/></button>
  </div>;
}
