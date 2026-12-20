import {useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import {ArrowLeft,Check,Wrench} from "lucide-react";
import {L2SubsystemRegistry} from "../../engine/subsystems";
import {matchesBike} from "../../rideTuning";
import {openBench,patch,useView} from "../../state";
import {BenchTabs,BenchTools,type Tab} from "../../ui/BenchPanel";
import {benchNames,cancelReturn} from "../../ui/benchActions";
import {PrecisionScene} from "./PrecisionScene";
import {bench,byStation} from "./jobs";
import {interlock,spec} from "./service";
import type {Station} from "./model";
import type {GarageProps} from "./Garage";

export const stationOf=(id:string)=>(Object.keys(bench) as Station[]).find(k=>bench[k]===id);
export function adjust({b,service:s,plan}:GarageProps,id:string){
  if(s.work&&interlock(s.work))return;
  openBench(id);
  const draft=s.work?.live?spec(s.work,plan,b.config.tune):undefined;
  if(draft&&draft.id===id)patch({l2Params:{...useView.getState().l2Params,...draft.fields}});
}
export function closeBench(){
  cancelReturn();
  const {highlight,guide}=useView.getState();
  patch({bench:"",detail:"",l2ParamsPreset:undefined,cameraPreset:undefined,
    cameraId:guide?highlight[0]??"":"",spread:0,focus:useView.getState().focus+1});
}
type Props=GarageProps&{change:()=>void;applied?:()=>void};
export function Precision(props:Props){
  const {b,plan,service:s,move,change,applied}=props;
  const id=useView(v=>v.bench),guide=useView(v=>!!v.guide);
  const [tab,choose]=useState<Tab>("动手调");
  const [big,expand]=useState(false),[pins,mark]=useState(true);
  const [error,message]=useState("");
  const container=b.canvas.parentElement!.parentElement!;
  const d=L2SubsystemRegistry.find(t=>t.id===id&&t.availableWhen(plan.slots));
  const compatible=useView(v=>!v.bench||matchesBike(v.bench,v.l2Params,v.slotSelection));
  const station=stationOf(id);
  useLayoutEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();if(big)expand(false);else closeBench()}
    };
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[big]);
  useLayoutEffect(()=>{choose("动手调");mark(true);expand(false);message("")},[id]);
  if(!d||!station)return null;
  const manual=()=>{
    closeBench();
    if(!s.work)s.start(b,plan,byStation(station)[0],true);
    change();
  };
  const save=(to:"试骑"|"整车",teeth?:number)=>{
    cancelReturn();
    const v=useView.getState();
    if(v.guide||v.bench!==id||!s.precision(b,plan,id,v.l2Params,teeth)){
      message("这次改动未应用，检查制式与当前复装状态。");return;
    }
    closeBench();
    if(to==="试骑")move("试骑");
    else {applied?.();change()}
  };
  const side=!guide&&!big?<aside className="gb-side gb-panel gb-precision-panel tb-zone" aria-label="精调设置">
    <div className="tb-side"><BenchTabs key={id} bench={d} tab={tab} choose={choose} guide={false}/></div>
    <div className="gb-commit">
      {error&&<p role="status">{error}</p>}
      <button title="回到动手调校，保留工位原有设置" onClick={manual}><Wrench/>动手调校</button>
      <button disabled={!compatible} onClick={()=>save("整车")} className="v5-cta"><Check/>应用到本车</button>
    </div>
  </aside>:null;
  return <>
    <div className="tb-zone gb-precision" data-pins={pins} data-big={big}>
      <PrecisionScene b={b} bench={d}/>
      <div className="gb-precise-head">
        <button aria-label="退出精调" onClick={closeBench}><ArrowLeft/>{guide?"看整车":s.work?"回工位":"返回"}</button>
        <div className="tb-switch">{guide?"步骤演示":s.work?"本车调校":"精调"} · {benchNames[id]}</div>
      </div>
      <BenchTools bench={d} pins={pins} showPins={()=>mark(!pins)} big={big} enlarge={()=>expand(!big)}
        ride={(_,teeth)=>save("试骑",teeth)}/>
    </div>
    {side&&createPortal(side,container)}
  </>;
}
