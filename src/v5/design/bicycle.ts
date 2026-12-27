import type {TestBike} from "../runtime";
import {along,datums,length,linkage,plus,rad,ray,type Datums,type Design,type XY} from "./geometry";
import {loads} from "./analysis";
import {trigger} from "../garage/shiftingParts";
import {wheel,transmission} from "./hardware";
import {black,bright,carbon,dark,gold,grey,gun,ink,Drawing,polar,rubber,silver,tau,xyz,type Node,type XYZ} from "./art";

function cockpit(m:Drawing,d:Design,g:Datums){
  const {top,bar,head,stem}=g;
  const headset=m.group(m.root,...top,0,"headset");
  const end=(v:number)=>xyz(ray([0,0],-head,-v));
  m.rod(headset,gun,end(-4),end(11),25);
  m.rod(headset,carbon,end(11),end(38),20);
  m.rod(headset,silver,end(18),end(21),20.8);
  const block=m.group(m.root,0,0,0,"stem");
  m.rod(block,dark,xyz(stem),xyz(bar),17);
  m.rod(block,dark,xyz(ray(top,-head,-32)),xyz(ray(top,-head,-64)),23);
  m.rod(block,carbon,[...bar,23],[...bar,-23],23);
  const cap=m.group(m.root,...ray(top,-head,-66),0,"cap");
  m.rod(cap,silver,end(-2),end(2),18);
  for(const s of [-1,1]){
    m.bolt(block,[stem[0]+s*8,stem[1],20],4);
    m.bolt(block,[bar[0]+13,bar[1]+s*12,23],4);
  }
  const handle=m.group(m.root,...bar,0,"bar");
  m.disk(handle,carbon,[0,0,0],15.8,Math.min(d.bar*.75,210));
  const levers:Node[]=[];
  const w=d.bar/2;
  for(const side of [-1,1]){
    const z=side*w;
    const grip=m.group(handle,0,0,0,side>0?"rightGrip":"leftGrip");
    let lever:Node;
    if(d.bars==="drop"){
      m.path(handle,carbon,13,[0,0,0],[0,0,z*.57],[8,0,z*.9],[61,-4,z]);
      m.path(grip,rubber,16,[28,0,z*.97],[63,-6,z],[87,-59,z],[63,-117,z],[-20,-131,z]);
      m.rod(grip,gun,[-9,-130,z],[-24,-131,z],16.4);
      lever=m.group(handle,73,-10,z,side>0?"rearLever":"frontLever");
      m.box(lever,black,[10,12,0],[54,58,36],13,.42);
      m.path(lever,gun,7,[26,12,0],[31,-42,0],[22,-94,-3*side]);
    }else{
      const inner=Math.max(32,w-122);
      m.path(handle,carbon,13.4,[0,0,0],[0,0,side*w*.29],[-9,21,side*w*.54],[-18,23,side*inner],[-41,23,z]);
      m.rod(grip,rubber,[-16,23,side*inner],[-42,23,z],16);
      for(let i=0;i<16;i++){
        const u=i/16,v=u+.025;
        m.rod(grip,dark,[-16-u*26,23,side*(inner+u*(w-inner))],[-16-v*26,23,side*(inner+v*(w-inner))],16.6,12);
      }
      m.batch(grip);
      lever=m.group(handle,-14,23,side*inner,side>0?"rearLever":"frontLever");
      m.box(lever,black,[14,-8,0],[42,37,28],7);
      m.path(lever,gun,5,[22,-12,0],[47,-26,side*23],[43,-37,side*81]);
      m.box(lever,gun,[0,-29,side*11],[19,11,33],3);
    }
    levers.push(lever);
  }
  const shifter=trigger(m,handle);
  shifter.shifter.position.set(d.bars==="flat"?-13:22,d.bars==="flat"?20:-11,d.bar/2-(d.bars==="flat"?141:27));
  shifter.shifter.rotation.y=.48;
  if(d.bars==="drop"||d.cogs.length===1)shifter.shifter.visible=false;
  return {handle,levers,shifter};
}
function chassis(m:Drawing,d:Design,g:Datums){
  const {top,head,tube,seat,bb,saddle,crown}=g;
  const frame=m.group(m.root,0,0,0,"frame");
  const light=d.bars==="drop",finish=d.paint;
  const joint=ray(tube,seat,-32),size=light?23:27;
  const t=ray(top,-head,21),u=ray(crown,-head,-23);
  m.rod(frame,finish,xyz(joint),xyz(t),light?16:19,24);
  m.rod(frame,finish,xyz(bb),xyz(u),size,26);
  m.rod(frame,finish,xyz(bb),xyz(tube),19,24);
  m.rod(frame,finish,xyz(top),xyz(crown),26,24);
  m.disk(frame,finish,xyz(bb),31,76);
  for(const p of [t,u,bb,joint])m.ball(frame,finish,xyz(p),p===joint?19.3:size);
  const strip=(a:number,b:number,c:string)=>m.rod(frame,c,xyz(along(bb,u,a)),xyz(along(bb,u,b)),size+.7,26);
  strip(.08,.205,carbon);strip(.211,.228,gold);strip(.81,.831,bright);strip(.84,.88,carbon);
  const at=along(bb,u,.518),angle=Math.atan2(u[1]-bb[1],u[0]-bb[0]);
  for(const side of [-1,1]){
    m.label(frame,"B I K E   /   H E L P E R",xyz(at,side*(size+.85)),260,30,finish==="#daebe9"?ink:bright)
      .rotation.set(0,side<0?Math.PI:0,angle,"ZYX");
  }
  for(const i of [.29,.49])m.bolt(frame,xyz(along(bb,u,i),size),3.5);
  m.batch(frame);
  const post=m.group(m.root,0,0,0,"post");
  const clamp=m.group(m.root,...tube,0,"seatClamp");
  m.rod(clamp,carbon,xyz(ray([0,0],seat,-11)),xyz(ray([0,0],seat,9)),22);
  m.box(clamp,carbon,[-19,-2,0],[13,15,33],4);
  m.bolt(m.group(clamp,-19,-2,17,"postBolt"),[0,0,0],6);
  const headP=ray(saddle,seat,-34);
  m.rod(post,gun,xyz(ray(tube,seat,-126)),xyz(headP),15.6,24);
  m.rod(post,carbon,xyz(tube),xyz(along(tube,headP,.37)),17);
  m.disk(post,gun,xyz(headP),15,41);
  m.rod(post,carbon,xyz(headP,-20),xyz(plus(headP,[0,8]),-20),8);
  m.rod(post,carbon,xyz(headP,20),xyz(plus(headP,[0,8]),20),8);
  m.bolt(m.group(post,...headP,23,"saddleBolt"),[0,0,0],6.5);
  const perch=m.group(m.root,...saddle,0,"saddle");
  for(const s of [-1,1]){
    m.path(perch,grey,3,[-87,-12,s*26],[-42,-35,s*18],[49,-35,s*18],[103,-10,s*11]);
    m.ball(perch,rubber,[-35,0,s*34],1).scale.set(87,17,41);
  }
  m.ball(perch,black,[33,-3,0],1,36).scale.set(118,16,26);
  const spec=m.group(frame);
  for(const q of [.66,.684,.71])m.rod(spec,carbon,xyz(along(joint,t,q)),xyz(along(joint,t,q+.011)),light?16.3:19.4);
}
function fork(m:Drawing,d:Design,g:Datums,front:ReturnType<typeof wheel>){
  const fixed=d.suspension==="rigid",upper=m.group(m.root,0,0,0,"fork");
  const lower=m.group(m.root,0,0,0,"lowers"),{crown,head}=g;
  const hand=ray(crown,-head,28);
  m.rod(upper,dark,xyz(crown),xyz(hand),21);
  m.disk(upper,fixed?d.paint:carbon,xyz(hand),22,122);
  // Translate the fork tubes parallel to the steering axis. The offset
  // belongs at the crown, not in a gap between the two sliding tubes.
  const shoulder=ray(hand,Math.PI/2-head,d.offset);
  const shaft=length(g.front,shoulder);
  const sideShaft=[-1,1].map(side=>{
    const z=side*58;
    const rod=m.span(lower,fixed?d.paint:carbon,fixed?15:22,22);

    const trim=m.span(lower,fixed?carbon:d.paint,fixed?15.6:22.4);
    const seal=fixed?undefined:m.span(lower,black,23);
    const top=ray(shoulder,-head,Math.min(216,shaft-65));
    if(!fixed){
      m.rod(upper,dark,xyz(hand,z),xyz(shoulder,z),21,22);
      m.ball(upper,dark,xyz(shoulder,z),20);
      m.rod(upper,gold,xyz(shoulder,z),xyz(top,z),16.7,24);
      m.rod(upper,side>0?d.paint:gun,xyz(ray(shoulder,-head,-26),z),xyz(shoulder,z),18,20);
    }
    return (pos:XY)=>{
      const at=fixed?hand:ray(pos,-head,-Math.max(30,shaft-150));
      const tip=along(pos,at,.61);
      rod(pos,at,z);
      trim(along(pos,at,.32),tip,z);
      seal?.(at,along(at,pos,.051),z);
    };
  });
  if(!fixed){
    const valve=m.group(upper,...ray(shoulder,-head,-29),-58,"airValve");
    valve.rotation.z=Math.PI/2-head;
    m.rod(valve,silver,[0,-7,0],[0,13,0],4);
    m.rod(valve,black,[0,8,0],[0,15,0],6,8);
  }
  const mount=m.span(lower,gun,9);
  return (p:XY)=>{
    sideShaft.forEach(f=>f(p));
    mount(along(p,fixed?hand:shoulder,.175),plus(p,front.calXY),-58,-60);
  };
}
function rearFrame(m:Drawing,d:Design,g:Datums,k:ReturnType<typeof linkage>,rear:ReturnType<typeof wheel>){
  const soft=d.suspension==="full",swing=m.group(m.root,0,0,0,"swing");
  const {axis,pivot,bb,tube,foot}=g;
  const hinge=soft?pivot:bb,xt=soft?k.home.joint:along(bb,tube,.86);
  for(const side of [-1,1]){
    const z=side*76;
    // A dropped yoke leaves the upper chain run and the chainring clear.
    // It stays outside the tyre until the chainstay clears the casing.
    const relief=plus(along(g.rear,hinge,.49),[0,soft?-34:-18]);
    const bend=plus(along(g.rear,hinge,.785),[0,soft?-17:-10]);
    const span=d.width*.5+15;
    m.path(swing,d.paint,12,xyz(g.rear,z),xyz(relief,side*Math.max(51,span)),
      xyz(bend,side*span),xyz(hinge,side*(soft?23:30)));
    m.rod(swing,soft?carbon:d.paint,xyz(g.rear,z),xyz(xt,side*(soft?55:16)),soft?13:10);
    if(soft)m.rod(swing,carbon,xyz(xt,side*55),xyz(hinge,side*23),11);
    m.disk(swing,d.paint,xyz(g.rear,z),18,11);
  }
  m.rod(swing,gun,xyz(along(g.rear,xt,.18),-70),xyz(plus(g.rear,rear.calXY),-59),8);
  if(soft){
    m.disk(swing,carbon,xyz(pivot),19,65);
    m.bolt(swing,xyz(pivot,33),9);
    const braces=m.group(m.root,0,0,0,"linkMount");
    m.rod(braces,d.paint,xyz(pivot),xyz(bb),19);
    m.rod(braces,d.paint,xyz(foot),xyz(along(bb,ray(g.crown,-g.head,-23),d.mount/Math.max(1,g.crown[0]-bb[0]))),21);
  }
  m.batch(swing);
  if(!soft)return (_mm:number)=>g.rear;
  const dog=m.group(m.root,0,0,0,"link"),rock=m.group(m.root,0,0,0,"rocker");
  const shock=m.group(m.root,0,0,0,"shock");
  const valve=m.group(shock,0,0,0,"shockValve");
  m.rod(valve,gun,[0,0,10],[0,0,35],6);m.disk(valve,silver,[0,0,36],5,8,9);
  const arms=[-1,1].map(side=>{
    const rod=m.span(dog,gun,10),upper=m.span(rock,carbon,13),bell=m.span(rock,carbon,14);
    return (p:ReturnType<typeof k.pose>)=>{
      rod(p.joint,p.tip,side*55,side*37);
      upper(p.tip,axis,side*37,side*31);bell(axis,p.eye,side*31,side*23);
    };
  });
  const ends=[axis,k.home.joint,k.home.tip,k.home.eye,foot].map((xy,i)=>{
    const pin=m.group(i===1?dog:i===4?shock:rock,...xy,0);
    const depth=[76,118,86,57,60][i];
    m.disk(pin,i===4?d.paint:gun,[0,0,0],15,depth);
    m.bolt(pin,[0,0,depth/2],8);return pin;
  });
  const can=m.span(shock,carbon,22),rod=m.span(shock,gold,13),sleeve=m.span(shock,d.paint,23),seal=m.span(shock,black,23.5);
  return (mm:number)=>{
    const p=k.pose(mm);
    swing.rotation.z=Math.atan2(pivot[1]-p.x[1],pivot[0]-p.x[0])-Math.atan2(pivot[1]-g.r,pivot[0]);
    const a=swing.rotation.z;
    swing.position.set(pivot[0]*(1-Math.cos(a))+pivot[1]*Math.sin(a),pivot[1]*(1-Math.cos(a))-pivot[0]*Math.sin(a),0);
    for(const move of arms)move(p);
    [axis,p.joint,p.tip,p.eye,foot].forEach((v,i)=>ends[i].position.set(...v,0));
    const t=(distance:number)=>along(p.eye,foot,Math.min(.91,distance/Math.max(1,p.shock)));
    const len=k.home.shock*.49;
    valve.position.set(...t(len*.48),0);
    rod(p.eye,foot);can(p.eye,t(len));sleeve(t(len*.24),t(len*.38));seal(t(len*.92),t(len));
    return p.x;
  };
}

function baggage(m:Drawing,d:Design,g:Datums){
  const load=loads(d),[x,y]=g.deck,L=d.rackLength/2;
  if(load.front){
    const p=m.group(m.root,...g.bar,0,"frontBag"),w=102+Math.min(70,load.front*8);
    m.disk(p,"#97572e",[64,-87,0],62,2*w);
    for(const side of [-1,1]){
      const z=side*w*.53;
      m.disk(p,carbon,[64,-87,z],63,14);
      m.rod(p,carbon,[56,-35,z],[0,0,z],8);
      m.disk(p,dark,[64,-87,side*w],58,8);
    }
  }
  if(d.rack==="none")return;
  const post=d.rack==="post",swing=m.items.get("swing")!;
  const p=m.group(post?m.root:swing,0,0,0,"rack");
  const t=d.anchor/100;
  for(const side of [-1,1]){
    const z=side*78;
    m.rod(p,carbon,[x-L,y,z],[x+L,y,z],7);
    if(post){
      const v=along(g.tube,g.saddle,t);
      m.rod(p,gun,xyz(v,side*16),[x+L,y,z],9);
      m.disk(p,carbon,xyz(v),21,44);
    }else{
      const soft=d.suspension==="full";
      const body=along(g.rear,soft?linkage(d,g).home.joint:along(g.bb,g.tube,.86),t);
      m.rod(p,gun,xyz(body,side*(76-t*(soft?21:60))),xyz(body,z),7);
      m.rod(p,dark,xyz(body,z),[x-L*.72,y,z],6);
      m.rod(p,dark,xyz(body,z),[x+L*.72,y,z],6);
      m.bolt(p,xyz(body,z),6);
    }
    const kg=side>0?load.right:load.left;
    if(!kg)continue;
    const bag=m.group(p,x,y-15,side*146,side>0?"rightBag":"leftBag");
    const h=100+Math.min(215,kg*18),w=Math.min(225,1.62*L);
    m.box(bag,"#ba602e",[0,-h*.45,0],[w,h,122],18);
    m.box(bag,carbon,[0,-h*.91,0],[w+1,48,123],15);
    m.box(bag,"#d9833c",[0,0,0],[w+9,54,134],16);
    for(const s of [-1,1]){
      m.box(bag,dark,[w*.31*s,-34,0],[17,115,136],4);
      m.box(bag,gun,[w*.31*s,-46,side*67],[24,31,6],3);
    }
  }
  for(let i=0;i<=4;i++)m.disk(p,gun,[x-L+i*L*.5,y,0],6,156,14);
  m.batch(p);
}

export class Bicycle extends Drawing{
  readonly g:Datums;
  readonly rearWheel;
  readonly frontWheel;
  readonly drive;
  readonly bars;
  readonly rearFrame;
  readonly fork;
  constructor(b:TestBike,readonly d:Design){
    super(b);
    const g=this.g=datums(d);
    this.finishes();this.metal(d.paint,.31,.25);
    this.root.position.set(0,0,0);this.root.name="prototype";
    this.frontWheel=wheel(this,d,g,true);this.rearWheel=wheel(this,d,g,false);
    chassis(this,d,g);
    this.bars=cockpit(this,d,g);
    this.rearFrame=rearFrame(this,d,g,linkage(d,g),this.rearWheel);
    this.fork=fork(this,d,g,this.frontWheel);
    this.drive=transmission(this,d,g);
    baggage(this,d,g);
    const [left,right]=this.bars.levers;
    for(const [i,lever] of [left,right].entries()){
      const wheel=i?this.rearWheel:this.frontWheel;
      const end:XYZ=[...wheel.calXY,-57];
      if(!i)this.hose(this.root,black,2.6,lever,[12,-2,0],[48,-85,40],wheel.caliper,end,[33,207,-34]);
      else{
        const frame=this.items.get("frame")!,bb=xyz(g.bb,-38);
        const port=xyz(along(g.bb,g.crown,.86),-22);
        this.hose(this.root,black,2.7,lever,[12,0,0],[145,-65,0],frame,port,[112,37,-152]);
        this.hose(this.root,black,2.7,frame,bb,[-104,41,-15],wheel.caliper,end,[111,-43,-22]);
        if(d.cogs.length===1)continue;
        const cable=this.bars.shifter.barrel;
        this.hose(this.root,gun,2.45,d.bars==="flat"?cable:lever,[0,0,0],[85,-70,40],frame,xyz(along(g.bb,g.crown,.797),24),[121,48,43]);
        this.hose(this.root,gun,2.35,frame,xyz(g.bb,24),[-276,10,0],this.drive.knuckle,[0,0,0],[-161,-59,0]);
      }
    }
    this.pose(0,0,0,0,0,0);
  }
  pose(front:number,rear:number,turns:number,gear:number,frontAngle:number,rearAngle:number,drive?:{error:number;offset:number;tilt:number;open:boolean;absent:boolean;travel?:number}){
    const {head,r}=this.g;
    const back=this.rearFrame(rear);
    const nose:XY=[this.d.wheelbase-front*Math.cos(head),r+front*Math.sin(head)];
    this.frontWheel.place(nose,frontAngle);this.rearWheel.place(back,rearAngle);
    this.fork(nose);this.drive.place(back,turns,gear,drive?.error,drive?.offset,drive?.tilt,drive?.open,drive?.absent,drive?.travel);this.updateAttachments();
    return {back,nose};
  }
}
