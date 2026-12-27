import {useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Check,Focus,MapPin,Rotate3D,Undo2,Wrench,Play} from "lucide-react";
import {Vector3} from "three";
import type {TestBike} from "../runtime";
import {combinedCentre} from "../physics";
import {catalogue,measure,type Mount,type Zone,zones} from "./catalog";
import {arrange,marker,type Markers} from "./markers";
import {prepare,type Product} from "./shelf";
import type {Plan} from "./plans";

export type BuilderProps={b:TestBike;design?:import("../design/DesignLab").Open;plan:Plan;change:(plan:Plan,collapse?:string)=>void;
  activate:(p:Plan)=>void;saved:boolean;undo?:()=>void;shop:(id?:string)=>void;ride:()=>void;start?:string};
type Props=Pick<BuilderProps,"b"|"plan"|"undo"|"ride">&{
  zone?:Zone;go?:(z:Zone)=>void;select:(id:string)=>void;shop?:()=>void;saved?:boolean;
  bags?:Mount[];source?:Mount;preview?:Product;drop?:(k:Mount)=>void;
};
export function Stage({b,plan,zone,go,undo,shop,ride,select,saved,bags,source,preview,drop}:Props){
  const stage=b.canvas.parentElement!;
  const pins=useRef<HTMLDivElement>(null);
  const [tags,show]=useState(true);
  const totals=measure(plan.kit),cg=combinedCentre(b.s);
  const [side,swap]=useState(b.otherSide);
  const back=100*b.f.rearLoad/Math.max(1,b.f.frontLoad+b.f.rearLoad);
  const tap=useRef(select);tap.current=select;
  const target=useRef({preview,drop});target.current={preview,drop};
  useLayoutEffect(()=>{
    const vec=new Vector3();
    const ids=bags?.map(k=>"gear."+k)??[b.body!.ground.rear.id,"saddle","frame.bottom_bracket_shell","handlebar_grips"];
    b.pause();b.fitting=true;b.onMount=id=>tap.current(id);
    b.onPlace=world=>{
      if(!pins.current)return;
      const w=b.canvas.clientWidth,h=b.canvas.clientHeight;
      const compact=w<660||h<355;
      pins.current.classList.toggle("eq-compact",compact);
      const placed:Markers=[];
      const rear=b.body?.ground.rear.id,front=b.body?.ground.front.id;
      // Use the projected axle ordering during a manual orbit, including
      // the half turn where the bicycle changes sides without a button.
      const projectX=(id?:string)=>id&&world.has(id)?vec.setFromMatrixPosition(world.get(id)!).project(b.camera).x:0;
      const direction=projectX(front)<projectX(rear)?-1:1;
      const focus=target.current.preview;
      const positions=focus?focus.sites.map(k=>"gear."+k):ids;
      positions.forEach((id,i)=>{
        const part=focus?b.equipment?.previewParts.get(focus.sites[i]):b.additional.get(id),m=part?.mesh.matrix??world.get(id),node=pins.current!.children[i] as HTMLElement;
        if(!node)return;
        if(!m){node.hidden=true;return}
        if(part)part.box.getCenter(vec).applyMatrix4(m);
        else vec.setFromMatrixPosition(m);
        vec.project(b.camera);
        const mx=compact?18:bags?94:focus?65:42,my=compact?18:21;
        const dx=direction*(i===0?0:i===1?-w*.096:i===2?w*.056:w*.076);
        const dy=(i===0||i===2?1:-1)*Math.min(84,h*.145);
        const spread=bags?.length===2?(i===0?-1:1)*direction*Math.min(.115*w,94):0;
        const offset=compact?(i===1||i===3?-Math.min(47,h*.111):Math.min(60,h*.17)):dy;
        const shift=bags?Math.min(h*.18,95)*(i===1?-1:1):offset;
        const site=focus?.sites[i];
        const side=site==="forkLeft"||site==="left"?-1:site==="forkRight"||site==="right"?1:0;
        marker(node,vec,w,h,placed,focus?side*direction*mx:bags?spread:dx,
          focus?Math.min(86,h*.156)*(i%2?1:-1):shift,mx,my,
          a=>compact?58:a>182+mx&&a<w-207-mx?my:103);
      });
      arrange(placed);
    };
    b.viewAt("侧面");
    return ()=>{
      b.onMount=b.onPlace=undefined;b.fitting=false;
      if(b.body)b.viewAt(b.lens==="自由"?"侧面":b.lens);
    };
  },[b,bags]);
  useLayoutEffect(()=>{
    if(!preview)return;
    const equipment=b.equipment;
    equipment?.preview(preview.sites.map(k=>{
      const {kit,error}=prepare(plan,k,preview.id);
      return {k,plan:{...plan,kit:error?{...kit,parts:{...kit.parts,[k]:preview.id}}:kit}};
    }));
    b.draw();
    function nearest(e:DragEvent){
      const area=stage.getBoundingClientRect();
      let closest=Infinity,match:HTMLElement|undefined;
      const list=pins.current?.querySelectorAll<HTMLElement>("button[data-mount]")??[];
      for(const node of list){
        if(node.hidden)continue;
        const rect=node.getBoundingClientRect();
        const dist=Math.min(
          Math.hypot(e.clientX-area.left-Number(node.dataset.anchorX),e.clientY-area.top-Number(node.dataset.anchorY)),
          Math.hypot(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2));
        if(dist<closest){match=node;closest=dist}
      }
      for(const node of list)node.classList.toggle("eq-hover",node===match);
      return match?.dataset.mount as Mount|undefined;
    }
    function over(e:DragEvent){e.preventDefault();nearest(e)}
    function release(e:DragEvent){e.preventDefault();const k=nearest(e);if(k)target.current.drop?.(k)}
    stage.addEventListener("dragover",over);
    stage.addEventListener("drop",release);
    return ()=>{
      stage.removeEventListener("dragover",over);
      stage.removeEventListener("drop",release);
      equipment?.preview();
      if(b.body&&b.fitting)b.draw();
    };
  },[preview,plan,b,stage]);
  return <>
    {createPortal(<>
      <div className="eq-banner"><span>{bags?"分装练习":plan.family}</span><small>{totals.count} 件附件 · {bags?"练习车":saved?"自动保存":"仅本次有效"}</small></div>
      <div className="eq-orbit">
        <button aria-label="翻到另一侧" title="翻到另一侧" onClick={()=>{b.otherSide=!side;swap(!side);b.viewAt("侧面")}}><Rotate3D/> {side?"看右侧":"看左侧"}</button>
        <button aria-label="定位全车" title="定位全车" onClick={()=>b.viewAt("侧面")}><Focus/></button>
        <button aria-label="配车挂点" title="配车挂点" aria-pressed={tags} onClick={()=>show(!tags)}><MapPin/></button>
      </div>
      <div className="eq-pins" ref={pins} hidden={!tags&&!preview}>
        {preview?preview.sites.map((k,i)=><button key={k} data-mount={k} aria-label={"安装到"+catalogue[k].title}
          title={catalogue[k].title} onClick={()=>drop?.(k)}>
          <span>{i+1}</span><b>{catalogue[k].title}</b>
        </button>):bags?bags.map((k,i)=><button key={k} aria-label={"点选"+catalogue[k].title} aria-pressed={k===source}
          onClick={()=>select("gear."+k)}><span>{i+1}</span><b>{catalogue[k].title} · {(plan.kit.cargo[k]??0).toFixed(2)} kg</b></button>):
        zones.slice(0,4).map((name,i)=><button key={name} aria-label={name+"挂点"} title={name} aria-pressed={zone===name} onClick={()=>go?.(name)}>
          {zone===name?<Check/>:<span>+</span>}<b>{i===0?"轮组":name}</b></button>)}
      </div>
    </>,stage)}
    {createPortal(<div className="eq-dock">
      <div className="eq-figures">
        <div><span>整车含货</span><b>{b.s.mass.toFixed(2)} <small>kg</small></b></div>
        <div><span>货物与水</span><b>{totals.load.toFixed(2)} <small>kg</small></b></div>
        <div><span>后轮载荷</span><b>{back.toFixed(1)}<small>%</small></b></div>
        <div><span>横向重心</span><b>{Math.abs(cg.z)<.00005?"居中":(cg.z>0?"右 ":"左 ")+(Math.abs(cg.z)*1000).toFixed(1)} <small>{Math.abs(cg.z)>=.00005?"mm":""}</small></b></div>
      </div>
      <div className="eq-actions">
        <button onClick={undo} disabled={!undo} aria-label="撤销配车" title="撤销配车"><Undo2/></button>
        {go&&<button onClick={()=>go("载重")}>看载重</button>}
        {shop&&<button onClick={()=>shop()}><Wrench/>装车练习</button>}
        <button className="v5-cta" onClick={ride}><Play/>{bags?"查看报修单":"去试骑"}</button>
      </div>
    </div>,stage.parentElement!)}
  </>;
}
