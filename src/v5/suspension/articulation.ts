import { Group, Matrix4, Mesh } from "three";
import { BB } from "../../engine/frameDatums";
import { Fabricator, palette } from "../../engine/geometry";
import type { Vec3 } from "../../data/schema";
import type { Body } from "../../v4/integration/body";
import { axle, fixedEye, fullLength, horst, movingEye, rearPose, seatStay, stockDesign, tab,
  type Design,type RearPose } from "./kinematics";
import { movableDrive } from "./chain";

type Point={x:number;y:number};
const {alloy,graphite,rubber,steel,brass,bright}=palette;
const at=(p:Point,z:number):Vec3=>[p.x,p.y,z];
const dir=(a:Point,b:Point)=>Math.atan2(b.y-a.y,b.x-a.x);
const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
function move(a:Point,b:Point,theta:number){
  const s=Math.sin(theta),c=Math.cos(theta);
  return new Matrix4().makeRotationZ(theta).setPosition(b.x-c*a.x+s*a.y,b.y-s*a.x-c*a.y,0);
}

function eye(f:Fabricator,p:Point,r:number,half:number){
  f.rod(at(p,-half),at(p,half),r*.74,steel,r*.74,16);
  for(const side of [-1,1]){
    f.sleeve(at(p,side*half-.006),r*1.34,r*.70,.012,graphite);
    f.sleeve(at(p,side*(half+.006)-.002),r*1.12,r*.70,.004,alloy);
    f.rod(at(p,side*(half+.005)),at(p,side*(half+.010)),r,bright,r*.91,20);
    f.bolt(at(p,side*(half+.010)),r*.47,.0015,rubber);
  }
}

// Keep the V4 display-only meshes owned by the original body. The lab mounts
// a separate rocker, shaft and barrel on those two anchors while active.
function fixtures(p:RearPose,half:number){
  const frame=new Fabricator(),rock=new Fabricator();
  eye(frame,p.main,.016,.115);
  // The split seat tube sweeps out to z=±.144. Keep both cheeks
  // outboard and run a continuous pivot spindle between them.
  const cheek=.161;
  eye(frame,p.rocker,.019,cheek+.014);
  eye(frame,fixedEye,.012,.035);
  eye(rock,movingEye,.015,cheek+.014);
  for(const side of [-1,1]){
    const z=side*cheek;
    for(const [pivot,r] of [[p.rocker,.029],[movingEye,.025],[seatStay,.025]] as const){
      rock.sleeve(at(pivot,z-.015),r,.009,.030,graphite);
      rock.sleeve(at(pivot,z+side*.014-.002),r*.89,.010,.004,"#297c87");
    }
    rock.rod(at(movingEye,side*.017),at(movingEye,side*(cheek-.010)),.014,alloy,.017,18);
    frame.rod(at(p.rocker,side*.083),at(p.rocker,side*(cheek-.013)),.023,graphite,.020,18);
    frame.beam(at(tab,side*.023),at(fixedEye,side*.023),.042,.013,alloy,.004);
    frame.beam([BB[0],BB[1],side*.063],at(p.main,side*.063),.050,.020,alloy,.006);
    frame.beam([-.30,1.08,side*.061],at(p.rocker,side*.061),.044,.021,alloy,.005);
    rock.beam(at(p.rocker,z),at(seatStay,z),.043,.024,graphite,.006);
    rock.beam(at(p.rocker,z),at(movingEye,z),.040,.024,graphite,.006);
    rock.beam(at(movingEye,z),at(seatStay,z),.029,.020,"#297c87",.004);
    rock.rod(at(seatStay,z),at(seatStay,side*(half+.025)),.011,steel,.011,16);
    rock.sleeve(at(seatStay,side*(half+.021)-.006),.017,.009,.012,alloy);
    rock.bolt(at(seatStay,side*(half+.028)),.013,.006,bright);
    rock.bolt(at(seatStay,side*(half+.031)),.006,.0015,rubber);
  }
  return [frame.finish("lab.fixed"),rock.finish("lab.rocker")];
}

function damper(){
  const shaft=new Fabricator(),barrel=new Fabricator();
  const rod=(f:Fabricator,x:number,end:number,r:number,color:string,r2=r)=>
    f.rod([x,0,0],[end,0,0],r,color,r2,20);
  shaft.sleeve([0,0,0],.023,.011,.036,alloy);
  rod(shaft,.017,.039,.018,graphite,.014);
  rod(shaft,.039,.201,.0135,bright);
  barrel.sleeve([0,0,0],.021,.009,.035,alloy);
  rod(barrel,-.153,-.018,.041,graphite,.020);
  rod(barrel,-.176,-.061,.042,rubber,.041);
  rod(barrel,-.179,-.158,.043,alloy,.046);
  for(const x of [-.15,-.14,-.075,-.065])rod(barrel,x,x+.004,.044,"#4b9da2");
  rod(barrel,-.186,-.180,.017,"#fe5a22");
  barrel.rod([-.119,.031,0],[-.119,.060,0],.009,brass);
  barrel.rod([-.119,.055,0],[-.119,.067,0],.012,rubber);
  barrel.beam([-.06,.054,0],[-.032,.042,0],.015,.017,"#f1893e",.002);
  barrel.rod([-.058,.028,0],[-.058,.057,0],.012,steel);
  const s=shaft.finish("lab.shaft"),b=barrel.finish("lab.barrel");
  b.position.x=fullLength;
  return [s,b];
}

function remove(m:Mesh){
  m.removeFromParent();m.geometry.dispose();
  for(const material of [m.material].flat())material.dispose();
}

function create(body:Body){
  const unit=(id:string)=>body.a.units.find(u=>u.id===id)!;
  const frame=unit("frame_full_sus").mesh as Mesh;
  const shock=unit("rear_shock").mesh as Mesh;
  const marker=shock.getObjectByName("rear_shock/sag-ring");
  const markerVisible=marker?.visible??false;
  const originals=[frame,shock].map(m=>({...m.geometry.drawRange}));
  for(const mesh of [frame,shock])mesh.geometry.setDrawRange(0,0);
  if(marker)marker.visible=false;
  const half=unit("frame.seatstay_right").origin[2]-.009;
  const [shaft,barrel]=damper();
  shock.add(shaft,barrel);
  const rocker=new Group();frame.add(rocker);
  let fixed:Mesh|undefined,link:Mesh|undefined,last="";
  const chain=movableDrive(body);
  const rearWheel=body.wheels.anchors.filter(a=>a.wheel==="rear").map(a=>a.partId);
  const rotors=body.brake.anchors.filter(a=>a.side==="rear" && a.existingPartId.startsWith("brake_rotor")).map(a=>a.partId);
  const brake=body.brake.anchors.filter(a=>a.side==="rear" && a.existingPartId.startsWith("brake_caliper")).map(a=>a.partId);
  const cassette=body.anchors.filter(a=>/^(cassette|cassette_12s|single_speed_cog)$/.test(a.hostId??a.partId)).map(a=>a.partId);
  const hanger=body.anchors.filter(a=>/^(rear_derailleur|chain_tensioner)$/.test(a.hostId??a.partId)).map(a=>a.partId);
  const main0=rearPose(0).main;
  function update(world:ReadonlyMap<string,Matrix4>,p:RearPose,play=0){
    const key=p.main.y+"/"+p.rocker.y;
    if(last!==key){
      if(fixed)remove(fixed);
      if(link)remove(link);
      [fixed,link]=fixtures(p,half);
      frame.add(fixed);rocker.add(link);last=key;
    }
    const rotate=move(p.rocker,p.rocker,p.rockerAngle);
    rocker.matrixAutoUpdate=false;rocker.matrix.copy(rotate);rocker.matrixWorldNeedsUpdate=true;
    world.get("rear_shock")?.makeRotationZ(dir(p.eye,fixedEye)).setPosition(p.eye.x,p.eye.y,0);
    barrel.position.x=p.shockLength;
    // Changing a pivot in the design lab changes the chainstay's design
    // length. On any one design the links remain rigid over the full stroke.
    const lower=new Matrix4().makeTranslation(p.main.x,p.main.y,0)
      .multiply(new Matrix4().makeRotationZ(dir(p.main,p.horst)))
      .multiply(new Matrix4().makeScale(gap(p.main,horst)/gap(main0,horst),1,1))
      .multiply(new Matrix4().makeRotationZ(-dir(main0,horst)))
      .multiply(new Matrix4().makeTranslation(-main0.x,-main0.y,0));
    const upper=move(horst,p.horst,p.seatAngle);
    for(const side of ["left","right"]){
      world.get("frame.chainstay_"+side)?.premultiply(lower);
      world.get("frame.seatstay_"+side)?.premultiply(upper);
      world.get("frame.dropout_"+side)?.premultiply(upper);
    }
    const translate=new Matrix4().makeTranslation(p.x-axle.x,p.y-axle.y,0);
    for(const id of rearWheel)world.get(id)?.premultiply(translate);
    for(const id of rotors)world.get(id)?.premultiply(translate);
    for(const id of brake)world.get(id)?.premultiply(upper);
    const driveline=chain.route(p,play);
    for(const id of cassette)world.get(id)?.premultiply(driveline.cassette);
    for(const id of hanger)world.get(id)?.premultiply(driveline.hanger);
    return p;
  }
  function dispose(){
    if(fixed)remove(fixed);
    if(link)remove(link);
    remove(shaft);remove(barrel);rocker.removeFromParent();
    if(marker)marker.visible=markerVisible;
    for(const [i,m] of [frame,shock].entries())m.geometry.setDrawRange(originals[i].start,originals[i].count);
    chain.restore();
  }
  return {update,dispose};
}

const rigs=new WeakMap<Body,ReturnType<typeof create>>();
const rigidDrives=new WeakMap<Body,ReturnType<typeof movableDrive>>();
/** Apply once to a newly composed frame, before ground pitch and rider placement. */
export function applySuspension(body:Body,world:ReadonlyMap<string,Matrix4>,travelMm:number,design:Design=stockDesign,play=0){
  if(body.selection["slot.rear_frame"]!=="full_sus_horst_29"){
    let drive=rigidDrives.get(body);
    if(play){
      if(!drive){drive=movableDrive(body);rigidDrives.set(body,drive)}
      const {cassette}=drive.route(rearPose(0),play);
      for(const a of body.anchors)if(/^(cassette|cassette_12s)$/.test(a.hostId??a.partId))
        world.get(a.partId)?.premultiply(cassette);
    }else if(drive){drive.restore();rigidDrives.delete(body)}
    return;
  }
  let rig=rigs.get(body);
  if(!rig){rig=create(body);rigs.set(body,rig)}
  return rig.update(world,rearPose(travelMm,design),play);
}

export function restoreSuspension(body:Body){
  rigidDrives.get(body)?.restore();rigidDrives.delete(body);
  rigs.get(body)?.dispose();
  rigs.delete(body);
}
