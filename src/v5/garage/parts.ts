import {Rig,type Node,type XYZ,ink,black,gun,grey,silver,bright,teal,aqua,amber,red,rubber,brass} from "./rig";
import {runningChain} from "./train";
import type {Tool} from "./model";
export const angle=(i:number,n:number)=>i*2*Math.PI/n;
// A cropped wheel in the service close-ups. Keep the flange and spokes
// at full scale. The cut ends continue to the rim beyond the section.
export function hubSection(m:Rig,o:Node,cut:number,rear=false){
  const n=28,scale=rear?1:1.49;
  m.washer(o,gun,[0,0,0],17*scale,10,53*scale);
  for(const side of [-1,1]){
    const z=side*(rear?(side>0?18:32):19)*scale;
    m.washer(o,grey,[0,0,z],27*scale,14*scale,4.6*scale);
    m.ring(o,gun,[0,0,z],22*scale,1.4*scale,32);
    for(let j=0;j<n/2;j++){
      const a=angle(j*2+(side>0?0:1),n),b=a+(j%2?1:-1)*angle(6,n);
      const p:XYZ=[25*scale*Math.cos(b),25*scale*Math.sin(b),z+(j%2?1:-1)*2.5];
      const x=312*scale*Math.cos(a)-p[0],y=312*scale*Math.sin(a)-p[1];
      const len=x*x+y*y,dot=x*p[0]+y*p[1];
      const t=(Math.sqrt(dot*dot+len*(cut*cut-(25*scale)**2))-dot)/len;
      const tip:XYZ=[p[0]+t*x,p[1]+t*y,z*(1-t)];
      m.rod(o,side>0?grey:silver,p,tip,scale,7);
      m.disk(o,gun,[p[0],p[1],z],2.3*scale,6*scale,9);
    }
  }
}
export function wheel(m:Rig,o:Node,r=188,side=true,axle=true,valve=true){
  m.ring(o,black,[0,0,0],r,16,100);
  m.ring(o,rubber,[0,0,7],r+4,10,100);
  m.ring(o,gun,[0,0,13],r-5,3);
  for(const s of [-1,1]){
    m.ring(o,rubber,[0,0,s*12],r-3,3.6,88);
    m.ring(o,grey,[0,0,s*7],r-17,1.5,80);
  }
  m.ring(o,silver,[0,0,0],r-20,6);
  m.ring(o,gun,[0,0,0],r-25,4);
  for(let i=0;i<28;i++){
    const a=angle(i,28),b=a+(i%2?-.63:.63);
    const x=Math.cos(a),y=Math.sin(a),p:XYZ=[x*(r-23),y*(r-23),0];
    if(side)m.rod(o,i%2?grey:gun,p,[Math.cos(b)*24,Math.sin(b)*24,i%2?-14:14],1.35,8);
    m.box(o,silver,[x*(r-28),y*(r-28),1],[11,4,6],1,a);
    m.box(o,i%7===0?aqua:gun,[x*(r+4),y*(r+4),14],[6,9,3],.5,a);
  }
  if(axle)m.disk(o,gun,[0,0,0],21,36);
  else m.washer(o,gun,[0,0,0],21,12.5,36);
  for(const side of [-1,1]){
    m.washer(o,grey,[0,0,side*14],29,18,6,32);
    m.washer(o,gun,[0,0,side*8],22,13,11,28);
    m.ring(o,silver,[0,0,side*16],27.5,1,40);
  }
  if(axle)m.disk(o,silver,[0,0,17],22,7);
  else m.washer(o,silver,[0,0,17],22,12.5,7);
  if(axle)m.bolt(o,[0,0,24],12);
  if(!valve)return;
  m.rod(o,silver,[0,-r+23,0],[0,-r+51,0],3.5);
  m.box(o,black,[0,-r+51,0],[10,13,9],2);
}
// The stem is held at the valve hole. Only the core or the detachable
// chuck may move. The hose terminates on the chuck itself.
export function valveStem(m:Rig,base:Node,y:number,id="valve"){
  const stem=m.group(base,0,y,0,id);
  stem.name="valve.stem";
  m.rod(stem,brass,[0,-24,0],[0,16,0],4.5,12);
  m.rod(stem,grey,[0,-19,0],[0,-13,0],8,8);
  for(let i=0;i<4;i++)m.rod(stem,gun,[0,i*3,0],[0,i*3+1.2,0],5,12);
  const core=m.group(stem,0,17,0);core.name="valve.core";
  m.rod(core,silver,[0,-9,0],[0,5,0],2.8);
  m.box(core,black,[0,3,0],[10,5,10],1);
  m.at(id,stem,[0,15,6],[84,24]);
  m.onDrag(id,q=>core.position.y=17-Math.max(0,Math.min(1,q))*6);
  return stem;
}
export function chuck(m:Rig,stem:Node,pump:Node,to:XYZ,small=false){
  const tip=m.group(stem,0,19,0);tip.name="valve.chuck";
  m.rod(tip,gun,[0,-12,0],[0,11,0],11);
  m.rod(tip,teal,[0,-10,0],[0,-5,0],12);
  m.rod(tip,gun,[0,4,0],[31,4,0],9);
  m.rod(tip,grey,[21,4,0],[30,4,0],9.5,8);
  const latch=m.group(tip,0,6,9);
  m.box(latch,black,[7,6,0],[37,8,6],3,.36);
  m.bolt(latch,[0,0,3],5);
  const portrait=m.portrait&&!small;
  m.hose(m.root,black,small?3.6:5,tip,[28,4,0],
    small?[79,1,5]:portrait?[290,-86,10]:[133,-95,8],
    pump,to,small?[114,-3,2]:portrait?[278,-12,5]:[-126,-119,7]);
  const move=(travel:number)=>{
    const t=Math.max(0,Math.min(1,travel));
    latch.rotation.z=1.45*Math.min(1,t*4);
    tip.position.y=19+32*Math.min(1,Math.max(0,(t-.15)/.32));
    tip.position.x=93*Math.max(0,(t-.47)/.53);
  };
  return {tip,move};
}
export function rotor(m:Rig,o:Node,r=116){
  m.washer(o,silver,[0,0,0],r,r*.74,4,60,36);
  m.washer(o,grey,[0,0,0],r*.975,r*.959,4.32);
  m.washer(o,grey,[0,0,0],r*.784,r*.768,4.32);
  m.washer(o,gun,[0,0,0],r*.36,r*.15,6);
  for(let i=0;i<6;i++){
    const group=m.group(o);group.rotation.z=angle(i,6);
    m.box(group,gun,[r*.54,0,0],[r*.54,r*.12,4],1,.27);
    m.bolt(group,[r*.265,0,4],r*.05);
    m.disk(group,grey,[r*.749,r*.056,4],r*.044,3);
  }
  m.box(o,amber,[r*.929,0,3],[r*.115,5,2]);
}
export function sprockets(m:Rig,o:Node,size=1,thread=false){
  const cog=m.group(o);
  cog.scale.setScalar(size);
  const n=thread?6:8;
  m.washer(cog,black,[0,0,(n-1)*4.5-7],32,thread?29:Math.max(12,12.5/size),(n-1)*9+20);
  for(let i=0;i<n;i++){
    const radius=174-i*(thread?19:14.1);
    const c=m.group(cog,0,0,i*9);
    c.rotation.z=i*.129;
    if(i)m.washer(c,gun,[0,0,-4.5],39,29,4);
    m.gear(c,i%2?gun:grey,[0,0,0],radius,Math.round(radius*.293),30,5);
    m.ring(c,i%2?grey:silver,[0,0,2.9],radius-13,1.3);
    if(i===n-1)for(let j=0;j<6;j++){
      const a=angle(j,6)+.52;
      m.disk(c,silver,[50*Math.sin(a),50*Math.cos(a),4],3,4,12);
    }
  }
  return cog;
}
export function socket(m:Rig,parent:Node,z:number,thread:boolean,fitted:boolean,scale=1){
  const o=m.group(parent,0,0,z);o.scale.setScalar(scale);z=0;
  m.washer(o,black,[0,0,z],42,Math.min(25,12.5/scale),12);
  m.ring(o,grey,[0,0,z+7],38,2);
  const n=thread?10:12;
  for(let i=0;i<n;i++){
    const a=angle(i,n);
    m.box(o,silver,[27*Math.cos(a),27*Math.sin(a),z+8],[9,5,10],1,a);
  }
  if(scale>.8)m.washer(o,gun,[0,0,z+6],18,12,8);
  m.box(o,amber,[0,35,z+9],[5,11,3]);
  if(fitted){
    m.washer(o,grey,[0,0,z+22],32,10,31);
    m.washer(o,silver,[0,0,z+42],38,10,18,6);
    m.washer(o,gun,[0,0,z+52],16,9,3,8);
  }
}
export function spanner(m:Rig,root:Node,z:number,length=226,torque=false,size=1){
  const r=m.group(root,0,0,z);r.scale.setScalar(size);
  m.box(r,silver,[length*.52,0,0],[length,24,15],6);
  m.box(r,grey,[length*.44,0,8],[length*.48,8,2],.9);
  m.box(r,torque?teal:gun,[length*.83,0,0],[length*.46,39,27],9);
  for(let i=0;i<6;i++)m.box(r,black,[length*(.7+.05*i),0,14],[3,25,4],1,.14);
  m.box(r,torque?aqua:amber,[length*.645,0,0],[9,40,29],3);
  if(torque){
    m.disk(r,silver,[0,0,0],40,22);
    m.disk(r,gun,[0,0,13],30,7);
    m.disk(r,grey,[0,0,17],14,5);
    m.label(r,"Nm",[0,-20,18],26,12,bright);
  }else{
    m.box(r,silver,[36,0,0],[37,83,19],8);
    m.box(r,silver,[0,39,0],[89,20,21],6,.08);
    m.box(r,silver,[0,-39,0],[80,20,21],6,-.04);
    m.box(r,gun,[36,0,11],[19,36,7],2);
    for(let j=0;j<5;j++)m.box(r,grey,[36,j*6-12,16],[19,3,4],1,.15);
  }
}
export function keyTool(m:Rig,root:Node,z:number,tool:Tool,size=1){
  if(tool==="torque"||tool==="wrench"){spanner(m,root,z+8,215,tool==="torque",size*.55);return}
  if(tool!=="hex"&&tool!=="cross"&&tool!=="spoke"&&tool!=="cap")return;
  const a=m.group(root,0,0,z);a.scale.setScalar(size);
  m.disk(a,gun,[0,0,14],8,30,6);
  m.rod(a,silver,[0,0,28],[121,0,28],6,6);
  m.box(a,tool==="spoke"?red:teal,[96,0,28],[70,19,19],5);
  m.box(a,aqua,[73,0,28],[5,20,20],3);
}
export function chain(m:Rig,parent:Node,a:XYZ,b:XYZ,step=22,width=7,skip=0){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const n=Math.max(1,Math.round(Math.hypot(dx,dy)/step));
  for(let i=0;i<n;i++){
    const y=m.group(parent,a[0]+dx*i/n,a[1]+dy*i/n,a[2]+(b[2]-a[2])*i/n);
    if(i===skip-1)continue;
    y.rotation.z=Math.atan2(dy,dx);
    const d=Math.hypot(dx,dy)/n,t=i%2?silver:grey;
    m.box(y,t,[d*.5,0,0],[d,width*1.49,width],.7);
    m.disk(y,t,[0,0,0],width,width+1,14);
    m.disk(y,gun,[0,0,width*.5+1],width*.5,2,12);
  }
}
export function whip(m:Rig,o:Node,thread=false){
  const radius=thread?131:140,step=2*Math.PI/(thread?40:43);
  // The chain sits in the tooth plane. A raised shoulder takes the
  // handle clear of the smaller cogs while its anchor stays on the link.
  const path:XYZ[]=[];
  for(let i=-2;i<=21;i++){
    const a=.02-i*step;
    path.push([radius*Math.cos(a),radius*Math.sin(a),0]);
  }
  runningChain(m,o,step*radius,7.2)(path);
  const [x,y]=path[0];
  m.rod(o,gun,[x,y,0],[x,y,38],10);
  const handle=m.group(o,0,0,34);
  m.rod(handle,grey,[x,y,0],[166,58,0],12);
  m.box(handle,silver,[248,72,0],[212,26,14],5,.18);
  m.box(handle,teal,[317,85,0],[133,38,24],9,.18);
  m.box(handle,aqua,[265,76,0],[8,39,26],3,.18);
  m.bolt(handle,[x,y,9]);
}
export function clampBlock(m:Rig,o:Node){
  m.box(o,red,[0,0,0],[42,73,10],4);
  m.box(o,red,[23,30,0],[81,16,12],4);
  m.ring(o,red,[65,30,0],10,4);
}
export function lever(m:Rig,o:Node,left=false){
  const g=m.group(o);if(left)g.scale.x=-1;
  m.box(g,black,[51,35,0],[78,27,28],8);
  m.box(g,gun,[12,0,0],[52,78,35],10);
  m.box(g,ink,[14,38,0],[55,9,37],4);
  m.box(g,teal,[38,3,0],[8,25,31],3);
  m.rod(g,silver,[-21,14,0],[-8,14,0],7,6);
  const blade=m.group(g,0,0,8);blade.name="brake.blade";
  m.disk(blade,ink,[0,0,0],17,16);
  m.path(blade,ink,8,[0,0,0],[14,-24,5],[64,-41,6],[115,-52,4],[124,-48,3]);
  m.path(blade,grey,1.8,[16,-21,12],[40,-31,14],[88,-45,13],[113,-49,12]);
  m.disk(blade,teal,[122,-49,3],9,17);
  m.bolt(g,[0,0,20],11);
  m.box(g,teal,[24,-10,22],[19,11,6],3,-.5);
  return (stroke:number)=>{blade.rotation.z=Math.min(.55,Math.max(0,stroke))};
}
export function forkGap(m:Rig,o:Node){
  m.box(o,ink,[0,0,-12],[80,109,28],15);
  m.box(o,gun,[0,40,4],[102,38,48],11);
  for(const side of [-1,1]){
    m.box(o,grey,[side*31,0,18],[31,88,37],9);
    m.box(o,brass,[side*15,0,30],[7,69,14],2);
    m.bolt(o,[side*33,25,38],8);
  }
}
