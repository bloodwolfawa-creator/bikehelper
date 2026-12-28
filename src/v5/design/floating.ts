import {bright,black,gun,grey,silver,carbon,dark,gold,sea,fire,polar,tau,type Drawing,type Node} from "./art";
import {freewheel as wheel,leafOutline,lift,lockedPhase,pawlAt,rampRadius} from "./engagement";
import {ratchet,type Params} from "./mechanisms";
import type {XY} from "./geometry";
import type {Section} from "./sections";

const {pitch,land,mm}=wheel;
const radial=(a:number,r:number):XY=>[r*Math.cos(a),r*Math.sin(a)];
const tooth:XY[]=[];
for(let i=0;i<wheel.count;i++){
  for(let j=0;j<=10;j++){
    const u=j===0?0:land+(j-1)*(1-land)/9;
    tooth.push(radial(-(i+u)*pitch,rampRadius(u)+.009));
  }
}
const rim=Array.from({length:120},(_,i)=>radial(i*tau/120,80));
const jaw=leafOutline.slice();
const lip=Math.atan2(3.82,4);
for(let j=1;j<28;j++)jaw.push(radial(lip+j*(tau-2*lip)/28,Math.hypot(4,3.82)));

function teeth(m:Drawing,parent:Node){
  m.shape(parent,silver,[0,0,0],rim,16,0,[],[tooth]);
  m.ring(parent,grey,[0,0,7.97],77.9,.44,96);
}
function pockets(m:Drawing,parent:Node,large=false){
  const plate=m.group(parent);
  plate.scale.y=-1;
  m.washer(plate,carbon,[0,0,-8.7],63,33,3.2,72);
  m.washer(plate,gun,[0,0,0],44,33,14.2,72);
  const pawls=Array.from({length:3},(_,i)=>{
    const holder=m.group(plate),lever=m.group(holder,54,0,0,large?"pawl"+i:undefined);
    holder.rotation.z=i*tau/3;
    m.arc(holder,carbon,[0,0,0],62,43,13.3,.627,tau/3-.105,28);
    // Rounded lobe in a machined socket. The lobe is part of the pawl.
    m.arc(holder,grey,[54,0,0],7.76,5.64,13.85,2.12,tau+.105,48);
    m.arc(holder,carbon,[0,0,0],55,43,13.12,-.238,-.098,10);
    m.shape(lever,gold,[0,0,0],jaw,13.58);
    if(large){
      for(const sign of [-1,1]){
        m.shape(lever,"#b97332",[0,0,sign*6.798],[[3,1.4],[9,-.12],[18,.32],[16,1.65],[7,2.51]],.032);
        m.box(lever,bright,[26.45,.74,sign*6.802],[1.39,1,.05],0,-.38);
      }
      m.arc(holder,gun,[0,0,6.71],59,47,.36,.78,1.73,36);
      for(const a of [.82,1.68])m.disk(holder,grey,polar(a,53,6.87),1.12,.14,12);
    }
    // A folded leaf bears on the underside. The tip slides along the
    // pawl while the fixed hook remains seated in the carrier.
    const count=large?10:4;
    const strip=Array.from({length:count},()=>m.box(holder,sea,[0,0,0],[1,.91,10.6]));
    const key=m.group(holder);
    m.box(holder,sea,[42.5,11.26,0],[.9,4.5,10.6],0,-.2);
    const force=large?m.arrow(lever,fire,29,0,10,0,23,2):undefined;
    function turn(a:number){
      lever.rotation.z=a;
      const x=54+15*Math.cos(a)-4.4*Math.sin(a),y=15*Math.sin(a)+4.4*Math.cos(a);
      let bx=42.96,by=9.23;
      for(let j=0;j<count;j++){
        const q=(j+1)/count,r=1-q;
        const px=42.96*r**3+3*r*r*q*40.6+3*r*q*q*(x-4)+q**3*x;
        const py=9.23*r**3+3*r*r*q*19+3*r*q*q*(y+3.2)+q**3*y;
        const o=strip[j];
        o.position.set((px+bx)/2,(py+by)/2,0);
        o.rotation.z=Math.atan2(py-by,px-bx);o.scale.x=Math.hypot(px-bx,py-by)+.12;
        if(j===Math.floor(count*.62))key.position.set(px,py,5.35);
        bx=px;by=py;
      }
    }
    return {lever,force,key,turn};
  });
  return pawls;
}

// Full bike and section share the same contact profile. Coordinates of the
// small cartridge are given relative to the drive-side face of the hub.
export function hubRing(m:Drawing,hub:Node,end:number){
  const group=m.group(hub,0,0,end-3.3);group.scale.setScalar(mm);
  group.rotation.z=-lockedPhase;
  teeth(m,group);group.userData.inspect="内齿圈";
  m.washer(hub,gun,[0,0,end-3.05],21.05,80*mm,6.1,60);
  m.washer(hub,grey,[0,0,end-6.46],20.56,13.99,.74,52);
}
export function freeBody(m:Drawing,driver:Node,boss:number){
  const group=m.group(driver,0,0,boss-3.3);
  group.scale.set(mm,mm,-mm);group.userData.inspect="棘爪与簧片";
  const items=pockets(m,group);
  m.washer(driver,black,[0,0,boss-.6],19.18,15.2,1.2,64);
  m.washer(driver,grey,[0,0,boss-.54],15.22,7.8,1.15,48);
  return (driverAngle:number,rearAngle:number,loose=false)=>{
    const phase=lockedPhase+driverAngle-rearAngle;
    const engaged=Math.abs(phase-lockedPhase-Math.round((phase-lockedPhase)/pitch)*pitch)<1e-6;
    const a=lift(loose||engaged?wheel.high:pawlAt(phase));
    for(const item of items)item.turn(a);
  };
}

export function hub(m:Section){
  const root=m.root,shell=m.group(root,0,0,0,"ratchetRing"),core=m.group(root,0,0,0,"pawlCarrier"),seal=m.group(root);
  m.width=222;m.height=218;m.elevation=.23;m.yaw=-.25;
  m.washer(shell,carbon,[0,0,-14],91,42,7.3,100);
  m.washer(shell,dark,[0,0,0],91,80,21,100);
  m.ring(shell,gun,[0,0,10.2],87,1.2,100);
  m.ring(shell,grey,[0,0,10.2],89.6,.62,100);
  teeth(m,shell);
  for(let i=0;i<24;i++)m.box(shell,i%6?grey:sea,polar(-i*pitch,83,10.57),[4,1.1,.35],0,-i*pitch);
  m.batch(shell);
  const pawls=pockets(m,core,true);
  m.washer(core,silver,[0,0,0],33,30,18,56);
  m.washer(core,black,[0,0,0],30,23,17,52);
  m.washer(root,grey,[0,0,1],23,20,68,52);
  m.washer(root,gun,[0,0,1],20,14,73,52);
  m.ring(root,bright,[0,0,35],21.4,.41,60);
  // Only a sector of the dust seal is shown so it never hides the claws.
  m.arc(seal,black,[0,0,11],80,63.3,5,Math.PI*.94,Math.PI*1.14,42);
  m.arc(seal,gun,[0,0,13.57],77,66,.39,Math.PI*.94,Math.PI*1.14,42);
  m.arc(seal,grey,[0,0,13.78],76,75,.3,Math.PI*.94,Math.PI*1.14,42);
  m.tag("棘爪",pawls[2].lever,[15,0,7],.86,-.63);
  const rimLabel=m.group(root);
  m.tag("内齿圈",rimLabel,polar(2.44,77,8),-.9,-.71);
  m.tag("弹片",pawls[1].key,[0,0,0],-.88,.66);
  m.tag("内轴",root,[15,-9,35],.9,.59);
  return (t:number,p:Params)=>{
    const f=ratchet(t,p);
    core.rotation.z=f.driver;shell.rotation.z=f.hub;
    seal.rotation.z=f.driver-.16;rimLabel.position.z=-p.split*.21;
    // The springs and the claws move out with their carrier, just as
    // they would during removal. Never split them along arbitrary axes.
    seal.position.z=p.split*.64;core.position.z=p.split*.255;shell.position.z=-p.split*.21;
    for(const {turn,force} of pawls){
      turn(f.angle);
      if(force){
        force.visible=p.arrows&&!!f.transmitted&&p.split<30;
        force.rotation.z=Math.PI/2+f.azimuth-f.angle;
        force.scale.x=.4+p.force*.009;
      }
    }
    return f;
  };
}
