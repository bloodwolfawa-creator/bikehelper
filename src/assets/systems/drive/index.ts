import * as T from "three";
import { AssemblyResolver, defaultSelection } from "../../../data/assembly";
import type { Vec3 } from "../../../data/schema";
import { ProceduralBikeAdapter, GUIDE, TENSION, shifterCable, RD_PIN_AXIS, RD_P } from "../../../engine/bike";
import { buildChain } from "../../../engine/chain";
import { chainringTeeth } from "../../../engine/variants/drivetrainFront";
import { AXLE_Y, BB, CHAIN_PITCH, REAR_X, SEAT, HEAD, rearHalfWidthFor, CHAIN_Z, pitchRadius } from "../../../engine/frameDatums";
import { localBox, release, type Unit } from "../../../engine/sceneTypes";
import { builtIn, ownBuiltin } from "../../../v4/foundation/bridge";
import { orderParts } from "../../../v4/foundation/frame";
import type { Asset, Interaction, Part, Source } from "../../../v4/foundation/contracts";
import { Solids, type Detail, v, zAxis } from "./solids";
import { stack, derailleur, tensioner } from "./rear";
import rest from "./rest.json";

export type Config = keyof typeof rest;
export const configs = Object.keys(rest) as Config[];
export const chainPlane = CHAIN_Z;
export const changed = ["cassette","cassette_12s","single_speed_cog","rear_derailleur","chain_tensioner"];
export const source: Source = {
  ref:"BikeHelper drive A1.1 / bike.ts and drivetrain variants",
  accuracy:"fixture", license:"BikeHelper internal procedural geometry, MIT baseline",
  rights:{view:"yes",adapt:"yes",redistribute:"no"},
  difference:"通用外形示意。DR-01/02/07 局部有据，DR-06 沿用旧齿形，未标定实车与材料。"
};

const revision = (config: Config) => config === "front_2x" ? "A1.1.1" : "A1.1";
const assetKey = (config: Config, detail: Detail) => revision(config) + "/drive/" + config + "/" + detail;

function driveParts(config: Config) {
  const selection={...defaultSelection};
  for(const a of rest[config]) if(a.variantId) selection[a.slotId]=a.variantId;
  return AssemblyResolver(selection).filter(p=>p.systemId==="drivetrain");
}

export async function baselineDrive(config:Config) {
  return loadUnits(driveParts(config));
}

async function loadUnits(parts: ReturnType<typeof driveParts>) {
  const units=await new ProceduralBikeAdapter().load(parts);
  return {units,width:rearHalfWidthFor(parts[0]?.geometryHints)};
}

// The 11s base adapter always uses a 32T route, including on the double.
// Rebuild the four rest tables from the mounted outer ring. The shared
// builder owns even-count rounding, alternating plate order and loop bounds.
// Do not scale a mesh or apply a motion offset here.
function fitDoubleEleven(units: Unit[], ring: number) {
  const id = "chain_1x";
  const slots = units.filter(u => u.id === id);
  if (ring !== 36 || slots.length !== 4 || !units.some(u => u.id === "crankset_2x")
      || !units.some(u => u.id === "cassette")) return false;
  const meshes = buildChain({
    id, z: CHAIN_Z, pitch: CHAIN_PITCH,
    circles: [
      { c: [REAR_X, AXLE_Y], r: pitchRadius(51), dir: -1 },
      { c: [BB[0], BB[1]], r: pitchRadius(ring), dir: -1 },
      { c: TENSION, r: pitchRadius(11), dir: -1 },
      { c: GUIDE, r: pitchRadius(11), dir: 1 },
    ],
  });
  const next = meshes.map((mesh, i) => ({
    ...slots[i], mesh, materials: [mesh.material], box: mesh.geometry.boundingBox!,
  }));
  // Only the measured fixed route is qualified. Keep the old, static
  // lease if the input no longer yields that loop. E1 rechecks every pin.
  if (next.length !== slots.length || meshes.some(m => m.count !== 132)) {
    release(next);
    return false;
  }
  release(slots);
  slots.forEach((u, i) => Object.assign(u, next[i]));
  return true;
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

export async function buildDrive(config:Config="default_11s_1x", detail:Detail="high") {
  const parts = driveParts(config);
  const {units,width} = await loadUnits(parts);
  const fitted = config === "front_2x" && fitDoubleEleven(units, chainringTeeth(parts));
  const s=new Solids(detail);
  const nodes:{path:string;partId:string;mesh:T.Mesh}[]=[];
  const boxes=new Map<string,T.Box3>();
  const joints:{partId:string;parent:string;id:string;origin:Vec3;pivot:Vec3;axis:Vec3}[]=[];
  for(const [index,u] of units.entries()) {
    let root:T.Object3D|undefined;
    switch(u.id) {
      case "cassette": case "cassette_12s": case "single_speed_cog": root=stack(s,u.id); break;
      case "rear_derailleur": root=derailleur(s,u,width); break;
      case "chain_tensioner": root=tensioner(s,width); break;
      case "shifter_cable": root=shifterCable(u.id,u.major,u.minor)[0].mesh; break;
    }
    if(root) {
      release([u]);
      u.mesh=root;
      root.name=u.id;
      const materials=new Set<T.MeshStandardMaterial>();
      root.traverse(o=>{if(o instanceof T.Mesh) materials.add(o.material)});
      u.materials=[...materials];
      bind(u);
    }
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
  // Reuse the five approved sets verbatim except for measured bounds and provenance.
  const anchors=structuredClone(rest[config]) as Part[];
  for(const a of anchors) {
    const box=boxes.get(a.partId);
    if(!box) {
      if(a.partId!=="frame_main") throw Error("Missing "+a.partId);
      continue;
    }
    a.visibleBox={min:box.min.toArray(),max:box.max.toArray()};
    if(changed.includes(a.partId)) a.source=source;
    if(fitted && a.partId === "chain_1x") a.source = {
      ...source, ref: "BikeHelper drive A1.1.1 / front_2x / F1R1 buildChain",
      difference: "36T→51T 固定链路，132 节为当前模型原位数据。未标定实车链长。",
    };
  }
  const order=orderParts(anchors);
  const frame:Interaction={anchors,order,safeArea:{x:0,y:0,width:1280,height:800},
    occlusions:[],progress:0,level:"assembly",selectedId:null,camera:"auto"};
  const asset=builtIn("bike",nodes);
  asset.assetId=assetKey(config,detail);
  asset.source=source;
  const surfaces=asset.surfaces.map((surface,i)=>{
    const j=asset.nodes.findIndex(n=>n.slots.includes(surface.slot));
    const m=nodes[j].mesh.material as T.MeshStandardMaterial;
    return {...surface,recipe:m.name||nodes[j].partId+"."+i,vertexColors:m.vertexColors};
  });
  // Retain the previous logical pivots in IF01. Physical clamp datums come from
  // drivetrainFront.ts FD_CLAMP and atLeft(.4), not the precheck box centroid.
  const clamps={
    front_derailleur:v(...BB).addScaledVector(v(...SEAT).sub(v(...BB)).normalize(),.254).toArray(),
    shifter_left_cable:[.88,HEAD[1]+.211,-.284],
    shifter_cable:[.88,HEAD[1]+.211,.284],
  };
  const mounts=Object.fromEntries(Object.entries(clamps).filter(([id])=>boxes.has(id)));
  return {...ownBuiltin(units),frame,asset,surfaces,detail,config,joints,mounts,chainPlane};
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
