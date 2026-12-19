import {useState} from "react";
import {Warehouse,Check,ChevronRight,Save} from "lucide-react";
import {addBike,loadGarage,saveGarage,setActiveBike} from "../../utils/garageStorage";
import {namedBuild,type Plan} from "./plans";
import {measure} from "./catalog";

export function Garage({plan,activate}:{plan:Plan;activate:(p:Plan)=>void}){
  const [garage]=useState(()=>loadGarage());
  const [name,set]=useState("");
  const [error,warn]=useState("");
  const current=garage.bikes.find(b=>b.id===garage.activeBikeId);
  const nextName=plan.family+" "+(garage.bikes.length+1);
  function save(){
    saveGarage(addBike(garage,name.trim()||nextName,plan.slots,plan));
    activate(plan);
  }
  function restore(id:string){
    const bike=garage.bikes.find(v=>v.id===id),next=bike&&namedBuild(bike);
    if(!next){warn("这辆车的配置无法载入，已保留当前方案。");return}
    saveGarage(setActiveBike(garage,id));activate(next);
  }
  return <details className="eq-garage">
    <summary><Warehouse/>我的爱车 <small>{current?.nameZh??"另存为新车"}</small></summary>
    <div className="eq-register">
      <input aria-label="车辆名称" placeholder={nextName} value={name} maxLength={38} onChange={e=>set(e.target.value)}/>
      <button onClick={save}><Save/> 保存为新车</button>
    </div>
    <p>保存主件、附件和装载量。选一辆车可恢复它保存时的方案。骑手、路况和调校按车独立记录。</p>
    {error&&<div role="status">{error}</div>}
    <div className="eq-list">{garage.bikes.map(b=>{
      const original=namedBuild(b),isActive=b.id===current?.id;
      return <button key={b.id} onClick={()=>restore(b.id)} title={"恢复 "+b.nameZh}>
        {isActive&&<Check/>}<span>{b.nameZh}</span>
        {original&&<small>{original.family} · {measure(original.kit).count} 件</small>}<ChevronRight/>
      </button>;
    })}</div>
  </details>;
}
