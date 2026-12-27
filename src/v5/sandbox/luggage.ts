import {emptyKit,offset,isFork,type Mount,type Loadout} from "../equipment/catalog";
import {along,ray,plus,type Design,type Datums,type XY} from "../design/geometry";
import {gun,grey,bright,carbon,silver,ink,black,fire,gold,ice,sea,dark,rubber,tau,xyz,polar,type Node,type Drawing} from "../design/art";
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
function bottle(m:Drawing,p:Node,color:string,big:boolean){
  const h=big?212:169;
  m.rod(p,color,[0,7,0],[0,h-36,0],35,32);
  m.rod(p,bright,[0,h*.31,0],[0,h*.5,0],35.5,32);
  for(let j=0;j<5;j++)m.rod(p,color,[0,h-36+j*4,0],[0,h-32+j*4,0],34-j*2.6,24);
  m.rod(p,black,[0,h-18,0],[0,h-1,0],26,22);
  m.rod(p,dark,[0,h,0],[0,h+9,0],11,16);
  m.rod(p,red,[0,h+9,0],[0,h+19,0],8,16);
  for(const s of [-1,1])m.path(p,gun,4,[24,5,s*13],[-30,5,s*17],[-35,97,s*18],[-1,118,s*37],[28,93,s*21],[37,82,0]);
  m.rod(p,gun,[-36,7,0],[-36,123,0],8);
  for(const y of [20,88])m.rod(p,black,[-36,y,0],[-63,y,0],6);
}

const red="#d94b34";
export function accessories(m:Drawing,d:Design,g:Datums,kit:Loadout=emptyKit()){
  const {parts}=kit;
  const part=(id:string)=>m.items.get(id)!;
  const {bb,crown,bar,tube,seat,saddle,rear,r}=g;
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
      const down=key==="bottle",base=down?along(bb,crown,.22):along(bb,tube,.21);
      const beta=down?Math.atan2(crown[1]-bb[1],crown[0]-bb[0]):seat;
      const point=ray(base,beta+(down?1:-1)*Math.PI/2,down?62:55);
      p=m.group(part("frame"),...point,0,id);
      p.rotation.set(0,down?Math.PI:0,beta-Math.PI/2,"ZYX");
      // The cage's negative X face rests against its mounting tube.
      bottle(m,p,color,style==="large");
    }else if(key==="saddle"){
      p=m.group(part("saddle"),-113,-126,0,id);
      p.rotation.z=.12;
      boxBag(m,p,color,style==="roll"?201:125,91,91);
      m.rod(p,gun,[-28,91,0],[43,99,0],7);
      m.rod(p,black,[55,48,0],[148,66,0],9);
    }else if(key==="tail"){
      const point=carrier?[g.deck[0]-d.rackLength*.5,g.deck[1]-20] as XY:along(tube,saddle,.51);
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
      p=m.group(part("forkMount"),...ray([0,0],Math.PI-g.head,107+move),s*130,id);
      p.rotation.z=Math.PI/2-g.head;
      m.rod(p,carbon,[0,78,-s*71],[0,78,0],8);
      if(style==="dry")boxBag(m,p,color,106,184,92);
      else bottle(m,p,color,style==="large");
      for(const v of [43,128])m.rod(p,gun,[0,v,-s*69],[0,v,0],7);
    }else continue;
    m.batch(p);
  }
}
