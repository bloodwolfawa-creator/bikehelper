import * as T from "three";
import {footLoads,pedalRows,pedalOrbit,pedalBall} from "../design/interfaces";
import {black,bright,carbon,dark,gold,grey,gun,ink,sea,silver,tau,polar,type Drawing,type Node} from "../design/art";
import {threadMesh} from "./fasteners";
import type {XY} from "../design/geometry";
import type {Section} from "../design/sections";
import type {Params,Reading} from "../design/mechanisms";

// Local Z goes from the crank to the outer dust cap. Angular-contact
// races and locknut belong to the axle. Both cups turn with the platform.
function shell(m:Drawing,root:Node,tone:string,profile:XY[],cut:boolean){
  const key="pedal/"+profile+"/"+cut;
  const g=m.geo(key,()=>new T.LatheGeometry([...profile,profile[0]].map(([r,z])=>new T.Vector2(r,z)),cut?42:32,0,cut?Math.PI:tau).rotateX(Math.PI/2));
  const skin=m.mesh(root,g,tone,[0,0,0]);
  if(cut){
    const end=m.geo(key+"/end",()=>new T.ShapeGeometry(new T.Shape(profile.map(([r,z])=>new T.Vector2(r,z)))).rotateX(Math.PI/2));
    for(const side of [-1,1])m.mesh(root,end,tone,[0,0,0]).rotation.z=side*Math.PI/2;
  }
  return skin;
}
function axle(m:Drawing,p:Node,side:number,cut=false){
  threadMesh(m,p,7.144,14,1.27,side);
  m.disk(p,gun,[0,0,-6.96],6.54,14.04,32);
  // 15 mm across two parallel faces. The wrench seats between the
  // shoulder and dust lip, never on a rotating surface of the cage.
  const outline:XY[]=[];
  const alpha=Math.asin(7.5/8.88);
  for(const a of [0,Math.PI])for(let i=0;i<=18;i++)
    outline.push([8.88*Math.cos(a-alpha+i*alpha/9),8.88*Math.sin(a-alpha+i*alpha/9)]);
  m.shape(p,silver,[0,0,5.36],outline,8.96).userData.inspect="扳手平面";
  m.disk(p,grey,[0,0,.46],9.31,.92,32);
  m.disk(p,grey,[0,0,11],8.8,2.4,32);
  shell(m,p,grey,[[.07,12.2],[7.46,12.2],[7.46,16],[4.12,16.87],[4.1,21],[4.35,28],[3.66,75],
    [3.63,82],[3.09,84],[3.09,102],[.07,102]],false).userData.inspect="脚踏轴";
  shell(m,p,black,[[7.46,13.1],[10.25,13.15],[9.87,14.7],[8.98,14.7],[8.5,16.1],[7.5,15.8]],cut).userData.inspect="防尘唇";
  if(cut){
    m.box(p,gold,[-3.98,0,52],[.4,1.75,21],.14);
    const nut=m.group(p,0,0,96.2);threadMesh(m,nut,3.36,12,1);
    m.washer(p,gun,[0,0,95.6],5.7,3.18,1.2,26);
    m.washer(p,silver,[0,0,99.05],5.56,3.1,5.6,6);
  }
}
function pedalBody(m:Drawing,p:Node,cut=false){
  const shellMesh=shell(m,p,dark,[[8.2,15],[11.38,15],[11.38,24],[10.22,29],[9.7,77],
    [11.5,83],[11.5,105],[10.42,106.2],[9.3,106.2],[9.3,84],[6.31,78],[6.24,27],[8.2,24]],cut);
  shellMesh.userData.inspect="轴承座";
  const lid=m.group(p);
  shell(m,lid,black,[[.05,104.65],[8.9,104.65],[8.9,102.9],[9.29,102.9],[9.29,106.24],
    [10.02,106.24],[9.7,107.75],[7.72,108.44],[.05,108.44]],false).userData.inspect="外端盖";
  if(cut)return lid;
  // A cast platform, viewed from above in local XZ. Four through
  // windows and the end clearance leave the axle cap accessible.
  for(const side of [-1,1]){
    const half=m.group(p);half.rotation.x=Math.PI/2;
    if(side===-1)half.rotateY(Math.PI);
    const shell:XY[]=[[7.7,16],[31,16],[40,25],[44.8,89],[43.5,99],[36,106],[9,106],
      [9,93],[25.6,93],[29,89],[28,81],[9,68],[7.9,58]];
    const light:XY[]=[[11,29],[24,29],[26,32],[27,62],[24,63],[11,53]];
    m.shape(half,carbon,[0,0,0],shell,12.2,1.1,[],[light]);
    m.box(half,gun,[38.1,61,0],[10,62,13],1.7,-.068);
    const reflect=m.group(half,42.72,61,0);reflect.rotation.z=-.068;
    m.box(reflect,"#dc8c24",[0,0,0],[2.45,48,8.9],.96);
    for(const y of [-20,20])m.disk(reflect,grey,[1.28,y,0],1.55,.6,14).rotation.y=Math.PI/2;
    for(const [x,y] of [[15,22],[27,22],[34,33],[36,52],[37.5,72],[38,90],[30,100],[16,100]]){
      m.disk(half,silver,[x,y,0],1.76,16.5,8);
      m.washer(half,gun,[x,y,0],2.28,1.72,13.7,10);
    }
    m.batch(half);
  }
  return lid;
}
export function platform(m:Drawing,spindle:Node,side:number){
  axle(m,spindle,side);
  const cage=m.group(spindle);pedalBody(m,cage);
  return cage;
}

// Local stationary plane is the platform. The axle turns with the crank.
// The two signed reactions are balanced about the crank face.
export function pedalSection(m:Section){
  const base=m.group(m.root),shaft=m.group(base),shellGroup=m.group(base);
  base.rotation.y=Math.PI/2;
  m.width=168;m.height=100;m.focus=[48,0,0];m.yaw=.23;m.elevation=.17;
  axle(m,shaft,1,true);
  const cap=pedalBody(m,shellGroup,true);
  const rows=pedalRows.map(({pcd,count,z},i)=>{
    const c=pcd/2,a=pedalBall,side=i===0?1:-1;
    const ballGroup=m.group(base,0,0,z);
    const seat=m.group(shellGroup,0,0,z);if(side<0)seat.rotation.x=Math.PI;
    const inner=m.group(shaft,0,0,z);if(side<0)inner.rotation.x=Math.PI;
    // Race lips face one another, with the load line at 45 degrees.
    const outside=i?9.28:8.18;
    const curve=(sign:number):XY[]=>Array.from({length:17},(_,j)=>{
      const y=(-.34+1.34*j/16)*a;
      return [c+sign*(.05-Math.sqrt((a+.071)**2-(y+.05)**2)),-sign*y];
    });
    const bore=i?3.24:4.11;
    shell(m,inner,silver,[[bore,.9],[c-1.38,.9],...curve(1),[c-.17,-1.7],[c+.15,-2.5],
      [c+.15,-3.13],[bore,-3.13]],false);
    shell(m,seat,grey,[[outside,-2],[c+1.48,-2],...curve(-1),[c+.48,1.84],[c+.48,3.44],
      [outside,3.44]],true);
    if(i){
      m.washer(inner,grey,[0,0,-5.14],6.62,3.16,3.98,6);
      m.washer(inner,gun,[0,0,-7.25],6.01,3.16,.67,26);
    }
    for(let j=0;j<count;j++)m.ball(ballGroup,bright,polar(j*tau/count,c),a,18);
    m.batch(ballGroup);
    const arrow=m.arrow(m.root,i?gold:sea,z,-34,11,Math.PI/2,19,1.18);
    return {arrow,ballGroup};
  });
  const push=m.arrow(m.root,"#fb723f",0,36,7,-Math.PI/2,23,1.48);
  m.tag("内侧 14 颗",base,[-6,0,20],-.91,-.69);
  m.tag("外侧 17 颗",base,[-7,0,88],.89,-.69);
  m.tag("脚踏轴",base,[-4,0,42],-.91,.7);
  m.tag("防尘端盖",cap,[0,0,106],.9,.67);
  return (t:number,p:Params)=>{
    const f=footLoads(p.force,p.wear),angle=-t*1.47;
    shaft.rotation.z=angle;
    cap.position.z=p.split*.205;
    push.position.x=p.wear;
    push.visible=p.arrows&&p.force>0;
    push.scale.x=.56+.44*Math.sqrt(p.force/1500);
    push.position.y=12+23*push.scale.x;
    rows.forEach(({arrow,ballGroup},i)=>{
      const v=i?f.outer:f.inner;
      ballGroup.rotation.z=pedalOrbit(i,angle,0);
      arrow.visible=p.arrows&&Math.abs(v)>.01;
      arrow.scale.x=Math.min(1.22,.4+Math.sqrt(Math.abs(v)/1800));
      arrow.rotation.z=v<0?-Math.PI/2:Math.PI/2;
      arrow.position.y=v<0?-13:-13-19*arrow.scale.x;
    });
    const state=p.force?(f.inner<0||f.outer<0?"支点外受力 · 一端反向":"两端支承"):"空转";
    const reading=(k:string,v:number):Reading=>[k,Math.abs(v)<.5?"0":v.toFixed(0),"N"];
    const readings:Reading[]=[reading("内侧反力",f.inner),reading("外侧反力",f.outer),
      ["轴根弯矩",f.moment.toFixed(1),"N·m"],["滚珠","31","颗"]];
    return {state,readings};
  };
}
