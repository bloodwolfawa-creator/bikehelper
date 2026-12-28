import {useEffect,useMemo,useRef,useState} from "react";
import {AlertTriangle,ArrowLeft,Bike,Check,ChevronRight,ClipboardCheck,Copy,Download,FileUp,FolderOpen,Link,Save,Share2,Trash2,Warehouse} from "lucide-react";
import {datums,type Design} from "../design/geometry";
import type {FreeBench} from "./bench";
import {bikeCode,bikeUrl,limit,pack,unpack,type BikeFile} from "./portable";
import {addBike,forgetBike,listBikes,localOnly} from "./vault";
type Props={b:FreeBench};
export function Mini({d}:{d:Design}){
  const g=datums(d);
  const {r,rear,front,bb,saddle,stem,top,tube,crown,bar,deck}=g;
  const height=Math.max(2*r,saddle[1],bar[1],d.rack!=="none"?deck[1]:0)+74;
  const color=d.paint==="#daebe9"?"#78a7a3":d.paint;
  return <svg className="by-mini" viewBox={[-r-35,0,d.wheelbase+r*2+70,height+30].join(" ")} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={"translate(0 "+height+") scale(1 -1)"} stroke="#203e47" strokeWidth="31">
      {[rear,front].map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={r} strokeWidth={Math.max(d.width,36)}/>
        {Array.from({length:6},(_,k)=><path key={k} stroke="#abc7c9" strokeWidth="8" d={"M"+x+" "+(y-r+20)+"v"+(2*r-40)} transform={"rotate("+k*30+" "+x+" "+y+")"}/>)}</g>)}
      <path d={"M"+top+"L"+stem+" "+bar+"M"+tube+"L"+saddle+"m-92 10h185"}/>
      <path d={"M"+rear+"L"+tube+" "+top+" "+crown+" "+bb+" "+rear+"M"+tube+"L"+bb+"M"+crown+"L"+front} stroke={color} strokeWidth="42"/>
      {d.suspension==="full"&&<path d={"M"+rear+"L"+g.pivot+"M"+g.axis+"L"+g.foot} strokeWidth="37"/>}
      {d.rack!=="none"&&<path d={"M"+rear+"L"+deck+"m"+(-d.rackLength/2)+" 0h"+d.rackLength} strokeWidth="27"/>}
      <circle cx={bb[0]} cy={bb[1]} r={d.ring*2.02}/>
      <path d={"M"+bb+"l60 -145h70M"+bar+(d.bars==="drop"?"c140 0 110 -132 28 -133":"l4 -20")} strokeWidth="39"/>
    </g>
  </svg>;
}
export function Card({name,model,design,caption}:{name:string;model:string;design:Design;caption:string}){
  return <div className="by-bike"><Mini d={design}/><div><small>{model} · {design.cogs.length} 速</small><b>{name}</b><small>{caption}</small></div></div>;
}
export function Trouble({msg}:{msg:string}){
  return msg?<div role="alert" className="fw-warning"><AlertTriangle/>{msg}</div>:null;
}
const errorOf=(e:unknown)=>e instanceof Error?e.message:"无法读取车辆。";
export function Shelf({b}:Props){
  const [bikes,update]=useState(listBikes),[sure,ask]=useState("");
  const current=b.guest,owner=b.owner.access!;
  const park=(file:BikeFile)=>{b.save();owner.switchBike(addBike(file))};
  const [msg,warn]=useState("");
  const [name,edit]=useState("");
  return <>
    <Card name={current?.origin.label??"我的车"} model={b.owner.b.config.plan!.family} design={b.w.d}
      caption={b.s.life.km.toFixed(1)+" km · 盘中 "+Object.keys(b.s.tray).length+" 件"}/>
    {current&&<div className="by-actions">
      <button onClick={()=>owner.switchBike()}><Warehouse/>回到我的车</button>
      {b.order&&<button className="fw-primary" onClick={()=>b.open("exam")}><ClipboardCheck/>查看工单</button>}
    </div>}
    <div className="by-actions"><button onClick={()=>b.open("share")}><Share2/>分享车辆</button><button onClick={()=>{b.incoming="";b.open("import")}}><FileUp/>导入车辆</button></div>
    <div className="fw-inline"><input aria-label="另存车名" placeholder="另存为独立车辆" maxLength={36} value={name} onChange={e=>edit(e.target.value)}/>
      <button onClick={()=>{
        try{park(pack(b.owner.b.config.plan!,b.w,b.s,name.trim()||"副本 · "+(current?.origin.label??b.owner.b.config.plan!.family)))}catch(e){warn(errorOf(e))}
      }}><Save/>另存并打开</button></div>
    <Trouble msg={msg}/>
    <div className="fw-line"><b>本机车辆与挑战</b><small>{bikes.length} 辆</small></div>
    {!bikes.length&&<div className="fw-empty"><FolderOpen/>导入和另存的车、进行中的工单都会留在这里</div>}
    {bikes.map(bay=>{
      const selected=bay.id===current?.id,o=bay.origin;
      return <div className="fw-entry by-item" key={bay.id}>
        <button onClick={()=>selected?b.toggle():owner.switchBike(bay)} aria-pressed={selected} aria-label={"打开"+o.label}>
          <div><Mini d={o.drawing}/><div><span>{o.label}</span><small>{selected?"当前 · ":""}{bay.complete?"已通过":o.order?.kind??o.plan.family} · {new Date(bay.time).toLocaleDateString("zh-CN")}{localOnly(bay)?" · 临时":""}</small></div><ChevronRight/></div>
        </button>
        {!selected&&<button aria-label={"移除"+o.label} onClick={()=>{
          if(sure===bay.id){forgetBike(bay);update(listBikes());ask("")}else ask(bay.id);
        }}>{sure===bay.id?"确认删除":<Trash2/>}</button>}
      </div>;
    })}
    <small>进度保存在当前浏览器。清理站点数据前可下载车辆文件。</small>
  </>;
}
function saveFile(f:BikeFile){
  const a=document.createElement("a");
  const url=URL.createObjectURL(new Blob([JSON.stringify(f)],{type:"application/json"}));
  a.href=url;a.download="BikeHelper-"+f.label.replace(/[^a-zA-Z0-9\u3400-\u9fff_-]+/g,"_")+".bikehelper.json";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function Share({b}:Props){
  const original=b.guest?.origin;
  const [start,which]=useState(!!original?.order),[name,edit]=useState(original?.label??b.owner.b.config.plan!.family as string);
  const [code,write]=useState(""),[msg,warn]=useState(""),[result,show]=useState(""),[manual,select]=useState("");
  const value=useMemo(()=>{
    try{
      return {bike:start&&original?{...original,label:name.trim()||original.label}:pack(b.owner.b.config.plan!,b.w,b.s,name)};
    }catch(e){return {error:errorOf(e)}}
  },[b,start,original,name]);
  useEffect(()=>{
    let live=true;
    write("");show("");warn("");select("");
    if(value.bike)bikeCode(value.bike).then(c=>{if(live)write(c)}).catch(e=>{if(live)warn(errorOf(e))});
    return ()=>{live=false};
  },[value]);
  const copy=async(link:boolean)=>{
    const text=link?bikeUrl(code):code;
    try{await navigator.clipboard.writeText(text);select("");show(link?"已复制车辆链接":"已复制分享码")}
    catch{select(text);show("已选中，长按或按 Ctrl+C 复制")}
  };
  return <>
    <button className="by-back" onClick={()=>b.open("shelf")}><ArrowLeft/>车辆收藏</button>
    {original?.order&&<nav className="fw-tabs">{["原始挑战","当前车辆"].map((t,i)=><button key={t} aria-pressed={start===!i} onClick={()=>which(!i)}>{t}</button>)}</nav>}
    <input aria-label="分享名称" value={name} placeholder="车名" maxLength={40} onChange={e=>edit(e.target.value)}/>
    {value.bike&&<>
      <Card name={value.bike.label} model={value.bike.plan.family} design={value.bike.drawing}
        caption={value.bike.order?"原始工单 · 练习进度不随车":"机械状态 · 盘中 "+Object.keys(value.bike.state.tray).length+" 件"}/>
      <button className="fw-primary" onClick={()=>saveFile(value.bike!)}><Download/>下载车辆文件</button>
      <div className="by-actions">
        <button disabled={!code} onClick={()=>void copy(true)}><Link/>复制车辆链接</button>
        <button disabled={!code} onClick={()=>void copy(false)}><Copy/>复制分享码</button>
      </div>
      {manual&&<textarea readOnly aria-label="手动复制" ref={t=>{if(t){t.focus();t.select()}}} value={manual}/>}
      {result&&<div className="by-done" role="status"><Check/>{result}</div>}
      {code.length>1900&&<small>长链接在聊天应用中可能被截断，建议用文件。</small>}
    </>}
    <Trouble msg={value.error??msg}/>
    <small>本机生成。包含设计、配件、损伤、里程、备件和耗材。骑手资料、其他存档和历史记录不随车。</small>
  </>;
}
export function ImportBike({b}:Props){
  const [code,edit]=useState(b.incoming),[msg,warn]=useState(""),[incoming,accept]=useState<BikeFile>();
  const count=useRef(0),pick=useRef<HTMLInputElement>(null);
  const load=async(value:string|File)=>{
    const n=++count.current;
    accept(undefined);warn("");
    try{
      if(typeof value!=="string"&&value.size>limit)throw Error("车辆文件过大。");
      const file=await unpack(typeof value==="string"?value:await value.text());
      if(count.current===n)accept(file);
    }catch(e){if(count.current===n)warn(errorOf(e))}
  };
  useEffect(()=>{if(b.incoming)void load(b.incoming);return ()=>{count.current++}},[b,b.incoming]);
  const clear=()=>{count.current++;accept(undefined);warn("");edit("");b.incoming=""};
  return <>
    <button className="by-back" onClick={()=>{clear();b.open("shelf")}}><ArrowLeft/>车辆收藏</button>
    {!incoming?<>
      <input ref={pick} type="file" accept=".json,application/json" hidden aria-label="车辆文件" onChange={e=>{
        const f=e.target.files?.[0];if(f){edit("");void load(f)}e.target.value="";
      }}/>
      <button onClick={()=>pick.current?.click()}><FileUp/>选择车辆文件</button>
      <textarea aria-label="车辆链接或分享码" maxLength={limit*2} placeholder="粘贴车辆链接、分享码或 JSON" value={code} onChange={e=>{count.current++;edit(e.target.value);warn("")}}/>
      <button className="fw-primary" disabled={!code.trim()} onClick={()=>void load(code)}>读取车辆</button>
      <Trouble msg={msg}/>
    </>:<>
      <Card name={incoming.label} model={incoming.plan.family} design={incoming.drawing}
        caption={incoming.order?incoming.order.kind+"挑战":incoming.state.life.km.toFixed(1)+" km · 盘中 "+Object.keys(incoming.state.tray).length+" 件"}/>
      {incoming.order&&<p className="by-brief">{incoming.order.brief}</p>}
      <div className="by-actions"><button onClick={clear}>取消</button>
        <button className="fw-primary" onClick={()=>{b.incoming="";b.owner.access!.switchBike(addBike(incoming))}}><Bike/>作为新车打开</button>
      </div>
    </>}
    <small>只读取链接里的车辆数据。确认后单独存放，原车保持不变。</small>
  </>;
}
