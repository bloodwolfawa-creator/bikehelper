import { ROAD_RINGS } from "../../../data/road";
import type { RoadKit } from "../../../engine/variants/drivetrainRoad";
import { Box3, Mesh, MeshStandardMaterial, type Object3D } from "three";
import type { AssemblyPart } from "../../../data/assembly";
import type { Vec3 } from "../../../data/schema";
import { buildChain } from "../../../engine/chain";
import { BB, CHAIN_PITCH, CHAIN_Z, pitchRadius, QR_REAR_HALF_WIDTH } from "../../../engine/frameDatums";
import { Fabricator, palette, radial, tau } from "../../../engine/geometry";
import type { Unit } from "../../../engine/sceneTypes";
import { mountedLoop, seatedShape, toothSeats, toothWidth } from "../../../engine/sprockets";
import { chainringTeeth, crankset2xBuilder } from "../../../engine/variants/drivetrainFront";
import { derailleur, stack, tensioner } from "./rear";
import type { Solids } from "./solids";

const { bright, brass, steel, graphite } = palette;
const center = (z:number):Vec3 => [BB[0],BB[1],z];

function hardware(id:string,single:boolean){
  const f=new Fabricator();
  if(id==="bottom_bracket"){
    f.rod(center(-.12),center(.12),.067,steel);
    for(const side of [-1,1]){
      f.rod(center(side*.119),center(side*.129),.058,graphite);
      f.rod(center(side*.129),center(side*.15),.032,steel);
    }
  }else if(id==="pedals"){
    for(const side of [-1,1]){
      const x=BB[0]+side*.23, y=BB[1]-side*.23;
      f.rod([x,y,side*.18],[x,y,side*.28],.019,steel);
      for(const d of [-1,1]){
        f.box([x+d*.077,y,side*.29],[.023,.033,.16],brass);
        f.box([x,y,side*.29+d*.069],[.156,.032,.023],brass);
      }
    }
  }else if(id==="crankset_1x"){
    const r=pitchRadius(32)*1.05;
    const z=CHAIN_Z-toothWidth/2;
    f.gear(center(z),r,32,steel,toothWidth,.62,.03,seatedShape(32,r,toothSeats(32,single)[1]));
    for(let i=0;i<5;i++){
      const a=tau*i/5;
      f.rod(radial(...center(z+.002),.061,a),radial(...center(z+.002),.096,a),.011,graphite,.008,8);
      f.bolt(radial(...center(z+.011),.086,a),.007,.005,bright);
      f.bolt(radial(...center(z+.014),.086,a),.003,.001,graphite);
    }
    for(const side of [-1,1]){
      f.rod(center(side*.15),[BB[0]+side*.23,BB[1]-side*.23,side*.18],.04,graphite,.026);
      f.bolt(center(side*.19),.023,.009,steel);
      f.bolt(center(side*.195),.011,.002,graphite);
    }
  }else throw Error("Unknown transmission component "+id);
  return f.finish(id);
}

// The drive owns only its installed pieces. Build the selected cassette,
// links and derailleur directly, once, in the same coordinate system.
export function buildParts(parts:AssemblyPart[],width:number,s:Solids,bind:(u:Unit)=>void,road?:RoadKit){
  const units:Unit[]=[];
  const ring=road?ROAD_RINGS[0]:chainringTeeth(parts),single=parts.some(p=>p.partId==="single_speed_cog");
  for(const part of parts){
    const id=part.partId;
    // Visible controls and their lines are owned by the steering assembly.
    if(id==="shifter_cable" || id==="shifter_left_cable")continue;
    const double=crankset2xBuilder(part,parts,road);
    if(double){units.push(...double);continue}
    const add=(mesh:Object3D,major:Vec3,minor:Vec3,articulated=false)=>{
      mesh.name=id;
      const materials=new Set<MeshStandardMaterial>();
      mesh.traverse(o=>{if(o instanceof Mesh)materials.add(o.material)});
      const unit:Unit={id,mesh,materials:[...materials],major,minor,origin:[0,0,0],
        box:mesh instanceof Mesh ? mesh.geometry.boundingBox! : new Box3()};
      if(articulated)bind(unit);
      units.push(unit);
    };
    switch(id){
      case "cassette":case "cassette_12s":case "single_speed_cog":
        add(stack(s,id,ring,width===QR_REAR_HALF_WIDTH,road),[-.64,-.3,0],[0,0,.49],true);
        break;
      case "rear_derailleur":{
        const major:Vec3=[-.22,-.27,.34],minor:Vec3=[0,0,0];
        add(derailleur(s,{id,major,minor},width,ring,road),major,minor,true);
        break;
      }
      case "chain_tensioner":add(tensioner(s,width),[-.22,-.27,.34],[0,0,0],true);break;
      case "chain_1x":case "chain_12s":
        for(const mesh of buildChain({id,z:CHAIN_Z,pitch:CHAIN_PITCH,circles:road?.path??mountedLoop(ring,single)}))
          add(mesh,[0,0,.46],[0,0,0]);
        break;
      default:{
        const bb=id==="bottom_bracket";
        add(hardware(id,single),[0,0,bb?0:.27],bb?[0,0,-.51]:id==="pedals"?[.12,-.2,.34]:[0,0,0]);
      }
    }
  }
  return units;
}
