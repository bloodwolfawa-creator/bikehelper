import { Matrix4, Quaternion, Vector3 } from "three";
import { insideDownTube, insideStay, roadSurface } from "../../assets/head/geometry/roadCockpit";
import { roadControls } from "../../assets/head/geometry/roadControls";
import { roadBar } from "../../data/road";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import { RD_STOP_DIR } from "../../engine/bike";
import { mountedStop } from "../../assets/systems/drive/rear";
import { FD_CABLE_END, ROAD_FD_CABLE_END } from "../../engine/variants/drivetrainFront";
import { HEAD, downTube, controlSeat } from "../../engine/frameDatums";
import { arcRing, Fabricator, palette, partMaterial, v } from "../../engine/geometry";
import type { Unit } from "../../engine/sceneTypes";
import type { Body } from "./body";
import type { Item } from "./systems";
import type { Part } from "../foundation/contracts";

export const cable = (id:string) => ["shifter_cable","shifter_left_cable","dropper_remote"].includes(id);
const H = HEAD[1];
const { graphite, steel, rubber } = palette;

// One indexed control per installed cable. The two left clamps occupy
// distinct seats when a double and a remote are installed together.
function cockpit(id:string) {
  const remote=id==="dropper_remote", right=id==="shifter_cable", s=right?1:-1;
  const at=controlSeat(id);
  const outlet:Vec3=[at[0]+.062,at[1]-.057,at[2]-s*.044];
  return {remote,right,s,at,outlet};
}
function roadPaddle(part:AssemblyPart,barWidth:number){
  const s=part.partId==="shifter_cable"?1:-1;
  const at=roadControls(s,barWidth).paddle;
  const f=new Fabricator();
  const p=(x:number,y:number,z:number):Vec3=>[at[0]+x,at[1]+y,at[2]+s*z];
  f.rod(p(-.014,0,0),p(.020,0,0),.011,steel,.011,12);
  const paddle=roadSurface([
    [-.003,.014,-.007,.009],[.011,.018,-.005,.011],[.035,.022,.002,.010],
    [.049,.024,-.002,.012],[.065,.023,-.007,.013],[.087,.016,-.014,.013],
    [.105,.009,-.019,.012],[.110,.005,-.015,.009],[.112,-.003,-.010,.004]
  ],false,(d,x,z)=>[x,-d,z-s*.10*d]);
  f.add(paddle.mesh,at,graphite);
  for(let i=0;i<4;i++){
    const points=Array.from({length:8},(_,j)=>v(paddle.at(.50+i*.069,-s*(.82+j*.21))).add(v(at)).toArray());
    f.cable(points,.00135,steel,9);
  }
  return controlUnit(part,f,at,new Vector3(1,0,0));
}

// Front/rear selection moves only the corresponding paddle. The anchor's
// parent supplies steering. Brake pull remains a separate hinge about Z.
export function roadShiftPaddles(body:Body,offsets:Map<string,Matrix4>){
  const g=body.drive.gearing;
  if(!g?.shifting)return;
  const left=g.ringTarget!==g.ring;
  const id=left?"control/shifter_left_cable":"control/shifter_cable";
  const phase=Math.min(1,g.progress/.56);
  if(phase>0 && phase<1)offsets.set(id,new Matrix4().makeRotationX(
    (left?-.36:.36)*Math.sin(Math.PI*phase)**2));
}

export function controlItem(part:AssemblyPart,road=false,barWidth=400):Item {
  const id=part.partId;
  if(road&&id!=="dropper_remote")return roadPaddle(part,barWidth);
  const {remote,right,at,s,outlet}=cockpit(id);
  const f=new Fabricator();
  const z=new Vector3(-.19,.15,s).normalize();
  const axis=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),z);
  const p=(x:number,y:number,d:number):Vec3=>[at[0]+x,at[1]+y,at[2]+d*s];
  const width=remote?.014:.02;
  const ring=arcRing(.033,.0248,.2,-Math.PI/2);
  // Rotate only the clamp, keeping both thumb paddles beneath the bar.
  const y=new Vector3(0,1,0).applyQuaternion(axis);
  f.prism(ring,width,v(at),z,y,graphite,.00045);
  f.rod(p(-.008,-.03,-.01),p(.012,-.03,-.01),.0045,steel,.0045,6);
  f.beam(p(.001,-.024,0),p(.012,-.049,0),.02,width,graphite,.002);
  f.oval(p(.012,-.052,0),remote?[.023,.016,.019]:[.033,.024,.025],rubber);
  f.rod(p(.012,-.047,-.016),p(.012,-.047,.021),.008,steel,.008,8);
  const arm=remote?-.07:-.049;
  f.beam(p(.012,-.059,0),p(arm,-.084,.014),.013,.015,graphite,.002);
  f.beam(p(arm+.007,-.082,.014),p(arm-.013,-.087,.018),.019,.026,rubber,.003);
  for(let i=-1;i<=1;i++)f.bar(p(arm-.011,-.097,.018+i*.006),p(arm+.005,-.093,.018+i*.006),.002,.002,steel);
  if(right)f.beam(p(.028,-.064,.01),p(.053,-.089,.023),.015,.024,graphite,.003);
  const boss=p(.027,-.048,-.012);
  f.rod(boss,outlet,.009,steel,.007,16);
  for(let i=0;i<4;i++){
    const a=v(boss).lerp(v(outlet),.45+i*.12),b=a.clone().lerp(v(outlet),.18);
    f.rod(a.toArray(),b.toArray(),.0104,remote?"#258998":graphite);
  }
  return controlUnit(part,f,at,z);
}
function controlUnit(part:AssemblyPart,f:Fabricator,at:Vec3,z:Vector3):Item {
  const id=part.partId;
  const mesh=f.finish(id,partMaterial("derailleurBody"));
  mesh.geometry.translate(-at[0],-at[1],-at[2]);
  mesh.geometry.computeBoundingBox();
  mesh.position.fromArray(at);
  const box=mesh.geometry.boundingBox!, bounds=box.clone().translate(mesh.position);
  const unit:Unit={mesh,id,box,origin:at,major:[0,0,0],minor:[0,0,0],materials:[mesh.material]};
  const world = new Matrix4().makeTranslation(...at).toArray();
  const anchor:Part={partId:"control/"+id,parentId:null,hostId:id,space:"bike",
    assembly:part.systemId,slotId:part.slotId,variantId:part.variantId??null,
    world,local:world,rest:world,pivotLocal:[0,0,0],axisLocal:z.toArray(),mates:[],dependsOn:[],
    visibleBox:{min:bounds.min.toArray(),max:bounds.max.toArray()},
    source:{ref:"BikeHelper V4 cockpit controls",accuracy:"fixture",license:"MIT-Original",
      rights:{view:"yes",adapt:"yes",redistribute:"yes"},difference:"按当前车把安装位置绘制，操纵行程未标定。"}};
  return {unit,anchor,part};
}

// Start/end are the world origins of the two mounted anchors. The path
// starts at the barrel and ends on the derailleur stop or seat tube port.
export function controlLines(body:Body) {
  return body.items.filter(i=>cable(i.unit.id)).map(({unit,anchor})=>{
    const {remote,right,s,outlet:barrel}=cockpit(unit.id);
    const road=body.selection["bike.type"]==="road"&&!remote;
    const outlet=road?roadControls(s,roadBar(body.selection)).outlet:barrel;
    const endId=remote?body.rearHost:right?"rear_derailleur":"front_derailleur";
    const endpoint=body.anchors.find(a=>a.partId===endId);
    if(!endpoint)throw Error("Missing cable stop "+endId);
    // The housing exits the underside of the tape and follows the head tube.
    const points:Vec3[]=road?
      [outlet,[.89,H+.101,s*.213],[.901,H+.027,s*.196],[.888,H-.041,s*.162]]:
      [outlet,[outlet[0]+.056,outlet[1]-.02,outlet[2]-.05*s]];
    if(road){
      points.push([.838,H-.101,s*.091],...insideDownTube(s*.019));
      if(right)points.push(...insideStay(s),[-1.188,.868,.204]);
      else points.push([-.255,.823,.007],[-.244,.908,.034],ROAD_FD_CABLE_END.toArray());
    }else if(remote){
      points.push([1.015,H+.018,-.155],[.89,H-.055,-.124],
        ...[.88,.71,.53,.35,.19].map(t=>downTube(t,-.105+t*.018)),
        [-.23,.886,-.098],[-.325,.9,-.095],[-.38,.94,-.086]);
    }else if(right){
      points.push([1.035,H+.047,.205],[.98,H-.032,.122]);
      points.push([.843,H-.092,.097],
        ...[.863,.67,.5,.36,.26].map(t=>downTube(t,.123-.027*t)),
        [-.22,1.03,.123],[-.373,.916,.15],[-.56,.863,.162],[-.84,.875,.186],
        [-1.06,.91,.196],[-1.17,.902,.211]);
    }else{
      points.push([1.047,H+.055,-.201],[1.031,H-.021,-.073],[.99,H-.064,.033],[.88,H-.132,.095]);
      points.push(...[.84,.64,.46,.31].map(t=>downTube(t,.1-.024*t)),FD_CABLE_END.toArray());
    }
    if(right)points.push(mountedStop.clone().addScaledVector(RD_STOP_DIR,.117).toArray(),
      mountedStop.clone().addScaledVector(RD_STOP_DIR,.038).toArray());
    const stem=road?body.anchors.find(a=>a.partId==="handlebar_grips"):undefined;
    return {side:remote?"dropper":right?"right-shifter":"left-shifter",
      from:stem?.partId??anchor.partId,to:endId,
      start:stem?new Vector3().fromArray(stem.world,12).toArray():unit.origin,
      end:new Vector3().fromArray(endpoint.world,12).toArray(),points};
  });
}
