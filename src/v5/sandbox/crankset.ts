import {along,gearR,plus,ray,type Datums,type Design,type XY} from "../design/geometry";
import {black,bright,carbon,dark,grey,gun,ink,polar,silver,tau,xyz,type Drawing,type Node,type XYZ} from "../design/art";
import {aim,bearingUnit,screw,threadMesh} from "./fasteners";
import {ringsFor} from "./kit";

// This model represents a four arm spider on a two-piece crank and BSA
// external cups. The axle and spider stay permanently with the right arm.
export function crankset(m:Drawing,d:Design,g:Datums){
  const rings=ringsFor(d,m.b.gear?.rings);
  const bottom=m.group(m.root,...g.bb,0,"bb");
  m.washer(bottom,black,[0,0,0],14.9,12.9,64,32);
  for(const s of [-1,1]){
    const cup=aim(m.group(m.root,...g.bb,s*34,s>0?"rightCup":"leftCup"),[0,0,s]);
    m.washer(cup,gun,[0,0,-6],16.96,15,12,42);
    const helix=m.group(cup);threadMesh(m,helix as Node,17.4,12,25.4/24,-s);
    m.washer(cup,gun,[0,0,4.6],21.3,18.8,9.2,42);
    const unit=m.group(cup,0,0,4.6);
    bearingUnit(m,unit,18.87,12,8.9);
    for(let i=0;i<16;i++){
      const a=tau*i/16;
      m.box(cup,grey,polar(a,21.4,4),[1.8,4.2,8],.35,a);
    }
    m.batch(cup);
  }
  const crank=m.group(m.root,...g.bb,0,"crank");
  m.washer(crank,silver,[0,0,0],11.96,9.5,148,42);
  for(let i=0;i<24;i++){
    const a=tau*i/24;
    m.box(crank,grey,polar(a,12,-62),[.8,1.3,22],0,a);
  }
  const bcd=Math.min(rings.length===2?55:48,gearR(rings.at(-1)!)-16);
  const mount=(i:number)=>tau*(i+.5)/4+.17;
  const zOuter=54;
  for(const [j,n] of rings.entries()){
    const plate=m.group(crank,0,0,zOuter-7.5*j,j?"innerRing":"chainring"),r=gearR(n);
    m.gear(plate,j?grey:carbon,[0,0,0],r+3.2,n,r-11,2.35);
    for(let i=0;i<4;i++){
      const a=mount(i),pos=polar(a,bcd);
      const p=m.group(plate,...pos);p.rotation.z=a;
      const edge=r-8-bcd;
      m.shape(p,j?gun:dark,[0,0,0],[[-7,-5],[-3,-8],[edge,-12],[edge,12],[-5,7]],3.15,0,[[0,0,4.25]]);
      m.washer(p,silver,[0,0,j?1.6:-1.6],6.6,4.1,1.4,18);
      if(!j){
        const seat=polar(a,bcd,50.3),ear=m.group(crank,...seat);ear.rotation.z=a;
        m.shape(ear,carbon,[0,0,0],[[-bcd+11,-9],[-bcd+12,9],[2,8],[7,3],[7,-4],[3,-8]],4,0,[[0,0,4.1]]);
        screw(m,plate,"ringBolt"+i,[...pos.slice(0,2),2.5] as XYZ,8,rings.length===2?12:9,[0,0,1],"hex",.75);
      }
    }
    if(!j&&rings.length>1)for(let i=0;i<8;i++){
      const a=tau*(i+.17)/8;
      m.disk(plate,silver,polar(a,r-7,-2.2),1.8,2.8,10);
    }
  }
  m.washer(crank,gun,[0,0,54],19,11.9,16,32);m.batch(crank);
  const pedals:Node[]=[];
  for(const side of [-1,1]){
    const right=side>0;
    const arm=m.group(crank,0,0,side*65,right?"rightArm":"leftArm");
    const l=d.crank;
    const outline:XY[]=[[-13,-15],[1,-20],[l-8,-13],[l+7,-12],[l+13,-7],[l+13,7],[l+6,12],[l-9,13],[0,20],[-14,15],[-19,3]];
    const body=m.group(arm);if(!right)body.rotation.z=Math.PI;
    m.shape(body,carbon,[0,0,0],outline,17,2.1,[[0,0,right?11:14],[l,0,8.95]]);
    m.box(body,gun,[l*.5,0,side*8.5],[l*.62,7.5,1.1],.5);
    m.washer(arm,gun,[0,0,side*2],18,12.1,21,28);
    m.washer(arm,silver,[side*l,0,0],10,7.1,17.6,24);
    if(!right){
      m.box(arm,dark,[-17,0,1],[13,36,24],3);
      const tab=m.group(arm,-18,1,0,"safetyPlate");
      m.box(tab,gun,[0,0,0],[11,2.8,25],1);m.rod(tab,silver,[0,0,2],[9,0,2],1.6);
      for(const [i,h] of [-1,1].entries())screw(m,arm,"armPinch"+i,[-18,h*18,h*6.5],6,31,[0,h,0]);
      const cap=aim(m.group(arm,0,0,-12.5,"preload"),[0,0,-1]);
      m.washer(cap,black,[0,0,1],13,7.7,3.2,32);
      threadMesh(m,cap,10,7,1);m.washer(cap,ink,[0,0,-3.5],9.56,7.5,7,26);
      for(let i=0;i<8;i++)m.box(cap,carbon,polar(i*tau/8,7.3,1),[2.8,2.3,3.2],.3,i*tau/8);
    }else m.washer(arm,black,[0,0,13],14,9.1,2.2,26);
    // The wrench engages flats next to the crank, not the cage centre.
    const spindle=aim(m.group(arm,side*l,0,side*10,right?"rightPedal":"leftPedal"),[0,0,side]);
    threadMesh(m,spindle,7.145,14,1.27,side);
    m.disk(spindle,gun,[0,0,40],6.62,108,20);
    m.disk(spindle,silver,[0,0,5.5],8.65,10,6);
    const pedal=m.group(spindle,0,0,59);
    m.disk(pedal,grey,[0,0,0],8,93);
    for(const sign of [-1,1]){
      m.box(pedal,dark,[sign*38,0,0],[12,14,91],3);
      m.box(pedal,dark,[0,0,sign*43],[82,15,10],3);
      m.rod(pedal,gun,[sign*36,0,-27],[0,0,-6],4.3);
      m.rod(pedal,gun,[sign*36,0,27],[0,0,6],4.3);
      for(const z of [-35,-11,11,35])m.rod(pedal,silver,[sign*38,-9,z],[sign*38,9,z],1.9,7);
      m.box(pedal,"#dc8c24",[sign*44,0,0],[1.2,7,51],.4);
    }
    m.batch(pedal);pedals.push(pedal);
  }
  return {crank,rings,pedals};
}

// The guide is a single riveted cage. Cable tension swings the two short
// links, carrying both side plates and maintaining their separation.
export function frontChanger(m:Drawing,d:Design,g:Datums,big:number){
  const r=gearR(big),at=ray(g.bb,g.seat,r+51);
  const fd=m.group(m.root,...at,0,"fd");
  const sleeve=aim(m.group(fd),xyz(ray([0,0],g.seat,1)));
  m.washer(sleeve,gun,[0,0,0],22.5,19,15,30);
  m.rod(fd,gun,[0,0,18],[9,3,28],8);
  screw(m,fd,"fdMount",[9,3,34],6,18);
  const guard=m.group(fd,0,0,0,"fdGuard");
  const x=g.bb[0]-at[0],y=g.bb[1]-at[1]+r+2;
  guard.position.set(x,y,54);
  for(const s of [-1,1]){
    m.shape(guard,s<0?grey:silver,[0,0,5.1*s],[[-55,-9],[-38,-3],[-12,0],[30,-3],[29,9],[6,16],[-23,14],[-55,5]],1.65,.35);
  }
  m.rod(guard,gun,[-53,3,-5],[-53,3,5],2);
  m.rod(guard,grey,[18,11,-5],[18,11,5],3.1);
  const linkage=[-1,1].map(s=>{
    const hanger=m.stay(fd,s===1?gun:ink,[0,0,0],[0,1,0],4.8);
    m.disk(fd,gun,[s*8,-8,28],5,12);
    m.disk(guard,grey,[-21+s*8,11,-7],5.5,7);
    return (z:number)=>hanger([s*8,-8,28],[x-21+s*8,guard.position.y+11,z-7]);
  });
  const lug=m.group(fd,-10,13,29);
  m.rod(fd,gun,[0,1,28],[-10,13,29],5);
  screw(m,lug,"fdAnchor",[0,0,4],5,11);
  for(const j of [0,1]){
    const limit=aim(m.group(fd,8+j*7,14,24,j?"fdHigh":"fdLow"),[0,1,0]);
    m.disk(limit,grey,[0,0,-5],2.5,12,13);
    m.disk(limit,silver,[0,0,1],3.25,2,14);
    for(const a of [0,Math.PI/2])m.box(limit,black,[0,0,2],[5.5,.7,.3],0,a);
  }
  return {lug,place(t:number,trim=0){
    const z=54-7.5*t+trim;guard.position.z=z;
    guard.position.y=y+1.28*Math.sin(t*Math.PI);
    linkage.forEach(p=>p(z));
  }};
}
