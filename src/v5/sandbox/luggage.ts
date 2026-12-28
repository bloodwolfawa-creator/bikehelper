import {axleSpec} from "../design/standards";
import {quick} from "../equipment/plans";
import {seatFrame,seatSpec} from "../design/seat";
import {cageSite} from "../design/members";
import {formed,type Station} from "../design/tubes";
import {aim,screw} from "./fasteners";
import {emptyKit,offset,isFork,type Mount,type Loadout} from "../equipment/catalog";
import {along,ray,plus,type Design,type Datums,type XY} from "../design/geometry";
import {gun,grey,bright,carbon,silver,ink,black,fire,gold,ice,sea,dark,rubber,tau,xyz,polar,type Node,type XYZ,type Drawing} from "../design/art";
import {baggageLoads,extras,kitId,unitColor} from "./equipment";

function boxBag(m:Drawing,p:Node,color:string,length:number,h:number,w:number){
  const L=length/2;
  m.box(p,color,[0,h*.47,0],[length,h*.94,w],Math.min(17,w*.17));
  m.box(p,carbon,[0,h*.12,0],[length+3,h*.27,w+3],9);
  m.box(p,dark,[0,h*.84,0],[length+3,11,w+4],4);
  m.box(p,color,[0,h*.934,0],[length+5,h*.15,w+6],7);
  for(const side of [-1,1]){
    m.box(p,ink,[L*side*.61,h*.5,0],[16,h+3,w+10],5);
    m.box(p,grey,[L*side*.61,h*.69,w/2+5],[23,25,6],3);
    m.box(p,silver,[L*side*.61,h*.69,w/2+8],[13,7,2]);
  }
  m.path(p,rubber,5,[-38,h+3,0],[-29,h+20,0],[29,h+20,0],[38,h+3,0]);
}
function basket(m:Drawing,p:Node,l:number,w:number,h:number){
  m.box(p,carbon,[0,2,0],[l,8,w],4);
  for(let j=0;j<=4;j++){
    const k=j/4,x=l*.5+19*k,z=w*.5+17*k,r=j===4?5:2.2;
    for(const side of [1,-1]){
      m.rod(p,dark,[-x,h*k,z*side],[x,h*k,z*side],r);
      m.rod(p,dark,[x*side,h*k,-z],[x*side,h*k,z],r);
    }
  }
  for(const side of [-1,1])for(let i=0;i<11;i++){
    const t=i*.2-1;
    m.rod(p,gun,[t*l*.5,0,side*w*.5],[t*(l*.5+19),h,side*(w*.5+17)],2.5,8);
    m.rod(p,gun,[side*l*.5,0,t*w*.5],[side*(l*.5+19),h,t*(w*.5+17)],2.5,8);
  }
}
function hydration(m:Drawing,p:Node,color:string,big:boolean){
  const h=big?212:169;
  const a:XYZ=[0,8,0],b:XYZ=[0,h-16,0];
  const stations:Station[]=[[0,31.5,31.5],[.034,35,35],[.52,35,35],[.6,32.5,32.5],[.65,32.5,32.5],
    [.7,35,35],[.82,35,35],[.89,33,33],[1,20,20]];
  formed(m,p,color,a,b,stations);
  formed(m,p,bright,a,b,stations,1,.28,.45,.17);
  formed(m,p,carbon,a,b,stations,1,.48,.496,.17);
  m.rod(p,black,[0,h-19,0],[0,h-2,0],25.5,30);
  m.rod(p,grey,[0,h-2,0],[0,h+1,0],23,30);
  for(let j=0;j<24;j++){
    const [x,z]=polar(tau*j/24,25.5);
    m.box(p,gun,[x,h-11,z],[2,12,2],.3);
  }
  m.rod(p,dark,[0,h,0],[0,h+9,0],11,16);
  m.rod(p,red,[0,h+9,0],[0,h+19,0],8,16);
  m.rod(p,black,[0,h+19,0],[0,h+20,0],5,14);
  for(const side of [-1,1]){
    const tag=m.label(p,big?"750":"500",[0,h*.325,35.4*side],25,12,ink);
    if(side<0)tag.rotation.y=Math.PI;
  }
}
function holder(m:Drawing,p:Node,id?:string){
  // A stamped back plate, two mounting slots, spring arms and heel stop.
  const backing=m.group(p,-42.6,0,0);backing.rotation.y=Math.PI/2;
  m.shape(backing,carbon,[0,0,0],[[-8,6],[-13,18],[-9,43],[-10,91],[-13,119],[0,126],
    [13,119],[10,91],[9,43],[13,18],[8,6]],2.5,.45,[[0,23,2.78],[0,87,2.78]],
    [[[-5,41],[-4,68],[4,68],[5,41]]]);
  if(id)for(const [i,y] of [23,87].entries())screw(m,p,id+"Bolt"+i,[-40.95,y,0],5,15,[1,0,0]);
  for(const s of [-1,1]){
    m.path(p,gun,2.42,[-41,17,s*7],[-36,38,s*18],[-32,87,s*23],[-41,115,s*9],
      [-24,125,s*30],[4,123,s*39],[27,104,s*29],[38,98,s*13],[38,97,0]);
    m.path(p,carbon,2.74,[-42,20,s*7],[-39,4,s*14],[-4,4,s*20],[16,4,s*9],[18,4,0]);
  }
  m.box(p,black,[37,96,0],[5,9,17],2);
}

const red="#d94b34";
export function accessories(m:Drawing,d:Design,g:Datums,kit:Loadout=emptyKit()){
  const {parts}=kit;
  const part=(id:string)=>m.items.get(id)!;
  const {bb,crown,bar,tube,seat,saddle,rear,r}=g;
  const dropper=m.b.config.plan?.slots["slot.seatpost"]==="dropper_post_internal";
  const upper=ray(tube,seat,-32),face=ray(g.top,-g.head,21);
  const slope=Math.atan2(face[1]-upper[1],face[0]-upper[0]);
  const carrier=part("rack"),cargo=baggageLoads(d,kit);
  for(const key of extras(d,kit)){
    const id=kitId(key),style=parts[key],color=unitColor(kit,key),move=offset(kit,key);
    if(part(id))continue;
    let p:Node;
    if(key==="deck"){
      p=m.group(carrier,g.deck[0],g.deck[1]+7,0,id);
      if(style==="basket")basket(m,p,268,258,164);
      else boxBag(m,p,color,264,139,165);
      for(const x of [-94,94])m.rod(p,black,[x,3,-80],[x,3,80],8);
    }else if(key==="front"){
      p=m.group(part("bar"),81,-162,0,id);
      if(style==="basket")basket(m,p,184,291,126);
      else if(style==="box")boxBag(m,p,color,138,128,251);
      else{
        const w=102+Math.min(60,cargo.front*8);
        m.disk(p,color,[0,67,0],62,2*w);
        for(const side of [-1,1]){
          m.disk(p,carbon,[0,67,w*.53*side],64,14);
          m.disk(p,dark,[0,67,side*w],58,8);
        }
      }
      for(const s of [-1,1]){
        m.rod(p,black,[-29,117,s*66],[-81,162,s*66],9);
        m.ring(p,dark,[-81,162,s*66],16,5,26);
      }
    }else if(key==="top"||key==="triangle"){
      const top=key==="top",l=style==="long"?243:style==="half"?274:155;
      const loc=ray(face,slope,move-l*.5-66);
      p=m.group(part("frame"),...loc,0,id);p.rotation.z=slope;
      if(top){
        const pack=m.group(p,0,15);
        boxBag(m,pack,color,l,66,55);
      }else{
        m.shape(p,color,[0,0,0],[[-l/2,-18],[l/2,-18],[l*.28,-97],[-l*.34,-106],[-l/2,-53]],63,5);
        m.rod(p,ink,[-l*.41,-46,33],[l*.39,-46,33],3);
      }
      for(const s of [-1,1])m.box(p,black,[l*.29*s,0,0],[17,48,46],6);
    }else if(key==="bottle"||key==="reserve"){
      const site=cageSite(d,g,key);
      let carrier=part("frame"),x=0,y=0;
      if(site.back){
        // A seatpost clamp carries a single offset cage clear of the
        // shock at full travel, leaving the saddle bag on the centreline.
        if(dropper){
          // The adapter hangs from the rail, never clamps to a sliding shaft.
          const {rail}=seatFrame(g);x=rail[0]-36;y=rail[1];
          carrier=m.group(part("saddle"),x-saddle[0],y-saddle[1],0,"postAdapter");
          const ring=aim(m.group(carrier,0,0,-21.5),[1,0,0]);
          m.arc(ring,carbon,[0,0,0],8.25,3.58,12,.08,tau-.08,26);
          m.box(carrier,gun,[-3,-9,-18],[13,13,21],2.2);
          screw(m,carrier,"postAdapterBolt",[-3,-10,-7.5],5,22);
        }else{
          [x,y]=ray(g.saddle,g.seat,-95);
          carrier=m.group(part("post"),x,y,0,"postAdapter");
          const loop=aim(m.group(carrier),xyz(ray([0,0],g.seat,1)));
          m.arc(loop,carbon,[0,0,0],21.6,16,21,.075,tau-.075,36);
          m.box(carrier,carbon,[-21,-4,0],[14,18,25],2.5);
          screw(m,carrier,"postAdapterBolt",[-23,-3,12.5],5,22);
        }
        for(const [i,hole] of site.holes.entries()){
          const end:XYZ=[hole[0]-x,hole[1]-y,site.z];
          m.path(carrier,gun,5,dropper?[-3,-10,-20]:[-8,0,-12],[-39,-6,-43],[-69,i*18-7,-73],end);
          const insert=aim(m.group(carrier,...end),xyz(ray([0,0],site.normal,1)));
          m.washer(insert,black,[0,0,-4.5],8,2.2,9,24);
        }
      }
      const cage=m.group(carrier,site.at[0]-x,site.at[1]-y,site.z,id+"Cage");
      cage.rotation.set(0,site.down?Math.PI:0,site.tilt-Math.PI/2,"ZYX");
      holder(m,cage,id+"Cage");
      p=m.group(cage,0,0,0,id);
      hydration(m,p,color,style==="large");
    }else if(key==="saddle"){
      p=m.group(part("saddle"),-113,-126,0,id);
      p.rotation.z=.12;
      boxBag(m,p,color,style==="roll"?201:125,91,91);
      m.rod(p,gun,[-28,91,0],[43,99,0],7);
      m.rod(p,black,[55,48,0],[148,66,0],9);
    }else if(key==="tail"){
      const point=carrier?[g.deck[0]-d.rackLength*.5,g.deck[1]-20] as XY:dropper?ray(tube,g.seat,Math.max(5,(seatSpec(d,true).exposed-seatSpec(d,true).stack-10)*.5)):along(tube,saddle,.51);
      p=m.group(carrier??part("post"),...point,0,id);
      m.rod(p,ink,[4,carrier?19:0,0],[-37,0,0],10);
      m.box(p,dark,[-39,0,0],[24,35,style==="wide"?92:38],8);
      m.box(p,red,[-52,0,0],[12,29,style==="wide"?86:32],5);
      m.box(p,fire,[-58,4,0],[3,6,style==="wide"?66:24],1);
    }else if(key==="head"||key==="bell"){
      const head=key==="head",z=(head?60:-87)+move;
      p=m.group(part("bar"),0,0,z,id);m.ring(p,black,[0,0,0],16,4);
      m.rod(p,gun,[0,14,0],[3,36,0],6);
      if(head){
        m.box(p,ink,[11,39,0],[92,39,style==="twin"?68:39],11);
        for(const z of style==="twin"?[-16,16]:[0]){
          m.rod(p,grey,[51,38,z],[59,38,z],16);
          m.rod(p,ice,[56,38,z],[61,38,z],13);
        }
        m.box(p,sea,[18,59,0],[17,3,15],1);
      }else{
        const cap=m.ball(p,style==="brass"?gold:ink,[0,34,0],26);
        cap.scale.y=16;m.rod(p,black,[0,25,0],[-29,17,-18],4);
        m.ball(p,rubber,[-29,17,-18],7,12);
      }
    }else if(key==="mirror"){
      const side=style==="left"?-1:1;
      p=m.group(part("bar"),d.bars==="flat"?-32:-13,d.bars==="flat"?22:-129,side*d.bar/2,id);
      m.path(p,ink,6,[0,0,0],[0,8,side*41],[23,61,side*74],[4,76,side*119]);
      m.disk(p,dark,[0,76,side*120],45,12).rotation.y=Math.PI*.51;
      m.disk(p,silver,[-8,76,side*120],41,7).rotation.y=Math.PI*.51;
    }else if(key==="extension"){
      const horn=style==="horn";
      p=m.group(part("bar"),0,0,0,id);
      for(const s of [-1,1]){
        const z=s*(horn?d.bar*.5-6:82),x=horn?-37:0,y=horn?22:0;
        m.ring(p,gun,[x,y,z],16,5,28);
        m.path(p,carbon,horn?14:12,[x,y,z],[x+44,y+13,z],[x+(horn?84:202),y+21,z*.77],
          [x+(horn?115:255),y+(horn?61:92),z*.72]);
        if(!horn){
          m.box(p,rubber,[-37,29,z*1.48],[108,17,85],7);
          m.rod(p,gun,[0,6,z],[-40,27,z*1.48],10);
        }
      }
    }else if(key==="stand"){
      p=m.group(part("swing"),...along(rear,bb,.31),-68,id);
      m.box(p,gun,[0,0,0],[42,28,39],6);
      m.rod(p,ink,[0,0,0],[-233,-26,-29],10);
      m.box(p,rubber,[-235,-26,-29],[53,18,26],5);
      m.bolt(p,[0,0,-23],7);
    }else if(key==="frontGuard"||key==="rearGuard"){
      const front=key==="frontGuard",lo=front?1.21:style==="short"?1.13:.73,hi=front?2.79:3;
      p=front?m.group(part("forkMount"),0,0,0,id):m.group(part("swing"),...g.rear,0,id);
      const radius=r+15;
      m.arc(p,dark,[0,0,0],radius+2,radius-2,d.width+7,lo,hi,60);
      for(const s of [-1,1]){
        for(const a of [hi-.19,front?1.82:lo+.34])m.rod(p,grey,[0,0,s*54],polar(a,radius,s*(d.width/2+3)),2.2);
      }
    }else if(isFork(key)){
      const s=key==="forkLeft"?-1:1;
      const a:XY=[g.front[0],g.front[1]],h=ray(g.crown,-g.head,28);
      const tilt=d.suspension==="rigid"?Math.atan2(h[1]-a[1],h[0]-a[0]):Math.PI-g.head;
      const span=axleSpec(d,m.b.config.plan?.slots["slot.wheelset"]===quick,true).shoulder;
      const rigid=d.suspension==="rigid",t=rigid?span+3.4:span,depth=rigid?12:22;
      const base=ray(ray([0,0],tilt,107+move),tilt+Math.PI/2,rigid?-7:0);
      p=m.group(part("forkMount"),...base,s*(t+depth+47),id);
      p.rotation.set(0,-s*Math.PI/2,tilt-Math.PI/2,"ZYX");
      for(const y of [23,87]){
        const strap=m.ring(p,black,[-47-depth,y,0],depth+2,2.6,32);
        strap.rotation.x=-Math.PI/2;strap.scale.y=rigid?1.43:1;
        m.rod(p,gun,[-50,y,0],[-42,y,0],6);
      }
      if(style==="dry"){
        boxBag(m,p,color,88,184,103);
        for(const y of [30,112])m.box(p,black,[0,y,0],[92,15,107],4);
      }else{
        holder(m,p);
        for(const y of [23,87])m.disk(p,silver,[-41,y,0],4.5,3,6).rotation.y=Math.PI/2;
        hydration(m,p,color,style==="large");
      }
    }else continue;
    m.batch(p);
  }
}
