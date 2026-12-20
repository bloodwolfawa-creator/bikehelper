import {lazy,Suspense,useEffect,useMemo,useState} from "react";
import {ArrowUpRight} from "lucide-react";
import {AssemblyResolver} from "../../data/assembly";
import {mergeChecklists,mergeGuides,mergeSymptoms,mergeTopics} from "../../data/knowledge";
import {navigate,useView} from "../../state";
import {RepairPanel,InspectionPanel,PrinciplePanel} from "../../ui/Panels";
import {TopicEntryCard,TopicPanel} from "../../ui/Topics";
import {loadSafetyData} from "../../ui/safety/dataBridge";
import type {SafetyData} from "../../ui/safety/types";
import type {GarageProps} from "./Garage";
import type {BikeIndex,Picked} from "./catalog";

const Tools=lazy(()=>import("../../ui/tools").then(m=>({default:m.ToolsHubPanel})));
export type ToolTab="tyre"|"gear"|"fitting"|"garage";
const sections=[[1,"排故"],[2,"检查表"],[3,"原理"],[0,"专题"]] as const;

export function Reference({index,pick,activate,start,b}:{index:BikeIndex;b:GarageProps["b"];pick:(part:Picked)=>void;
  activate:GarageProps["activate"];start:ToolTab}){
  const mode=useView(v=>v.mode),topic=useView(v=>v.topic),slots=useView(v=>v.slotSelection);
  const marked=useView(v=>v.highlight);
  const [safety,data]=useState<SafetyData|null>(null);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let live=true;
    loadSafetyData().then(s=>{if(live)data(s)}).catch(()=>{if(live)fail(true)});
    return ()=>{live=false};
  },[]);
  const parts=useMemo(()=>AssemblyResolver(slots),[slots]);
  const guides=useMemo(()=>mergeGuides(safety?.guides??[]),[safety]);
  const symptoms=useMemo(()=>mergeSymptoms(safety?.symptoms??[]),[safety]);
  const checklists=useMemo(()=>mergeChecklists(safety?.checklists??[]),[safety]);
  const topics=useMemo(()=>mergeTopics(safety?.topics??[]),[safety]);
  const hit=marked.map(index.resolve).find(p=>!!p);
  if(mode===5)return <Suspense fallback={<p>工具加载中…</p>}><Tools fit={b.config.fit} start={start} onActivate={activate}/></Suspense>;
  return <div className="gb-reference">
    <nav className="gb-tabs" aria-label="检修资料">
      {sections.map(([id,name])=><button key={id} aria-pressed={mode===id} onClick={()=>navigate(id)}>{name}</button>)}
    </nav>
    {failed&&<p role="status">暂时无法载入安全资料，机械内容仍可用。</p>}
    {hit&&<button className="gb-link" onClick={()=>pick(hit)}>在本车查看 · {hit.name}<ArrowUpRight/></button>}
    <div className="gb-reader">
      {topic?<TopicPanel {...{parts,topics,guides,symptoms,checklists,safety}}/>:
        mode===1?<RepairPanel {...{guides,symptoms}}/>:
        mode===2?<InspectionPanel {...{parts,checklists,safety}}/>:
        mode===3?<PrinciplePanel {...{parts,guides}}/>:<TopicEntryCard {...{parts,topics}}/>}
    </div>
  </div>;
}
