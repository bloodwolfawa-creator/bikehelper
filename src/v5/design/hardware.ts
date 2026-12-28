import {cassetteParts} from "./cassette";
import {presta} from "../sandbox/rim";
import {crankset,frontChanger} from "../sandbox/crankset";
import {axleSpec} from "./standards";
import {quick as qrWheel} from "../equipment/plans";
import {mechanical} from "../../data/assembly";
import {wheelSection,hubAndRays,axleClasp,rotor} from "../sandbox/rolling";
import {screw} from "../sandbox/fasteners";
import {rearMech} from "../garage/shiftingParts";
import {brokenRun,looseChain,linkSize,plateProfile} from "../garage/chainShape";
import {closedRoute,pitchLength,runningChain} from "../garage/train";
import {relaxCage} from "./rearAxis";
import {pulleySize,gearR,pitch,plus,tensioner,type Datums,type Design,type XY} from "./geometry";
import {black,bright,carbon,dark,fire,gold,grey,gun,ink,polar,rubber,silver,tau,wall,type Drawing,type Node,type XYZ} from "./art";

export function wheel(m:Drawing,d:Design,g:Datums,front:boolean){
  const key=front?"front":"rear";
  const axle=m.group(m.root,0,0,0,key+"Wheel"),rim=m.group(axle,0,0,0,key+"Rim");
  const tire=m.group(axle,0,0,0,key+"Tyre"),disc=m.group(axle,0,0,0,key+"Rotor");
  const hub=m.group(axle,0,0,0,key+"Hub"),spokes=m.group(axle,0,0,0,key+"Spokes");
  const wide=d.width>38,bead=d.rim*.5,half=d.width*.5,inner=bead-d.depth;
  const casing=bead+half;
  const tape=m.group(axle,0,0,0,key+"Tape");
  const flank=wheelSection(m,d,rim,tire,tape);
  const treads=m.group(tire);
  if(wide){
    for(let i=0;i<104;i++){
      const a=i*tau/104;
      const body=m.box(treads,rubber,polar(a,g.r-1),[4,12,d.width*.37]);
      body.rotation.z=a;
      const side=i%2?-1:1;
      m.box(treads,rubber,polar(a+.015,g.r-half*.115,half*.5*side),[5,13,d.width*.2]).rotation.set(0,-side*.49,a,"ZYX");
    }
  }
  for(const side of [-1,1]){
    const z=side*flank;
    m.ring(rim,gun,[0,0,z],bead-2,1.35,96);
    m.ring(rim,grey,[0,0,side*Math.min(6,flank-3)],inner+1,.89,96);
    for(let i=0;i<3;i++){
      const angle=(i+.25)*tau/3;
      const label=m.label(rim,wide?"B H   /   T R A I L":"B H   /   A E R O",polar(angle,bead-d.depth*.43,z-side*.53),
        116,Math.min(d.depth*.68,18),bright);
      label.rotation.set(0,side<0?Math.PI:0,angle-Math.PI/2,"ZYX");
    }
  }
  const valve=m.group(axle,0,-inner,0,key+"Valve");
  presta(m,valve,d.depth);
  const tube=m.group(axle,0,0,0,key+"Tube");
  m.ring(tube,rubber,[0,0,0],casing,half*.78,96);
  tube.visible=false;
  const radius=wide?90:80;
  const fixed=m.group(m.root,0,0,0,key+"Axle");
  const {rays,quick,spec}=hubAndRays(m,d,key,hub,spokes,fixed);
  const {qr,nut}=axleClasp(m,fixed,key,spec);
  disc.position.z=spec.disc;
  const track=rotor(m,disc,key,radius);
  const cable=m.b.config.plan?.slots["slot.brakes"]===mechanical;
  const caliper=m.group(m.root,0,0,0,key+"Caliper");
  const pad=m.group(caliper,0,0,0,key+"Pads");
  const calXY:XY=front?[-radius*.83,radius*.56]:[radius*.31,radius*.94];
  const block=m.group(caliper,...calXY,spec.disc);
  const shim=m.group(caliper,...calXY,spec.disc,key+"Block");
  shim.visible=false;
  const pads:Node[]=[],pistons:Node[]=[],linings=[] as ReturnType<Drawing["box"]>[];
  const ears=m.group(caliper,...calXY,spec.disc);
  block.rotation.z=ears.rotation.z=Math.atan2(calXY[1],calXY[0]);
  for(const sign of [-1,1]){
    m.box(block,dark,[-4,0,sign*12],[29,57,14],5);
    const plate=m.group(pad,...calXY,spec.disc+sign*2.92,key+(sign>0?"Inboard":"Outboard"));pads.push(plate);
    plate.rotation.z=block.rotation.z;
    m.box(plate,gun,[-2,0,sign*1.16],[23,40,1.75],.5);
    linings.push(m.box(plate,"#a36742",[-2,0,-sign*.68],[21,36,2],.45));
    m.shape(plate,grey,[11,0,sign*1.16],[[-5,-9],[5,-5],[5,5],[-5,9]],1.75,0,[[.4,0,2.2]]);
    if(!cable){
      const piston=m.group(block);pistons.push(piston);
      // One opposed pair, matching the 21 mm piston model in the section.
      m.disk(block,gun,[-4,0,sign*18],11.6,6,36);
      m.washer(piston,grey,[-4,0,sign*6.3],10.5,8.8,2.7,36);
      m.disk(piston,dark,[-4,0,sign*7.7],9,.72,32);
    }
  }
  const spring=m.group(pad,...calXY,spec.disc,key+"PadSpring");spring.rotation.z=block.rotation.z;
  for(const s of [-1,1]){
    m.path(spring,silver,.78,[6,s*20,-3],[8,s*19,-.6],[9,s*14,0],[6,s*20,3]);
    m.rod(spring,silver,[8,s*19,0],[8,0,0],.7);
  }
  for(const j of [-1,1])m.box(block,dark,[14,j*19,0],[10,13,33],2);
  screw(m,block,key+"PadPin",[11.4,0,-19.5],4,40,[0,0,-1]);
  let actuator:Node|undefined,pinch:Node|undefined;
  let port:Node;
  if(cable){
    const fixedPad=m.group(block,-3,0,20,key+"InPad");
    m.disk(fixedPad,gun,[0,0,0],12,6,18);m.bolt(fixedPad,[0,0,3],7);
    actuator=m.group(block,-4,1,-21);
    m.disk(actuator,gun,[0,0,0],13,8);
    const spring:XYZ[]=[[1,-17,3]];
    for(let i=0;i<=70;i++){
      const a=i*tau/25-Math.PI*.5;spring.push([11*Math.cos(a),11*Math.sin(a),3-i*.094]);
    }
    spring.push([18,14,-2]);
    m.path(actuator,silver,.92,...spring);
    m.disk(actuator,black,[0,0,-4.1],9,2);
    m.rod(actuator,silver,[0,0,-3],[25,24,-3],5);
    m.bolt(actuator,[0,0,-3],6);
    pinch=m.group(actuator,25,24,-7);
    m.disk(pinch,silver,[0,0,2],7.4,5,18);
    screw(m,pinch,key+"Union",[0,0,0],6,12,[0,0,-1]);
    // The outer housing reacts against the body. Only the inner wire
    // crosses the gap to the moving arm and passes under the pinch bolt.
    port=m.group(block,25,-26,-29);
    m.rod(block,gun,[0,-15,-16],[25,-17,-29],5);
    m.rod(port,grey,[0,0,0],[0,18,0],4.3);
    m.rod(port,black,[0,-4,0],[0,5,0],6.3,12);
    m.rod(port,gun,[0,7,0],[0,10,0],6.3,6);
  }else{
    port=m.group(block,16,21,-12);
    screw(m,port,key+"Union",[0,0,0],8,9,[1,0,0],"union",.75);
    m.rod(block,gun,[7,-17,-14],[16,-18,-14],5);
    m.rod(block,black,[14,-18,-14],[21,-18,-14],3.8);
    m.washer(block,silver,[19,-18,-21],4.3,1.3,10,6);
    m.washer(block,gun,[19,-18,-28],3.45,1.3,5,16);
  }
  m.box(shim,fire,[-6,0,0],[41,40,2.5],1);
  m.box(shim,fire,[-30,0,0],[9,47,6],1);shim.rotation.copy(block.rotation);
  for(const j of [0,1]){
    const side=(j?1:-1)*(front?1:-1);
    m.rod(block,gun,[-1,side*20,-13],[8,side*38,-14],8);
    m.rod(ears,gun,[1,0,-22],[8,side*38,-22],6);
    screw(m,ears,key+"Caliper"+j,[8,side*38,-26],6,20,[0,0,-1]);
  }
  for(const p of [treads,tire,rim,disc,hub,spokes,block])m.batch(p);
  return {spec,axle,caliper,calXY,fixed,qr,nut,pads,tube,block,treads,track,linings,pistons,rays,actuator,pinch,port,cable,quick,place(pos:XY,angle:number){
    for(const g of [axle,caliper,fixed])g.position.set(...pos,0);
    axle.rotation.z=angle;
  }};
}

export function transmission(m:Drawing,d:Design,g:Datums){
  const spec=axleSpec(d,m.b.config.plan?.slots["slot.wheelset"]===qrWheel,false);
  const {cassette,driver,plane,pawls}=cassetteParts(m,d,spec);
  const {crank,pedals,rings}=crankset(m,d,g);
  const fd=rings.length===2?frontChanger(m,d,g,rings[0]):undefined;
  const mech=rearMech(m,m.root,{m,single:d.cogs.length===1,hanger:spec.hanger,pulley:pulleySize(d),largest:d.cogs.at(-1)!});
  const chain=m.group(m.root,0,0,0,"chain");
  const size=linkSize(d.cogs.length);
  const draw=runningChain(m,chain,pitch,4.7,d.links,size);
  const quick=m.group(chain,0,0,0,"quickLink");
  const ends=[1,-1].map(side=>{
    const half=m.group(quick),slot:XY[]=[];
    for(const [cx,r,a] of [[6.35,1.75,-Math.PI/2],[3.2,2.21,Math.PI/2]]){
      for(let k=0;k<=10;k++)slot.push([cx+r*Math.cos(a+k*Math.PI/10),r*Math.sin(a+k*Math.PI/10)]);
    }
    const z=side*size.outer;
    m.shape(half,gold,[pitch/2,0,z],plateProfile(),size.wall,.087,[],[slot]);
    m.disk(half,gun,[0,0,0],1.68,size.pin,18);
    m.disk(half,silver,[0,0,-side*(size.pin/2-.24)],2,.51,18);
    m.disk(half,grey,[0,0,side*size.pin/2],1.92,.32,18);
    m.disk(half,carbon,[0,0,side*(size.pin/2+.16)],.92,.12,14);
    if(side>0)m.arrow(half,ink,7.68,0,z+size.wall*.5+.06,Math.PI,3.3,.37);
    return half;
  });
  const masterAt=(p:XYZ,q:XYZ,split:boolean)=>{
    const delta=q.map((v,i)=>v-p[i]) as XYZ;
    if(split){
      // Until lifted out with the hand, each stud stays in one free end.
      // Do not show a gold bridge across a broken chain.
      quick.position.set(...p);quick.rotation.set(0,0,0);
      ends[0].position.set(0,0,0);ends[1].position.set(...delta);
      for(const [i,n] of ends.entries()){
        const y=n.position.y+p[1],swing=Math.asin(Math.min(.97,Math.max(0,(y-4.3)/pitch)));
        // The stud stays in the last roller. Let the loose plate pivot
        // only until its free end rests against the ground.
        n.rotation.z=i?Math.PI+swing:-swing;
      }
      return;
    }
    quick.position.set((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);
    quick.rotation.set(0,-Math.atan2(delta[2],Math.hypot(delta[0],delta[1])),Math.atan2(delta[1],delta[0]),"ZYX");
    const span=Math.hypot(...delta);
    for(const [i,n] of ends.entries()){n.position.set((i?1:-1)*span/2,0,0);n.rotation.z=i?Math.PI:0}
  };
  const contact={point:[0,0,0] as XYZ,angle:0,tilt:0};
  let last=0,spindle=0;
  const start=rings[1]===d.ring?1:0;
  const place=(rear:XY,turns:number,gear:number,error=0,offset=0,tilt=0,open=false,absent=false,travel=turns,inner=start,aim=inner,trim=0,derailed=false,missingMech=false,swing=0,cut=false,onTray=false,joinAt=0,staged=false)=>{
    const ring=fd?rings[0]+(rings[1]-rings[0])*inner:d.ring;
    fd?.place(aim,trim);
    const a=Math.floor(gear),b=Math.ceil(gear),f=gear-a;
    const n=absent?10:d.cogs[a]+(d.cogs[b]-d.cogs[a])*f,z=plane(gear);
    cassette.position.set(...rear,0);driver.position.copy(cassette.position);
    spindle-=(travel-last)*tau*d.ring/n;last=travel;
    cassette.rotation.z=driver.rotation.z=spindle;
    crank.rotation.z=-turns*tau-.5;pedals.forEach((p,i)=>p.rotation.z=(i?-1:1)*crank.rotation.z);
    const split=open||cut||onTray,slot=staged?3.15:0;
    const {path,slack}=tensioner(d,g,rear,n,z,ring,54-7.5*inner,slot,{offset,error,tilt});
    if(split)relaxCage(path,tilt,d.cogs.length===1);
    const [, ,u,v]=path;
    const shift=mech.set(rear,[u[0],u[1]],[v[0],v[1]],u[2],travel*d.ring,tilt,swing);
    const stopped=shift&&Math.hypot(...shift)>.00001;
    if(stopped)for(let k=0;k<3;k++){u[k]+=shift[k];v[k]+=shift[k]}
    if(derailed)path[0]=[...g.bb,37,23];
    if(missingMech)path.splice(2,2);
    if(absent&&path.length>2)path.splice(1,1);
    if(absent&&missingMech)path[1]=[g.bb[0]-112,Math.max(95,g.bb[1]-210),47,18];
    const route=onTray?looseChain(d.links,pitch,[g.bb[0]-168,286],65):
      split?brokenRun(path,d.links,pitch,d.width):closedRoute(path);
    const excess=derailed||missingMech||absent||stopped?d.links*pitch-pitchLength(path):slack;
    if(!split&&excess>1){
      // Bow only the unladen return run, never pull the rollers off a cog.
      let k=0,gap=0;
      for(let i=1;i<route.length;i++){
        const dx=route[i][0]-route[i-1][0];
        if(dx>gap){k=i;gap=dx}
      }
      if(k){
        const start=route[k-1],end=route[k];
        const sag=Math.min(Math.max(8,Math.min(start[1],end[1])-8),Math.sqrt(excess*Math.max(1,gap)*.375));
        route.splice(k,0,...Array.from({length:13},(_,i):XYZ=>{
          const q=(i+1)/14;
          return [start[0]+q*gap,start[1]+q*(end[1]-start[1])-4*sag*q*(1-q),start[2]+q*(end[2]-start[2])];
        }));
      }
    }
    // Omit the marked pair from the batched plates. The removable link
    // shares the two actual pins, even during shifts and cage motion.
    const mark=open?-1:d.links-17;
    // Two studs engage the large ends of opposite slots before the
    // jaws spread. The tensioner takes up the corresponding 3.15 mm.
    const pins=draw(route,split||staged?0:-(travel-joinAt)*d.ring,mark,false,true,open&&cut?7:-1,onTray,slot);
    masterAt(pins[open?0:mark],pins[open?d.links-1:mark+1],open);
    // Pick a real roller on the loaded span. Orient a gauge or chain
    // tool in that span's plane even on a large cross-chain angle.
    let best=Infinity;
    const fwd=.63,x=rear[0]*(1-fwd)+g.bb[0]*fwd,y=(rear[1]+gearR(n))*(1-fwd)+(g.bb[1]+gearR(ring))*fwd;
    for(let i=0;i<d.links;i++){
      const v=pins[i],score=(v[0]-x)**2+(v[1]-y)**2;
      if(score>=best)continue;
      const u=pins[split&&i===d.links-1?i-1:(i+1)%d.links],k=u[0]<v[0]?-1:1;
      contact.point=v;best=score;
      contact.angle=Math.atan2((u[1]-v[1])*k,(u[0]-v[0])*k);
      contact.tilt=Math.atan2((v[2]-u[2])*k,Math.hypot(v[0]-u[0],v[1]-u[1]));
    }
  };
  return {pawls,plane,place,pedals,mech,contact,quick,ends,knuckle:mech.ferrule,crank,chain,cassette,rings,fd};
}
