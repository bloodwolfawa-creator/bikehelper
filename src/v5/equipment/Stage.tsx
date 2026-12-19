import {useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Check,Focus,MapPin,Rotate3D,Undo2,Wrench,Play} from "lucide-react";
import {Vector3} from "three";
import type {TestBike} from "../runtime";
import {combinedCentre} from "../physics";
import {catalogue,measure,type Mount,type Zone,zones} from "./catalog";
import type {Plan} from "./plans";

export type BuilderProps={b:TestBike;plan:Plan;change:(plan:Plan,collapse?:string)=>void;
  activate:(p:Plan)=>void;saved:boolean;undo?:()=>void;shop:(id?:string)=>void;ride:()=>void;start?:string};
type Props=Pick<BuilderProps,"b"|"plan"|"undo"|"ride">&{
  zone?:Zone;go?:(z:Zone)=>void;select:(id:string)=>void;shop?:()=>void;saved?:boolean;
  bags?:Mount[];source?:Mount;
};
export function Stage({b,plan,zone,go,undo,shop,ride,select,saved,bags,source}:Props){
  const stage=b.canvas.parentElement!;
  const pins=useRef<HTMLDivElement>(null);
  const [tags,show]=useState(true);
  const totals=measure(plan.kit),cg=combinedCentre(b.s);
  const [side,swap]=useState(b.otherSide);
  const back=100*b.f.rearLoad/Math.max(1,b.f.frontLoad+b.f.rearLoad);
  const tap=useRef(select);tap.current=select;
  useLayoutEffect(()=>{
    const vec=new Vector3();
    const ids=bags?.map(k=>"gear."+k)??[b.body!.ground.rear.id,"saddle","frame.bottom_bracket_shell","handlebar_grips"];
    b.pause();b.fitting=true;b.onMount=id=>tap.current(id);
    b.onPlace=world=>{
      if(!pins.current)return;
      const w=b.canvas.clientWidth,h=b.canvas.clientHeight;
      ids.forEach((id,i)=>{
        const part=b.additional.get(id),m=part?.mesh.matrix??world.get(id),node=pins.current!.children[i] as HTMLElement;
        if(!m||!node)return;
        if(part)part.box.getCenter(vec).applyMatrix4(m);
        else vec.setFromMatrixPosition(m);
        vec.project(b.camera);
        const x=(vec.x+1)*w/2,y=(1-vec.y)*h/2;
        node.hidden=x<0||x>w||y<0||y>h||Math.abs(vec.z)>1;
        const compact=w<660||h<355;
        const mx=compact?18:bags?92:41,my=compact?17:20;
        pins.current!.classList.toggle("eq-compact",compact);
        const dx=(b.otherSide?-1:1)*(i===0?0:i===1?-w*.096:i===2?w*.056:w*.076);
        const dy=(i===0||i===2?1:-1)*Math.min(84,h*.145);
        const spread=bags?.length===2?(i===0?-1:1)*(b.otherSide?-1:1)*Math.min(.115*w,94):0;
        const px=Math.max(mx,Math.min(w-mx,x+(bags?spread:dx)));
        const offset=compact?(i===1||i===3?-Math.min(47,h*.111):Math.min(60,h*.17)):dy;
        const shift=bags?Math.min(h*.18,95)*(i===1?-1:1):offset;
        const py=Math.max(compact?64:px>184&&px<w-216?my:104,Math.min(h-my,y+shift));
        node.style.left=px+"px";node.style.top=py+"px";
        node.style.setProperty("--d",Math.hypot(px-x,py-y)+"px");
        node.style.setProperty("--a",Math.atan2(y-py,x-px)+"rad");
      });
    };
    b.viewAt("侧面");
    return ()=>{
      b.onMount=b.onPlace=undefined;b.fitting=false;
      if(b.body)b.viewAt("侧面");
    };
  },[b,bags]);
  return <>
    {createPortal(<>
      <div className="eq-banner"><span>{bags?"分装练习":plan.family}</span><small>{totals.count} 件附件 · {bags?"练习车":saved?"自动保存":"仅本次有效"}</small></div>
      <div className="eq-orbit">
        <button aria-label="翻到另一侧" title="翻到另一侧" onClick={()=>{b.otherSide=!side;swap(!side);b.viewAt("侧面")}}><Rotate3D/> {side?"看右侧":"看左侧"}</button>
        <button aria-label="定位全车" title="定位全车" onClick={()=>b.viewAt("侧面")}><Focus/></button>
        <button aria-label="配车挂点" title="配车挂点" aria-pressed={tags} onClick={()=>show(!tags)}><MapPin/></button>
      </div>
      <div className="eq-pins" ref={pins} hidden={!tags}>
        {bags?bags.map((k,i)=><button key={k} aria-label={"点选"+catalogue[k].title} aria-pressed={k===source}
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
