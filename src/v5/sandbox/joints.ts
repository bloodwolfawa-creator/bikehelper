import {clamp} from "../physics";
import type {Design} from "../design/geometry";
import {cn,sides,type Build,type Grip,type Inventory,type Tool} from "./kit";

// q is the signed number of turns from first seating. Before seating,
// pitch sets the axial gap. Beyond seating a lumped torsional spring
// converts wrench rotation into torque and then into clamp load.
export type Joint={
  id:string;host:string;drive:Tool;size:number;diameter:number;pitch:number;
  threads:number;target:number;hand:1|-1;yieldAt:number;stiffness:number;
};
export function joints(parts:Inventory,d:Design,build:Build){
  const map=new Map<string,Joint>();
  const bolt=(id:string,name:string,host:string,size:number,target:number,diameter=6,pitch=1,threads=8,
    drive:Tool="hex",hand:1|-1=1)=>{
    const p=parts.get(host)!;
    map.set(id,{id,host,drive,size,diameter,pitch,threads,target,hand,yieldAt:target*1.56,stiffness:target/.17});
    if(!parts.has(id))parts.set(id,{id,name,host,cut:p.cut,zone:p.zone,size:"M"+diameter+" × "+pitch,family:"M"+diameter});
  };
  bolt("postBolt","座管夹螺栓","seatClamp",4,5,5,.8);
  bolt("saddleBolt","座弓夹紧螺栓","post",5,10);
  for(const side of sides){
    const label=cn(side),host=side+"Caliper";
    for(const i of [0,1])bolt(host+i,label+"夹器"+(i?"下":"上")+"螺栓",host,5,7);
    if(!build.quick)bolt(side+"Axle",label+"桶轴",side==="front"?"lowers":"swing",6,12,12,1.5,7);
  }
  bolt("lockring","飞轮锁环","cassette",0,40,30,1,5,"socket");
  if(d.cogs.length>1)bolt("clamp","变速夹线螺栓","derailleur",4,6,5,.8);
  return map;
}
export function jointState(j:Joint,q=.17){
  const engagement=clamp(1+Math.min(q,0)/j.threads,0,1);
  const clearance=Math.max(0,-q*j.pitch);
  const torque=Math.max(0,q*j.stiffness);
  const load=1000*torque/(.2*j.diameter);
  return {q,clearance,engagement,load,torque,held:torque>j.target*.12,over:torque>j.yieldAt};
}
export function fit(grip:Grip,drive:Tool,size:number){
  if(grip.tool!==drive&&!(grip.tool==="torque"&&drive==="hex"))return "接触面不匹配，力没有传入。";
  if(size&&grip.size!==size){
    const large=grip.size>size;
    return (drive==="wrench"||drive==="nipple"?!large:large)?"开口与工具尺寸不合，无法就位。":"工具在接触面打滑，零件没有转动。";
  }
}
export function rotate(j:Joint,before:number,turns:number,g:Grip){
  const sign=Math.sign(turns)*j.hand;
  const target=g.tool==="torque"?g.limit:j.target;
  const overturn=target/j.stiffness;
  // Free turns and loaded turns have very different mobility. A normal
  // tightening pull ends at the first stiff stop. Another pull can overload.
  let q=before+turns*j.hand;
  if(sign>0&&q>0){
    const extra=q-Math.max(0,before);
    q=Math.max(0,before)+extra*.15;
    if((g.tool==="torque"||before<overturn-.0001)&&q>=overturn)q=Math.max(before,overturn);
  }
  return +clamp(q,-j.threads,j.yieldAt/j.stiffness*1.35).toFixed(4);
}
