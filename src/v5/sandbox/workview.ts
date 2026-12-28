import * as T from "three";
import {packPlanes} from "../design/gearStack";
import {camDrive,oilDrive} from "../design/actuation";
import {isLead,steerAxis,type Lead} from "./routing";
import {LooseLead} from "./coiled";
import {Finish} from "./finish";
import {Batches} from "./batches";
import {clamp} from "../physics";
import {along,gearR,ray,type XY} from "../design/geometry";
import {tau,xyz,polar,type Node} from "../design/art";
import type {Bicycle} from "../design/bicycle";
import {sideOf,sides,type Side,type Tool} from "./kit";
import {cableSpec,fluidSpec,boltIn,held,inPlace,wheelShape,hostInTray,lateral,parked,thread} from "./state";
import type {FreeBench} from "./bench";
import {bleedCup,makeTool} from "./implements";

const rot=new T.Quaternion(),rotation=new T.Quaternion();
function basis(node:T.Object3D){
  const p=node.position.clone(),q=node.quaternion.clone(),s=node.scale.clone(),visible=node.visible;
  return ()=>{node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);node.visible=visible};
}
export function ownerOf(o:T.Object3D,bench:FreeBench){
  const all=bench.w.parts;
  for(let p:T.Object3D|null=o;p;p=p.parent){
    if(p.userData.accessory)return bench.selected;
    const id=p.userData.part;
    if(id&&all.has(id))return String(id);
  }
  return "";
}
type Distorted={base:T.BufferAttribute|T.InterleavedBufferAttribute;mesh:T.Mesh;dest:T.BufferAttribute|T.InterleavedBufferAttribute};
function soften(node:T.Group){
  // Only the rim and tyre need a continuous deformed surface. Stay in
  // wheel-local coordinates so the lateral peak rotates with its spoke.
  const records:Distorted[]=[];
  node.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||!(o.geometry instanceof T.BufferGeometry))return;
    if(o.geometry.attributes.position.count<30||o.position.x||o.position.y)return;
    const base=o.geometry.attributes.position;
    o.geometry=o.geometry.clone();
    records.push({mesh:o,base,dest:o.geometry.attributes.position});
  });
  return records;
}
function warp(records:Distorted[],shape?:ReturnType<typeof wheelShape>){
  const n=shape?.lateral.length??0;
  for(const {mesh,base,dest} of records){
    for(let i=0;i<base.count;i++){
      if(!shape){dest.setXYZ(i,base.getX(i),base.getY(i),base.getZ(i));continue}
      const a=(Math.atan2(base.getY(i),base.getX(i))/tau+1)*n;
      const j=Math.floor(a-.5),f=a-.5-j;
      const {lateral:def,radial}=shape;
      const x=base.getX(i),y=base.getY(i);
      const s=1+(radial[j%n]*(1-f)+radial[(j+1)%n]*f)/Math.max(1,Math.hypot(x,y));
      dest.setXYZ(i,x*s,y*s,base.getZ(i)+def[j%n]*(1-f)+def[(j+1)%n]*f);
    }
    dest.needsUpdate=true;mesh.geometry.computeBoundingSphere();mesh.geometry.computeBoundingBox();
  }
}

export class WorkView{
  private loose:LooseLead;
  private bundles:Batches;
  private finish:Finish;
  private cache=new Map<Tool,Node>();
  private reset:(()=>void)[]=[];
  private shards:{mesh:T.Mesh;id:string;visible:boolean}[]=[];
  private meshSets=new Map<Side,{key:string;records:Distorted[]}>();
  private discWarp=new Map<Side,{rest:T.BufferGeometry;mesh:T.Mesh;saved:T.BufferAttribute|T.InterleavedBufferAttribute;amount:number;at:number}>();
  private flex(side:Side,angle:number,bend:number){
    const mesh=(side==="front"?this.bike.frontWheel:this.bike.rearWheel).track;
    let q=this.discWarp.get(side);
    if(!bend&&!q)return;
    if(!q){
      const rest=mesh.geometry;
      mesh.geometry=rest.clone();
      this.discWarp.set(side,q={mesh,rest,saved:rest.attributes.position,amount:0,at:0});
    }
    if(q.amount===bend&&(!bend||q.at===angle))return;
    q.at=angle;q.amount=bend;
    // Bend only the patch passing through the jaws. The bolt circle
    // remains fixed, even as the friction track rotates through the pad.
    const c=Math.cos(angle),s=Math.sin(angle);
    const a=mesh.geometry.attributes.position,from=q.saved;
    for(let i=0;i<a.count;i++){
      const x=from.getX(i),y=from.getY(i);
      const u=clamp((x*c+y*s-25)/40,0,1),v=clamp((61-Math.abs(x*s-y*c))/42,0,1);
      a.setZ(i,from.getZ(i)+bend*u*u*(3-2*u)*v*v*(3-2*v));
    }
    a.needsUpdate=true;
  }
  private chosen="";
  private permutation="{}";
  private screws=new Map<string,T.Object3D[]>();
  private highlighted:{mesh:T.Mesh;original:T.Material;glow:T.MeshStandardMaterial}[]=[];
  private cups:Node[];
  private handle:T.Group;
  private backup:T.Group;
  private objects:Map<string,Node>;
  constructor(readonly bench:FreeBench,readonly bike:Bicycle){
    this.objects=bike.items;this.finish=new Finish(bike);
    const {d}=bike;
    const a=bike.root;
    a.traverse(m=>{
      if(m instanceof T.Mesh)this.shards.push({mesh:m,id:ownerOf(m,bench),visible:m.visible});
    });
    for(const m of new Set([...this.objects.values(),bike.frontWheel.block,bike.rearWheel.block,
      ...bike.ports,...bike.bars.blades,...[bike.frontWheel.actuator,bike.rearWheel.actuator].filter(Boolean) as Node[],
      bike.frontWheel.qr,bike.rearWheel.qr,...bike.frontWheel.pads,...bike.rearWheel.pads])){
      if(!/Nipple\d+$/.test(m.userData.part))this.reset.push(basis(m));
    }
    for(const wheel of [bike.frontWheel,bike.rearWheel]){
      for(const o of [wheel.treads,wheel.track,...wheel.pistons,...wheel.linings])this.reset.push(basis(o));
    }
    for(const id of bench.w.bolts.keys()){
      const n=bike.items.get(id);
      if(n)this.screws.set(id,n.children.filter(o=>o instanceof T.Mesh));
    }
    this.bundles=new Batches(a);
    this.loose=new LooseLead(bike);
    this.cups=bike.bars.levers.map(o=>bleedCup(bike,o));
    for(const cup of this.cups)this.reset.push(basis(cup));
    this.handle=bike.group(a);this.backup=bike.group(a);
    for(const x of [this.handle,this.backup])x.userData.accessory=true;
    const chain=bike.group(this.backup);
    const r=gearR(d.cogs[Math.min(3,d.cogs.length-1)]);
    for(let j=0;j<11;j++){
      const angle=Math.PI*.5+j*12.7/r;
      const at=polar(angle,r);
      for(const z of [-5,5])bike.box(chain,"#899eac",[at[0],at[1],z],[15,8,2],.8,angle+Math.PI/2);
      bike.disk(chain,"#152b36",at,3,13,10);
    }
    this.backup.name="counterhold";
    const fixed=makeTool(bike,this.backup,"whip");fixed.position.set(0,r+10,0);fixed.visible=true;
    this.backup.visible=false;
    this.backup.traverse(o=>o.userData.accessory=true);
  }
  private node(id:string){return this.objects.get(id)}
  private swap(nominal=false){
    const {s}=this.bench;
    const key=nominal?"{}":JSON.stringify(s.exchange);
    if(key===this.permutation)return;
    this.permutation=key;
    this.clear();this.chosen="";
    for(const [slot] of this.screws){
      const children=this.screws.get(nominal?slot:boltIn(s,slot));
      const node=this.node(slot);
      if(!children||!node)continue;
      for(const mesh of children)if(mesh.parent!==node)node.add(mesh);
    }
    for(const shard of this.shards)shard.id=ownerOf(shard.mesh,this.bench);
  }
  before(){
    if(this.bench.owner.mode==="design"){this.setBars(true)}
    if(this.bench.owner.mode==="design")for(const k of this.discWarp.keys())this.flex(k,0,0);
    if(this.bench.owner.mode==="design"){this.clear();this.chosen="";this.finish.clear();this.handle.visible=this.backup.visible=false}
    this.bundles.reset();this.loose.root.visible=false;
    for(const cup of this.cups)cup.visible=false;
    for(const revert of this.reset)revert();
    for(const s of this.shards)s.mesh.visible=s.visible;
    for(const side of sides){
      const tyre=this.node(side+"Tyre")!;
      tyre.matrixAutoUpdate=true;tyre.updateMatrix();
    }
  }
  private setBars(reference=false){
    const {s,w}=this.bench,{bars}=this.bike;
    for(const [i,tape] of bars.tapes.entries()){
      const side=i?"rear":"front";
      const id=(i?"right":"left")+"PlugBolt";
      tape.set(reference?1:s.wrap[i]);
      bars.covers[i](!reference&&s.hood[i]&&!parked(s,side+"Hood"));
      const gap=reference?0:parked(s,id)?5:thread(w,s,id).clearance;
      tape.cone.position.z=-16-Math.min(3,gap*.4);
    }
  }
  prepareDrawing(){
    this.setBars(true);
    for(const k of this.discWarp.keys())this.flex(k,0,0);
    this.before();this.swap(true);this.clear();this.chosen="";this.finish.clear();
    this.clear();this.chosen="";
    this.handle.visible=this.backup.visible=false;
    const {s}=this.bench;
    this.bike.pose(0,0,s.turns,s.gear,0,0);
    for(const side of sides){
      const wheel=side==="front"?this.bike.frontWheel:this.bike.rearWheel;
      const bend=this.meshSets.get(side);
      if(bend){warp(bend.records);bend.key=""}
      for(const r of wheel.rays){r.position();r.spiral.visible=true}
      this.node(side+"Tube")!.visible=!this.bench.w.build.sealed;
      this.node(side+"Block")!.visible=false;
    }
  }
  drive(gear:number,slip:boolean){
    const {s,w,owner}=this.bench,trial=owner.riding?owner.trial:undefined;
    const inner=trial?.inner??s.inner;
    const aim=trial?.innerTarget??+s.small;
    const trim=(aim?s.fdLow:-s.fdHigh)*.61;
    return {inner,aim,trim,missingMech:!inPlace(w,s,"derailleur"),derailed:s.unshipped||parked(s,"crank")||parked(s,inner>.5?"innerRing":"chainring"),
      error:clamp(lateral(w,s,gear),-6,6)+(slip?2.3:0),offset:s.gap*1.75,tilt:s.hanger*.06,
      travel:trial?.travel??s.travel,open:s.open&&!s.staged,staged:s.staged,joinAt:s.joinAt,cut:s.cut,onTray:parked(s,"chain"),absent:!inPlace(w,s,"rearWheel")||!s.stack.length||!inPlace(w,s,"cassette")};
  }
  private end(id:Lead){
    return this.bench.isolated===id?this.loose.end:this.bike.loom.tips.get(id);
  }
  centre(id:string){
    const {g,root}=this.bike;
    if(id==="chain")return root.localToWorld(new T.Vector3(g.bb[0]-168,286,65));
    if((id==="dropWire"||isLead(id))&&this.bench.isolated===id)return this.loose.root.getWorldPosition(new T.Vector3());
    if(/Wheel$|Rim$|Tyre$|Tube$|Tape$|Spokes$|Rotor$|^cog\d+$|^carrier$|^chainring$|^innerRing$/.test(id))
      return this.node(id)?.getWorldPosition(new T.Vector3());
    return this.point(id);
  }
  // Resolve a contact in the composed world transform, never screen space.
  point(id:string){
    const {g,d,frontWheel,rearWheel,bars}=this.bike;
    const side=sideOf(id),wheel=side==="rear"?rearWheel:frontWheel;
    let o=this.node(id);
    if(id==="shifter"&&d.bars==="drop"&&!o)o=bars.levers[1];
    if(!o)return;
    const local=(x=0,y=0,z=0)=>o!.localToWorld(new T.Vector3(x,y,z));
    if(isLead(id)){
      const cutting=this.bench.grip.tool==="cutters"||this.bench.grip.tool==="hoseTool";
      if(cutting||this.bench.isolated===id)return this.end(id)?.getWorldPosition(new T.Vector3());
      return this.bike.loom.point(id);
    }
    const grip=this.bench.grip;
    if(grip.tool==="torque"||grip.tool==="hex"||grip.tool==="star"||grip.tool==="driver"){
      const key=o.children.find(x=>x.userData.socket)?.userData.socket;
      if(key)return local(0,0,key.type===(grip.tool==="torque"?"hex":grip.tool)&&grip.size<=key.size?key.seat:key.top);
    }
    if(id.endsWith("Union")&&!this.bench.w.build.mechanical&&grip.tool==="wrench")return local(0,0,2.17);
    if(["H","L","B"].includes(id))return local(0,0,8.4);
    if(id==="fdLow"||id==="fdHigh")return local(0,0,2);
    if(id==="hanger")return this.bench.grip.tool==="hangerGauge"?local(-23,-27,4.75):this.node("hangerBolt")?.getWorldPosition(new T.Vector3());
    if(id.endsWith("Caliper")&&this.bench.grip.tool==="bleed"&&!wheel.cable)
      return wheel.block.localToWorld(new T.Vector3(19,-18,-30.5));
    if(id==="innerPlate"||id==="cage")return local(57,5,id==="cage"?7:-7);
    if(id==="face"||id==="bar")return local(12);
    if(id==="fitBottle"||id==="fitReserve")return local(0,78,0);
    if(id==="fitBottleCage"||id==="fitReserveCage")return local(-39,86,14);
    if(id==="fitFrontGuard"||id==="fitRearGuard")return local(0,g.r+14);
    if(id==="fitExtension")return local(125,24,72);
    if(id.endsWith("Caliper")||id.endsWith("Pads"))return local(...wheel.calXY,wheel.spec.disc-15);
    if(id.endsWith("Rotor"))return local(34,-65,-1);
    const spoke=/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)?wheel.rays[+(id.match(/\d+$/)?.[0]??this.bench.spoke)]:undefined;
    if(spoke){
      if(this.bench.grip.tool==="nipple")return spoke.nipple.localToWorld(new T.Vector3(0,0,-6.85));
      if(this.bench.grip.tool==="tension"||/Spoke\d+$/.test(id))return spoke.ray.localToWorld(new T.Vector3(0,.077,0));
    }
    if(id.endsWith("Spokes"))return local(...polar(this.bench.spoke*tau/d.spokes,d.rim*.5-d.depth-6));
    if(id.endsWith("Tape"))return local(0,d.rim*.5-3,0);
    if(id.endsWith("Rim"))return local(0,d.rim*.5-d.depth*.6,0);
    if(id.endsWith("Tyre")||id.endsWith("Tube"))return local(0,g.r-d.width*.41,0);
    if(id.endsWith("Axle"))return local(0,0,wheel.spec.head*(wheel.quick?-1:1));
    if(id==="derailleur")return this.bike.drive.mech.clutch.localToWorld(new T.Vector3(0,0,16));
    if(id==="post"){
      const spec=this.bike.perch.spec;
      if(this.bench.isolated===id)return local(...ray(g.saddle,g.seat,-spec.length/2-44));
      return local(...ray(g.tube,g.seat,Math.max(10,(spec.exposed-this.bench.dropPosition)*.55)));
    }
    if(id==="dropRemote")return this.bike.perch.remote?.localToWorld(new T.Vector3(-17,-9,-28));
    if(id==="dropWire"&&this.bench.isolated===id)return this.loose.end.getWorldPosition(new T.Vector3());
    if(id==="dropWire")return this.node("dropRemote")!.localToWorld(new T.Vector3(19,-15,0));
    if(id==="jawL"||id==="jawR")return local(0,3,id==="jawR"?25:-25);
    if(id==="seatClamp")return local(0,0,22);
    if(id==="stem")return local(...along(g.bar,g.stem,.55));
    if(id.endsWith("Pedal")&&this.bench.grip.tool==="wrench")return local(0,0,3.36);
    if(id==="chain"&&(this.bench.s.staged||this.bench.grip.tool==="pliers")&&!parked(this.bench.s,"quickLink"))
      return this.bike.drive.quick.getWorldPosition(new T.Vector3());
    if(id==="chain")return this.bike.drive.chain.localToWorld(new T.Vector3(...this.bike.drive.contact.point));
    if(id==="frontWheel"||id==="rearWheel"||id==="cassette"||id==="driver")return local(0,0,id==="driver"?45:57);
    if(id==="frame")return local(...along(g.bb,g.crown,.55));
    if(id==="chainring"||id==="innerRing")return local(0,-gearR(this.bike.drive.rings[id==="innerRing"?1:0]),0);
    if(id==="swing")return local(...along(g.rear,g.bb,.5),74);
    if(id==="fork"||id==="lowers")return local(...along(g.crown,g.front,id==="fork"?.27:.66),55);
    if(id==="rack")return local(...g.deck,75);
    if(id==="shock")return this.node("shockValve")!.getWorldPosition(new T.Vector3());
    if(id==="leftGrip"||id==="rightGrip"){
      const i=+(id==="rightGrip");
      if(d.bars==="flat")return local(-20,20,(i?1:-1)*(d.bar*.5-58));
      const tape=bars.tapes[i];
      return o.localToWorld((this.bench.s.wrap[i]===1?tape.at(tape.end-12):tape.focus).clone());
    }
    if(id==="link"||id==="leftLink")return this.node(id==="link"?"swingEye":"leftSwingEye")!.getWorldPosition(new T.Vector3());
    if(id==="rocker")return this.node("rockerPivot")!.getWorldPosition(new T.Vector3());
    if(id==="linkMount")return local(...g.pivot,28);
    if(id==="carrier")return local(0,-gearR(d.cogs.at(-1)!)*.91,this.bike.drive.plane(d.cogs.length-1));
    if(id.startsWith("cog"))return local(0,-gearR(d.cogs[+id.slice(3)])*.92,1);
    if(id.endsWith("Arm"))return local((id.startsWith("right")?1:-1)*d.crank*.5,0,0);
    return local();
  }
  private clear(){
    for(const {mesh,original,glow} of this.highlighted){mesh.material=original;glow.dispose()}
    this.highlighted.length=0;
  }
  private tint(current:string){
    if(this.chosen===current)return;
    this.clear();this.chosen=current;
    if(!current)return;
    for(const {mesh,id} of this.shards)if(id===current&&mesh.material instanceof T.MeshStandardMaterial){
      const original=mesh.material,glow=original.clone();
      glow.emissive.setHex(0x00a98e);glow.emissiveIntensity=/(saddle|post|Wheel|Tyre|frame|fork|rack|Arm|crank|Bar|bar)$/.test(current)?.235:.48;
      mesh.material=glow;this.highlighted.push({mesh,original,glow});
    }
  }
  private rolling(side:Side,flat:number){
    const b=this.bench,s=b.s,corner=s[side],m=this.bike,wheel=side==="front"?m.frontWheel:m.rearWheel;
    const r=m.g.r;
    const used=s.life[side];
    const braking=b.owner.riding?(side==="front"?b.owner.trial!.f.frontPull:b.owner.trial!.f.rearPull):0;
    const vposed=braking||((b.selected===side+"Lever"&&b.grip.tool==="hand"&&b.amount>0)?b.pad:0);
    const connected=held(b.w,s,side+"Union")&&inPlace(b.w,s,side+"Hose")&&inPlace(b.w,s,side+"Caliper")&&
      inPlace(b.w,s,side+"Lever")&&(wheel.cable||!corner.funnel);
    const pull=connected?vposed:0;
    const fluid=!wheel.cable&&pull>0?oilDrive(fluidSpec(b.w,s,side),85,corner.air*470,pull):undefined;
    const port=m.ports[side==="front"?0:1];
    if(parked(s,side+"Union"))port.position.set(25,11,-17);
    const cam=wheel.cable&&pull>0?camDrive(cableSpec(b.w,s,side),85,pull):undefined;
    if(wheel.actuator)wheel.actuator.rotation.z-=cam?.angle??0;
    wheel.block.position.z+=corner.offset;
    wheel.block.rotation.x=corner.tilt*.021;
    wheel.pads.forEach((p,i)=>{
      const sign=i?1:-1,depth=i?used.inboard:used.outboard;
      const lining=wheel.linings[i];
      lining.scale.z=Math.max(.005,depth/2);
      lining.position.z=sign*(.32-depth/2);
      const advance=fluid?(i?fluid.inner:fluid.outer):0;
      const shift=(corner.travel+used.takeup)*.5+advance;
      const travel=wheel.cable?(i?corner.fixed:-(cam?.lift??0)):sign*shift;
      if(wheel.pistons[i])wheel.pistons[i].position.z=-travel;
      p.position.z+=corner.offset-(parked(s,side+"Pads")?0:travel);
      p.rotation.x=corner.tilt*.021;
    });
    wheel.track.scale.z=Math.max(.064,used.rotor/1.8);
    wheel.treads.scale.set(1-(1-used.tread)*4.2/r,1-(1-used.tread)*4.2/r,1);
    if(wheel.cable){
      this.flex(side,wheel.caliper.rotation.z+wheel.block.rotation.z-wheel.axle.rotation.z,(cam?.bend??0)/wheel.track.scale.z);
      const q=this.node(side+"InPad")!;q.rotation.z=-corner.fixed*tau/.49;q.position.z-=corner.fixed;
    }
    wheel.qr.visible=wheel.nut.visible=b.w.build.quick;
    wheel.nut.position.z+=corner.nut;wheel.nut.rotation.z=corner.nut*tau/.8;
    wheel.qr.rotation.z=corner.qr?-.45:1.48;
    const spacer=this.node(side+"Block")!;
    spacer.visible=corner.block;
    spacer.scale.z=parked(s,side+"Pads")?3.22:1;
    this.cups[side==="front"?0:1].visible=corner.funnel&&!wheel.cable&&(hostInTray(b.w,s,side+"Lever")??"")===b.isolated;
    const tube=wheel.tube,tyre=this.node(side+"Tyre")!;
    tube.visible=!b.w.build.sealed&&(corner.seat<1||parked(s,side+"Tyre")||b.isolated===side+"Tube");
    if(corner.seat<1)tyre.position.z+=(1-corner.seat)*m.d.width*.81;
    if(vposed>0){
      const blade=m.bars.blades[side==="front"?0:1];
      if(m.d.bars==="flat")blade.rotation.y+=vposed*(side==="rear"?-1:1)*.24;
      else blade.rotation.z-=vposed*.15;
    }
    // Present the measured span on the open side of the wheel, away
    // from the fork, caliper and stays. Index by the actual rim hole.
    if(!b.owner.riding&&b.selected.startsWith(side)&&/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(b.selected)&&
      (b.grip.tool==="tension"||b.grip.tool==="nipple")){
      const k=+(b.selected.match(/\d+$/)?.[0]??b.spoke);
      const open=side==="front"?(k%2?.34:.83):Math.PI-(k%2?.83:.34);
      wheel.axle.rotation.z=open-(k+.5)*tau/m.d.spokes;
    }
    const pressure=clamp(flat,0,m.d.width*.72);
    if(pressure&&tyre.visible){
      // Keep the radial compression vertical while the rim revolves.
      const spin=wheel.axle.rotation.z;
      tyre.updateMatrix();
      tyre.matrix.premultiply(new T.Matrix4().makeRotationZ(spin));
      tyre.matrix.premultiply(new T.Matrix4().makeScale(1,1-pressure/(2*r),1));
      tyre.matrix.premultiply(new T.Matrix4().makeTranslation(0,pressure/2,0));
      tyre.matrix.premultiply(new T.Matrix4().makeRotationZ(-spin));
      tyre.matrixAutoUpdate=false;tyre.matrixWorldNeedsUpdate=true;
    }
    if(corner.spokes.some(v=>v!==0)||this.meshSets.has(side)){
      let bend=this.meshSets.get(side);
      if(!bend){
        bend={key:"",records:[...soften(this.node(side+"Rim")!),...soften(tyre),...soften(this.node(side+"Tape")!),...soften(tube)]};
        this.meshSets.set(side,bend);
      }
      const key=corner.spokes.join();
      if(key!==bend.key){
        const shape=wheelShape(b.w,side,corner);
        bend.key=key;warp(bend.records,shape);
        wheel.rays.forEach(({position},i)=>position(shape.radial[i],shape.lateral[i],corner.spokes[i],shape.slack[i]));
      }else wheel.rays.forEach(({spiral},i)=>{spiral.visible=corner.spokes[i]<-.25});
    }
    if(b.selected.startsWith(side)&&b.result?.feel==="loose")wheel.axle.rotation.y+=Math.sin(b.shake*17)*b.shake*.034;
  }
  private tools(){
    const b=this.bench,m=this.bike;
    this.handle.visible=false;this.backup.visible=false;
    if(b.s.whip&&b.isolated==="rearWheel"){
      this.backup.visible=true;
      this.backup.position.copy(m.drive.cassette.position);
      this.backup.position.z=m.drive.plane(Math.min(3,m.d.cogs.length-1));
      this.backup.rotation.z=.36;
    }
    const {tool}=b.grip,id=b.selected;
    if(tool==="bleed"&&id.endsWith("Lever")){
      if(!b.w.build.mechanical&&!b.s[sideOf(id)].funnel){
        const cup=this.cups[id==="frontLever"?0:1];cup.visible=true;cup.position.y+=14;
      }
      return;
    }
    if(!id||tool==="hand"||tool==="block"||tool==="whip"&&b.s.whip||b.spare)return;
    const lock=tool==="pliers"&&(id==="chain"||id==="quickLink");
    if(lock&&(b.s.open&&!b.s.staged||parked(b.s,"quickLink")))return;
    const point=this.point(id);
    if(!point)return;
    let t=this.cache.get(tool);
    if(!t){t=makeTool(m,this.handle,tool);this.cache.set(tool,t)}
    for(const [key,node] of this.cache)node.visible=key===tool;
    const handle=this.handle;
    handle.userData.part=id;handle.visible=true;handle.position.copy(m.root.worldToLocal(point));
    handle.quaternion.identity();
    const ob=this.node(id);
    if(tool==="hoseTool")t.position.set(0,0,0);
    if(tool==="hex")t.scale.setScalar(b.grip.size/5);
    if(tool==="star")t.scale.setScalar(b.grip.size/25);
    if(tool==="torque"||tool==="driver"){
      const ratio=b.grip.size/(tool==="torque"?5:2);
      t.getObjectByName("bit")!.scale.set(ratio,ratio,1);
    }
    if(tool==="wrench")t.scale.setScalar(b.grip.size/15);
    if(tool==="nipple")t.scale.y=b.grip.size/3.23;
    if(ob&&(b.w.bolts.has(id)||tool==="driver"&&["H","L","B","fdLow","fdHigh"].includes(id))){
      m.root.getWorldQuaternion(rot).invert();ob.getWorldQuaternion(rotation);handle.quaternion.copy(rot).multiply(rotation);
      if(id.endsWith("Axle")&&b.w.build.quick)handle.rotateY(Math.PI);
    }
    else if(id.includes("Caliper")||id.endsWith("Pads")||id.endsWith("Rotor"))handle.rotateY(Math.PI);
    const tAngle=b.result?.feel==="slip"?Math.sin(27*b.shake)*.18*b.shake:0;
    if(isLead(id)&&(tool==="cutters"||tool==="hoseTool")){
      const end=this.end(id)!;
      const axis=new T.Vector3(0,0,1).applyQuaternion(end.getWorldQuaternion(rotation));
      axis.applyQuaternion(m.root.getWorldQuaternion(rot).invert()).normalize();
      const pressing=tool==="hoseTool"&&(!b.s.lines[id].fitted&&(!b.held||b.amount<=0)||
        b.amount<0&&b.result?.feel==="seat"&&(b.held||b.shake>0));
      const used=b.result?.fault?0:b.held?Math.min(1,Math.abs(b.amount)):b.shake;
      const out=new T.Vector3(0,0,id.endsWith("Hose")&&b.isolated!==id?-1:1);
      if(Math.abs(out.dot(axis))>.95)out.set(1,0,0);
      const x=pressing?axis:out.clone().addScaledVector(axis,-out.dot(axis)).normalize();
      const z=pressing?out.clone().addScaledVector(axis,-out.dot(axis)).normalize():axis;
      const y=new T.Vector3().crossVectors(z,x).normalize();
      handle.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
      t.position.set(0,0,0);
      if(tool==="cutters"){
        t.getObjectByName("nearJaw")!.rotation.z=.32*(1-used);
        t.getObjectByName("farJaw")!.rotation.z=-.32*(1-used);
      }else{
        // The cutter works across the hose. The insertion ram instead
        // shares its axis and brings the flare flush with the end.
        if(pressing)t.position.set(-51,-4,0);
        const ram=t.getObjectByName("press")!;
        ram.visible=pressing;ram.position.x=pressing?8*(1-used):0;
        t.getObjectByName("knife")!.position.y=3-(b.amount>0?used*5:0);
        t.getObjectByName("trigger")!.rotation.z=-used*.47;
      }
    }else if(lock){
      handle.quaternion.copy(m.drive.quick.quaternion);
      if(Math.cos(m.drive.quick.rotation.z)<0)handle.rotateZ(Math.PI);
      const squeeze=b.s.staged?1-b.pad*(b.amount>0?1:0):b.amount<0?b.pad:0;
      for(const [i,n] of ["linkJawL","linkJawR"].entries())t.getObjectByName(n)!.rotation.z=(i?1:-1)*(.035*squeeze-.006);
    }else if(id==="chain"&&(tool==="breaker"||tool==="chainGauge")){
      const p=m.drive.contact;
      handle.rotation.set(0,p.tilt,p.angle,"ZYX");
    }else if(tool==="hangerGauge"&&id==="hanger"){
      // The indicator follows the same point of the rim at four angles.
      // The arm pivots around the hanger bore, offset from the hub axle.
      const a=(b.indicator+1)*Math.PI/2,r=m.d.rim*.5-4;
      const dx=r*Math.cos(a)+23,dy=r*Math.sin(a)+27;
      const free=parked(b.s,"derailleur")&&parked(b.s,"mountBolt");
      handle.position.z+=free?0:48;
      handle.rotateX(Math.atan(b.s.hanger/70));handle.rotateZ(Math.atan2(dy,dx));
      t.getObjectByName("indicator")!.position.x=Math.hypot(dx,dy);
      t.getObjectByName("stylus")!.position.z=(m.d.width>38?15.5:12.5)-m.rearWheel.spec.hanger-4.75+66+(free?0:33);
      if(free)m.rearWheel.axle.rotation.z=a+Math.PI/2;
    }else if((tool==="tension"||tool==="nipple")&&/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)){
      const side=sideOf(id),k=+(id.match(/\d+$/)?.[0]??b.spoke);
      const wheel=side==="front"?m.frontWheel:m.rearWheel;
      const {ray,from}=wheel.rays[k];
      const a=m.root.worldToLocal(ray.localToWorld(new T.Vector3(0,-.5,0)));
      const z=m.root.worldToLocal(ray.localToWorld(new T.Vector3(0,.5,0)));
      const axis=z.sub(a).normalize();
      const y=new T.Vector3(0,0,Math.sign(from[2])).cross(axis).normalize();
      const n=axis.clone().cross(y);
      if(tool==="nipple"){
        // Seat on the actual square at its current phase. The nipple,
        // including its parent wheel rotation, already follows the drag.
        m.root.getWorldQuaternion(rot).invert();
        handle.quaternion.copy(rot).multiply(wheel.rays[k].nipple.getWorldQuaternion(rotation));
      }else{
        handle.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,y,n));
        const force=wheelShape(b.w,side,b.s[side]).tension[k];
        t.getObjectByName("needle")!.rotation.z=-clamp((force-920)*.00136+.73,-1.2,1.17);
      }
    }else if(tool==="bleed"){
      const stroke=clamp(b.result?.feel==="flow"?b.amount:0,-.55,1)*39;
      const fluid=t.getObjectByName("fluid")!;
      handle.rotateZ(-.61+tAngle);
      fluid.scale.z=54-stroke;fluid.position.z=44-stroke/2;
      t.getObjectByName("piston")!.position.z=-stroke;
    }else if(tool==="socket"&&id==="lockring"){
      handle.rotateZ(Math.PI/6+tAngle);handle.translateZ(-4.25);
    }else if(tool==="bb"||tool==="preload"||tool==="wrench"||tool==="torque"||
      tool==="hex"||tool==="star"||tool==="driver")handle.rotateZ(tAngle);
    else handle.rotateZ(.52+tAngle);
    if(b.held&&!b.w.bolts.has(id)&&["socket","wrench","pullBolt","insert"].includes(tool))handle.rotateZ(-b.amount*tau);
    const gap=b.result?.feel==="resist"||b.result?.feel==="slip"?b.shake*16:0;
    handle.translateZ(gap);
  }
  after(riding:boolean){
    const b=this.bench,{w,s}=b,m=this.bike,{d,g}=m;
    const active=b.owner.mode==="free",off=active?b.isolated:"";
    this.swap();
    if(off==="quickLink"){
      m.drive.quick.position.set(g.bb[0]-138,298,62);
      m.drive.quick.rotation.set(0,0,0);
      m.drive.ends.forEach((half,i)=>{
        half.position.set(i?6.35:-6.35,i?7:-7,i?-4:4);
        half.rotation.set(i?.25:-.25,0,i?Math.PI:0);
      });
    }
    if(!s.tab)this.node("safetyPlate")!.rotation.y=-1.03;
    if(w.rings.length===2){
      for(const id of ["fdLow","fdHigh"] as const){
        const adjuster=this.node(id)!;
        adjuster.translateZ(-s[id]*.52);adjuster.rotateZ(-s[id]*tau);
      }
    }
    for(const [id,bolt] of w.bolts){
      const n=this.node(id);if(!n)continue;
      const {q,clearance}=thread(w,s,id);
      if(!parked(s,id)){
        n.translateZ(clearance);
        const twist=(.17-q)*tau*bolt.hand;
        n.rotateZ(twist);
        if(id.endsWith("Pedal"))m.drive.pedals[+(id==="rightPedal")].rotation.z-=twist;
      }
    }
    const remote=active&&b.result?.feel==="press"&&(b.selected==="saddle"||b.selected==="dropRemote");
    const gap=(id:string)=>parked(s,id)?8:thread(w,s,id).clearance;
    this.setBars();
    m.perch.set({post:s.post,drop:active?b.dropPosition:s.drop,pitch:s.pitch,slide:s.slide},
      remote?b.pad:0,gap("saddleBolt"),gap("saddleBolt"),w.build.dropper?gap("saddleFrontBolt"):0);
    for(const side of sides)this.rolling(side,riding?(side==="front"?b.owner.trial!.f.frontFlat:b.owner.trial!.f.rearFlat)*1000:0);
    this.node("forkLock")?.rotateZ(s.front.locked?-1.39:0);
    this.node("forkPreload")?.rotateZ(-s.front.preload*tau*.126);
    this.node("forkRebound")?.rotateZ(-s.front.rebound*.051);
    this.node("shockRebound")?.rotateZ(-s.rear.rebound*.051);
    if(m.d.cogs.length===1){
      m.drive.mech.screws.forEach(n=>n.visible=false);
      m.drive.mech.clamp.visible=false;m.drive.mech.ferrule.visible=false;
    }
    m.drive.cassette.rotation.z-=s.spin*tau;
    const driver=this.node("driver")!;
    driver.rotation.z=m.drive.cassette.rotation.z;
    m.drive.pawls(driver.rotation.z,m.rearWheel.axle.rotation.z,off==="driver"||!inPlace(w,s,"driver"));
    const positions=packPlanes(w.pack,s.stack,m.drive.plane(0));
    for(const id of s.stack){
      const n=this.node(id);
      if(n)n.position.z=positions[id];
    }
    if(d.cogs.length>1){
      this.node("barrel")!.rotateZ(s.index*tau);
      for(const [i,x] of [s.gap,s.high,s.low].entries()){
        const adjuster=m.drive.mech.screws[i];
        adjuster.translateZ(-x*.55);adjuster.rotateZ(-x*tau);
      }
    }
    // Parent relationships cross scene subtrees (e.g. freehub spinning
    // independently of rear hub). Visibility is resolved per rigid body.
    const seen=new Map<string,string|undefined>();
    for(const {mesh,id,visible} of this.shards){
      if(!seen.has(id))seen.set(id,hostInTray(w,s,id));
      mesh.visible=(visible||mesh.userData.wire==="thread"&&s[sideOf(id)].spokes[+id.match(/\d+$/)![0]]<-.25)&&(seen.get(id)??"")===off&&!(id===off&&(isLead(off)||off==="dropWire"));
      if(off&&id==="quickLink"&&off===id)this.node(id)!.visible=true;
    }
    const angle=active&&!off&&!riding?s.steer:0;
    m.bars.turn(angle*Math.PI/180);
    if(angle){
      const centre=new T.Vector3(...g.top,0);
      const q=new T.Quaternion().setFromAxisAngle(steerAxis(g),angle*Math.PI/180);
      // Each carrier is rotated once only. Nested fasteners, caliper,
      // guards and the moving leg collar keep their own local transforms.
      for(const key of ["stem","face","bar","cap","headset","splitRing","spacers","fork","lowers","frontWheel","frontCaliper","frontAxle"]){
        const n=this.node(key);
        if(!n||n.parent!==m.root||seen.get(key))continue;
        n.position.sub(centre).applyQuaternion(q).add(centre);
        n.quaternion.premultiply(q);
      }
    }
    m.loom.set(s.lines,angle);
    this.finish.sync(s,()=>{this.clear();this.chosen=""});
    this.tint(active?b.selected:"");
    this.handle.visible=this.backup.visible=false;
    m.updateAttachments();m.root.updateWorldMatrix(true,true);
    if(isLead(off))this.loose.set(off,s.lines[off]);
    if(off==="dropWire")this.loose.set(off,{trim:0,fitted:false});
    if(active)this.tools();
    this.bundles.sync();
  }
  dispose(){
    this.clear();
    for(const x of this.meshSets.values())for(const r of x.records)r.mesh.geometry.dispose();
    for(const {mesh,rest} of this.discWarp.values()){mesh.geometry.dispose();mesh.geometry=rest}
    this.loose.dispose();this.finish.dispose();this.bundles.dispose();
    for(const cup of this.cups)cup.removeFromParent();
    this.handle.removeFromParent();this.backup.removeFromParent();
  }
}
