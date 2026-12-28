import {ArrowLeft,Box,ChevronLeft,ChevronRight,Focus,Grid3X3,Layers,Link2,MousePointer2,Pause,Play,Rotate3D,Tags,X} from "lucide-react";
import {Reference} from "../design/Reference";
import {names,plates,type Blueprint,type Depth,type Plate} from "./breakdown";
import {thread} from "./state";
import "./assembly.css";

const symbols=[Layers,Box,Grid3X3,Focus];
const levels=["整车","总成","逐件","单件"];
export function AssemblyView({a}:{a:Blueprint}){
  const {b,level,piece,group,items,sections,grid}=a;
  const plate=level===3,solo=level===4,whole=level===1;
  const link=piece.id,style={left:grid.pad,right:grid.pad,top:grid.top,bottom:grid.bottom,
    gridTemplateColumns:"repeat("+grid.columns+",1fr)",gridTemplateRows:"repeat("+grid.rows+",1fr)"};
  const details=solo?a.details.get(link):undefined;
  const primary=whole?names(group):piece.name;
  const markers=whole?sections.map(key=>a.list.find(x=>x.plate===key)!):items.filter((p,i)=>{
    if(/(Spoke|Nipple|DiscBolt|faceBolt|ringBolt|armPinch)\d+$/.test(p.id))return !/\d0$/.test(p.id)&&p.id.endsWith("0");
    return true;
  }).slice(0,15);
  const joint=b.w.bolts.get(link),part=b.w.parts.get(link);
  const go=(depth:Depth)=>a.focus(link,depth);
  const title=whole?"整车 · "+a.list.length+" 件":names(group)+" · "+items.length+" 件";
  const label=plate?(a.page+1)+" / "+a.count:whole?(sections.indexOf(group)+1)+" / "+sections.length:(a.index+1)+" / "+items.length;
  return <div className={"fw-ui ex-ui ex-"+level}>
    <div className="ex-toolbar">
      <div className="fw-row ex-nav">
        <button aria-label="退出多级分解" title="返回维修" onClick={()=>b.collapse()}><ArrowLeft/><span>维修</span></button>
        <select aria-label="分解总成" value={group} onChange={e=>a.choose(e.target.value as Plate)}>
          {sections.map(k=><option value={k} key={k}>{names(k)}</option>)}
        </select>
      </div>
      <nav className="fw-row ex-depth" aria-label="分解层级">{symbols.map((Icon,i)=>
        <button key={i} aria-pressed={level===i+1} aria-label={levels[i]+"视图"} onClick={()=>go((i+1) as Depth)}>
          <Icon/>{levels[i]}</button>)}</nav>
      <div className="fw-row ex-actions">
        {level<3&&<button aria-label="分解标注" title="标注" aria-pressed={a.labels} onClick={()=>{a.labels=!a.labels;a.refresh()}}><Tags/></button>}
        <button title="翻面" aria-label="分解翻面" onClick={()=>b.owner.camera("reverse")}><Rotate3D/></button>
        <button title="复位" aria-label="分解复位" onClick={()=>b.owner.camera("whole")}><Focus/></button>
        <button aria-label="查看结构来源" aria-pressed={a.source} title="查看原厂图" onClick={()=>{a.source=!a.source;a.refresh()}}><Link2/></button>
      </div>
    </div>
    {level<3&&<div className="ds-markers fw-marks" hidden={!a.labels}>
      {[piece,...markers.filter(x=>x.id!==piece.id&&(!whole||x.plate!==group))].map(x=>{
        const text=whole?names(x.plate):x.name;
        return <button data-piece={x.id} key={x.id} aria-pressed={link===x.id} aria-label={"观察"+text}
          onClick={()=>a.focus(x.id,whole?2:x.id===link?4:2)}>{text}</button>
      })}
    </div>}
    {plate&&<div className="ex-grid" style={style}>
      {a.cells.map((x,i)=><div key={x.id} className={"ex-cell"+(x.id===link?" active":"")}>
        <i>{String(a.page*a.capacity+i+1).padStart(2,"0")}</i>
        {x.onTray&&<em>盘中</em>}
        <button aria-label={"放大"+x.name} onClick={()=>a.focus(x.id,4)} title={x.name}><span>{x.name}</span></button>
      </div>)}
    </div>}
    {!!details?.length&&<div className="ex-lens fw-row" role="group" aria-label="零件特写">
      {["",...details].map(key=><button key={key} aria-pressed={key===a.detail}
        onClick={()=>a.inspect(key)}>{key||"全貌"}</button>)}
    </div>}
    <div className="ex-info">
      <strong>{solo?piece.name:title}</strong>
      <small>{plate?"逐件等框 · 独立放大":solo?piece.size??"原位外形":"参考装配 · 示意间距"}</small>
    </div>
    <div className="ex-lower">
      <div className="fw-row ex-strip">
        {level<3&&<div className="fw-inline ex-range">
          <button aria-label={a.auto?"暂停展开":"播放展开"} onClick={()=>b.owner.toggle()}>{a.auto?<Pause/>:<Play/>}</button>
          <input type="range" min="0" max="100" value={Math.round(a.spread*100)} aria-label="分解距离"
            onChange={e=>{a.auto=false;a.spread=e.target.valueAsNumber*.01;a.refresh()}}/>
          <small>{Math.round(a.spread*100)}%</small>
          <button aria-label="分解轴线" aria-pressed={a.guides} title="轴线" onClick={()=>{a.guides=!a.guides;a.refresh()}}><MousePointer2/></button>
        </div>}
        <div className="fw-inline ex-choose">
          <button aria-label="上一项" onClick={()=>a.more(-1)} disabled={plate&&a.count===1}><ChevronLeft/></button>
          {whole?<button aria-label="查看所选总成" onClick={()=>go(2)}>{primary}</button>:
            !plate?<select aria-label="分解零件" value={link} onChange={e=>a.focus(e.target.value)}>
            {items.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>:<b>{names(group)} · {items.length} 件</b>}
          <small>{label}</small>
          <button aria-label="下一项" onClick={()=>a.more(1)} disabled={plate&&a.count===1}><ChevronRight/></button>
        </div>
        {solo&&<span className="ex-measure">{piece.onTray?"盘中":joint?thread(b.w,b.s,link).torque.toFixed(2)+" N·m":part?.size}</span>}
        {plate&&<small className="ex-scale">各件独立缩放</small>}
        <div className="fw-inline ex-use">
          {solo&&<button onClick={()=>a.back()}>上一级</button>}
          {!solo&&<button className="fw-primary" onClick={()=>go(whole?2:4)}>{whole?"展开总成":plate?"放大所选":"放大单件"}</button>}
          {!plate&&!whole&&<button className={solo?"fw-primary":""} onClick={()=>b.collapse(link)}>回车操作</button>}
        </div>
      </div>
    </div>
    {a.source&&<aside className="ex-source" aria-label="参考结构">
      <header><strong>{primary}</strong><button aria-label="关闭结构来源" onClick={()=>a.back()}><X/></button></header>
      {piece.size&&<p>{piece.size}</p>}
      {joint&&<p>{joint.hand===-1?"左旋":"右旋"} · 螺距 {+joint.pitch.toFixed(3)} mm</p>}
      <Reference section={plates[group][1]} assembly={group} fork={b.owner.forkType} mechanical={b.w.build.mechanical}/>
    </aside>}
  </div>
}
