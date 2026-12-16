import { Matrix4, Quaternion, Vector3 } from "three";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import { RD_STOP_DIR } from "../../engine/bike";
import { mountedStop } from "../../assets/systems/drive/rear";
import { FD_CABLE_END } from "../../engine/variants/drivetrainFront";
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
export function controlItem(part:AssemblyPart):Item {
  const id=part.partId;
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
    const {remote,right,s,outlet}=cockpit(unit.id);
    const endId=remote?body.rearHost:right?"rear_derailleur":"front_derailleur";
    const endpoint=body.anchors.find(a=>a.partId===endId);
    if(!endpoint)throw Error("Missing cable stop "+endId);
    const points:Vec3[]=[outlet,[outlet[0]+.056,outlet[1]-.02,outlet[2]-.05*s]];
    if(remote){
      points.push([1.015,H+.018,-.155],[.89,H-.055,-.124],
        ...[.88,.71,.53,.35,.19].map(t=>downTube(t,-.105+t*.018)),
        [-.23,.886,-.098],[-.325,.9,-.095],[-.38,.94,-.086]);
    }else if(right){
      points.push([1.035,H+.047,.205],[.98,H-.032,.122],[.843,H-.092,.097],
        ...[.863,.67,.5,.36,.26].map(t=>downTube(t,.123-.027*t)),
        [-.22,1.03,.123],[-.373,.916,.15],[-.56,.863,.162],[-.84,.875,.186],
        [-1.06,.91,.196],[-1.17,.902,.211],mountedStop.clone().addScaledVector(RD_STOP_DIR,.117).toArray(),
        mountedStop.clone().addScaledVector(RD_STOP_DIR,.038).toArray());
    }else{
      points.push([1.047,H+.055,-.201],[1.031,H-.021,-.073],[.99,H-.064,.033],
        [.88,H-.132,.095],...[.84,.64,.46,.31].map(t=>downTube(t,.1-.024*t)),FD_CABLE_END.toArray());
    }
    return {side:remote?"dropper":right?"right-shifter":"left-shifter",
      from:anchor.partId,to:endId,start:unit.origin,
      end:new Vector3().fromArray(endpoint.world,12).toArray(),points};
  });
}
