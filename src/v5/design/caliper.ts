import * as T from "three";
import {black,bright,gun,silver,grey,dark,carbon,gold,sea,ice,fire,polar,tau,type Node,type XYZ} from "./art";
import {camDrive,lead,nominal} from "./actuation";
import type {Section} from "./sections";
import type {Params,Reading} from "./mechanisms";

const magnify=6.2;
const phases=[Math.PI-.04,Math.PI/3-.04,5*Math.PI/3-.04];
const ballR=5.35,orbit=23,grade=lead*magnify;
// A ball rolls half the relative angular travel. Its centre is halfway
// between the two tracks. The helical races have opposite rises in their
// own rotating frames, not stacked flat washers.
function race(m:Section,parent:Node,side:number){
  const g=m.geo("cam-track"+side,()=>{
    const v:number[]=[],tri:number[]=[];
    for(let i=0;i<=24;i++)for(let j=0;j<=12;j++){
      const u=(i/24*.86-.26)*side,a=side*(j/12-.5)*2.28;
      const r=orbit+ballR*Math.sin(a);
      v.push(r*Math.cos(u),r*Math.sin(u),grade*u-side*(ballR+.15)*Math.cos(a));
      if(i&&j){
        const k=i*13+j;
        tri.push(k-14,k-1,k,k-14,k,k-13);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(v,3));
    geometry.setIndex(tri);geometry.computeVertexNormals();
    return geometry;
  });
  for(const phase of phases){
    const groove=m.mesh(parent,g,silver,[0,0,0]);groove.rotation.z=phase;
    // A cut face under the ramp makes the changing thickness visible.
    for(let i=0;i<16;i++){
      const a=side*((i+.5)*.86/16-.26);
      const h=10+grade*a*side;
      const z=side*(-16+h*.5);
      const ramp=m.box(parent,gun,polar(phase+a,orbit,z),[10.4,1.32,h]);
      ramp.rotation.z=phase+a;
    }
  }
}

// A radial section through the swept annulus. Vents are through-cuts in
// the track, so both sides remain readable when the viewer is rotated.
export function rotorArc(m:Section,disc:Node,r=173,inner=98,t=6.6,half=.62){
  const g=m.geo("vented-sector/"+[r,inner,t,half],()=>{
    const path=new T.Shape(),start=Math.PI/2-half;
    path.absarc(0,0,r,start,start+2*half,false);
    path.absarc(0,0,inner,start+2*half,start,true);
    path.closePath();
    const groups=6,span=2*half/groups;
    for(let i=0;i<groups;i++){
      const a=start+(i+.17)*span;
      const vent=new T.Path();
      // Swept slots between the two rows of round heat reliefs.
      for(const [j,[f,h]] of [[0,.23],[.2,.19],[.38,.65],[.36,.81],[.25,.8],[.035,.39]].entries()){
        const p=polar(a+span*f,inner+(r-inner)*h);
        if(!j)vent.moveTo(p[0],p[1]);else vent.lineTo(p[0],p[1]);
      }
      vent.closePath();path.holes.push(vent);
      for(const [f,h] of [[.57,.18],[.6,.52],[.03,.84]]){
        const [x,y]=polar(a+f*span,inner+h*(r-inner)),b=new T.Path();
        b.absarc(x,y,(r-inner)*.071,0,tau,true);path.holes.push(b);
      }
    }
    return new T.ExtrudeGeometry(path,{bevelEnabled:false,depth:t,curveSegments:10}).translate(0,0,-t/2);
  });
  return m.mesh(disc,g,grey,[0,0,0]);
}
export function cableSection(m:Section){
  m.width=356;m.height=231;m.focus=[-3,4,0];m.yaw=-.31;m.elevation=.22;
  const axis=m.group(m.root);axis.rotation.y=Math.PI/2;
  const plate=m.group(axis,0,0,-18),driven=m.group(axis,0,0,-18);
  const lever=m.group(axis),balls=m.group(axis,0,0,-18);
  const casting=m.group(axis),dial=m.group(axis),fixed=m.group(axis),shoe=m.group(axis);
  m.washer(plate,dark,[0,0,-20],32,9,9,48);
  m.washer(plate,grey,[0,0,-24],25,8,5);
  m.washer(driven,carbon,[0,0,18],31,8,6);
  m.ring(driven,grey,[0,0,19.4],30.4,.87);
  race(m,plate,1);race(m,driven,-1);
  phases.forEach(a=>m.ball(balls,gold,polar(a,orbit),ballR,30));
  m.disk(driven,gun,[0,0,-24],7.6,86);
  m.disk(driven,silver,[0,0,16],11,13);
  m.washer(driven,grey,[0,0,20],18,11,4,36);
  m.disk(lever,gun,[0,0,0],17,9,32);
  m.washer(lever,silver,[0,0,-5],13,7,2);
  m.disk(lever,grey,[0,0,-10],10,8,6);
  m.disk(lever,black,[0,0,-14],5.1,1,6);
  m.shape(lever,carbon,[0,0,0],[[-15,0],[-11,41],[-8,69],[7,77],[16,67],[7,39],[14,8]],7,1.4,
    [[0,0,9],[3,65,4]],[[[-7,24],[4,24],[2,51],[-4,51]]]);
  m.bolt(lever,[3,65,4],7);
  m.disk(lever,silver,[3,65,-7],7,8,6);
  const spring:XYZ[]=[[16,-8,2],[13,-2,2]];
  for(let i=0;i<=108;i++)spring.push(polar(i*tau/31,14,4+15*i/108));
  spring.push([-24,0,19]);m.path(lever,grey,1.78,...spring);
  // Outer housing stops on a fixed boss. Only the stranded inner wire
  // runs to the moving cable clamp.
  const stop=m.group(plate,-64,64,-47);
  m.path(plate,dark,6,[-15,15,-19],[-48,39,-27],[-61,57,-45]);
  m.rod(stop,gun,[0,0,0],[-15,0,0],8,24);
  m.rod(stop,silver,[-9,0,0],[-25,0,0],5);
  m.rod(stop,grey,[-15,0,0],[-21,0,0],9,6);
  m.path(stop,black,4.4,[-24,0,0],[-51,0,0],[-79,8,8]);
  const wire=m.stay(axis,silver,[0,0,0],[1,0,0],1.33);
  const strand=m.stay(axis,grey,[0,0,0],[1,0,0],1.5);
  const ferrule=m.group(axis);m.disk(ferrule,grey,[0,0,0],2.5,8).rotation.y=Math.PI/2;
  const aFix=m.pin(axis,stop,[0,0,0]),b=m.pin(axis,lever,[3,65,-3]);

  // Cross-section through the rotor track and the two friction linings.
  const disc=m.group(axis,0,-139,32);
  const track=rotorArc(m,disc);
  const geo=track.geometry.attributes.position,base=geo.clone();
  for(const [group,side] of [[shoe,-1],[fixed,1]] as const){
    m.box(group,"#af6646",[0,-1,side*3.3],[55,51,6.6],1);
    m.box(group,gun,[0,1,side*8.7],[61,55,4.2],2.1);
    m.shape(group,grey,[0,32,side*8.6],[[-11,-5],[12,-5],[8,12],[-8,12]],4,.8,[[0,6,3.4]]);
    m.disk(group,grey,[0,0,side*12.8],17,5);
    m.disk(group,gun,[0,0,side*18],8,9);
  }
  m.washer(dial,gun,[0,0,0],28,10,16);
  m.disk(dial,carbon,[0,0,9],23,8);
  m.disk(dial,fire,[0,0,14],21,6);
  for(let i=0;i<22;i++){
    const a=i*tau/22;
    m.box(dial,fire,polar(a,21,14),[4,4,6],1,a);
  }
  m.disk(dial,black,[0,0,17],8,1,6);
  m.rod(casting,dark,[31,36,-35],[31,36,65],7);
  for(const z of [-34,64]){
    m.rod(casting,dark,[25,3,z],[31,38,z],8);
    m.rod(casting,gun,[0,0,z],[23,9,z],8);
    m.disk(casting,grey,[31,36,z],9,10,6);
  }
  m.rod(casting,silver,[0,38,3],[0,38,60],2.4);
  const stroke=m.arrow(m.root,fire,-89,82,42,Math.PI,35,2.5);
  const push=m.arrow(m.root,sea,-21,-45,25,0,38,2.8);
  const reaction=m.arrow(m.root,sea,82,-45,25,Math.PI,30,2.8);
  m.tag("拉线摇臂",lever,[4,56,0],-.88,-.84);
  m.tag("滚珠斜坡",balls,polar(phases[0],orbit),-.94,.63);
  m.tag("活动片",shoe,[0,19,-5],.75,-.81);
  m.tag("固定片",fixed,[5,30,8],.92,.55);
  return (t:number,p:Params)=>{
    const a=(1-Math.cos(t*tau/3))*.5;
    const input=p.cable??nominal,inside=p.clearance,out=p.wear;
    const f=camDrive({...input,inside,out},p.force,a);
    const split=p.split/100,q=magnify*f.lift;
    lever.position.z=-62-73*split+q;
    driven.position.z=-18-12*split+q;
    plate.position.z=-18-46*split;
    balls.position.z=(plate.position.z+driven.position.z)/2;
    balls.rotation.z=f.angle*.5;
    driven.rotation.z=lever.rotation.z=f.angle;
    const u=aFix(),v=input.attached?b():u.clone().add(new T.Vector3(21,-8,0)),tail=v.clone().sub(u).normalize().multiplyScalar(24).add(v);
    wire(u.toArray(),v.toArray());strand(v.toArray(),tail.toArray());ferrule.position.copy(tail);
    dial.position.z=67+65*split-magnify*(.34-inside);
    dial.rotation.z=(.34-inside)*tau/.49;
    fixed.position.z=35.3+Math.max(0,inside)*magnify+26*split;
    const travel=input.rotor?Math.min(Math.max(0,out)+Math.max(0,inside),f.lift):f.lift;
    shoe.position.z=28.7-Math.max(0,out)*magnify+travel*magnify-6*split;
    casting.position.y=split*49;casting.position.x=split*28;
    disc.position.y=-139-split*34;disc.visible=input.rotor;
    if(disc.userData.bend!==f.bend){
      disc.userData.bend=f.bend;
      for(let i=0;i<geo.count;i++){
        const t=Math.min(1,Math.max(0,(base.getY(i)-98)/15));
        geo.setZ(i,base.getZ(i)+magnify*f.bend*t*t*(3-2*t));
      }
      geo.needsUpdate=true;
    }
    stroke.visible=p.arrows&&f.tension>1;
    push.visible=p.arrows&&f.outer>1;reaction.visible=p.arrows&&f.force>1;
    stroke.position.z=49+f.cable;stroke.rotation.y=-Math.PI/2;
    push.scale.x=reaction.scale.x=.45+f.force/2600;
    const readings:Reading[]=[["钢索张力",f.tension.toFixed(0),"N"],["碟片挠度",f.bend.toFixed(2),"mm"],["固定片受力",f.force.toFixed(0),"N"]];
    return {state:f.state,readings};
  };
}
