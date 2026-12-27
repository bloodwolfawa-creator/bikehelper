import {crankset,frontChanger} from "../sandbox/crankset";
import {mechanical} from "../../data/assembly";
import {wheelSection,hubAndRays,axleClasp,rotor} from "../sandbox/rolling";
import {screw} from "../sandbox/fasteners";
import {cluster} from "../sandbox/kit";
import {rearMech} from "../garage/shiftingParts";
import {closedRoute,pitchLength,runningChain} from "../garage/train";
import {cogZ,gearR,pitch,plus,tensioner,type Datums,type Design,type XY} from "./geometry";
import {black,bright,carbon,dark,fire,gold,grey,gun,ink,polar,rubber,silver,tau,wall,type Drawing,type Node,type XYZ} from "./art";

export function wheel(m:Drawing,d:Design,g:Datums,front:boolean){
  const key=front?"front":"rear";
  const axle=m.group(m.root,0,0,0,key+"Wheel"),rim=m.group(axle,0,0,0,key+"Rim");
  const tire=m.group(axle,0,0,0,key+"Tyre"),disc=m.group(axle,0,0,-45,key+"Rotor");
  const hub=m.group(axle,0,0,0,key+"Hub"),spokes=m.group(axle,0,0,0,key+"Spokes");
  const wide=d.width>38,bead=d.rim*.5,half=d.width*.5,inner=bead-d.depth;
  const casing=bead+half;
  const flank=wheelSection(m,d,rim,tire);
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
  m.rod(valve,silver,[0,-d.depth,0],[0,28,0],2.8);
  m.rod(valve,black,[0,24,0],[0,34,0],4.1);
  const tube=m.group(axle,0,0,0,key+"Tube");
  m.ring(tube,rubber,[0,0,0],casing,half*.78,96);
  tube.visible=false;
  const radius=wide?90:80;
  const fixed=m.group(m.root,0,0,0,key+"Axle");
  const {rays,quick}=hubAndRays(m,d,key,hub,spokes,fixed);
  const {qr,nut}=axleClasp(m,fixed,key,quick);
  const track=rotor(m,disc,key,radius);
  const cable=m.b.config.plan?.slots["slot.brakes"]===mechanical;
  const caliper=m.group(m.root,0,0,0,key+"Caliper");
  const pad=m.group(caliper,0,0,0,key+"Pads");
  const calXY:XY=front?[-radius*.83,radius*.56]:[radius*.31,radius*.94];
  const block=m.group(caliper,...calXY,-45);
  const shim=m.group(caliper,...calXY,-45,key+"Block");
  shim.visible=false;
  const pads:Node[]=[],pistons:Node[]=[],linings=[] as ReturnType<Drawing["box"]>[];
  const ears=m.group(caliper,...calXY,-45);
  block.rotation.z=ears.rotation.z=Math.atan2(calXY[1],calXY[0]);
  for(const sign of [-1,1]){
    m.box(block,dark,[-4,0,sign*12],[29,57,14],5);
    const plate=m.group(pad,...calXY,-45+sign*2.92,key+(sign>0?"Inboard":"Outboard"));pads.push(plate);
    plate.rotation.z=block.rotation.z;
    m.box(plate,gun,[-2,0,sign*1.16],[23,40,1.75],.5);
    linings.push(m.box(plate,"#a36742",[-2,0,-sign*.68],[21,36,2],.45));
    m.shape(plate,grey,[11,0,sign*1.16],[[-5,-9],[5,-5],[5,5],[-5,9]],1.75,0,[[.4,0,2.2]]);
    if(!cable){
      const piston=m.group(block);pistons.push(piston);
      for(const y of [-15,15]){
        m.disk(block,gun,[-3,y,sign*18],8,6,24);
        m.washer(piston,grey,[-4,y*.73,sign*6.3],7,5.8,2.7,20);
      }
    }
  }
  const spring=m.group(pad,...calXY,-45,key+"PadSpring");spring.rotation.z=block.rotation.z;
  for(const s of [-1,1]){
    m.path(spring,silver,.78,[6,s*20,-3],[8,s*19,-.6],[9,s*14,0],[6,s*20,3]);
    m.rod(spring,silver,[8,s*19,0],[8,0,0],.7);
  }
  for(const j of [-1,1])m.box(block,dark,[14,j*19,0],[10,13,33],2);
  screw(m,block,key+"PadPin",[11.4,0,-19.5],4,40,[0,0,-1]);
  let actuator:Node|undefined;
  let port:Node;
  if(cable){
    const fixedPad=m.group(block,-3,0,20,key+"InPad");
    m.disk(fixedPad,gun,[0,0,0],12,6,18);m.bolt(fixedPad,[0,0,3],7);
    actuator=m.group(block,-4,1,-21);
    m.disk(actuator,gun,[0,0,0],13,8);
    m.rod(actuator,silver,[0,0,-3],[25,24,-3],5);
    m.bolt(actuator,[0,0,-3],6);
    port=m.group(actuator,25,24,-7);
    screw(m,port,key+"Union",[0,0,0],6,12,[0,0,-1]);
    m.rod(block,gun,[0,-15,-16],[23,-26,-26],5);
    m.rod(block,grey,[23,-26,-26],[23,-12,-26],3.5);
  }else{
    port=m.group(block,16,21,-12);
    screw(m,port,key+"Union",[0,0,0],6,9,[1,0,0],"union",.75);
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
  return {axle,caliper,calXY,fixed,qr,nut,pads,tube,block,treads,track,linings,pistons,rays,actuator,port,cable,quick,place(pos:XY,angle:number){
    for(const g of [axle,caliper,fixed])g.position.set(...pos,0);
    axle.rotation.z=angle;
  }};
}

export function transmission(m:Drawing,d:Design,g:Datums){
  const cassette=m.group(m.root,0,0,0,"cassette");
  const driver=m.group(m.root,0,0,0,"driver");
  const end=cogZ(0,d.cogs.length)-.8,driverLength=end-18,mid=18+driverLength*.5;
  const core=Math.min(gearR(d.cogs[0])-5.9,15.42);
  m.washer(driver,gun,[0,0,mid],core,7.8,driverLength,32);
  for(let i=0;i<9;i++){
    const angle=tau*(i+.48)/9;
    m.box(driver,grey,polar(angle,core+.74,mid),[1.5,i===5?3.2:4.6,driverLength-.3],0,angle);
  }
  m.batch(driver);
  const {loose}=cluster(d);
  const carrier=loose<d.cogs.length?m.group(cassette,0,0,0,"carrier"):undefined;
  for(let i=0;i<d.cogs.length;i++){
    const n=d.cogs[i],z=cogZ(i,d.cogs.length),ring=m.group(i<loose?cassette:carrier!,0,0,z,i<loose?"cog"+i:undefined);
    m.sprocket(ring,n>40?gun:i%2?silver:grey,0,n,gearR(n)).userData.tooth=i;
    if(i>=loose&&n>=18)for(let j=0;j<5;j++){
      m.disk(ring,gun,polar(j*tau/5,gearR(n)*.71,1.15),2.1,1.38,10);
    }
    if(i+1<d.cogs.length){
      const z1=(z+cogZ(i+1,d.cogs.length))/2;
      const spacer=i===0?m.group(ring,0,0,z1-z):m.group(i<loose?cassette:carrier!,0,0,z1,i<loose?"spacer"+i:undefined);
      if(i>=loose)for(let j=0;j<5;j++){
        const r=gearR(n)*.71;
        m.disk(spacer,gun,polar(j*tau/5,r),2,5);
      }
      m.washer(spacer,carbon,[0,0,0],18,16,1.7,20);
    }
  }
  const lock=m.group(cassette,0,0,cogZ(0,d.cogs.length)+2.5,"lockring");
  m.washer(lock,carbon,[0,0,0],Math.min(17,gearR(d.cogs[0])*.82),10,5,24);
  m.ring(lock,grey,[0,0,2.4],14.2,.48,36);
  for(let i=0;i<12;i++)m.box(lock,grey,polar(tau*i/12,10),[2.6,2,5],0,tau*i/12);
  m.batch(lock);
  const {crank,pedals,rings}=crankset(m,d,g);
  const fd=rings.length===2?frontChanger(m,d,g,rings[0]):undefined;
  const mech=rearMech(m,m.root,{m,single:d.cogs.length===1});
  const chain=m.group(m.root,0,0,0,"chain");
  const draw=runningChain(m,chain,pitch,4.7,d.links);
  const quick=m.group(chain,0,0,0,"quickLink");
  for(const z of [4.8,-4.8])m.box(quick,gold,[0,0,z],[20,8,1.8],.65);
  for(const x of [-pitch/2,pitch/2])m.disk(quick,grey,[x,0,5.8],2.3,1);
  const contact={point:[0,0,0] as XYZ,angle:0,tilt:0};
  let last=0,spindle=0;
  const start=rings[1]===d.ring?1:0;
  const place=(rear:XY,turns:number,gear:number,error=0,offset=0,tilt=0,open=false,absent=false,travel=turns,inner=start,aim=inner,trim=0,derailed=false,missingMech=false,swing=0)=>{
    const ring=fd?rings[0]+(rings[1]-rings[0])*inner:d.ring;
    fd?.place(aim,trim);
    const a=Math.floor(gear),b=Math.ceil(gear),f=gear-a;
    const n=absent?10:d.cogs[a]+(d.cogs[b]-d.cogs[a])*f,z=cogZ(gear,d.cogs.length);
    cassette.position.set(...rear,0);driver.position.copy(cassette.position);
    spindle-=(travel-last)*tau*d.ring/n;last=travel;
    cassette.rotation.z=driver.rotation.z=spindle;
    crank.rotation.z=-turns*tau-.5;pedals.forEach((p,i)=>p.rotation.z=(i?-1:1)*crank.rotation.z);
    const {path,slack}=tensioner(d,g,absent?plus(rear,[25,-15]):rear,n,z,ring,54-7.5*inner);
    const [, ,u,v]=path;
    u[1]-=offset;v[1]-=offset;
    u[2]-=error;v[2]-=error;
    mech.set(rear,[u[0],u[1]],[v[0],v[1]],u[2],travel*d.ring,tilt,swing);
    if(derailed)path[0]=[...g.bb,37,23];
    if(missingMech)path.splice(2,2);
    if(absent&&path.length>2)path.splice(1,1);
    if(absent&&missingMech)path[1]=[g.bb[0]-112,Math.max(95,g.bb[1]-210),47,18];
    const route=closedRoute(path);
    const excess=derailed||missingMech||absent?d.links*pitch-pitchLength(path):slack;
    if(excess>1){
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
    const pins=draw(route,-travel*d.ring,3,false,true),p=pins[3],q=pins[4];
    quick.position.set((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);
    quick.rotation.set(0,-Math.atan2(q[2]-p[2],Math.hypot(q[0]-p[0],q[1]-p[1])),Math.atan2(q[1]-p[1],q[0]-p[0]),"ZYX");
    quick.visible=!open;
    // Pick a real roller on the loaded span. Orient a gauge or chain
    // tool in that span's plane even on a large cross-chain angle.
    let best=Infinity;
    const fwd=.63,x=rear[0]*(1-fwd)+g.bb[0]*fwd,y=(rear[1]+gearR(n))*(1-fwd)+(g.bb[1]+gearR(ring))*fwd;
    for(let i=0;i<d.links;i++){
      const v=pins[i],score=(v[0]-x)**2+(v[1]-y)**2;
      if(score>=best)continue;
      const u=pins[(i+1)%d.links],k=u[0]<v[0]?-1:1;
      contact.point=v;best=score;
      contact.angle=Math.atan2((u[1]-v[1])*k,(u[0]-v[0])*k);
      contact.tilt=Math.atan2((v[2]-u[2])*k,Math.hypot(v[0]-u[0],v[1]-u[1]));
    }
  };
  return {place,mech,contact,knuckle:mech.ferrule,crank,chain,cassette,rings,fd};
}
