import { relieved } from "./fitP0";
import { Box3, Matrix4, Mesh, MeshPhysicalMaterial, Vector3, type Object3D } from "three";
import { AssemblyResolver, defaultSelection } from "../../../data/assembly";
import type { Vec3 } from "../../../data/schema";
import { rearHalfWidthFor } from "../../../engine/frameDatums";
import { MATERIALS } from "../../../engine/materials";
import { release, type Unit } from "../../../engine/sceneTypes";
import { builtIn } from "../../../v4/foundation/bridge";
import type { Interaction, Part, Rect, Source } from "../../../v4/foundation/contracts";
import { orderParts } from "../../../v4/foundation/frame";
import type { NodeBinding } from "../../../v4/foundation/head";
import { landmarks, seatAxis, shapes } from "./shapes";

type Head = { keys: Record<string,string>; frame:Interaction; units:Unit[]; datums:{ seat:number } };
const root="frame_main", post="seatpost_clamp", saddle="saddle", tube="frame.head_tube";
export const replaces=[root,post,saddle] as const;
const source:Source={
  ref:"BikeHelper B0 22ad1e3f / src/engine/bike.ts:105-116,142-159 / frame geometry",
  accuracy:"fixture",license:"MIT-Original",rights:{view:"yes",adapt:"yes",redistribute:"yes"},
  difference:"硬尾旧件重分网格，座组同轴。接合示意，未标定。R-A G-01–03。"
};
const mates=[
  ["frame.down_tube","frame.bottom_bracket_shell",tube],["frame.top_tube","frame.seat_tube",tube],
  ["frame.seat_tube","frame.bottom_bracket_shell","frame.seatstay_left","frame.seatstay_right","seatpost.collar"],
  ["frame.chainstay_left","frame.bottom_bracket_shell","frame.seatstay_left"],
  ["frame.chainstay_right","frame.bottom_bracket_shell","frame.seatstay_right"],
  ["seatpost.post","seatpost.collar"],["saddle.shell_rear","saddle.shell_nose","saddle.rail_left","saddle.rail_right"],
  ["saddle.shell_nose","saddle.rail_left","saddle.rail_right"]
];

// IF03 intent only. No explosion multiplier, solver, screen-space fit or shared writes.
export const views = {
  assembly:{ direction:[-.27,.22,1], focus:[root] },
  local:{ direction:[-.25,-.12,1], focus:[post,saddle,"SEAT"] },
  part:{ direction:[-.16,-.24,-1], focus:[saddle,"SEATPOST_TOP"] }
};
export function directionFor(partId:string):Vec3 {
  const side=partId.endsWith("_left")?-1:1;
  return partId.includes("rail_")?[-.16,-.24,side]:[-.27,.22,side];
}
// Scalar lengths from B0 major/minor. X owns the curves and any spacing change.
// Local deltas only. The saddle inherits the post, rails never detach from their shell.
export const tracks = [
  {level:"assembly",id:"seatpost.post",axis:seatAxis.toArray(),distance:Math.hypot(.13,.35),after:null},
  {level:"local",id:saddle,axis:seatAxis.toArray(),distance:Math.hypot(.1,.33),after:"seatpost.post"},
  {level:"part",id:"seatpost.collar",axis:seatAxis.toArray(),distance:Math.hypot(.013,.038),after:"seatpost.post"}
] as const;

export function supportsFrame(selection=defaultSelection) {
  return ["slot.rear_frame","slot.seatpost"].every(key=>(selection[key]??defaultSelection[key])===defaultSelection[key]);
}

export function createFrame(detail:"high"|"low"="high", selection=defaultSelection, head?:Head,
  safeArea:Rect=head?.frame.safeArea??{x:0,y:0,width:1280,height:800}) {
  if(!supportsFrame(selection)) return null; // preserve complete B0 variants
  if(detail!=="low"&&detail!=="high") throw Error("Invalid frame LOD");
  const hosts=AssemblyResolver(selection).filter(p=>replaces.some(id=>id===p.partId));
  if(hosts.length!==3) throw Error("Missing frame hosts");
  const d=landmarks(rearHalfWidthFor(hosts[0].geometryHints));
  const external=head?.frame.anchors.find(p=>p.partId===root);
  const headUnits=head?.units.filter(u=>u.id===root)??[];
  if(head && (head.keys.tube!==root || !external || external.parentId!==null ||
    headUnits.length!==1 || !Number.isFinite(head.datums.seat) ||
    new Vector3().fromArray(external.world,12).distanceTo(new Vector3(...d.HEAD))>1e-6))
    throw Error("Expected H1 fixed tube at HEAD");
  const anchors:Part[]=[], nodes:NodeBinding[]=[], units:Unit[]=[];
  const labels:Record<string,string>={[root]:"车架",[post]:"座杆与座夹",[saddle]:"坐垫"};
  const owner=new WeakMap<Object3D,string>();
  const boxById=new Map<string,Box3>();
  const byId=new Map<string,Part>();
  function register(id:string,parentId:string|null,host:string,pivot:Vec3,axis:Vec3,box:Box3) {
    const p=hosts.find(h=>h.partId===host)!;
    const world=new Matrix4().makeTranslation(...pivot);
    const local=parentId?new Matrix4().fromArray(byId.get(parentId)!.world).invert().multiply(world):world;
    const part:Part={partId:id,parentId,assembly:p.systemId,slotId:p.slotId,variantId:p.variantId??null,
      space:"bike",local:local.toArray(),world:world.toArray(),rest:local.toArray(),pivotLocal:[0,0,0],
      axisLocal:axis,mates:[],dependsOn:parentId?[parentId]:[],visibleBox:{min:box.min.toArray(),max:box.max.toArray()},source};
    byId.set(id,part); anchors.push(part); boxById.set(id,box);
  }
  const origin:Vec3=[0,0,0];
  register(root,null,root,external?d.HEAD:origin,[0,1,0],new Box3());
  register(post,root,post,d.SEAT,seatAxis.toArray(),new Box3());
  for(const s of shapes(detail==="low",d,head?.datums.seat)) {
    const {id,pivot,axis}=s;
    const wheel=selection["slot.wheelset"]??defaultSelection["slot.wheelset"];
    const replacement=relieved(id,wheel,id.endsWith("_left")?d.DROPOUT_L:d.DROPOUT_R,detail==="low"?16:64);
    if(replacement)s.geometry?.dispose();
    const g=replacement??s.geometry;
    const parent=id.startsWith("seatpost.")?post:id.startsWith("saddle.")?saddle:root;
    if(parent===saddle && !byId.has(saddle))
      register(saddle,"seatpost.post",saddle,d.SADDLE_REAR,seatAxis.toArray(),new Box3());
    labels[id]=s.label;
    const box=new Box3();
    if(g) {
      const m=new MeshPhysicalMaterial({...MATERIALS[s.finish].params,color:s.color});
      m.name=s.finish;
      g.translate(-pivot[0],-pivot[1],-pivot[2]);
      const mesh=new Mesh(g,m);
      mesh.position.set(...pivot); mesh.name=id+"/0"; mesh.userData.partId=id;
      mesh.updateMatrixWorld(true);
      box.setFromObject(mesh,true);
      units.push({id,mesh,materials:[m],origin:[...pivot],box:box.clone().translate(mesh.position.clone().negate()),
        major:[0,0,0],minor:[0,0,0]});
      nodes.push({path:mesh.name,partId:id,mesh}); owner.set(mesh,id);
    } else {
      // H1 keeps the only render node, pivot and release handle. The learning ID is an alias.
      box.min.fromArray(external!.visibleBox.min); box.max.fromArray(external!.visibleBox.max);
      headUnits[0].mesh.traverse(obj=>owner.set(obj,tube));
    }
    register(id,parent,parent,pivot,axis,box);
    boxById.get(parent)!.union(box);
  }
  for(const id of replaces) {
    const b=boxById.get(id)!;
    byId.get(id)!.visibleBox={min:b.min.toArray(),max:b.max.toArray()};
  }
  for(const [a,...others] of mates) for(const b of others) {
    byId.get(a)!.mates.push(b); byId.get(b)!.mates.push(a);
  }
  // Keep A1's standalone contract complete. For composition share H1's root exactly once.
  const joint=head?[...head.frame.anchors,...anchors.filter(p=>p.partId!==root)]:anchors;
  const frame:Interaction={safeArea,occlusions:head?.frame.occlusions??[],selectedId:null,level:"assembly",
    progress:0,camera:"auto",anchors:joint,order:orderParts(joint)};
  const asset={...builtIn("bike",nodes),assetId:["A1","frame","1.1",selection["slot.wheelset"]??defaultSelection["slot.wheelset"],detail,head?"H1":"solo",
    d.DROPOUT_R[2],head?.datums.seat??0].join("/"),source};
  let live=true;
  return { detail,frame,anchors,asset,units,nodes,labels,datums:d,tracks,views,
    pick:(obj:Object3D)=>owner.get(obj),
    release(){if(live){live=false;release(units)}} };
}
