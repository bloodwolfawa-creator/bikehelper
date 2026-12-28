import {axleSpec} from "../design/standards";
import {clamp} from "../physics";
import type {Design} from "../design/geometry";
import {cn,pivots,serial,sides,type Build,type Grip,type Inventory,type Tool} from "./kit";

// q is the signed number of turns from first seating. Before seating,
// pitch sets the axial gap. Beyond seating a lumped torsional spring
// converts wrench rotation into torque and then into clamp load.
export type Joint={
  id:string;host:string;drive:Tool;size:number;diameter:number;pitch:number;
  threads:number;length:number;target:number;hand:1|-1;yieldAt:number;stiffness:number;
};
export function joints(parts:Inventory,d:Design,build:Build){
  const map=new Map<string,Joint>();
  const reach:Record<string,number>={postBolt:29,saddleBolt:build.dropper?32:56,saddleFrontBolt:32,remoteBolt:13,dropAnchor:11,capBolt:25,preload:11,clamp:12,triggerBolt:13,leftTriggerBolt:13,fdAnchor:11,
    leftGripBolt:10,rightGripBolt:10,leftPlugBolt:22,rightPlugBolt:22,leftRackBolt:14,rightRackBolt:14,hangerBolt:12,fdMount:18,
    mountBolt:22,mainPivot:69,rockerPivot:76,swingEye:22,rockerEye:22,leftSwingEye:22,leftRockerEye:22,shockEye:60,shockFoot:60};
  const bolt=(id:string,name:string,host:string,size:number,target:number,diameter=6,pitch=1,threads=8,
    drive:Tool="hex",hand:1|-1=1)=>{
    const p=parts.get(host)!;
    const length=reach[id]??(/stemPinch/.test(id)?24:/faceBolt|Caliper|LeverBolt/.test(id)?(id.endsWith("LeverBolt")&&d.bars==="drop"?22:20):/DiscBolt/.test(id)?9:
      /armPinch/.test(id)?21:/ringBolt/.test(id)?parts.has("innerRing")?12:9:/upperBolt|lowerBolt|Foot/.test(id)?18:
      /PadPin/.test(id)?40:/Union/.test(id)?build.mechanical?12:9:Math.round(pitch*threads));
    map.set(id,{id,host,length,drive,size,diameter,pitch,threads,target,hand,yieldAt:target*1.56,stiffness:target/.17});
    if(!parts.has(id))parts.set(id,{id,name,host,cut:p.cut,zone:p.zone,size:"M"+diameter+" × "+Number(pitch.toFixed(2))+" · "+length+" mm",family:"M"+diameter});
  };
  bolt("postBolt","座管夹螺栓","seatClamp",4,5,5,.8);
  if(build.dropper){
    bolt("saddleBolt","座弓后螺栓","post",5,8);
    bolt("saddleFrontBolt","座弓前螺栓","post",5,8);
    bolt("remoteBolt","升降线控夹环螺栓","dropRemote",4,3,5,.8);
    bolt("dropAnchor","升降线控压线螺钉","dropRemote",3,2,4,.7);
  }else bolt("saddleBolt","座弓夹紧螺栓","post",5,10);
  bolt("capBolt","顶盖预紧螺栓","cap",5,2,6,1,11);
  for(const [i,id] of serial("stemPinch",2).entries())bolt(id,"把立夹管螺栓 "+(i+1),"stem",4,5,5,.8,10);
  for(const [i,id] of serial("faceBolt",4).entries())bolt(id,"面盖螺栓 "+(i+1),"face",4,5,5,.8,9);
  for(const [hand,l] of [["left","左"],["right","右"]]){
    if(d.bars==="flat")bolt(hand+"GripBolt",l+"把套锁环螺钉",hand+"Grip",3,2,4,.7,6);
    else bolt(hand+"PlugBolt",l+"把堵膨胀螺栓",hand+"Plug",3,2,4,.7,8);
    bolt(hand+"Pedal",l+"脚踏",hand+"Arm",15,37,14.29,25.4/20,9,"wrench",l==="左"?-1:1);
    // Standard threaded English shell. The drive-side cup is left handed.
    bolt(hand+"Cup",l+"中轴杯","frame",0,40,34.8,25.4/24,11,"bb",l==="左"?1:-1);
    Object.assign(parts.get(hand+"Cup")!,{zone:"drive",cut:"bearing",family:"BSA",size:"BSA · 1.37 × 24 "+(l==="左"?"右旋":"左旋")});
    if(d.suspension!=="rigid")bolt(hand+"Foot",l+"叉底螺栓","lowers",5,7,6,1,10);
    if(d.rack!=="none")bolt(hand+"RackBolt","货架"+l+"固定螺栓","rack",4,5,5,.8);
  }
  if(d.suspension==="full"){
    bolt("mainPivot","摇臂主转轴","linkMount",8,15,12,1.5,8);
    const labels=["上摇臂转轴","右推杆下轴","右推杆上轴","后胆上轴","后胆下轴","左推杆下轴","左推杆上轴"];
    const hosts=["rocker","link","link","rocker","shock","leftLink","leftLink"];
    pivots.forEach((k,i)=>bolt(k,labels[i],hosts[i],6,10,8,1.25,7));
  }
  for(const side of sides){
    const label=cn(side),host=side+"Caliper";
    for(const i of [0,1])bolt(host+i,label+"夹器"+(i?"下":"上")+"螺栓",host,5,7);
    for(const [i,id] of serial(side+"DiscBolt",6).entries())bolt(id,label+"碟片螺钉 "+(i+1),side+"Rotor",25,3.5,5,.8,8,"star");
    bolt(side+"PadPin",label+"来令片销",host,3,2.5,4,.7,5);
    bolt(side+"LeverBolt",label+"刹把夹环螺栓",side+"Lever",d.bars==="drop"?5:4,5,5,.8,9);
    if(build.mechanical)bolt(side+"Union",label+"刹车夹线螺栓",host,5,6);
    else bolt(side+"Union",label+"油管接头",host,8,5,8,.75,7,"wrench");
    if(!build.quick){
      const a=axleSpec(d,false,side==="front");
      reach[side+"Axle"]=a.outer*2;
      bolt(side+"Axle",label+"桶轴",side==="front"?"lowers":"swing",6,12,a.diameter,1.5,7);
    }
  }
  bolt("lockring","飞轮锁环","cassette",0,40,30,1,5,"socket");
  bolt("preload","曲柄预紧盖","leftArm",0,1,20,1,7,"preload");
  for(const [i,id] of serial("armPinch",2).entries())bolt(id,"左曲柄夹紧螺栓 "+(i+1),"leftArm",5,13,6,1,10);
  for(const [i,id] of serial("ringBolt",4).entries())bolt(id,"盘钉 "+(i+1),"chainring",5,12,8,.75,7);
  bolt("hangerBolt","尾钩螺钉","hanger",4,5,5,.8);
  bolt("mountBolt","拨体安装螺栓","derailleur",5,9,10,1,10);
  bolt("upperBolt","导向轮螺栓","cage",3,3,5,.8,6);
  bolt("lowerBolt","张力轮螺栓","cage",3,3,5,.8,6);
  if(d.cogs.length>1){
    bolt("clamp","变速夹线螺栓","derailleur",4,6,5,.8);
    if(d.bars==="flat")bolt("triggerBolt","指拨夹环螺栓","shifter",4,4,5,.8);
    if(parts.has("fd")){
      bolt("fdMount","前拨固定螺栓","fd",5,6);
      bolt("fdAnchor","前拨夹线螺栓","fd",4,6,5,.8);
      if(d.bars==="flat")bolt("leftTriggerBolt","左指拨夹环螺栓","leftShift",4,4,5,.8);
    }
  }
  for(const id of ["fitBottleCage","fitReserveCage"])if(parts.has(id)){
    for(const i of [0,1]){
      const key=id+"Bolt"+i;reach[key]=15;
      bolt(key,parts.get(id)!.name+"螺钉 "+(i+1),id,4,3,5,.8,10);
    }
  }
  if(parts.has("postAdapter")){
    reach.postAdapterBolt=22;
    bolt("postAdapterBolt","后置转接架夹紧螺栓","postAdapter",4,4,5,.8,10);
  }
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
