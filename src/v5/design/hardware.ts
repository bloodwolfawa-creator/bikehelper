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
  m.rod(rim,silver,[0,-inner,0],[0,28-inner,0],2.8);
  m.rod(rim,black,[0,24-inner,0],[0,34-inner,0],4.1);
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
  block.rotation.z=Math.atan2(calXY[1],calXY[0]);
  for(const sign of [-1,1]){
    m.box(block,dark,[-4,0,sign*12],[29,57,14],5);
    m.box(pad,gold,[...calXY,-45+sign*4],[22,40,4],1,block.rotation.z);
    for(const y of [-15,15])m.disk(block,gun,[-3,y,sign*18],8,6,24);
  }
  m.box(block,dark,[14,0,0],[11,55,33],3);
  for(const side of [-1,1]){
    m.disk(fixed,gun,[0,0,side*(front?58:79)],14,14);
    m.disk(fixed,black,[0,0,side*(front?66:87)],8,2,6);
  }
  m.disk(fixed,grey,[0,0,0],6,front?126:172);
  for(const p of [tire,rim,disc,hub,spokes,block])m.batch(p);
  return {axle,caliper,calXY,fixed,place(pos:XY,angle:number){
    for(const g of [axle,caliper,fixed])g.position.set(...pos,0);
    axle.rotation.z=angle;
  }};
}

export function transmission(m:Drawing,d:Design,g:Datums){
  const cassette=m.group(m.root,0,0,0,"cassette");
  const driver=m.group(m.root,0,0,0,"driver");
  m.disk(driver,gun,[0,0,46],16.7,52,18);
  for(let i=0;i<d.cogs.length;i++){
    const n=d.cogs[i],z=cogZ(i,d.cogs.length),ring=m.group(cassette,0,0,z,"cog"+i);
    m.gear(ring,n>40?gun:i%2?silver:grey,[0,0,0],gearR(n)+3,n,Math.min(gearR(n)*.76,16),1.8);
    if(i+1<d.cogs.length){
      const spacer=m.group(cassette,0,0,(z+cogZ(i+1,d.cogs.length))/2,"spacer"+i);
      m.washer(spacer,carbon,[0,0,0],18,16,1.7,20);
    }
  }
  const lock=m.group(cassette,0,0,cogZ(0,d.cogs.length)+2.5,"lockring");
  m.washer(lock,carbon,[0,0,0],17,10,5,24);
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
  let last=0,spindle=0;
  const place=(rear:XY,turns:number,gear:number)=>{
    const a=Math.floor(gear),b=Math.ceil(gear),f=gear-a;
    const n=d.cogs[a]+(d.cogs[b]-d.cogs[a])*f,z=cogZ(gear,d.cogs.length);
    cassette.position.set(...rear,0);driver.position.copy(cassette.position);
    spindle-=(turns-last)*tau*d.ring/n;last=turns;
    cassette.rotation.z=driver.rotation.z=spindle;
    crank.rotation.z=-turns*tau-.5;pedals.forEach(p=>p.rotation.z=-crank.rotation.z);
    const {path,slack}=tensioner(d,g,rear,n,z);
    const [, ,u,v]=path;
    mech.set(rear,[u[0],u[1]],[v[0],v[1]],z,turns*d.ring);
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
    draw(route,-turns*d.ring,3);
  };
  return {place,mech,knuckle:mech.ferrule,crank,chain,cassette};
}
