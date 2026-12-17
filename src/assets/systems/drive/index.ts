import { ROAD_CLAMP_RISE, roadKit } from "../../../engine/variants/drivetrainRoad";
import * as T from "three";
import { AssemblyResolver, defaultSelection } from "../../../data/assembly";
import type { Vec3 } from "../../../data/schema";
import { RD_PIN_AXIS, RD_P } from "../../../engine/bike";
import { buildParts } from "./parts";
import { BB, SEAT, controlSeat, rearHalfWidthFor, CHAIN_Z } from "../../../engine/frameDatums";
import { localBox, type Unit } from "../../../engine/sceneTypes";
import { builtIn, ownBuiltin } from "../../../v4/foundation/bridge";
import { orderParts } from "../../../v4/foundation/frame";
import type { Asset, Interaction, Part, Source } from "../../../v4/foundation/contracts";
import { Solids, type Detail, v, zAxis } from "./solids";
import rest from "./rest.json";

export type Config = keyof typeof rest;
export const configs = Object.keys(rest) as Config[];
export const chainPlane = CHAIN_Z;
export const changed = ["cassette","cassette_12s","single_speed_cog","rear_derailleur","chain_tensioner"];
export const source: Source = {
  ref:"BikeHelper V4 / mounted drive",
  accuracy:"fixture", license:"BikeHelper internal procedural geometry, MIT baseline",
  rights:{view:"yes",adapt:"yes",redistribute:"no"},
  difference:"通用外形示意。DR-01/02/07 局部有据，啮合齿槽按链销节距和当前链路定向，未标定实车与材料。"
};

const revision = (_config: Config) => "A1.1.2";
const assetKey = (config: Config, detail: Detail) => revision(config) + "/drive/" + config + "/" + detail;

function driveParts(config: Config, quick = false) {
  const selection={...defaultSelection};
  for(const a of rest[config]) if(a.variantId) selection[a.slotId]=a.variantId;
  if (quick) selection["slot.wheelset"]="wheelset_275_qr_tube";
  return AssemblyResolver(selection).filter(p=>p.systemId==="drivetrain");
}

function bind(u:Unit) {
  u.mesh.updateMatrixWorld(true);
  u.box=localBox(u.mesh);
  u.subParts=[];
  u.mesh.traverse(object=>{
    const id=object.userData.subPartId;
    if(!id || object===u.mesh) return;
    const materials=new Set<T.MeshStandardMaterial>();
    object.traverse(m=>{if(m instanceof T.Mesh) materials.add(m.material)});
    const axis=object.userData.axis ? v(...object.userData.axis)
      : id==="parallelogram_group" ? RD_PIN_AXIS.clone() : zAxis.clone();
    // Joint axes in parent coordinates. The bolt group itself is already oriented.
    axis.transformDirection(object.parent!.matrixWorld);
    u.subParts!.push({object,id,materials:[...materials],origin:object.position.toArray(),axis:axis.toArray()});
  });
}

export async function buildDrive(config:Config="default_11s_1x", detail:Detail="high", quick=false, road=false, roadCassette?:number) {
  if(road && (quick || config!=="front_2x_rear_12s"))throw Error("Incompatible road mounting");
  const parts = driveParts(config,quick);
  const width=rearHalfWidthFor(parts[0]?.geometryHints);
  const kit=road?roadKit(roadCassette):undefined;
  const units=buildParts(parts,width,new Solids(detail),bind,kit);
  const nodes:{path:string;partId:string;mesh:T.Mesh}[]=[];
  const boxes=new Map<string,T.Box3>();
  const joints:{partId:string;parent:string;id:string;origin:Vec3;pivot:Vec3;axis:Vec3}[]=[];
  for(const [index,u] of units.entries()) {
    for(const j of u.subParts??[]) {
      const pivot:Vec3=j.id==="cage_and_pulleys_group"?[...RD_P]:j.object.getWorldPosition(v()).toArray();
      joints.push({partId:u.id,parent:j.object.parent!.name,id:j.id,origin:j.origin,pivot,axis:j.axis});
    }
    u.mesh.position.fromArray(u.origin);
    u.mesh.updateMatrixWorld(true);
    const box=boxes.get(u.id)??new T.Box3();
    u.mesh.traverse(o=>{
      if(!(o instanceof T.Mesh)) return;
      if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
      nodes.push({partId:u.id,path:[u.id,index,o.parent?.name||"root",o.name||"mesh",nodes.length].join("/"),mesh:o});
    });
    boxes.set(u.id,box);
  }
  // Preserve logical cable anchors for motion. Only the cockpit builds the clamps.
  for(const {partId} of parts){
    if(partId!=="shifter_cable" && partId!=="shifter_left_cable")continue;
    const pivot=controlSeat(partId),side=partId==="shifter_cable"?1:-1;
    joints.push({partId,parent:partId,id:side===1?"shifter_clamp_group":"left_shifter_clamp_group",
      origin:pivot,pivot,axis:v(-.19,.15,side).normalize().toArray()});
    boxes.set(partId,new T.Box3().setFromCenterAndSize(v(...pivot).add(v(0,-.034,0)),v(.16,.15,.15)));
  }
  const anchors=structuredClone(rest[config]) as Part[];
  for(const a of anchors) {
    const box=boxes.get(a.partId);
    if(!box) {
      if(a.partId!=="frame_main") throw Error("Missing "+a.partId);
      continue;
    }
    a.visibleBox={min:box.min.toArray(),max:box.max.toArray()};
    if(changed.includes(a.partId)) a.source=source;
    if(config === "front_2x" && a.partId === "chain_1x") a.source = {
      ...source, ref: "BikeHelper drive A1.1.2 / front_2x / mountedLoop",
      difference: "36T / 51T 为初始齿位，132 节为模型原位数据。未标定实车链长。",
    };
  }
  const order=orderParts(anchors);
  const frame:Interaction={anchors,order,safeArea:{x:0,y:0,width:1280,height:800},
    occlusions:[],progress:0,level:"assembly",selectedId:null,camera:"auto"};
  const asset=builtIn("bike",nodes);
  asset.assetId=assetKey(config,detail)+(kit?"/road/"+kit.cogs[0]:quick?"/qr135":"");
  asset.source=source;
  const surfaces=asset.surfaces.map((surface,i)=>{
    const j=asset.nodes.findIndex(n=>n.slots.includes(surface.slot));
    const m=nodes[j].mesh.material as T.MeshStandardMaterial;
    return {...surface,recipe:m.name||nodes[j].partId+"."+i,vertexColors:m.vertexColors};
  });
  // Retain the previous logical pivots in IF01. Physical clamp datums come from
  // drivetrainFront.ts FD_CLAMP and atLeft(.4), not the precheck box centroid.
  const clamps={
    front_derailleur:v(...BB).addScaledVector(v(...SEAT).sub(v(...BB)).normalize(),.254+(road?ROAD_CLAMP_RISE:0)).toArray(),
    shifter_left_cable:controlSeat("shifter_left_cable"),
    shifter_cable:controlSeat("shifter_cable"),
  };
  const mounts=Object.fromEntries(Object.entries(clamps).filter(([id])=>boxes.has(id)));
  return {...ownBuiltin(units),frame,asset,surfaces,detail,config,joints,mounts,chainPlane,quick,road,roadCassette:kit?.cogs[0]};
}

// IF02 also supports a pinned procedural recipe. It contains no executable
// input, URLs or external resources. Only this version's finite variants load.
type Drive = Awaited<ReturnType<typeof buildDrive>>;
function recipeBytes(config:Config,detail:Detail) {
  return new TextEncoder().encode(JSON.stringify({version:revision(config),config,detail,base:"d6bcfeb6"}));
}
async function digest(bytes:Uint8Array) {
  const hash=await crypto.subtle.digest("SHA-256",new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function describeRecipe(d:Drive) {
  if(d.quick || d.road) throw Error("QR or road geometry is available only as a live assembly");
  const bytes=recipeBytes(d.config,d.detail);
  const asset:Asset={...d.asset,lod:d.detail,
    payload:{bytes:bytes.length,sha256:await digest(bytes)},
    fallbackId:d.detail==="high" ? assetKey(d.config,"low") : "B0/bike"};
  return {bytes,asset};
}
export async function loadRecipe(asset:Asset, bytes:Uint8Array, signal:AbortSignal) {
  signal.throwIfAborted();
  if(!asset.payload || bytes.length!==asset.payload.bytes || bytes.length>256 ||
    await digest(bytes)!==asset.payload.sha256) throw Error("Invalid drive payload");
  const {config,detail}=JSON.parse(new TextDecoder().decode(bytes));
  if(!configs.includes(config)||!["high","low"].includes(detail)||detail!==asset.lod ||
     asset.assetId!==assetKey(config,detail) ||
     await digest(recipeBytes(config,detail))!==asset.payload.sha256) throw Error("Unknown drive recipe");
  signal.throwIfAborted();
  const d=await buildDrive(config,detail);
  if(signal.aborted) {d.release();signal.throwIfAborted()}
  return d;
}
