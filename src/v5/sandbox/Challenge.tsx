import {useMemo,useState} from "react";
import {ArrowRight,Check,CheckCircle2,ChevronRight,ClipboardCheck,Dices,Eye,EyeOff,Flag,FolderOpen,Play,RotateCcw,Share2,Wrench} from "lucide-react";
import {Card,Trouble} from "./Bays";
import {assemblies,problems,randomSet,realise,systems,type Order,type System} from "./missions";
import {inspect,verify} from "./inspection";
import type {FreeBench} from "./bench";
import {pack} from "./portable";
import {addBike,localOnly,markSolved,seed} from "./vault";
type Props={b:FreeBench};
const levels=["全部难度","基础","进阶","复杂"];
export function Generate({b}:Props){
  const assy=b.layer==="assembly",kind=assy?"装车":"故障",plan=b.owner.b.config.plan!;
  const pool=useMemo(()=>assy?assemblies(b.w):problems(b.w),[assy,b.w]);
  const [mode,change]=useState(assy?1:0);
  const [system,filter]=useState<System|"不限">("不限"),[depth,level]=useState(0);
  const [total,count]=useState(1),[picked,choose]=useState<string[]>([]);
  const [title,edit]=useState(""),[brief,set]=useState(""),[msg,warn]=useState("");
  const list=pool.filter(p=>(system==="不限"||p.system===system)&&(depth===0||p.level===depth));
  const trial=mode===2,random=mode===0;
  const existing=useMemo(()=>trial?inspect(b.w,b.s).length:0,[trial,b.w,b.s]);
  const num=random?Math.min(total,list.length):trial?existing:picked.length;
  const visible=systems.filter(t=>pool.some(v=>v.system===t));
  const disabled=!num||trial&&!brief.trim()||!b.owner.review.closed;
  const start=()=>{
    try{
      const number=seed(),id=String(number%10000).padStart(4,"0");
      const ids=random?randomSet(list,num,number):picked;
      const custom:Order={kind:"自拟",ids:[],seed:number,brief:brief.trim()};
      const entry=trial?{state:b.s,order:custom}:realise(b.w,kind,ids,number);
      if(!random&&brief.trim())entry.order.brief=brief.trim();
      const name=(!random&&title.trim())||entry.order.kind+"工单 "+id;
      const file=pack(plan,b.w,entry.state,name,entry.order);
      b.owner.access!.switchBike(addBike(file));
    }catch(e){warn(e instanceof Error?e.message:"无法接车。")}
  };
  return <>
    {b.order&&<button className="by-back" onClick={()=>b.open("exam")}><ClipboardCheck/>当前工单 · {b.guest!.origin.label}</button>}
    <nav className="fw-tabs by-tabs">{["随机来车",assy?"自选总成":"自选故障","用本车出题"].map((t,i)=><button key={t} aria-pressed={mode===i} onClick={()=>{change(i);warn("")}}>{t}</button>)}</nav>
    {random&&<Card name={plan.family} model={assy?"装车挑战":"故障诊断"} design={b.w.d} caption={"可抽取 "+list.length+" 项 · 仅显示接车描述"}/>}
    {!trial&&<>
      <div className="by-actions">
        <select aria-label="挑战系统" value={system} onChange={e=>filter(e.target.value as System)}>
          <option value="不限">全车系统</option>{visible.map(t=><option key={t}>{t}</option>)}
        </select>
        <select aria-label="挑战难度" value={depth} onChange={e=>level(+e.target.value)}>
          {levels.map((t,i)=><option key={i} value={i}>{t}</option>)}
        </select>
      </div>
      {random?<div className="fw-line"><b>组合数量</b><nav className="fw-tabs">
        {[1,2,3,4,5].map(n=><button key={n} disabled={n>list.length} aria-label={"组合"+n+"项"} aria-pressed={n===num} onClick={()=>count(n)}>{n}</button>)}
      </nav></div>:<>
        <div className="fw-line"><b>已选 {num} 项</b><button disabled={!num} onClick={()=>choose([])}>清空</button></div>
        <div className="fw-list by-custom">{list.map(p=><button key={p.id} aria-pressed={picked.includes(p.id)} aria-label={p.name}
          onClick={()=>choose(picked.includes(p.id)?picked.filter(k=>k!==p.id):[...picked,p.id])}>
          <span>{p.name}</span><small>{p.system} · {levels[p.level]}</small>{picked.includes(p.id)?<Check/>:<i/>}
        </button>)}</div>
      </>}
      {!list.length&&<small>当前配置与难度暂无对应项。</small>}
    </>}
    {trial&&<Card name={plan.family} model="当前状态" design={b.w.d} caption={"盘中 "+Object.keys(b.s.tray).length+" 件 · 检出 "+existing+" 项异常"}/>}
    {trial&&!existing&&<small>本车当前没有检出异常。可以在车上自由制造故障，再从这里出题。</small>}
    {!random&&<>
      <input aria-label="工单名称" placeholder="工单名称（选填）" maxLength={32} value={title} onChange={e=>edit(e.target.value)}/>
      <textarea aria-label="车主描述" placeholder={trial?"车主描述，如每踩一圈左脚都有间隙":"车主描述（留空则按题目生成）"} maxLength={520} value={brief} onChange={e=>set(e.target.value)}/>
    </>}
    {!b.owner.review.closed&&<button onClick={()=>b.owner.go("design")}>图纸存在干涉 · 去查看<ArrowRight/></button>}
    <Trouble msg={msg}/>
    <button disabled={disabled} className="fw-primary" onClick={start}>{random?<Dices/>:<Wrench/>}{random?"随机接车":trial?"存为独立挑战":"生成挑战"}</button>
    <small>{trial?"保留当前机械状态，":"沿用当前图纸和配件，在新车上设题，"}原车不变。验收看整车状态和负载试验。</small>
    <div className="by-actions">
      <button onClick={()=>b.open("shelf")}><FolderOpen/>已存车辆</button>
      {!b.guest&&<button onClick={()=>b.owner.access!.classic(assy?"装车":"诊断")}>{assy?"情境装配":"情境诊断"}<ChevronRight/></button>}
    </div>
  </>;
}
const brakes=(v:number|null)=>v===null?"未停住":v.toFixed(2)+" m";
export function Exam({b}:Props){
  const active=b.guest!,original=active.origin,order=original.order!;
  const [reveal,show]=useState(false),[out,result]=useState<ReturnType<typeof verify>>();
  const [restart,again]=useState(false);
  const known=useMemo(()=>order.kind==="装车"?assemblies(b.w):order.kind==="故障"?problems(b.w):[],[order,b.w]);
  const t=out?.test;
  const changed=JSON.stringify({...b.w.d,paint:null})!==JSON.stringify({...original.drawing,paint:null});
  const test=()=>{
    const r=verify(b.w,b.s);
    if(changed){r.passed=false;r.blocked.push("图纸已改变，验收使用原题的尺寸与配置。")}
    result(r);again(false);
    if(r.passed)markSolved(active);
  };
  return <>
    <Card model={original.plan.family} name={original.label} design={b.w.d} caption={order.kind+" · "+(active.complete?"曾通过验收":"待检修")}/>
    {localOnly(active)&&<small className="fw-warning">存储空间不足，仅在本次打开时有效。</small>}
    <p className="by-brief">{order.brief}</p>
    <div className="by-actions">
      <button className={out?"":"fw-primary"} onClick={()=>b.toggle()}><Wrench/>{out?.passed?"回到车上":out?"继续检修":"上手检修"}</button>
      <button onClick={test}><ClipboardCheck/>验收整车</button>
    </div>
    {out&&<section className="by-results" aria-live="polite">
      <b className={out.passed?"by-done":"by-wait"}>{out.passed?<CheckCircle2/>:<Flag/>}
        {out.passed?"验收通过":out.faults.length?"仍有 "+out.faults.length+" 项异常":"未通过负载试验"}</b>
      {!!out.blocked.length&&<small>试验受限 · {out.blocked.join(" · ")}</small>}
      {t&&<>
        <div className="by-kpi">
          <div><small>{t.total>1?"往返挡位":"单速"}</small><b>{t.total>1?t.count+" / "+t.total:t.driving?"传力":"空转"}</b></div>
          <div><small>仅前刹</small><b>{brakes(t.braking[0])}</b></div>
          <div><small>仅后刹</small><b>{brakes(t.braking[1])}</b></div>
        </div>
        <small>{b.w.rings.length>1?(t.front?"双盘换挡正常":"前拨受限")+" · ":""}跳齿帧占比 {(100*t.slips/t.steps).toFixed(1)}%</small>
        <small>独立副本 · 205 W 往返换挡，干燥平路从 20 km/h 分别制动。不计入车辆里程。</small>
      </>}
    </section>}
    <div className="by-actions">
      <button onClick={()=>b.owner.go("ride")}><Play/>试骑验证</button>
      <button aria-pressed={reveal} onClick={()=>show(!reveal)}>{reveal?<EyeOff/>:<Eye/>}{reveal?"收起分析":out?.passed?"维修复盘":"查看原因"}</button>
    </div>
    {reveal&&<>
      <div className="fw-list by-faults">
        {(out?.faults??inspect(b.w,b.s)).map((v,i)=><button key={i} onClick={()=>b.select(v.id,true)}>
          <span><b>{b.w.parts.get(v.id)?.name} · {v.text}</b><small>{v.reason}</small></span><ChevronRight/></button>)}
      </div>
      {known.filter(p=>order.ids.includes(p.id)).map(p=><div className="by-cause" key={p.id}>
        <b>{p.name}</b><p>{p.why}</p>
      </div>)}
      {!known.length&&out?.passed&&<small>自拟工单的检验依据为装配完整性、校准、磨耗及传力状态。</small>}
    </>}
    <div className="by-actions">
      <button onClick={()=>b.open("share")}><Share2/>分享工单</button>
      <button onClick={()=>{if(restart)b.newBuild();else again(true)}}><RotateCcw/>{restart?"确认重来":"重新接车"}</button>
    </div>
    <button onClick={()=>b.open("shelf")}><FolderOpen/>切换车辆</button>
  </>;
}
