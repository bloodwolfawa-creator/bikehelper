import {isRoad,roadOptions,roadKeys} from "../../data/road";
import {SwappableSlotRegistry} from "../../data/assembly";
import {compatible,quick,sealed,tube,type Plan} from "./plans";

const titles:Record<string,string>={
  "road.width":"胎宽","road.bar":"弯把宽","road.cassette":"飞轮","road.rim":"轮圈框高",
};
const labels:Record<string,string>={
  air_suspension_120mm_boost:"气压叉",coil_fork_100mm:"弹簧叉",rigid_carbon_fork:"硬叉",
  crankset_1x_32t_narrow_wide:"32T 单盘",crankset_2x_36_26t:"36/26T 双盘",single_speed_kit:"单速",
  cassette_11s_11_51t_rd:"11 速",cassette_12s_10_51t_rd:"12 速",hydraulic_disc_2piston_pm:"油压碟刹",
  mechanical_disc_single_piston:"机械碟刹",rigid_seatpost_alloy:"直座管",dropper_post_internal:"升降座管",
};
const places=["slot.fork","slot.drivetrain_front","slot.drivetrain_rear","slot.brakes","slot.seatpost"];
export function Base({plan,change}:{plan:Plan;change:(key:string,value:string,option:string)=>void}){
  const {slots}=plan;
  const qr=slots["slot.wheelset"]===quick,road=isRoad(slots);
  const mismatch=compatible(slots);
  function choices(key:string,name:string,list:[string,string][]){
    return <div className="eq-pick" role="group" aria-label={name} key={key}>
      <div><b>{name}</b></div><div className="eq-choose">
        {list.map(([id,label])=><button key={id} aria-pressed={slots[key]===id} onClick={()=>{
          if(slots[key]!==id)change(key,id,label);
        }}>{label}</button>)}
      </div>
    </div>;
  }
  return <>
    <div className="eq-pick" role="group" aria-label="轮轴制式">
      <div><b>轮轴制式</b><small>{road?"700C":qr?"27.5 英寸":"29 英寸"}</small></div>
      <div className="eq-choose">
        <button disabled={road} aria-pressed={qr} onClick={()=>{if(!qr)change("slot.wheelset",quick,"27.5 英寸快拆")}}>快拆 QR</button>
        <button aria-pressed={!qr} onClick={()=>{if(qr)change("slot.wheelset",tube,"29 英寸桶轴")}}>桶轴 TA</button>
      </div>
      <p>{road?"本套弯把车使用 700C 桶轴叉端与花鼓。快拆轮组可在城市通勤车上体验。":
        qr?"开口叉端 · 快拆杆 · 135 mm 后花鼓。配套的 27.5 英寸轮组带内胎。":"贯通叉端 · 桶轴 · 148 mm 后花鼓。切换制式时整套更换轮组、花鼓与配套叉端。"}</p>
    </div>
    {mismatch&&<div className="eq-warning" role="status">{mismatch}
      <button onClick={()=>change("slot.wheelset",tube,"29 英寸桶轴")}>换配套轮组</button></div>}
    {road?roadKeys.map(k=>choices(k,titles[k],roadOptions[k].map(n=>[String(n),
      k==="road.cassette"?"11–"+n+"T":k==="road.width"?n+"C":n+" mm"]))):
      <>
      {!qr&&choices("slot.wheelset","轮胎系统",[[tube,"有内胎"],[sealed,"真空胎"]])}
      {places.map(id=>{
        const slot=SwappableSlotRegistry.find(q=>q.slotId===id)!;
        return choices(id,slot.nameZh,slot.variants.map(v=>[v.variantId,labels[v.variantId]??v.nameZh]));
      })}
    </>}
    <p className="v5-note">这里的规格组合与挂点仅对应模型。换件会重新装配并回到试骑起点。车架平台可在上方车型菜单中切换。</p>
  </>;
}
