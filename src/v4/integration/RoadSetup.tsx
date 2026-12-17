import { useEffect, useState } from "react";
import { Focus } from "lucide-react";
import { SwappableSlotRegistry } from "../../data/assembly";
import {
  isRoad, roadCogs, roadKeys, roadLabel, roadOptions, roadRollout, roadSelection,
  type RoadOption, ROAD_RINGS,
} from "../../data/road";
import { useView } from "../../state";
import type { Bike } from "./Bike";

type Selection=Record<string,string>;
const options:Record<RoadOption,{name:string;unit:string;lens:"cassette"|"rim"|"hoods"}>={
  "road.cassette":{name:"飞轮",unit:"T",lens:"cassette"},
  "road.rim":{name:"框高",unit:"mm",lens:"rim"},
  "road.width":{name:"胎宽",unit:"C",lens:"rim"},
  "road.bar":{name:"把宽",unit:"mm",lens:"hoods"},
};
const kits:[string,Selection][]=[
  ["原厂",roadSelection],
  ["爬坡",{...roadSelection,"road.rim":"30","road.width":"28"}],
  ["平路",{...roadSelection,"road.cassette":"30","road.rim":"60","road.width":"25","road.bar":"380"}],
  ["长途",{...roadSelection,"road.cassette":"32","road.rim":"30","road.width":"32","road.bar":"420"}],
];
const match=(a:Selection,b:Selection)=>roadKeys.every(k=>a[k]===b[k]);
const anchors:Record<string,string>={
  "slot.rear_frame":"frame_main","slot.fork":"fork_rigid_carbon",
  "slot.drivetrain_front":"crankset_2x","slot.drivetrain_rear":"cassette_12s",
  "slot.brakes":"brake_caliper_front","slot.wheelset":"wheel_rear_rim_hub","slot.seatpost":"seatpost_clamp",
};

export function RoadSetup({bike:b,ride}:{bike:Bike;ride:()=>void}){
  const baseline=useView(s=>s.slotSelection);
  const [draft,set]=useState(baseline);
  const [pending,wait]=useState(false);
  const actual=b.body!.selection;
  const blocked=pending||b.busy||b.shifting;
  const fitted=!b.frame.progress&&b.frame.level==="assembly"&&!b.inspect.detached;
  const dirty=!match(draft,baseline);
  const comparing=b.comparing;
  const shown=pending?draft:actual;
  const ratio=ROAD_RINGS[1]/roadCogs(shown)[0];
  const distance=ratio*roadRollout(shown);
  // A preview is local to this sheet. Navigating away always leaves the
  // installed equipment and its tuning intact unless the user applied B.
  useEffect(()=>()=>{if(b.comparing&&isRoad(useView.getState().slotSelection))void b.compare()},[b]);
  async function display(next:Selection,keepDraft=false){
    if(blocked)return;
    if(!keepDraft)set(next);
    if(match(actual,next))return;
    wait(true);
    try{await b.compare(match(next,baseline)?undefined:next)}
    finally{wait(false)}
  }
  function apply(start=false){
    if(blocked)return;
    if(comparing)b.applySwap();
    if(start&&!b.comparing&&fitted){
      b.stop();b.view();
      if(!b.riding)b.toggleDrive();
      ride();
    }
  }
  async function undo(){
    wait(true);
    try{await b.undoSwap();set(useView.getState().slotSelection)}
    finally{wait(false)}
  }
  return <div className="iv-road-build">
    <div className="iv-build-title"><h3>公路车配置</h3>
      <span role="status">{pending?"装配中…":comparing?"B · 预览中":"A · 已装车"}</span>
    </div>
    <div className="iv-kit-presets" role="group" aria-label="公路车预设">
      {kits.map(([label,kit])=><button key={label} disabled={blocked}
        aria-pressed={match(shown,kit)} onClick={()=>void display(kit)}>{label}</button>)}
    </div>
    {roadKeys.map(key=>{
      const {name,unit,lens}=options[key];
      return <div key={key} role="group" aria-label={name} className="iv-kit-options">
        <button className="iv-kit-inspect" disabled={blocked||!fitted} aria-label={"近看"+name}
          onClick={()=>b.driveView(lens)}><Focus size={14}/>{name}<small>{unit}</small></button>
        {roadOptions[key].map(value=><button key={value}
          aria-pressed={shown[key]===String(value)} disabled={blocked}
          onClick={()=>void display({...shown,[key]:String(value)})}>
          {key==="road.cassette"?"11–":""}{value}</button>)}
      </div>;
    })}
    <div className="iv-build-stats">
      <div><small>最低齿比</small><output>{ratio.toFixed(2)}</output></div>
      <div><small>轻挡每圈</small><output>{distance.toFixed(2)} m</output></div>
      <button disabled={!fitted||blocked} onClick={()=>b.view()}>看全车</button>
    </div>
    <div className="iv-build-actions">
      {dirty&&<button disabled={blocked} onClick={()=>void display(comparing?baseline:draft,true)}>{comparing?"查看 A":"预览 B"}</button>}
      {comparing&&<button disabled={blocked} onClick={()=>apply()}>应用 B</button>}
      {!comparing&&b.canUndoSwap&&<button disabled={blocked} onClick={()=>void undo()}>撤销换件</button>}
      {fitted&&<button disabled={blocked} className="u2-primary" onClick={()=>apply(true)}>{comparing?"应用并试骑":"试骑当前车"}</button>}
    </div>
    <small>{!fitted?"回到合拢的整车后可以近看和试骑。":comparing?"预览不会写入车库，离开配置页将恢复 A。":"点选规格预览，点左侧名称近看部件。"}</small>
    <div className="iv-road-kit">
      {SwappableSlotRegistry.map(s=><button key={s.slotId} data-u3-pick="" disabled={blocked||comparing}
        onClick={()=>{b.stop();b.select(anchors[s.slotId]);b.level("local");b.view()}}>
        <span>{s.slotId==="slot.rear_frame"?"车架":s.nameZh}</span><strong>{roadLabel(actual,s.slotId)}</strong>
      </button>)}
    </div>
  </div>;
}
