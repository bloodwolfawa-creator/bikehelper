import {useLayoutEffect,useRef,useState} from "react";
import {Check,ChevronRight,PackageOpen,Wrench} from "lucide-react";
import {combinedCentre} from "../physics";
import {Range} from "../Controls";
import {inventory} from "../workshop/mount";
import {Stage,type BuilderProps} from "./Stage";
import {Base} from "./Base";
import {Garage} from "./Garage";
import {extraId,extraKey} from "./Equipment";
import {bareMass,compatible,factory,presets,proposal,type Plan} from "./plans";
import {capacity,catalogue,conflict,emptyKit,install,isBottle,load,measure,mounted,mounts,option,rackCapacity,swatches,weightOnRack,zones,
  type Loadout,type Mount,type Swatch,type Zone} from "./catalog";
import "./equipment.css";

type Pending={label:string;note:string;next:Plan};
function locate(id:string):Zone{
  const k=extraKey(id);
  if(k)return catalogue[k].group;
  if(["post","saddle","remote"].includes(id))return "车尾";
  if(["bar","face","stem","brakeLevers","shifters"].includes(id))return "车把";
  return id==="cage"||id==="shock"||id.startsWith("frame")?"车架":zones[0];
}
export function Builder(props:BuilderProps){
  const {b,plan,change,shop,start}=props;
  const {slots,kit,family}=plan;
  const [zone,set]=useState<Zone>(locate(start??""));
  const [notice,message]=useState("");
  const [pending,confirm]=useState<Pending>();
  const root=useRef<HTMLDivElement>(null),active=useRef<string|undefined>(start);
  const [focus,aim]=useState(start);
  const summary=measure(kit),limit=rackCapacity(kit),onRack=weightOnRack(kit);
  const cg=combinedCentre(b.s);
  const scroll=(id?:string)=>{
    const panel=root.current!.parentElement!,point=id&&root.current!.querySelector<HTMLElement>('[data-gear="'+id+'"]');
    if(point)panel.scrollTop+=point.getBoundingClientRect().top-panel.getBoundingClientRect().top-64;
    else panel.scrollTop=0;
  };
  useLayoutEffect(()=>{scroll(active.current)},[zone,focus]);
  function go(z:Zone,id?:string){
    active.current=id;aim(id);if(z===zone&&focus===id)scroll(id);
    set(z);confirm(undefined);message("");
  }
  function select(id:string){
    const k=extraKey(id);
    if(k){go(catalogue[k].group,id);return}
    const row=inventory(b).keys.get(id)??id;
    go(locate(row));
  }
  function replace(next:Loadout,group?:string){
    message("");confirm(undefined);change({...plan,kit:next},group);
  }
  function pick(k:Mount,id:string){
    const issue=conflict(slots,kit,k,id);
    if(issue){message(issue);confirm(undefined);return}
    if((kit.parts[k]??"")===id)return;
    replace(install(kit,k,id));
  }
  function hardware(key:string,value:string,label:string){
    const {next,changes}=proposal(plan,key,value);
    const reason=compatible(next.slots);
    if(reason){message(reason);return}
    if(changes.length){
      confirm({next,label:"换用"+label,note:"需同时更换或调整以下部件　"+changes.join("、")+"。"+(next.family!==family?"这会切换车型并更新目标车的方案。":"")});
      message("");scroll();return;
    }
    change(next);
  }
  function slider(k:Mount){
    const max=capacity(kit,k);
    const label=catalogue[k].title+(isBottle(k)?"水量":"载重");
    if(!max)return <p>货架余量不足，需先给其他包减载。</p>;
    return <Range label={label} value={kit.cargo[k]??0} max={max} step={.25} unit={isBottle(k)?"L":"kg"}
      set={v=>replace(load(kit,k,v),"mass/"+k)}/>;
  }
  function card(k:Mount){
    const {title,choices}=catalogue[k],id=kit.parts[k],part=option(k,id);
    return <section key={k} data-gear={extraId(k)} className={"eq-pick"+(extraId(k)===focus?" eq-focused":"")} role="group" aria-label={title}>
      <div><b>{title}</b>
        {part&&<><small>{Math.round(part.mass*1000)} g</small><button className="eq-link" aria-label={"拆装"+title} onClick={()=>shop(extraId(k))}><Wrench/> 拆装</button></>}
      </div>
      <div className="eq-choose">
        <button aria-pressed={!id} aria-label={"卸下"+title} className={id&&conflict(slots,kit,k,"")?"eq-locked":""} onClick={()=>pick(k,"")}>{id?"卸下":"空"}</button>
        {choices.map(o=>{
          const issue=conflict(slots,kit,k,o.id);
          return <button aria-pressed={id===o.id} title={issue||o.label+" · "+Math.round(o.mass*1000)+" g"}
            className={issue?"eq-locked":""} key={o.id} onClick={()=>pick(k,o.id)}>{o.label}</button>;
        })}
      </div>
      {!!part?.capacity&&slider(k)}
      {k==="rack"&&id&&<p>货架占用 {onRack.toFixed(2)} / {limit} kg，含挂包与货物。</p>}
      {k==="extension"&&part&&<>
        <div className="eq-choose eq-grip">
          <button aria-pressed={!b.config.fit.extension} onClick={()=>replace({...kit,gripping:false},"grip")}>原握位</button>
          <button aria-pressed={!!b.config.fit.extension} onClick={()=>replace({...kit,gripping:true},"grip")}>握{part.label}</button>
        </div><p>坐姿时使用所选握位。切到「骑手」可检查手臂伸展。</p>
      </>}
    </section>;
  }
  const keys=mounted(kit),loads=keys.filter(k=>!!option(k,kit.parts[k])?.capacity);
  const controls=<div className="eq-footer">
    <button onClick={()=>{confirm({label:"卸下全部附件",note:"同时卸下包具和货物，可用「撤销配车」找回。",next:{...plan,kit:emptyKit()}});message("");scroll()}} disabled={!keys.length}>卸下全部附件</button>
    <button onClick={()=>{confirm({label:"恢复标配",note:"恢复本车型的原始配件和装载量，保留独立的试验存档。",next:factory(family)});message("");scroll()}}>恢复标配</button>
  </div>;
  return <div className="eq-editor" ref={root}>
    <Stage {...props} zone={zone} go={go} select={select}/>
    <div className="eq-toolbar">
      <div className="eq-zones">{zones.map((z,i)=><button key={z} aria-pressed={z===zone} onClick={()=>go(z)}>{i===0?"主件":z}</button>)}</div>
      {notice&&<div className="eq-warning" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={()=>message("")}>知道了</button></div>}
      {pending&&<div className="eq-pending" role="alert">
        <strong>{pending.label}</strong><p>{pending.note}</p>
        <div><button onClick={()=>confirm(undefined)}>取消</button><button className="v5-cta" onClick={()=>{change(pending.next);confirm(undefined)}}>确认更换</button></div>
      </div>}
    </div>
    {zone===zones[0]?<>
      <div className="eq-name"><b>{family}</b><small>{bareMass(slots).toFixed(2)} kg 裸车</small></div>
      <div className="eq-intro">原厂方案　{presets[family].note}</div>
      <Garage plan={plan} activate={props.activate}/>
      <Base plan={plan} change={hardware}/>
    </>:zone==="载重"?<>
      <div className="eq-name"><b><PackageOpen/> 行李分配</b><small>人车合计 {(b.s.mass+b.s.body).toFixed(2)} kg</small></div>
      <div className="eq-totals">
        <div>裸车 <b>{bareMass(slots).toFixed(2)} kg</b></div>
        <div>空包及附件 <b>{summary.dry.toFixed(2)} kg</b></div>
        <div>货物与水 <b>{summary.load.toFixed(2)} kg</b></div>
        <div>总重心距后轮 <b>{Math.round(cg.x*1000)} mm</b></div>
        <div>前 / 后轮载荷 <b>{b.f.frontLoad.toFixed(0)} / {b.f.rearLoad.toFixed(0)} N</b></div>
        {!!limit&&<><div>货架占用 <b>{onRack.toFixed(2)} / {limit} kg</b></div>
          <progress value={onRack} max={limit}/></>}
      </div>
      <p className="eq-intro">读数按当前试骑条件计算。左右偏载会改变横向重心，暂未模拟转向平衡。模型承重只用于本次练习。</p>
      {!!loads.length&&<div className="eq-load">{loads.map(k=><div key={k}>{slider(k)}</div>)}
        {kit.parts.left&&kit.parts.right&&<button onClick={()=>{
          const total=(kit.cargo.left??0)+(kit.cargo.right??0);
          const left=option("left",kit.parts.left)!.capacity,right=option("right",kit.parts.right)!.capacity;
          const a=Math.min(left,Math.max(total-right,Math.round(total*2)*.25));
          replace({...kit,cargo:{...kit.cargo,left:a,right:total-a}});
        }}>均分两侧货物</button>}<button onClick={()=>replace({...kit,cargo:Object.fromEntries(loads.map(k=>[k,0]))})}>卸货留包</button></div>}
      <div className="eq-list">{keys.map(k=><button key={k} onClick={()=>go(catalogue[k].group,extraId(k))}>{catalogue[k].title}
        <small>{option(k,kit.parts[k])!.label}</small><ChevronRight/></button>)}</div>
      {!keys.length&&<button className="v5-cta" onClick={()=>go("车尾")}>去装一副货架</button>}
    </>:<>
      <div className="eq-colors"><span>包具配色</span>{(Object.keys(swatches) as Swatch[]).map(key=>
        <button key={key} title={swatches[key][0]} aria-label={swatches[key][0]} aria-pressed={kit.color===key}
          style={{background:swatches[key][1]}} onClick={()=>replace({...kit,color:key})}>{kit.color===key&&<Check/>}</button>)}</div>
      {mounts.filter(k=>catalogue[k].group===zone).map(card)}
      <p className="v5-note">点虚线选项可看需要的挂点和让位条件。配件会跟车进入试骑和装车，调整后从起点开始。</p>
    </>}
    {controls}
  </div>;
}
