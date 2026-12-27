import {Drawing,bright,black,gun,grey,silver,carbon,dark,gold,sea,ice,fire,xyz,polar,tau,type Node,type XYZ} from "./art";
import {bearing,damper,hydraulic,ratchet,roller,type Reading,type Params} from "./mechanisms";
import {along,gearR,plus,ray,type Cut,type XY} from "./geometry";
import type {TestBike} from "../runtime";

const glass="#91bbc1",oil="#068ea7",air="#36d6bb",red="#e87545";
export type Callout={name:string;node:Node;point:XYZ;x:number;y:number};
type Driver=(t:number,p:Params)=>{state:string;readings:Reading[]};
export class Section extends Drawing{
  labels:Callout[]=[];
  update:Driver;
  width=235;
  height=226;
  focus:XYZ=[0,0,0];
  yaw=-.27;
  elevation=.16;
  constructor(b:TestBike,key:Cut,p:Params){
    super(b);
    this.root.position.set(0,0,0);
    this.finishes();
    this.metal(glass,.25,.19,.18);this.metal(oil,.19,.27,.35,.07);
    this.metal(air,.13,.18,.37,.08);this.metal(red,.27,.28);
    this.update=key==="hub"?hub(this):key==="brake"?brake(this):key==="shock"?shock(this):
      key==="bearing"?race(this):chain(this,p.cog);
  }
  tag(name:string,node:Node,point:XYZ,x:number,y:number){this.labels.push({name,node,point,x,y})}
}

function hub(m:Section):Driver{
  const root=m.root,shell=m.group(root),core=m.group(root),lid=m.group(root);
  m.washer(shell,dark,[0,0,-13],95,42,13,96);
  m.washer(shell,gun,[0,0,0],92,83,23,84);
  m.ring(shell,silver,[0,0,11],91,1.2);
  m.ring(shell,gold,[0,0,-4],92,1.5);
  const teeth:XY[]=[];
  for(let i=0;i<24;i++){
    const a=i*tau/24;
    for(const [u,r] of [[0,68],[.12,68.1],[.97,75],[.999,75]])teeth.push(ray([0,0],a+tau*u/24,r));
    m.disk(shell,black,polar(a,87,11.4),2.75,1,6,a);
    if(i%3===0)m.disk(shell,silver,polar(a,87,12),2.1,1,6,a);
  }
  for(let i=120;i>=0;i--)teeth.push(ray([0,0],tau*i/120,83));
  m.shape(shell,silver,[0,0,0],teeth,18);
  m.batch(shell);
  m.washer(core,carbon,[0,0,-2],60,29,13,72,18);
  m.washer(core,gun,[0,0,3],48,31,9,72);
  m.washer(core,gold,[0,0,6],36,28,8,72);
  m.washer(core,dark,[0,0,9],30,22,18);
  m.washer(root,silver,[0,0,0],21,14,64);
  m.washer(root,gun,[0,0,28],19,14,9);
  const pawls:{lever:Node;spring:ReturnType<Drawing["span"]>;force:Node}[]=[];
  for(let i=0;i<3;i++){
    const holder=m.group(core);holder.rotation.z=i*tau/3;
    const lever=m.group(holder,54,0,5,"pawl"+i);
    m.shape(lever,gold,[0,0,0],[[-4,-5],[9,-5],[28,-3],[29,0],[24,3],[12,3],[3,6],[-4,5]],10,.68);
    m.disk(lever,carbon,[0,0,5],4.9,3);
    m.disk(lever,bright,[0,0,6.6],3,1);
    const spring=m.span(holder,sea,1.18);
    const force=m.arrow(lever,fire,28,0,9,0,24,2);
    pawls.push({lever,spring,force});
  }
  m.arc(lid,carbon,[0,0,12],85,46,5,Math.PI*.85,Math.PI*1.41);
  m.arc(lid,grey,[0,0,14],82,79,3,Math.PI*.85,Math.PI*1.41);
  for(const a of [1,1.18,1.35])m.bolt(lid,polar(a*Math.PI,71,16),3.2);
  m.tag("棘爪",pawls[0].lever,[15,0,6],.86,-.56);
  m.tag("内齿圈",root,[-47,62,11],-.9,-.72);
  m.tag("弹片",pawls[2].lever,[11,-6,6],-.88,.66);
  m.tag("轴套",root,[13,-9,30],.9,.59);
  return (t,p)=>{
    const f=ratchet(t,p);
    core.rotation.z=f.driver; shell.rotation.z=f.hub;
    lid.position.z=p.split*.48;core.position.z=p.split*.24;shell.position.z=-p.split*.18;
    for(const {lever,spring,force} of pawls){
      lever.rotation.z=f.angle;
      spring([41,13],ray([54,0],f.angle+.14,15),7,7);
      force.visible=p.arrows&&f.drive;
      force.rotation.z=Math.PI*.63-f.angle;force.scale.x=.45+p.force*.011;
    }
    return f;
  };
}

function brake(m:Section):Driver{
  m.width=344;m.height=232;m.focus=[0,8,0];m.yaw=-.22;m.elevation=.12;
  const root=m.root,master=m.group(root,-26,70,0);
  m.box(master,glass,[0,0,0],[106,32,35],4);
  for(const y of [-1,1]){
    m.box(master,gun,[0,15*y,0],[114,5,40],1.3);
    m.box(master,grey,[0,12*y,18],[109,1,2]);
  }
  m.box(master,carbon,[0,0,-17],[110,30,5],2);
  const piston=m.group(master,-21,0,0);
  m.box(piston,silver,[0,0,0],[18,22,28],2);
  m.box(piston,dark,[6,0,0],[3,24,29],.7);
  const lever=m.group(master,-87,23,0,"lever");
  m.path(lever,carbon,7,[0,0,0],[-3,-42,0],[-19,-92,0],[-28,-111,0]);
  m.disk(lever,silver,[0,0,0],10,24);m.bolt(lever,[0,0,13],6);
  const push=m.span(master,grey,4.5);
  const charge=m.box(master,oil,[0,0,0],[1,23,30]);
  const bubble=m.ball(master,bright,[30,3,7],6,30);
  const squeeze=m.arrow(lever,fire,-52,-67,10,0,28,2.6);
  const tube:XYZ[]=[[27,70,0],[67,70,0],[113,58,0],[105,33,0],[21,28,0],[-64,21,0],[-70,-19,0]];
  for(const r of [3.8,6.5])m.path(root,r<5?oil:glass,r,...tube);
  const branch:XYZ[]=[[54,30,0],[83,26,0],[88,-25,0]];
  for(const r of [3.8,6.5])m.path(root,r<5?oil:glass,r,...branch);
  const disc=m.group(root,9,-41,0);
  m.box(disc,silver,[0,-14,0],[8,87,68],1.2);
  for(const sign of [-1,1])m.box(disc,grey,[sign*3.8,-12,0],[.8,73,68]);
  const bridge=m.group(root,9,-41,0);
  m.box(bridge,dark,[0,42,-18],[134,14,24],5);
  m.box(bridge,gun,[0,45,-17],[91,12,15],4);
  m.rod(bridge,grey,[-65,43,-5],[65,43,-5],2);
  for(const sign of [-1,1])m.bolt(bridge,[sign*50,42,-4],4);
  const sides=[-1,1].map(s=>{
    const branch=m.group(root,9,-41,0);
    const steel=m.group(branch);
    const ram=m.group(branch);
    m.box(steel,carbon,[s*77,0,0],[19,76,50],4);
    m.box(steel,gun,[s*47,0,-25],[69,73,6],3);
    for(const dir of [-1,1]){
      m.box(steel,gun,[s*49,dir*32,0],[61,10,53],2);
      m.box(steel,black,[s*33,dir*25,1],[5,6,46],1);
      m.bolt(steel,[s*77,dir*23,27],5);
    }
    const fluid=m.box(steel,oil,[s*59,0,0],[1,50,43]);
    m.box(ram,grey,[s*22,0,0],[24,44,42],3.2);
    m.box(ram,gold,[s*13,0,0],[4,52,47],1);
    m.box(ram,red,[s*7.5,0,0],[7,49,47],1);
    const arrow=m.arrow(branch,sea,s*75,0,29,s<0?0:Math.PI,34,3.4);
    return {ram,arrow,fluid,steel,s};
  });
  m.tag("主缸",master,[18,0,15],-.42,-.92);
  m.tag("油路",root,[100,57,0],.89,-.56);
  m.tag("活塞",sides[0].ram,[-23,-7,21],-.9,.69);
  m.tag("来令片",sides[1].ram,[8,-17,24],.76,.83);
  return (t,p)=>{
    const f=hydraulic(t,p),a=f.stroke;
    piston.position.x=-22+a*39;
    lever.rotation.z=.42*a;
    push(ray([-87,23],lever.rotation.z-Math.PI/2,27),[piston.position.x-4,0],3);
    const w=53-piston.position.x-8;
    charge.scale.x=w;charge.position.x=53-w/2;
    bubble.visible=p.wear>0;bubble.scale.setScalar(1.35*Math.cbrt(f.volume));
    bubble.position.set(37+a*6,2,6);
    squeeze.visible=p.arrows;squeeze.scale.x=.5+p.force*.006;
    disc.position.z=-p.split*.36;
    for(const {ram,arrow,fluid,steel,s} of sides){
      bridge.position.z=-p.split*.48;
      ram.position.x=s*(1-f.amount)*10+s*p.split*.15;
      steel.position.x=s*p.split*.33;
      arrow.visible=p.arrows&&f.pressure>.001;arrow.scale.x=.45+f.pressure*.115;
      fluid.scale.x=34-(1-f.amount)*10+p.split*.18;
      fluid.position.x=s*(68-fluid.scale.x/2);
    }
    return f;
  };
}

function shock(m:Section):Driver{
  m.width=210;m.height=257;m.yaw=-.27;m.elevation=.08;
  const root=m.root,body=m.group(root),leg=m.group(root,0,0,0,"rod");
  const valve=m.group(leg,0,-19,0);
  // Coaxial cutaway. The air sleeve slides over the damper body. The
  // piston rod carries the shim stack, the oil volume stays in the bore.
  m.washer(body,dark,[0,107,0],17,8,26);m.washer(body,silver,[0,107,1],9,6,27);
  m.washer(leg,dark,[0,-108,0],17,8,23);m.washer(leg,silver,[0,-108,1],9,6,24);
  const sleeve=(group:Node,color:string,y:number,R:number,r:number,h:number,front=false)=>{
    const v=m.arc(group,color,[0,y,0],R,r,h,front?Math.PI:0,front?Math.PI*2:Math.PI,48);
    v.rotation.x=-Math.PI/2;
    return v;
  };
  const cylinder=(group:Node,color:string,y:number,r:number,h:number)=>
    m.rod(group,color,[0,y-h/2,0],[0,y+h/2,0],r,50);
  const ring=(parent:Node,c:string,y:number,r:number,w:number)=>{
    m.ring(parent,c,[0,y,0],r,w,60).rotation.x=-Math.PI/2;
  };
  cylinder(body,gun,94,18,16);cylinder(body,carbon,86,42,12);
  cylinder(body,dark,78,48,8);ring(body,grey,81,46,1.4);
  cylinder(body,carbon,72.5,48,4);
  sleeve(body,gun,12,47,42,122);
  sleeve(body,grey,13,26,22,120);
  sleeve(body,dark,-52,47,40,8);sleeve(body,silver,-47,23,7,8);
  sleeve(body,black,-43,22,7,2);
  sleeve(body,oil,14,21.8,.1,116);
  const gas=sleeve(body,air,31,41,27,1);
  const parts=m.group(leg);
  sleeve(parts,gold,-51,38,34,82);
  sleeve(parts,carbon,-11,42,26,7);sleeve(parts,silver,-6,42,26,4);
  sleeve(parts,black,-8,42,27,1.3);sleeve(parts,black,-14,42,27,1.3);
  cylinder(parts,dark,-91,39,9);cylinder(parts,gun,-97,20,10);
  cylinder(leg,silver,-54,7,76);
  cylinder(valve,dark,0,21.7,10);
  ring(valve,gold,2,21,1.5);
  cylinder(valve,grey,0,7,23);
  cylinder(valve,carbon,12,5,4);
  const shims=[-1,1].map(s=>cylinder(valve,bright,s*6,18,1.3));
  const particles=Array.from({length:16},(_,i)=>m.ball(body,ice,[0,0,0],1.55+i%3*.39,10));
  const flow=m.arrow(valve,ice,-11,22,22,-Math.PI/2,42,2.5);
  const elastic=m.arrow(leg,sea,33,-13,26,-Math.PI/2,33,3);
  const force=m.arrow(valve,fire,9,0,27,-Math.PI/2,40,2.7);
  const shield=m.group(body);
  sleeve(shield,glass,12,47,42,122,true);
  sleeve(shield,glass,13,26,22,120,true);
  const logo=m.arc(shield,carbon,[0,16,0],47.4,46.7,107,Math.PI*1.76,Math.PI*2,18);
  logo.rotation.x=-Math.PI/2;
  const band=m.arc(shield,red,[0,52,0],48,46,7,Math.PI*1.76,Math.PI*2,18);band.rotation.x=-Math.PI/2;
  m.label(shield,"A I R",[42,18,22],50,12,bright).rotation.set(0,1.08,Math.PI/2,"YXZ");
  m.tag("正气室",body,[-34,57,12],-.89,-.57);
  m.tag("油路",body,[6,58,8],.91,-.63);
  m.tag("阀片",valve,[-9,0,17],-.93,.36);
  m.tag("活塞杆",leg,[2,-71,16],.88,.73);
  return (t,p)=>{
    const f=damper(t,p),up=f.velocity>=0;
    leg.position.y=f.x;
    shield.position.set(p.split*.38,0,p.split*.55);
    gas.scale.z=75-f.x;gas.position.y=71-gas.scale.z/2;
    for(let i=0;i<particles.length;i++){
      const y=((i/particles.length+.6-f.x/80+1)%1)*117-43;
      const x=Math.abs(y-valve.position.y-f.x)<15?(up?-11:11):(i%2?1:-1)*(9+3*(i%4));
      particles[i].position.set(x,y,Math.abs(y-valve.position.y-f.x)<12?20:14);
    }
    flow.visible=force.visible=p.arrows&&Math.abs(f.velocity)>1;
    elastic.visible=p.arrows;
    elastic.scale.x=.46+f.pressure*.38;
    force.rotation.z=up?-Math.PI/2:Math.PI/2;force.scale.x=.45+Math.abs(f.resistance)*.008;
    flow.position.set(up?-11:11,up?21:-21,24);flow.rotation.z=force.rotation.z;
    shims.forEach((s,i)=>{s.position.y=(i?1:-1)*(6+((up?i===0:i===1)?Math.min(3,.065*Math.abs(f.velocity)):0))});
    return f;
  };
}
function race(m:Section):Driver{
  const root=m.root,cage=m.group(root),race=m.group(root,0,0,0,"innerRace"),seal=m.group(root);
  m.washer(root,gun,[0,0,-1],90,68,31,96);
  m.washer(root,silver,[0,0,14],86,71,5,96);
  m.ring(root,grey,[0,0,12],70.5,2,96);
  m.ring(root,carbon,[0,0,17],82,1.4,96);
  m.washer(race,silver,[0,0,0],44,29,31,96);
  m.washer(race,gun,[0,0,9],40,28,16);
  m.washer(race,carbon,[0,0,0],31,21,46,64);
  m.washer(race,grey,[0,0,24],28,21,4,60);
  m.box(race,fire,[0,34,17.5],[3,10,2]);
  m.washer(cage,gold,[0,0,-10],66,46,3,66);
  m.arc(seal,carbon,[0,0,17],76,35,4,Math.PI*1.04,Math.PI*1.53,36);
  m.arc(seal,grey,[0,0,20],73,71,2,Math.PI*1.04,Math.PI*1.53,36);
  const balls=Array.from({length:11},(_,i)=>{
    const a=i*tau/11,holder=m.group(root,...polar(a,56));
    const ball=m.ball(holder,bright,[0,0,0],12,32);
    const mark=m.group(holder);
    m.disk(mark,gun,[5.5,0,10.7],1.7,.47,20);
    m.disk(cage,gold,polar(a+tau/22,56,1),5,23);
    m.disk(cage,gun,polar(a+tau/22,56,13),2.4,1,8);
    const arrow=m.arrow(root,fire,0,0,22,0,26,1.9);
    return {holder,ball,mark,arrow};
  });
  m.batch(cage);
  m.tag("外圈",root,[-64,48,15],-.9,-.73);
  m.tag("内圈",root,[28,28,18],.92,-.61);
  m.tag("滚珠",balls[2].holder,[0,0,12],.89,.67);
  m.tag("保持架",cage,polar(tau*6.5/11,56,12),-.9,.68);
  return (t,p)=>{
    const f=bearing(t,p);
    race.rotation.z=f.angle;race.position.set(0,f.shift*.09,p.split*.32);
    cage.rotation.z=f.cage;cage.position.z=-p.split*.31;
    seal.position.z=p.split*.66;
    balls.forEach(({ball,holder,mark,arrow},i)=>{
      const a=i*tau/11+f.cage;
      holder.position.set(...polar(a,f.pitchR));holder.position.y+=f.shift*.043;
      const compression=Math.min(.135,Math.pow(f.loads[i]/6.2,2/3)*.004);
      holder.rotation.z=a;
      ball.scale.set(12*(1-compression),12*(1+compression*.41),12);
      mark.rotation.z=f.spin-a;
      arrow.visible=p.arrows&&f.loads[i]>5;
      arrow.position.set(...polar(a,58,20));arrow.rotation.z=a;
      arrow.scale.x=.24+Math.min(1.62,Math.sqrt(f.loads[i])*.027);
    });
    return f;
  };
}

function chain(m:Section,n:number):Driver{
  const r=gearR(n),root=m.root;
  m.width=Math.min(154,Math.max(109,2.45*r));m.height=Math.min(123,Math.max(83,r*2.35));
  m.yaw=-.18;m.elevation=.2;m.focus=[-1,Math.max(0,r-m.height*.29),2];
  const gear=m.group(root,0,0,0,"sprocket");
  m.gear(gear,gun,[0,0,0],r+3.55,n,r*.64,2);
  m.washer(gear,carbon,[0,0,0],r*.65,r*.41,2.8,52,10);
  for(let i=0;i<5;i++)m.rod(gear,gun,polar(i*tau/5,r*.12),polar(i*tau/5+.32,r*.58),r*.066);
  m.disk(gear,silver,[0,0,0],r*.28,3.6);m.disk(gear,carbon,[0,0,0],r*.17,5,9);
  const end=13+Math.ceil(n/2);
  const pieces=Array.from({length:13+end},(_,k)=>{
    const pin=m.group(root),rollerMesh=m.washer(pin,grey,[0,0,0],3.8,2.6,3.9,22);
    const rivet=m.disk(pin,gold,[0,0,0],1.9,10.2,22);
    const bushing=m.washer(pin,carbon,[0,0,0],2.5,1.96,6.9,22);
    const plates=[-1,1].map(side=>{
      const item=m.group(pin);
      const c=k%2?bright:silver;
      m.box(item,c,[6.35,0,0],[12.7,5.9,1],.38);
      for(const x of [0,12.7])m.washer(item,c,[x,0,0],4,2.1,1.05,20);
      return item;
    });
    return {pin,rollerMesh,rivet,bushing,plates};
  });
  const arrow=m.arrow(root,fire,-38,r+10,7,0,29,1.6);
  const contact=m.arrow(root,sea,0,0,7,0,15,1.3);
  const close=pieces[11].pin;
  m.tag("销轴",close,[0,0,7],-.86,-.69);
  m.tag("滚子",pieces[13].pin,[0,0,3],.83,-.76);
  m.tag("齿片",root,[r*.42,r*.64,1.2],.9,.62);
  m.tag("链板",pieces[10].pin,[3,-2,4],-.86,.54);
  return (t,p)=>{
    const f=roller(t,p);
    gear.rotation.z=Math.PI/2-f.turn*tau/n;
    const alpha=p.split*.01;
    for(let k=0;k<pieces.length;k++){
      const {pin,rollerMesh,rivet,bushing,plates}=pieces[k],i=k-13;
      const pos=f.at(i),next=f.at(i+1);
      pin.position.set(...pos,0);pin.rotation.z=Math.atan2(next[1]-pos[1],next[0]-pos[0]);
      rollerMesh.rotation.z=-f.turn*1.53;
      rivet.position.z=alpha*26;bushing.position.z=alpha*9;
      plates.forEach((v,j)=>{
        v.scale.x=f.elongated/12.7;
        v.position.z=(j?1:-1)*((k+Math.floor(f.turn))%2?4:2.8)+(j?17:-10)*alpha;
        v.visible=!j||alpha>.03||i< -3||i>2;
      });
    }
    arrow.visible=contact.visible=p.arrows&&p.force>0;
    arrow.scale.x=.34+p.force*.00078;
    contact.position.set(...f.at(1),7);
    contact.rotation.z=f.angle-tau/n;
    return f;
  };
}
