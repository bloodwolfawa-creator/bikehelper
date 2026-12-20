import {useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Vector3} from "three";
import {ChevronRight,Check,ScanSearch,Focus,Rotate3D,MapPin,Search,X,Dices,ClipboardList,Activity,Settings2,Boxes,Play,Undo2,SlidersHorizontal} from "lucide-react";
import {OfflineStatusBadge} from "../../pwa";
import {condition,stand} from "./stand";
import {casesPassed,type Call} from "./calls";
import {arrange,marker,type Markers} from "../equipment/markers";
import {inventory} from "../workshop/mount";
import {bench,byStation,jobs,lookup} from "./jobs";
import {titles,type Job,type Station} from "./model";
import type {GarageProps} from "./Garage";
import {canTune,partStation} from "./dispatch";
import {baseType} from "../equipment/plans";

type Pin={id:Station;label:string;x:number;y:number;anchor:string};
function stationFor(k:string):Station|"all"{
  return partStation(k)??(k.startsWith("gear.")?"rack":k==="bar"||k==="face"||k==="faceBolts"?"headset":"all");
}
export function Reception({b,service,plan,move,detail,begin,receive}:GarageProps&{receive:(ticket:Call)=>void;begin:(job:Job,live?:boolean,after?:string[])=>void}){
  const [mode,view]=useState<"calls"|"all"|"live"|Station|undefined>(service.focus?stationFor(service.focus):undefined);
  const [search,input]=useState("");
  const signs=condition(b);
  const [tags,show]=useState(true),[side,swap]=useState(b.otherSide);
  const pins=useRef<HTMLDivElement>(null),stage=b.canvas.parentElement!;
  const body=b.body!,rear=body.ground.rear.id,front=body.ground.front.id;
  const locations:Pin[]=[
    {id:"cassette",label:"飞轮",anchor:rear,x:-.137,y:-.105},
    {id:"shift",label:"后拨",anchor:rear,x:-.07,y:.186},
    {id:"crank",label:"曲柄 · 链条",anchor:"frame.bottom_bracket_shell",x:.04,y:.165},
    {id:"headset",label:"碗组",anchor:"handlebar_grips",x:-.077,y:-.133},
    {id:"fork",label:"前叉",anchor:front,x:.103,y:-.192},
    {id:"disc",label:"碟刹",anchor:front,x:.107,y:.10},
    {id:"tube",label:"轮胎",anchor:rear,x:-.176,y:.061},
    {id:"rack",label:"装载",anchor:rear,x:-.18,y:-.238},
    {id:"seat",label:"座高",anchor:"saddle",x:-.098,y:-.148},
  ];
  useLayoutEffect(()=>{
    const inv=inventory(b),p=new Vector3(),q=new Vector3();
    b.pause();b.fitting=true;
    b.onMount=id=>{
      const key=inv.keys.get(id)??id;
      input("");view(stationFor(key));
    };
    b.onPlace=world=>{
      if(!pins.current)return;
      const width=b.canvas.clientWidth,height=b.canvas.clientHeight,compact=width<770||height<385;
      const placed:Markers=[];
      pins.current.classList.toggle("eq-compact",compact);
      if(!world.has(front)||!world.has(rear))return;
      const dir=p.setFromMatrixPosition(world.get(front)!).project(b.camera).x<q.setFromMatrixPosition(world.get(rear)!).project(b.camera).x?-1:1;
      locations.forEach((pin,i)=>{
        const node=pins.current!.children[i] as HTMLElement,m=world.get(pin.anchor);
        if(!node||!m)return;
        p.setFromMatrixPosition(m);
        if(pin.id==="shift")p.add(q.set(-.055,-.278,.18));
        if(pin.id==="tube")p.add(q.set(-body.ground.rear.radius*.89,-body.ground.rear.radius*.38,0));
        if(pin.id==="fork"){
          const bar=world.get("handlebar_grips");if(bar)p.lerp(q.setFromMatrixPosition(bar),.47);
        }
        if(pin.id==="rack"&&!b.additional.has("gear.rack"))p.add(q.set(0,body.ground.rear.radius,0));
        if(pin.id==="rack"&&b.additional.has("gear.rack")){
          const o=b.additional.get("gear.rack")!;o.box.getCenter(p).applyMatrix4(o.mesh.matrix);
        }
        p.project(b.camera);
        marker(node,p,width,height,placed,dir*pin.x*width,pin.y*height,compact?(pin.id==="crank"?41:26):57,compact?20:23,
          x=>compact?68:x<294||x>width-222?93:26);
      });
      arrange(placed);
    };
    b.viewAt("侧面");
    return ()=>{b.onPlace=b.onMount=undefined;b.fitting=false;if(b.body)b.viewAt(b.lens==="自由"?"侧面":b.lens)};
  },[b]);
  const selected=mode&&mode!=="all"&&mode!=="live"&&mode!=="calls"?mode:undefined;
  const menu=mode==="calls"?service.calls(b,plan):[],passed=casesPassed();
  const group=selected?[selected,...selected==="cassette"?["hub" as const]:selected==="tube"?["rim" as const]:selected==="crank"?["chain" as const]:selected==="fork"&&b.s.soft?["shock" as const]:[]]:[];
  const available=(s:Station)=>canTune(s,b);
  const list=jobs.filter(j=>(!selected||group.includes(j.station))&&[j.name,titles[j.station],j.brief].join(" ").includes(search.trim()));
  function open(next:typeof mode){service.focus=undefined;view(next);input("")}
  function random(){
    const first=jobs.filter(j=>!j.stop&&!service.results.has(j.id));
    const pool=first.length?first:jobs.filter(j=>!j.stop);
    const a=pool[Math.floor(Math.random()*pool.length)];
    const others=jobs.filter(j=>j.station!==a.station);
    const second=others[Math.floor(Math.random()*others.length)];
    begin(a,false,[second.id]);
  }
  return <>
    <div className="gr-title"><b>维修车库</b><span>{plan.family} · {service.results.size} / {jobs.length} 已复查{service.volatile?" · 本次调校未写入存储":""}</span></div>
    <div className="eq-orbit">
      <button aria-label="翻到另一侧" onClick={()=>{b.otherSide=!side;swap(!side);b.viewAt("侧面")}}><Rotate3D/> {side?"看右侧":"看左侧"}</button>
      <button aria-label="定位全车" onClick={()=>b.viewAt("侧面")}><Focus/></button>
      <button aria-label="车库挂点" aria-pressed={tags} onClick={()=>show(!tags)}><MapPin/></button>
    </div>
    <div className="eq-pins gr-pins" ref={pins} hidden={!tags||!!mode}>
      {locations.map((p,i)=><button key={p.id} data-station={p.id} aria-pressed={selected===p.id} aria-label={"检查"+p.label} title={p.label} onClick={()=>open(p.id)}>
        <span>{i+1}</span><b>{p.label}</b></button>)}
    </div>
    {!mode&&location.protocol!=="file:"&&<div className="gr-offline"><OfflineStatusBadge/></div>}
    {!mode&&<div className="gr-footnote">点零件接修 · 拖动旋转 · 滚轮缩放</div>}
    {mode==="calls"?<div className="gr-scrim" onClick={()=>open(undefined)}>
      <section role="dialog" aria-label="押后接车" className="gr-list" onClick={e=>e.stopPropagation()}>
        <div><button aria-label="返回整车" onClick={()=>open(undefined)}><Undo2/></button>
          <b>押后接车</b><small>{menu.filter(c=>passed.has(c.id)).length} / {menu.length} 已交接</small></div>
        <small>只听骑手描述，动手找原因。按本车配置筛选，练习保留原车和回放。</small>
        <div className="gr-catalog">{menu.map((c,i)=><button key={c.id} aria-label={"接车"+c.name} onClick={()=>receive(c)}>
          <span>NO. {String(i+1).padStart(2,"0")}</span><div><b>{c.name}</b><small>{c.line}</small></div>{passed.has(c.id)?<Check/>:<ChevronRight/>}</button>)}</div>
      </section>
    </div>:mode&&<div className="gr-scrim" onClick={()=>open(undefined)}>
      <section role="dialog" aria-label="车库项目" className="gr-list" onClick={e=>e.stopPropagation()}>
        <div><button aria-label="返回整车" onClick={()=>open(undefined)}><Undo2/></button>
          <b>{selected?group.map(k=>titles[k]).join("和"):mode==="all"?"维修接单":"调校本车"}</b>
          <button aria-label="关闭项目" onClick={()=>open(undefined)}><X/></button></div>
        {mode!=="live"&&<label><Search/><input value={search} type="search" aria-label="找维修项目" placeholder="查症状或部件" onChange={e=>input(e.target.value)}/></label>}
        {(selected||mode==="live")&&<div className="gr-direct">
          {(selected?group:[...Object.keys(bench),"shock","tube","seat"] as Station[]).filter(available).map(s=><button key={s} onClick={()=>begin(s==="tube"?lookup("airLow"):byStation(s)[0],true)}><SlidersHorizontal/>动手调{s==="rim"?"轮组":s==="tube"?"胎压":titles[s]}</button>)}
          {selected&&bench[selected]&&available(selected)&&<button onClick={()=>detail(bench[selected])}><Settings2/>数值辅助</button>}
          {selected&&<button onClick={()=>move("配车",selected==="rack"?"gear.rack":undefined)}><Boxes/>配车</button>}
        </div>}
        {mode!=="live"?<>
          <small>故障练习 · 独立样件，保留原车设置</small>
          <div className="gr-catalog">{list.map(j=><button key={j.id} aria-label={"接单"+j.name} onClick={()=>begin(j)}>
            <span>{titles[j.station]}</span><div><b>{j.name}</b><small>{j.brief}</small></div>{service.results.has(j.id)?<Check/>:<ChevronRight/>}</button>)}</div>
          {!list.length&&<button onClick={()=>open("all")}>查看所有练习</button>}
          {selected&&<button onClick={()=>open("all")}>全部 {jobs.length} 单</button>}
        </>:<small>按{baseType(plan.slots)}现有配置显示，可直接调整原车，带到试骑验证。</small>}
      </section>
    </div>}
    {createPortal(<div className="gr-dock">
      <button className="gr-feature" onClick={()=>open("all")}><ClipboardList/><span><b>全部维修</b><small>{jobs.length} 个情境</small></span></button>
      <button onClick={()=>begin(lookup("hg"))}><span><b>拆装飞轮</b><small>套筒与链鞭</small></span></button>
      <button onClick={()=>begin(lookup("thorn"))}><span><b>补胎查漏</b><small>查找重复扎胎</small></span></button>
      <button onClick={()=>open("calls")}><ScanSearch/><span><b>押后接车</b><small>整车盲检</small></span></button>
      <button onClick={()=>open("live")}><Settings2/><span><b>调校本车</b><small>带去试骑</small></span></button>
      <button onClick={random}><Dices/><span><b>随机接车</b><small>连续处理两单</small></span></button>
      <button aria-label="本车上架" className={signs.size?"gr-check":""} onClick={()=>receive(stand)}>
        <Activity/><span><b>本车上架</b><small>{signs.size?signs.size+" 项变化":"原车检查"}</small></span>
      </button>
      <button className="v5-cta" onClick={()=>move("试骑")}><Play/>出库试骑</button>
    </div>,stage.parentElement!)}
  </>;
}
