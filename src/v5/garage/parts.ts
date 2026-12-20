import {Rig,type Node,type XYZ,ink,black,gun,grey,silver,bright,teal,aqua,amber,red,rubber,brass} from "./rig";
import type {Tool} from "./model";
export const angle=(i:number,n:number)=>i*2*Math.PI/n;
export function wheel(m:Rig,o:Node,r=188,side=true){
  m.ring(o,black,[0,0,0],r,16,100);
  m.ring(o,rubber,[0,0,7],r+4,10,100);
  m.ring(o,gun,[0,0,13],r-5,3);
  m.ring(o,silver,[0,0,0],r-20,6);
  m.ring(o,gun,[0,0,0],r-25,4);
  for(let i=0;i<28;i++){
    const a=angle(i,28),b=a+(i%2?-.63:.63);
    const x=Math.cos(a),y=Math.sin(a),p:XYZ=[x*(r-23),y*(r-23),0];
    if(side)m.rod(o,i%2?grey:gun,p,[Math.cos(b)*24,Math.sin(b)*24,i%2?-14:14],1.35,8);
    m.box(o,silver,[x*(r-28),y*(r-28),1],[11,4,6],1,a);
    m.box(o,i%7===0?aqua:gun,[x*(r+4),y*(r+4),14],[6,9,3],.5,a);
  }
  m.disk(o,gun,[0,0,0],29,36);
  m.disk(o,silver,[0,0,17],22,7);
  m.bolt(o,[0,0,24],12);
  m.rod(o,silver,[0,-r+23,0],[0,-r+51,0],3.5);
  m.box(o,black,[0,-r+51,0],[10,13,9],2);
}
export function rotor(m:Rig,o:Node,r=116){
  m.washer(o,silver,[0,0,0],r,r*.74,4);
  m.washer(o,gun,[0,0,0],r*.36,r*.15,6);
  for(let i=0;i<6;i++){
    const group=m.group(o);group.rotation.z=angle(i,6);
    m.box(group,gun,[r*.54,0,0],[r*.54,r*.12,4],1,.27);
    m.bolt(group,[r*.265,0,4],r*.05);
    m.disk(group,grey,[r*.749,r*.056,4],r*.044,3);
    for(let j=0;j<5;j++){
      const a=angle(j,30),d=r*(j%2?.91:.83);
      m.disk(group,gun,[Math.cos(a)*d,Math.sin(a)*d,2.3],r*.027,1,12);
    }
  }
  m.box(o,amber,[r*.929,0,3],[r*.115,5,2]);
}
export function sprockets(m:Rig,o:Node,size=1,thread=false){
  const cog=m.group(o);
  cog.scale.setScalar(size);
  const n=thread?6:8;
  for(let i=0;i<n;i++){
    const radius=174-i*(thread?19:14.1);
    const c=m.group(cog,0,0,i*9);
    c.rotation.z=i*.129;
    m.gear(c,i%2?gun:grey,[0,0,0],radius,Math.round(radius*.293),30,5);
    m.ring(c,i%2?grey:silver,[0,0,2.9],radius-13,1.3);
    if(i===n-1)for(let j=0;j<6;j++){
      const a=angle(j,6)+.52;
      m.disk(c,silver,[50*Math.sin(a),50*Math.cos(a),4],3,4,12);
    }
  }
  return cog;
}
export function socket(m:Rig,o:Node,z:number,thread:boolean,fitted:boolean){
  m.disk(o,black,[0,0,z],42,12);
  m.ring(o,grey,[0,0,z+7],38,2);
  const n=thread?10:12;
  for(let i=0;i<n;i++){
    const a=angle(i,n);
    m.box(o,silver,[27*Math.cos(a),27*Math.sin(a),z+8],[9,5,10],1,a);
  }
  m.disk(o,gun,[0,0,z+6],17,8);
  m.disk(o,black,[0,0,z+11],10,1);
  m.box(o,amber,[0,35,z+9],[5,11,3]);
  if(fitted){
    m.disk(o,grey,[0,0,z+22],32,31);
    m.disk(o,silver,[0,0,z+42],38,18,6);
    m.disk(o,gun,[0,0,z+52],16,3,4,.79);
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
export function whip(m:Rig,o:Node){
  m.box(o,silver,[248,72,0],[228,26,14],5,.18);
  m.box(o,teal,[317,85,0],[133,38,24],9,.18);
  m.box(o,aqua,[265,76,0],[8,39,26],3,.18);
  for(let i=0;i<20;i++){
    const a=-.08-i*.166;
    const p=(t:number):XYZ=>[136*Math.cos(t),136*Math.sin(t),0];
    const u=p(a),v=p(a-.166),k=m.group(o,...u);
    k.rotation.z=Math.atan2(v[1]-u[1],v[0]-u[0]);
    m.box(k,i%2?black:gun,[11,0,2],[25,15,10],3);
    m.disk(k,grey,[0,0,2],10,11,14);
    m.disk(k,ink,[0,0,8],5.7,4,12);
    m.disk(k,silver,[0,0,10],3,4,12);
  }
  m.box(o,gun,[141,20,0],[26,70,17],6);
  for(let i=0;i<3;i++)chain(m,o,[135-i*5,4+i*18,3],[130-i*5,22+i*18,3],24,8);
  m.bolt(o,[143,44,9]);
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
  m.path(g,ink,9,[0,0,0],[14,-24,5],[64,-41,6],[115,-52,4],[124,-48,3]);
  m.bolt(g,[0,0,20],11);
  m.box(g,teal,[24,-10,22],[19,11,6],3,-.5);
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
