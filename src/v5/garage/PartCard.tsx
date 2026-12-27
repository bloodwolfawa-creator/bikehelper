import {Microscope,PenTool} from "lucide-react";
import {zoneOf} from "../design/projection";
import {cuts,type Cut} from "../design/geometry";
import {useReducer,useState} from "react";
import {Box,Boxes,ChevronRight,EyeOff,Focus,Glasses,Layers2,Scan,Settings2,Slice,Undo2,Wrench} from "lucide-react";
import {mechanicalGuides,mechanicalSymptoms} from "../../data/knowledge";
import knowledge from "../../data/parts-knowledge.json";
import {isRoad,roadPart} from "../../data/road";
import {type PartKnowledgeEntry} from "../../data/schema";
import {useView} from "../../state";
import {benchFor,KnowledgeCard} from "../../ui/Panels";
import {finishSchemes} from "../../v4/integration/finish";
import type {TestBike} from "../runtime";
import {bench,byStation,jobs,lookup} from "./jobs";
import {titles,type Station,type Job} from "./model";
import {host} from "./scope";
import {canTune} from "./dispatch";
import {type BikeIndex,type Picked,related} from "./catalog";
import type {GarageProps} from "./Garage";
import type {ToolTab} from "./Reference";
import {stationOf} from "./Precision";

export type Actions=GarageProps&{
  begin:(job:Job,live?:boolean,after?:string[])=>void;
  tune:(id:string)=>void;
  redraw:()=>void;index:BikeIndex;pick:(p:Picked)=>void;
  guide:(id:string)=>void;tools:(tab:ToolTab)=>void;
};

const tuneName=(s:Station)=>s==="rim"?"轮组":s==="tube"?"胎压":titles[s];
export function Adjustments({ctx,group}:{ctx:Actions;group:Station[]}){
  const eligible=group.filter(s=>canTune(s,ctx.b));
  return <div className="gb-actions">{eligible.map(s=><div key={s}>
    <button className="gb-primary" onClick={()=>{
      ctx.begin(s==="tube"?lookup("airLow"):byStation(s)[0],true);
    }}><Wrench/>动手调{tuneName(s)}</button>
    {bench[s]&&<button onClick={()=>ctx.tune(bench[s]!)} aria-label={eligible.length===1?"数值辅助":tuneName(s)+"数值辅助"}>
      <Settings2/>精调数值</button>}
  </div>)}</div>;
}

function Inspect({b,id,redraw}:{b:TestBike;id:string;redraw:()=>void}){
  const inspect=b.inspect,active=inspect.get(id);
  const explosion=useView(v=>v.explosion);
  const [,refresh]=useReducer(n=>n+1,0);
  const show=()=>{b.draw();refresh();redraw()};
  const change=(key:keyof typeof active,n=1)=>{inspect.set(id,key,active[key]?0:n);show()};
  const note=inspect.reason(id);
  const frames=[["assembly","整车",Boxes],["local","局部",Focus],["part","单件",Box]] as const;
  return <>
    <div className="gb-tabs gb-levels">
      {frames.map(([level,title,Icon])=><button key={level} aria-pressed={b.frame.level===level}
        onClick={()=>{b.scope?.frame(level);refresh();redraw()}}><Icon/>{title}</button>)}
    </div>
    <div className="gb-row gb-angles" aria-label="观察角度">
      {([["side","正侧"],["front","斜前"],["rear","侧后"],["joint","接合处"]] as const).map(([direction,label])=>
        <button key={direction} aria-pressed={b.frame.camera==="auto"&&b.facing===direction}
          onClick={()=>{b.scope?.frame(b.frame.level,direction);refresh()}}>{label}</button>)}
    </div>
    {inspect.canEdit(id)&&<div className="gb-detail">
      <div className="gb-row">
        <button aria-pressed={!!active.glass} onClick={()=>change("glass")}><Glasses/>透明</button>
        <button aria-pressed={!!active.section} onClick={()=>change("section",50)}><Slice/>剖切</button>
        <button aria-pressed={!!active.hidden} onClick={()=>change("hidden")}><EyeOff/>{active.hidden?"显示":"隐藏"}</button>
      </div>
      {!!active.section&&<input type="range" aria-label="剖切位置" value={active.section} min={1} max={99}
        onChange={e=>{inspect.set(id,"section",+e.target.value,false);show()}}/>}
      {!explosion&&<div className="gb-row">
        <button disabled={!!note} onClick={()=>change("apart")}><Layers2/>{active.apart?"沿轴归位":"沿轴移出"}</button>
        <button disabled={!inspect.canUndo} onClick={()=>{inspect.undo();show()}}><Undo2/>撤销</button>
      </div>}
      {note&&!explosion&&<small>{note}</small>}
    </div>}
    {inspect.connection(id)&&<small>{inspect.connection(id)}</small>}
  </>;
}

export function PartCard({p,ctx}:{p:Picked;ctx:Actions}){
  const {index,b,plan,guide,move}=ctx;
  const id=p.id,origin=host(b,id);
  const part=b.parts.find(v=>v.partId===id);
  const isAddon=p.key.startsWith("gear.");
  const assembly=index.inv.jobs.find(j=>j.id===p.key);
  const detail=part&&benchFor(part,plan.slots);
  const station=p.station??(detail?stationOf(detail.id):undefined);
  const group=related(station,b.s.soft);
  const internal:Cut|undefined=station==="disc"?"brake":station==="fork"||station==="shock"?"shock":
    station==="cassette"||station==="hub"?"hub":station==="headset"||station==="rim"?"bearing":
    station==="crank"||station==="chain"||station==="shift"?"chain":undefined;
  const zone=station==="rack"?"rack":station==="disc"?"cockpit":station==="fork"||station==="shock"?"link":
    station==="tube"||station==="rim"||station==="hub"?"wheel":station==="cassette"||station==="crank"||station==="chain"||station==="shift"?"drive":zoneOf(p.key);
  const practice=jobs.filter(j=>group.includes(j.station));
  const ids=[id,origin,part?.baseId].filter(Boolean);
  const info=knowledge.find(k=>k.partId===id)??knowledge.find(k=>k.partId===origin||k.partId===part?.baseId);
  const guides=mechanicalGuides.filter(g=>g.steps.some(s=>s.highlightPartIds.some(i=>ids.includes(i))));
  const metric:ToolTab|undefined=station==="tube"||station==="fork"&&canTune("fork",b)||station==="shock"?"tyre":
    station==="seat"||station==="headset"?"fitting":["crank","chain","shift","cassette"].includes(station??"")?"gear":undefined;
  return <>
    <div className="gb-part">
      <small>{p.section}</small>
      <h2>{p.name}</h2>
      {p.term&&<span lang="en">{p.term}</span>}
      {p.spec&&<p>{p.spec}</p>}
    </div>
    <div className="gb-row ds-actions">
      <button onClick={()=>ctx.design({mode:"design",zone,part:id})}><PenTool/>自由设计</button>
      {internal&&<button onClick={()=>ctx.design({mode:"inside",zone,cut:internal,part:id})}><Microscope/>{cuts[internal]}内部</button>}
    </div>
    <Adjustments ctx={ctx} group={group}/>
    <div className="gb-row gb-links">
      {assembly&&<button aria-label={"拆装"+assembly.title.split(" · ")[0]} onClick={()=>move("装车",p.key)}><Wrench/>拆装</button>}
      <button onClick={()=>move("配车",p.key||undefined)}><Boxes/>{isAddon&&!id?"加装货架":"配车"}</button>
      {metric&&<button onClick={()=>ctx.tools(metric)}><Scan/>{metric==="gear"?"齿比":metric==="tyre"?"气压":"尺寸"}</button>}
    </div>
    {id&&!isAddon&&<Inspect b={b} id={id} redraw={ctx.redraw}/>}
    {!!practice.length&&<section><h3>相关故障 <span>独立练习</span></h3>
      <JobList list={practice} ctx={ctx}/></section>}
    {!!guides.length&&<section><h3>检修流程</h3>
      {guides.map(g=><button key={g.guideId} className="gb-link" onClick={()=>guide(g.guideId)}>{g.titleZh}<ChevronRight/></button>)}</section>}
    {info&&!(isRoad(plan.slots)&&roadPart(id,plan.slots))&&<details className="gb-reader">
      <summary>构造与保养</summary><KnowledgeCard info={info as PartKnowledgeEntry}/></details>}
  </>;
}

export function JobList({list,ctx}:{list:Job[];ctx:Actions}){
  return <div className="gb-list">{list.map(j=><button key={j.id} aria-label={"接单"+j.name} onClick={()=>ctx.begin(j)}>
    <span><b>{j.name}</b><small>{j.brief}</small></span>{ctx.service.results.has(j.id)?<small>已复查</small>:<ChevronRight/>}</button>)}</div>;
}

const compact=(s:string)=>s.toLowerCase().replace(/\s+/g,"");
const aliases:Partial<Record<Station,string>>={shift:"变速 跳链 变不动",disc:"刹车 制动 蹭碟 磨碟",tube:"胎压 补胎 扎胎 漏气",
  rim:"辐条 偏摆",headset:"车头 把立 转向",cassette:"拆飞 塔基",hub:"千斤 轴承",seat:"坐高 坐垫 座垫",fork:"避震 气压",shock:"避震 气压"};
const matches=(q:string,...fields:(string|undefined)[])=>fields.some(t=>!!t&&compact(t).includes(q));
export function SearchResults({ctx,query}:{ctx:Actions;query:string}){
  const [category,filter]=useState("");
  const q=compact(query);
  const all=ctx.index.items;
  const sections=[...new Set(all.map(p=>p.section))];
  const found=all.filter(p=>matches(q,p.name,p.term,p.id,p.section,p.spec,p.station&&aliases[p.station]))
    .sort((a,b)=>Number(matches(q,b.name,b.term))-Number(matches(q,a.name,a.term)));
  const list=found.filter(p=>!category||p.section===category);
  const work=q?jobs.filter(j=>matches(q,j.name,j.brief,titles[j.station],aliases[j.station])):[];
  const related=new Set(mechanicalSymptoms.filter(s=>matches(q,s.titleZh,...s.possibleCauses.map(c=>c.causeZh)))
    .flatMap(s=>s.possibleCauses.map(c=>c.recommendedGuideId)));
  const steps=q?mechanicalGuides.filter(g=>matches(q,g.titleZh)||related.has(g.guideId)):[];
  return <>
    {!category&&!!work.length&&<section><h3>可动手的故障 · {work.length}</h3><JobList ctx={ctx} list={work}/></section>}
    <section>
      <h3>本车零件 · {list.length}</h3>
      <div className="gb-chips">{["",...sections].map(s=><button key={s} aria-pressed={s===category}
        onClick={()=>filter(s)}>{s||"全部"}</button>)}</div>
      <div className="gb-list">{list.map(p=><button key={p.id} aria-label={"查看"+p.name} onClick={()=>ctx.pick(p)}>
        <span><b>{p.name}</b>{p.term&&<small>{p.term}</small>}</span><ChevronRight/></button>)}</div>
      {!list.length&&<p>当前范围没有匹配的零件。</p>}
    </section>
    {!category&&!!steps.length&&<section><h3>检修流程 · {steps.length}</h3>{steps.map(g=>
      <button key={g.guideId} className="gb-link" onClick={()=>ctx.guide(g.guideId)}>{g.titleZh}<ChevronRight/></button>)}</section>}
  </>;
}

export function Finish({b}:{b:TestBike}){
  const [zone,area]=useState<"all"|"frame"|"fork"|"rim">("all");
  const [,refresh]=useReducer(n=>n+1,0);
  const paint=b.paint;
  const update=()=>{b.draw();refresh()};
  return <>
    <div className="gb-tabs">{(["all","frame","fork","rim"] as const).map((id,i)=><button key={id}
      aria-pressed={zone===id} onClick={()=>area(id)}>{["整车","车架","前叉","轮圈"][i]}</button>)}</div>
    <div className="gb-finish">{finishSchemes.map(s=><button key={s.id}
      aria-pressed={zone==="all"?Object.values(paint.current).every(v=>v===s.id):paint.current[zone]===s.id}
      onClick={()=>{paint.compare=false;paint.set(s.id,zone==="all"?undefined:zone);update()}}>
      <span>{[s.frame,s.fork,s.rim].map((c,i)=><i key={i} style={{background:c}}/>)}</span>{s.name}</button>)}</div>
    <button aria-pressed={paint.compare} onClick={()=>{paint.compare=!paint.compare;update()}}>{paint.compare?"返回自选配色":"对照原始材质"}</button>
    <small>配色仅在本次浏览中保留。</small>
  </>;
}
