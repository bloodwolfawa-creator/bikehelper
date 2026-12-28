import {along,gearR,plus,ray,type Datums,type Design,type XY} from "../design/geometry";
import {black,carbon,dark,grey,gun,ink,polar,silver,tau,xyz,type Drawing,type Node,type XYZ} from "../design/art";
import {aim,keyHead,screw} from "./fasteners";
import {bottom as dims} from "../design/interfaces";
import {toothedPlate} from "../design/gearStack";
import {bottomBracket,leftCrank,shaft} from "./bracket";
import {platform} from "./platform";
import {ringsFor} from "./kit";

// This model represents a four arm spider on a two-piece crank and BSA
// external cups. The axle and spider stay permanently with the right arm.
export function crankset(m:Drawing,d:Design,g:Datums){
  const rings=ringsFor(d,m.b.gear?.rings);
  bottomBracket(m,g.bb);
  const crank=m.group(m.root,...g.bb,0,"crank");
  shaft(m,crank);
  const bcd=Math.min(rings.length===2?55:48,gearR(rings.at(-1)!)-16);
  const mount=(i:number)=>tau*(i+.5)/4+.17;
  const zOuter=54;
  for(const [j,n] of rings.entries()){
    const plate=m.group(crank,0,0,zOuter-7.5*j,j?"innerRing":"chainring"),r=gearR(n);
    const width=d.cogs.length===1?2.6:d.cogs.length<=8?1.93:1.76;
    m.shape(plate,j?grey:carbon,[0,0,0],toothedPlate(n,r),width,0,[[0,0,r-11]]);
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
  m.washer(crank,gun,[0,0,55.4],19,16.55,10.2,44);m.batch(crank);
  const pedals:Node[]=[];
  const l=d.crank;
  for(const side of [-1,1]){
    const right=side>0;
    const arm=m.group(crank,0,0,right?dims.right:-dims.left,right?"rightArm":"leftArm");
    if(right){
      const outline:XY[]=[[-13,-15],[1,-20],[l-8,-13],[l+7,-12],[l+13,-7],[l+13,7],[l+6,12],[l-9,13],[0,20],[-14,15],[-19,3]];
      m.shape(arm,carbon,[0,0,0],outline,17,1.45,[[0,0,12.55],[l,0,10.98]]);
      m.box(arm,gun,[l*.5,0,8.5],[l*.62,7.5,1.1],.5);
      m.washer(arm,gun,[0,0,0],12.1,10.06,17,38);
      m.washer(arm,silver,[l,0,0],9.68,7.16,19,40);
      m.washer(arm,black,[0,0,9.12],14,9.1,1.42,38);
    }else leftCrank(m,arm,l);
    const spindle=aim(m.group(arm,side*l,0,side*dims.pedal-arm.position.z,right?"rightPedal":"leftPedal"),[0,0,side]);
    pedals.push(platform(m,spindle,side));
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
    m.disk(limit,grey,[0,0,-6],2.5,12,13);
    keyHead(m,limit,"driver",2,3.25,2);
  }
  return {lug,place(t:number,trim=0){
    const z=54-7.5*t+trim;guard.position.z=z;
    guard.position.y=y+1.28*Math.sin(t*Math.PI);
    linkage.forEach(p=>p(z));
  }};
}
