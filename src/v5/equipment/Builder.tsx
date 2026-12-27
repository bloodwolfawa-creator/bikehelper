import {useLayoutEffect,useRef,useState} from "react";
import {Check,ChevronRight,PackageOpen,Wrench} from "lucide-react";
import {combinedCentre} from "../physics";
import {Range} from "../Controls";
import {inventory} from "../workshop/mount";
import {Stage,type BuilderProps} from "./Stage";
import {Shelf} from "./PartsShelf";
import {findPiece,prepare,relocate,type Product} from "./shelf";
import {Base} from "./Base";
import {Garage} from "./Garage";
import {extraId,extraKey} from "./Equipment";
import {bareMass,compatible,factory,recipe,proposal,baseType,platforms,free,reframe,storedPlan,type Plan} from "./plans";
import {adjustable,capacity,catalogue,conflict,dye,emptyKit,individual,install,offset,rails,slide,travel,isBottle,load,measure,mounted,mounts,option,rackCapacity,swatches,weightOnRack,zones,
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
  const [preview,choose]=useState<Product>();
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
    set(z);confirm(undefined);message("");choose(undefined);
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
  function pick(k:Mount,id:string,follow=false){
    const {kit:next,support,error}=prepare(plan,k,id);
    if(error){
      if(k==="rack"&&!id){
        const clear=rails.reduce((v,q)=>install(v,q,""),kit);
        confirm({label:"连同架上行李一起卸下",note:"保留独立固定的尾包和尾灯，可撤销这次拆卸。",next:{...plan,kit:install(clear,k,"")}});
        message("");scroll();return;
      }
      message(error);confirm(undefined);return;
    }
    if(follow)go(catalogue[k].group,extraId(k));
    if((kit.parts[k]??"")===id)return;
    replace(next);
    if(support)message("已配上双层货架。可一起撤销。");
  }
  function put(k:Mount){if(preview)pick(k,preview.id,true)}
  function frame(platform:typeof platforms[number]){
    const old=baseType(slots),next=reframe(plan,platform);
    const notes=[];
    if(family!==free&&storedPlan(free))notes.push("将覆盖上次的自由组车草稿，可先把它存入车库。");
    if(old!==platform){
      if(platform==="公路车"||old==="公路车")notes.push("主件改用新车架的轮组、传动和操控配置。");
      else if(slots["slot.wheelset"]!==next.slots["slot.wheelset"])notes.push("同时换用与软尾车架配套的桶轴轮组。");
    }
    if(!notes.length){change(next);return}
    confirm({label:"复制到自由组车 · "+platform,note:notes.join("")+"保留全部附件、配色和装载量。",next});scroll();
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
    const label=catalogue[k].title+(isBottle(k,kit.parts[k])?"水量":"载重");
    if(!max)return <p>货架余量不足，需先给其他包减载。</p>;
    return <Range label={label} value={kit.cargo[k]??0} max={max} step={.25} unit={isBottle(k,kit.parts[k])?"L":"kg"}
      set={v=>replace(load(kit,k,v),"mass/"+k)}/>;
  }
  function card(k:Mount){
    const {title,choices}=catalogue[k],id=kit.parts[k],part=option(k,id);
    const sites=part?findPiece(k,part.id).sites:[];
    return <section key={k} data-gear={extraId(k)} className={"eq-pick"+(extraId(k)===focus?" eq-focused":"")} role="group" aria-label={title}>
      <div><b>{title}</b>
        {part&&<><small>{Math.round(part.mass*1000)} g</small><button className="eq-link" aria-label={"拆装"+title} onClick={()=>shop(extraId(k))}><Wrench/> 拆装</button></>}
      </div>
      <div className="eq-choose">
        <button aria-pressed={!id} aria-label={"卸下"+title} className={id&&conflict(slots,kit,k,"")?"eq-locked":""} onClick={()=>pick(k,"")}>{id?"卸下":"空"}</button>
        {choices.map(o=>{
          const issue=prepare(plan,k,o.id).error;
          return <button aria-pressed={id===o.id} title={issue||o.label+" · "+Math.round(o.mass*1000)+" g"}
            className={issue?"eq-locked":""} key={o.id} onClick={()=>pick(k,o.id)}>{o.label}</button>;
        })}
      </div>
      {!!part?.capacity&&slider(k)}
      {part&&adjustable(k)&&<Range label={travel[k][0]} min={travel[k][1]} max={travel[k][2]} value={offset(kit,k)} unit="mm"
        set={v=>replace(slide(kit,k,v),"rail/"+k)}/>}
      {!!part&&individual(k)&&<div className="eq-colors eq-individual">
        <span>单件颜色</span>
        <button className="eq-follow" aria-pressed={!kit.colors?.[k]} onClick={()=>replace(dye(kit,k))}>随车</button>
        {(Object.keys(swatches) as Swatch[]).map(key=>
          <button key={key} aria-label={title+swatches[key][0]} title={swatches[key][0]} aria-pressed={kit.colors?.[k]===key}
            style={{background:swatches[key][1]}} onClick={()=>replace(dye(kit,k,key))}>{kit.colors?.[k]===key&&<Check/>}</button>)}
      </div>}
      {sites.length>1&&<div className="eq-move">{sites.filter(v=>v!==k).map(v=>{
        const next=relocate(kit,k,v);
        return next&&<button key={v} onClick={()=>{go(catalogue[v].group,extraId(v));replace(next)}}>
          {kit.parts[v]?"互换 · ":"移到"}{catalogue[v].title}</button>;
      })}</div>}
      {k==="rack"&&id==="rails"&&b.s.soft&&<p>随动支架固定在后轮一侧，压缩后胆时与后轮一起运动。</p>}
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
    <Stage {...props} zone={zone} go={go} select={select} preview={preview} drop={put}/>
    <div className="eq-toolbar">
      <div className="eq-zones">{([zones[0],"选件",...zones.slice(1)] as Zone[]).map((z,i)=><button key={z} aria-pressed={z===zone} onClick={()=>go(z)}>{i===0?"主件":z}</button>)}</div>
      {notice&&<div className="eq-warning" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={()=>message("")}>知道了</button></div>}
      {pending&&<div className="eq-pending" role="alert">
        <strong>{pending.label}</strong><p>{pending.note}</p>
        <div><button onClick={()=>confirm(undefined)}>取消</button><button className="v5-cta" onClick={()=>{change(pending.next);confirm(undefined)}}>确认更换</button></div>
      </div>}
    </div>
    {zone===zones[0]?<>
      <div className="eq-name"><b>{family}</b><small>{bareMass(slots).toFixed(2)} kg 裸车</small></div>
      <section className="eq-free">
        {family===free?<><strong>换车架，保留挂件</strong><div>{platforms.map(p=><button key={p} aria-pressed={baseType(slots)===p} onClick={()=>frame(p)}>{p.replace("山地车","山地")}</button>)}</div></>:
          <><p>{recipe(plan).note}</p><button onClick={()=>frame(baseType(slots))}>复制到自由组车</button></>}
        <button className="v5-cta" onClick={()=>go("选件")}>＋ 选件 · 自由加装</button>
      </section>
      {props.design&&<button className="ds-builder" onClick={()=>props.design!({mode:"design"})}>用本车自由设计 <ChevronRight/></button>}
      <Garage plan={plan} activate={props.activate}/>
      <Base plan={plan} change={hardware}/>
    </>:zone==="选件"?<Shelf kit={kit} preview={preview} choose={choose} put={put}/>:zone==="载重"?<>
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
      <p className="v5-note">需要支架时自动配套，点已装好的附件可继续调整。配件会跟车进入试骑和装车，调整后从起点开始。</p>
    </>}
    {controls}
  </div>;
}
