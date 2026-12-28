import {aim,screw} from "../sandbox/fasteners";
import {black,carbon,dark,fire,grey,gun,ink,rubber,sea,silver,tau,xyz,type Node,type XYZ} from "./art";
import {along,ray,type Design,type Datums} from "./geometry";
import {seatFrame,seatSpec,seatPose,railWidth,type SeatSet} from "./seat";
import {cushion} from "./cushion";
import type {Bicycle} from "./bicycle";

// A single lateral clamp with two split outer cheeks (round rails) or
// a two-bolt cradle. The clamping faces and rails rotate about one pin.
export function perch(m:Bicycle,d:Design,g:Datums){
  const dropper=m.b.config.plan?.slots["slot.seatpost"]==="dropper_post_internal";
  const spec=seatSpec(d,dropper),{pin,rail}=seatFrame(g);
  const up=xyz(ray([0,0],g.seat,1));
  const post=m.group(m.root,0,0,0,"post");
  const clamp=m.group(m.root,...g.tube,0,"seatClamp");
  const loop=aim(m.group(clamp),up);
  m.arc(loop,carbon,[0,0,-8],21.85,19.04,19,.09,tau-.09,38);
  m.arc(loop,gun,[0,0,1.5],21.9,15.98,1.2,.09,tau-.09,38);
  for(const s of [-1,1]){
    m.washer(clamp,carbon,[-20,-8,s*8.6],7.32,2.59,14,20);
    m.box(clamp,carbon,[-17,-8,s*8.6],[7,12,14],1.5);
  }
  screw(m,clamp,"postBolt",[-20,-8,16],5,29);
  const fixed=aim(m.group(post,...rail,0),up);
  const head=m.group(post);
  const slider=aim(m.group(head,...rail,0),up);
  const top=dropper?-spec.stack:-11,bottom=-spec.length+spec.end;
  m.washer(fixed,dark,[0,0,(bottom+top)/2],spec.diameter/2,dropper?13.14:13.48,top-bottom,38);
  // A short circumferential band and ticks remain on the tube even when
  // the assembly is removed or translated beyond the insertion mark.
  const min=bottom+spec.min;
  m.ring(fixed,fire,[0,0,min],15.82,.47);
  for(let i=0;min+i*10<top-8;i++){
    m.arc(fixed,i?grey:fire,[0,0,min+i*10],15.93,15.76,i?.56:1.3,.42,i%5===0?1.27:.91,12);
  }
  for(const z of [bottom+.5,bottom+2.45])m.washer(fixed,gun,[0,0,z],15.87,13.22,.8,30);
  if(dropper){
    // Lower tube fixed in the seat tube, shaft and saddle both moving.
    m.washer(fixed,carbon,[0,0,top-7.5],18.36,12.89,15,42);
    m.washer(fixed,rubber,[0,0,top+1],15.21,12.87,2.15,40);
    m.ring(fixed,grey,[0,0,top-12],18.16,.45);
    m.washer(slider,gun,[0,0,top/2-23],12.85,10.4,-top+9,44);
    m.washer(slider,carbon,[0,0,-19.5],14.31,7.1,6.2);
    // The actuator slots into the lower end. It does not move with the head.
    m.washer(fixed,black,[0,0,bottom+1.8],13.13,5.1,9.8,32);
    for(const s of [-1,1])m.box(fixed,carbon,[s*6.9,0,bottom-5],[3.4,14,10],1.55);
    m.rod(fixed,grey,[-9,0,bottom-8],[9,0,bottom-8],1.73);
    m.box(fixed,sea,[0,1,bottom-11],[8,9,12],2,.36);
    m.disk(fixed,silver,[0,0,bottom-18],4,4);
  }
  const bearing=m.group(head,...pin,0),rock=m.group(bearing);
  let plate:Node|undefined;
  const faces:Node[]=[];
  if(!dropper){
    m.washer(bearing,carbon,[0,0,0],15.75,3.18,30,38);
    for(const s of [-1,1]){
      m.washer(rock,gun,[0,0,s*16.5],14.9,3.09,3,32);
      // Horizontal semicircular troughs in the inner and outer cheek.
      const groove=aim(m.group(rock,0,10,s*railWidth/2),[1,0,0]);
      m.arc(groove,carbon,[0,0,0],7.1,3.55,40,s>0?-.5*Math.PI:.5*Math.PI,s>0?.5*Math.PI:1.5*Math.PI,24);
      const cheek=m.group(rock,0,0,0,s>0?"jawR":"jawL");faces.push(cheek);
      const shell=aim(m.group(cheek,0,10,s*railWidth/2),[1,0,0]);
      m.arc(shell,gun,[0,0,0],7.08,3.55,40,s>0?.5*Math.PI:-.5*Math.PI,s>0?1.5*Math.PI:.5*Math.PI,24);
      m.washer(cheek,gun,[0,-1,s*22],7.3,3.06,8,24);
      for(const a of [-1,1])m.rod(cheek,gun,[a*2.84,-2,s*22],[a*13,7.6,s*26],3.1);
      if(s<0)m.washer(cheek,black,[0,0,-27.6],6.1,2.65,4.8,6);
    }
    screw(m,rock,"saddleBolt",[0,0,26],6,56);
  }else{
    // Upper clamp and rear fastener can be removed with the front
    // barrel nut left loosely threaded. Both screw heads face down.
    m.arc(bearing,dark,[0,6,0],16,12.5,32,Math.PI*1.1,Math.PI*1.9,42);
    m.box(bearing,black,[0,-8,0],[57,7,17],3);
    const lower=m.group(rock,0,0,0,"lowerCradle");
    m.box(lower,gun,[0,2,0],[37,8,44],2);
    m.arc(lower,gun,[0,6,0],12.46,7.2,31,Math.PI*1.1,Math.PI*1.9,38);
    plate=m.group(rock,0,0,0,"upperCradle");
    for(const s of [-1,1]){
      const a=aim(m.group(lower,0,10,s*railWidth/2),[1,0,0]);
      m.arc(a,gun,[0,0,0],7.7,3.53,41,Math.PI,tau,28);
      const b=aim(m.group(plate,0,10,s*railWidth/2),[1,0,0]);
      m.arc(b,carbon,[0,0,0],7.7,3.53,41,0,Math.PI,28);
      for(const sign of [-1,1])m.rod(plate,carbon,[s*17,14,sign*21],[s*24,15,sign*4],3.55);
      const id=s>0?"saddleFrontBolt":"saddleBolt";
      screw(m,rock,id,[s*24,-11,0],6,32,[0,-1,0]);
      // The bolt threads through a cross nut seated in the cap. Rotating
      // the screw does not rotate the barrel about the screw axis.
      m.disk(plate,grey,[s*24,16.6,0],4.8,14,24);
    }
  }
  const saddle=m.group(m.root,...g.saddle,0,"saddle");
  cushion(m,saddle,g,d.bars==="drop");
  const remote=dropper?lever(m,d,g,post):undefined;
  const set=(s:SeatSet,push=0,loose=0,back=0,fore=0)=>{
    const {top,lift,down,angle}=seatPose(g,s);
    post.position.set(...lift,0);head.position.set(...down,0);
    saddle.position.set(...top,0);saddle.rotation.z=rock.rotation.z=angle;
    if(plate){
      plate.position.y=Math.min(8,(back+fore)*.5);
      plate.rotation.z=Math.atan2(fore-back,48);
    }else faces.forEach((o,i)=>o.position.z=(i?1:-1)*Math.min(loose*.5,4.5));
    if(remote)remote.rotation.z=push*.52;
  };
  return {spec,set,head,rock,remote};
}

function lever(m:Bicycle,d:Design,g:Datums,post:Node){
  const flat=d.bars==="flat",z=-Math.max(74,d.bar/2-(flat?165:77));
  const mount=m.group(m.bars.handle,flat?-12:5,flat?21:0,z,"dropRemote");
  m.arc(mount,gun,[0,0,0],flat?15.6:15.4,flat?12:12.78,8,.22,tau-.07,28);
  m.box(mount,carbon,[-2,-16,0],[18,11,13],2);
  screw(m,mount,"remoteBolt",[4,-16,-6.5],5,13,[0,0,-1]);
  const paddle=m.group(mount,-9,-28,-1);
  m.rod(mount,gun,[-6,-15,-1],[-9,-28,-1],6.3);
  m.disk(paddle,black,[0,0,0],10,14);
  m.disk(paddle,silver,[0,0,-7.6],4.8,3,6);
  m.rod(paddle,dark,[1,0,-1],[-17,-12,-24],5);
  m.box(paddle,rubber,[-21,-13,-28],[21,9,25],3.5,.53);
  for(let i=0;i<4;i++)m.box(paddle,grey,[-23,-8,-36+5*i],[17,1,1.6],.38,.53);
  screw(m,paddle,"dropAnchor",[0,0,7],4,11);
  const boot=m.group(mount,19,-15,0);
  m.rod(boot,gun,[-18,0,0],[1,0,0],5.1);
  m.rod(boot,grey,[-6,0,0],[1,0,0],5.43,12);
  const wire=m.group(m.root,0,0,0,"dropWire");
  const socket:XYZ=xyz(along(g.down,g.bb,.25),-18);
  const exit:XYZ=xyz(ray(g.bb,g.seat,46),-4);
  m.disk(m.items.get("frame")!,ink,socket,4.8,13,22);
  m.hose(wire,carbon,2.02,boot,[0,0,0],[137,-55,67],m.root,socket,[83,34,-55]);
  m.hose(wire,black,2.02,m.root,socket,[-52,-65,12],m.root,exit,[105,11,-3]);
  const {length}=seatSpec(d,true);
  const end:XYZ=xyz(ray(seatFrame(g).rail,g.seat,-length));
  m.hose(wire,black,2.02,m.root,exit,[-15,-2,2],post,end,[11,-46,0]);
  return paddle;
}
