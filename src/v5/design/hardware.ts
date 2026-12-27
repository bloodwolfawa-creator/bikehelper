import {cluster} from "../sandbox/kit";
import {rearMech} from "../garage/shiftingParts";
import {closedRoute,runningChain} from "../garage/train";
import {cogZ,gearR,pitch,plus,tensioner,type Datums,type Design,type XY} from "./geometry";
import {black,bright,carbon,dark,fire,gold,grey,gun,ink,polar,rubber,silver,tau,wall,type Drawing,type Node,type XYZ} from "./art";

export function wheel(m:Drawing,d:Design,g:Datums,front:boolean){
  const key=front?"front":"rear";
  const axle=m.group(m.root,0,0,0,key+"Wheel"),rim=m.group(axle,0,0,0,key+"Rim");
  const tire=m.group(axle,0,0,0,key+"Tyre"),disc=m.group(axle,0,0,-45,key+"Rotor");
  const hub=m.group(axle,0,0,0,key+"Hub"),spokes=m.group(axle,0,0,0,key+"Spokes");
  const wide=d.width>38,bead=d.rim*.5,half=d.width*.5,inner=bead-d.depth;
  const casing=bead+half;
  m.ring(tire,black,[0,0,0],casing,half,120);
  for(const side of [-1,1]){
    m.ring(tire,wall,[0,0,side*half*.24],casing-half*.17,.8*half,110);
    m.ring(tire,black,[0,0,side*half*.88],casing+half*.25,half*.15,110);
  }
  if(wide){
    for(let i=0;i<104;i++){
      const a=i*tau/104;
      const body=m.box(tire,rubber,polar(a,g.r-1),[4,12,d.width*.37]);
      body.rotation.z=a;
      const side=i%2?-1:1;
      m.box(tire,rubber,polar(a+.015,g.r-half*.115,half*.5*side),[5,13,d.width*.2]).rotation.set(0,-side*.49,a,"ZYX");
    }
  }
  m.washer(rim,carbon,[0,0,0],bead+3,inner,wide?31:25,90);
  for(const side of [-1,1]){
    const z=side*(wide?15.5:12.5);
    m.ring(rim,gun,[0,0,z],bead-2,1.35,96);
    m.ring(rim,grey,[0,0,z],inner+2,.95,96);
    for(let i=0;i<3;i++){
      const angle=(i+.25)*tau/3;
      const label=m.label(rim,wide?"B H   /   T R A I L":"B H   /   A E R O",polar(angle,bead-d.depth*.5,z+side*.65),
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
  m.disk(hub,gun,[0,0,0],16,78);
  for(const side of [-1,1]){
    const z=side*(front?30:side>0?20:33);
    m.disk(hub,carbon,[0,0,z],29,6);m.ring(hub,d.paint,[0,0,z],27,2.75,48);
    m.disk(hub,silver,[0,0,side*40],11,28);
  }
  // Two flanges with alternating leading/trailing spokes. Skipping k holes
  // on one flange advances k * 720/N degrees on the complete rim.
  for(let i=0;i<d.spokes;i++){
    const a=tau*i/d.spokes,side=i%2?1:-1;
    const b=a+(i%4<2?1:-1)*d.cross*2*tau/d.spokes;
    const z=side*(front?30:side>0?20:33);
    const from=polar(b,26,z),to=polar(a,inner+1);
    m.rod(spokes,i===0?fire:gun,from,to,wide?1.38:1.19,7);
    m.rod(spokes,silver,to,polar(a,inner-11),2,8);
  }
  const radius=wide?90:80;
  m.washer(disc,silver,[0,0,0],radius,radius*.74,2,60,36);
  m.disk(disc,gun,[0,0,0],26,4);
  for(let i=0;i<6;i++){
    const a=tau*i/6;
    m.rod(disc,grey,polar(a,21),polar(a+.39,radius*.79),4.6,10);
    m.disk(disc,bright,polar(a,20,2),3.6,2,6);
  }
  const fixed=m.group(m.root,0,0,0,key+"Axle");
  const caliper=m.group(m.root,0,0,0,key+"Caliper");
  const pad=m.group(caliper,0,0,0,key+"Pads");
  const calXY:XY=front?[-radius*.83,radius*.56]:[radius*.31,radius*.94];
  const block=m.group(caliper,...calXY,-45);
  const shim=m.group(caliper,...calXY,-45,key+"Block");
  shim.visible=false;
  const pads:ReturnType<Drawing['box']>[]=[];
  const ears=m.group(caliper,...calXY,-45);
  block.rotation.z=ears.rotation.z=Math.atan2(calXY[1],calXY[0]);
  for(const sign of [-1,1]){
    m.box(block,dark,[-4,0,sign*12],[29,57,14],5);
    pads.push(m.box(pad,gold,[...calXY,-45+sign*3.36],[22,40,4],1,block.rotation.z));
    for(const y of [-15,15])m.disk(block,gun,[-3,y,sign*18],8,6,24);
  }
  m.box(block,dark,[14,0,0],[11,55,33],3);
  m.box(shim,fire,[-6,0,0],[41,40,2.5],1);
  m.box(shim,fire,[-30,0,0],[9,47,6],1);shim.rotation.copy(block.rotation);
  for(const j of [0,1]){
    const side=(j?1:-1)*(front?1:-1);
    m.rod(block,gun,[-1,side*20,-13],[8,side*38,-14],8);
    m.rod(ears,gun,[1,0,-22],[8,side*38,-22],6);
    const bolt=m.group(ears,8,side*38,-26,key+"Caliper"+j);
    bolt.rotation.y=Math.PI;
    m.rod(bolt,silver,[0,0,-17],[0,0,0],3);
    m.bolt(bolt,[0,0,1],5.9);
  }
  for(const side of [-1,1]){
    m.disk(fixed,gun,[0,0,side*(front?58:79)],14,14);
    m.disk(fixed,black,[0,0,side*(front?66:87)],7,2,6);
  }
  m.disk(fixed,grey,[0,0,0],6,front?126:172);
  const nut=m.group(fixed,0,0,front?66:87,key+"Nut");nut.visible=false;
  m.disk(nut,black,[0,0,4],10,11,16);m.disk(nut,silver,[0,0,10],5,1,6);
  const qr=m.group(fixed,0,0,-(front?66:87));
  qr.visible=false;
  m.disk(qr,silver,[0,0,0],11,14);
  m.path(qr,gun,5,[0,0,-6],[-9,18,-12],[-8,43,-11],[-14,57,-9]);
  m.box(qr,dark,[-12,49,-11],[14,32,9],4,.17);
  for(const p of [tire,rim,disc,hub,spokes,block])m.batch(p);
  return {axle,caliper,calXY,fixed,qr,nut,pads,tube,block,place(pos:XY,angle:number){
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
    m.sprocket(ring,n>40?gun:i%2?silver:grey,0,n,gearR(n));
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
  const bottom=m.group(m.root,...g.bb,0,"bb");
  m.disk(bottom,carbon,[0,0,0],25,92);
  const crank=m.group(m.root,...g.bb,0,"crank");
  const chainring=m.group(crank,0,0,54,"chainring"),radius=gearR(d.ring);
  m.gear(chainring,dark,[0,0,0],radius+4,d.ring,radius*.77,4);
  m.disk(chainring,gun,[0,0,0],21,10);
  for(let i=0;i<4;i++){
    const a=tau*(i+.5)/4;
    m.rod(chainring,ink,polar(a,12),polar(a+.23,radius*.84),7);
    m.bolt(chainring,polar(a+.23,radius*.84,4),4);
  }
  m.batch(chainring);
  const pedals:Node[]=[];
  for(const side of [-1,1]){
    const arm=m.group(crank,0,0,side*67,side>0?"rightArm":"leftArm");
    m.box(arm,carbon,[side*d.crank/2,0,0],[d.crank+18,30,17],7);
    m.box(arm,gun,[side*d.crank/2,0,side*8],[d.crank*.65,9,3],1);
    m.disk(arm,gun,[0,0,side*3],18,19);
    m.disk(arm,silver,[0,0,side*13],11,3,9);
    m.disk(arm,black,[0,0,side*15],6,1,6);
    const pedal=m.group(arm,side*d.crank,0,side*45,side>0?"rightPedal":"leftPedal");
    m.disk(pedal,grey,[0,0,0],8,110);
    for(const sign of [-1,1]){
      m.box(pedal,dark,[sign*36,0,0],[12,14,91],3);
      m.box(pedal,dark,[0,0,sign*43],[78,15,10],3);
      for(const z of [-35,0,35])m.box(pedal,silver,[sign*36,0,z],[5,18,5]);
    }
    m.batch(pedal);pedals.push(pedal);
  }
  const mech=rearMech(m,m.root);
  const chain=m.group(m.root,0,0,0,"chain");
  const draw=runningChain(m,chain,pitch,4.7,d.links);
  const quick=m.group(chain,0,0,0,"quickLink");
  for(const z of [4.8,-4.8])m.box(quick,gold,[0,0,z],[20,8,1.8],.65);
  for(const x of [-pitch/2,pitch/2])m.disk(quick,grey,[x,0,5.8],2.3,1);
  let last=0,spindle=0;
  const place=(rear:XY,turns:number,gear:number,error=0,offset=0,tilt=0,open=false,absent=false,travel=turns)=>{
    const a=Math.floor(gear),b=Math.ceil(gear),f=gear-a;
    const n=absent?10:d.cogs[a]+(d.cogs[b]-d.cogs[a])*f,z=cogZ(gear,d.cogs.length);
    cassette.position.set(...rear,0);driver.position.copy(cassette.position);
    spindle-=(travel-last)*tau*d.ring/n;last=travel;
    cassette.rotation.z=driver.rotation.z=spindle;
    crank.rotation.z=-turns*tau-.5;pedals.forEach(p=>p.rotation.z=-crank.rotation.z);
    const {path,slack}=tensioner(d,g,absent?plus(rear,[25,-15]):rear,n,z);
    const [, ,u,v]=path;
    u[1]-=offset;v[1]-=offset;
    u[2]-=error;v[2]-=error;
    mech.set(rear,[u[0],u[1]],[v[0],v[1]],u[2],travel*d.ring,tilt);
    const route=closedRoute(path);
    if(slack>1){
      // Bow only the unladen return run, never pull the rollers off a cog.
      let k=0,gap=0;
      for(let i=1;i<route.length;i++){
        const dx=route[i][0]-route[i-1][0];
        if(dx>gap){k=i;gap=dx}
      }
      if(k){
        const start=route[k-1],end=route[k];
        const sag=Math.sqrt(slack*Math.max(1,gap)*.375);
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
  };
  return {place,mech,knuckle:mech.ferrule,crank,chain,cassette};
}
