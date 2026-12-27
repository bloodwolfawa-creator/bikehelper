import type {TestBike} from "../runtime";
import {along,datums,forkLength,length,linkage,linkSpacing,stays,plus,rad,ray,type Datums,type Design,type XY} from "./geometry";
import {offset,emptyKit} from "../equipment/catalog";
import {baggageLoads,unitColor} from "../sandbox/equipment";
import {accessories} from "../sandbox/luggage";
import {aim,screw,bearingUnit} from "../sandbox/fasteners";
import {ringsFor} from "../sandbox/kit";
import {trigger} from "../garage/shiftingParts";
import {wheel,transmission} from "./hardware";
import {wall,black,bright,carbon,dark,gold,grey,gun,ink,Drawing,polar,rubber,silver,tau,xyz,type Node,type XYZ} from "./art";

function cockpit(m:Drawing,d:Design,g:Datums){
  const {top,bar,head,stem}=g;
  const upward:XYZ=[-Math.cos(head),Math.sin(head),0];
  const stack=(id:string,h:number)=>aim(m.group(m.root,...ray(top,-head,-h),0,id),upward);
  // Cup shoulders are referenced to the two ends of the head tube.
  bearingUnit(m,stack("upperRace",-3),22,15,7);
  bearingUnit(m,stack("lowerRace",-length(top,g.crown)+2),24,16,8);
  const ring=stack("splitRing",2);
  m.arc(ring,grey,[0,0,0],18,14.33,4,.12,tau,38);
  const headset=stack("headset",7);
  m.washer(headset,carbon,[0,0,0],24,15,7);
  m.ring(headset,silver,[0,0,-2],23.4,.85);
  const spacer=stack("spacers",21.3);
  m.washer(spacer,gun,[0,0,0],18,14.4,21);
  for(const z of [-5.5,4.5])m.ring(spacer,black,[0,0,z],18,.59,32);
  const block=m.group(m.root,0,0,0,"stem");
  m.rod(block,dark,xyz(along(stem,bar,.15)),xyz(along(stem,bar,.81)),16.6);
  const sleeve=aim(m.group(block,...stem),upward);
  m.arc(sleeve,dark,[0,0,0],21.5,14.4,32,.07,tau-.07,38);
  const front=m.group(m.root,...bar,0,"face");
  m.arc(front,carbon,[0,0,0],22,15.8,44,-1.47,1.47,23);
  m.arc(block,dark,xyz(bar),22,15.8,44,1.65,4.63,23);
  const cap=stack("cap",66);
  m.washer(cap,gun,[0,0,0],17.8,3.2,3.5);
  m.ring(cap,silver,[0,0,1.4],16.7,.69);
  screw(m,cap,"capBolt",[0,0,1.7],6,25);
  for(const [i,s] of [-1,1].entries()){
    const pos=ray(stem,-head,s*7.7);
    m.box(block,dark,[pos[0]-20,pos[1],0],[14,12,27],3);
    screw(m,block,"stemPinch"+i,[pos[0]-20,pos[1],13.6],5,24);
    for(const [j,v] of [-1,1].entries()){
      m.box(front,carbon,[5,s*19.8,v*14],[10,10.5,12],2);
      m.box(block,gun,[bar[0]-8,bar[1]+s*19.8,v*14],[13,11,12],2);
      screw(m,front,"faceBolt"+(i*2+j),[10,s*19.8,v*14],5,20,[1,0,0]);
    }
  }
  const handle=m.group(m.root,...bar,0,"bar");
  m.disk(handle,carbon,[0,0,0],15.8,Math.min(d.bar*.75,210));
  const levers:Node[]=[],blades:Node[]=[];
  const doubled=ringsFor(d,m.b.gear?.rings).length>1;
  const w=d.bar/2;
  for(const side of [-1,1]){
    const z=side*w;
    const grip=m.group(handle,0,0,0,side>0?"rightGrip":"leftGrip");
    let lever:Node;
    const key=side>0?"rear":"front";
    if(d.bars==="drop"){
      m.path(handle,carbon,13,[0,0,0],[0,0,z*.57],[8,0,z*.9],[61,-4,z]);
      m.path(handle,carbon,12,[28,0,z*.97],[63,-6,z],[87,-59,z],[63,-117,z],[-20,-131,z]);
      m.path(grip,rubber,16,[28,0,z*.97],[63,-6,z],[87,-59,z],[63,-117,z],[-20,-131,z]);
      m.rod(grip,gun,[-9,-130,z],[-24,-131,z],16.4);
      lever=m.group(handle,73,-10,z,side>0?"rearLever":"frontLever");
      m.shape(lever,black,[0,0,0],[[-29,-7],[-31,12],[-22,19],[0,16],[14,22],[27,37],
        [39,38],[47,31],[51,11],[37,6],[23,-11],[15,-24],[-8,-19]],31,5.5);
      m.path(lever,rubber,15,[-21,10,0],[0,10,0],[17,18,0],[34,32,0]);
      m.rod(lever,gun,[22,-9,0],[37,6,0],12);
      for(let j=0;j<10;j++)m.rod(lever,dark,[-22+j*2,24,-5],[-16+j*2,24,6],.87,6);
      const blade=m.group(lever,26,12,0);blades.push(blade);
      m.path(blade,gun,6,[10,0,0],[13,-28,0],[18,-47,0],[13,-71,-5*side],[2,-98,-6*side],[-3,-110,-4*side]);
      m.shape(blade,carbon,[0,0,0],[[2,-4],[21,-6],[21,-29],[25,-49],[16,-78],[6,-94],
        [5,-89],[12,-64],[10,-46],[3,-27]],11,2);
      m.ball(blade,black,[-3,-110,-4*side],6.1);
      m.disk(lever,grey,[26,12,0],5.7,35,16);
      screw(m,lever,key+"LeverBolt",[-6,16,side*18],5,22,[0,0,side]);
      if(side>0&&d.cogs.length>1||side<0&&doubled){
        const paddle=m.group(lever,17,8,-side*5,side>0?"shifter":"leftShift");
        m.path(paddle,black,4,[0,0,0],[.5,-37,-side*6],[-5,-68,-side*6]);
        m.box(paddle,ink,[-5,-55,-side*6],[9,31,16],2,-.15);
      }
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
      const blade=m.group(lever,22,-12,0);blades.push(blade);
      m.path(blade,gun,5,[0,0,0],[25,-14,side*23],[21,-25,side*81]);
      m.ball(blade,gun,[21,-25,side*81],5.24,12);
      m.disk(lever,grey,[22,-10,0],4.8,29,16);
      screw(m,lever,key+"LeverBolt",[0,0,-side*14],5,20,[0,0,-side]);
      screw(m,grip,(side>0?"right":"left")+"GripBolt",[-16,8,side*(inner+8)],4,10,[0,-1,0]);
      m.ring(grip,gun,[-17,23,side*(inner+8)],16,2.3,24);
      m.box(lever,gun,[0,-29,side*11],[19,11,33],3);
    }
    levers.push(lever);
  }
  function setupTrigger(left=false){
    if(d.bars==="drop"){
      const lever=levers[+!left];
      const shifter=m.items.get(left?"leftShift":"shifter")??lever;
      const barrel=m.group(lever,-18,-16,left?48:-48,left?"leftBarrel":"barrel");
      barrel.rotation.x=.45;
      if(!left&&d.cogs.length>1){
        m.disk(barrel,black,[0,0,0],5.8,21,12);m.ring(barrel,silver,[0,0,2],5.8,.6);
        m.path(barrel,gun,2.45,[0,0,9],[1,1,16],[20,30,41]);
      }
      return {shifter,barrel};
    }
    const pair=trigger(m,handle,left?"leftShift":"shifter");
    const s=left?-1:1;
    pair.shifter.position.set(-13,20,s*(d.bar/2-141));
    pair.shifter.rotation.y=.48*s;
    if(left)pair.shifter.scale.z=-1;
    screw(m,pair.shifter,left?"leftTriggerBolt":"triggerBolt",[1,-12,8],5,13);
    if(d.cogs.length===1)pair.shifter.visible=false;
    return pair;
  }
  const shifter=setupTrigger();
  const left=doubled?setupTrigger(true):undefined;
  return {handle,levers,blades,shifter,left};
}
function chassis(m:Drawing,d:Design,g:Datums){
  const {top,head,tube,seat,bb,saddle,crown}=g;
  const frame=m.group(m.root,0,0,0,"frame");
  const light=d.bars==="drop",finish=d.paint;
  const joint=ray(tube,seat,-32),size=light?23:27;
  const t=ray(top,-head,21),u=g.down;
  const inset=(a:XY,b:XY,n:number)=>along(a,b,n/Math.max(1,length(a,b)));
  const seatBase=inset(bb,tube,25);
  m.rod(frame,finish,xyz(inset(joint,t,15)),xyz(inset(t,joint,21)),light?16:19,24);
  m.rod(frame,finish,xyz(inset(bb,u,24)),xyz(inset(u,bb,22)),size,26);
  const column=aim(m.group(frame,...along(seatBase,tube,.5)),xyz(ray([0,0],seat,1)));
  m.washer(column,finish,[0,0,0],19,15.65,length(seatBase,tube),26);
  const tubeMount=aim(m.group(frame,...along(top,crown,.5)),xyz(ray([0,0],-head,1)));
  m.washer(tubeMount,finish,[0,0,0],26,21.9,length(top,crown),28);
  m.washer(frame,finish,xyz(bb),31,17.4,68,36);
  for(const z of [-1,1]){
    m.washer(frame,finish,xyz(bb,z*29),31.6,17.4,5,36);
    m.washer(tubeMount,finish,[0,0,z*(length(top,crown)/2-5)],27,21.9,9,28);
  }
  m.washer(column,finish,[0,0,length(seatBase,tube)/2-31],20,15.65,24,28);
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
  const slot=aim(m.group(clamp),xyz(ray([0,0],seat,1)));
  m.arc(slot,carbon,[0,0,0],22,19.04,20,.08,tau-.08,32);
  m.box(clamp,carbon,[-19,-2,0],[13,15,33],4);
  screw(m,clamp,"postBolt",[-19,-2,17],5,29);
  const headP=ray(saddle,seat,-34);
  m.rod(post,gun,xyz(ray(tube,seat,-126)),xyz(headP),15.6,24);
  m.rod(post,carbon,xyz(tube),xyz(along(tube,headP,.37)),17);
  m.disk(post,gun,xyz(headP),15,41);
  m.rod(post,carbon,xyz(headP,-20),xyz(plus(headP,[0,8]),-20),8);
  m.rod(post,carbon,xyz(headP,20),xyz(plus(headP,[0,8]),20),8);
  screw(m,post,"saddleBolt",xyz(headP,23),6,40);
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
  const {hand,shoulder,shaft,slider}=forkLength(d,g);
  const steering=aim(m.group(upper,...crown),xyz(ray([0,0],-head,-1)));
  const extent=length(g.top,crown)+61;
  m.washer(steering,dark,[0,0,(extent-20)/2],14.26,12.1,extent+20,32);
  m.washer(steering,grey,[0,0,extent-12],12.05,3,8,12);
  m.washer(steering,gun,[0,0,-3],19,14.2,7,32);
  m.rod(upper,dark,xyz(crown),xyz(hand),19);
  m.disk(upper,fixed?d.paint:carbon,xyz(hand),22,122);
  // Translate the fork tubes parallel to the steering axis. The offset
  // belongs at the crown, not in a gap between the two sliding tubes.
  const sideShaft=[-1,1].map(side=>{
    const z=side*58;
    const forkEnd=m.group(lower,0,0,z);
    m.dropout(forkEnd,fixed?d.paint:carbon,[0,0,0],16,front.quick?5:6.5,14,front.quick);
    if(!fixed)screw(m,forkEnd,(side>0?"right":"left")+"Foot",[5,-11,0],6,18,xyz(ray([0,0],-head,1)));
    const rod=fixed?m.span(lower,d.paint,13,22):m.sleeve(lower,carbon,21,18);
    const trim=fixed?m.span(lower,carbon,15.6):m.sleeve(lower,d.paint,22.4,20.9);
    const seal=fixed?undefined:m.sleeve(lower,black,22.8,16.85);
    const lip=fixed?undefined:m.sleeve(lower,gun,20.7,16.81);
    const bush=fixed?undefined:m.sleeve(lower,wall,18.1,16.85);
    const shaftRod=fixed?undefined:m.span(upper,side>0?silver:gun,side>0?5.7:6.6,20);
    const base=fixed?undefined:m.span(lower,dark,19);
    const top=ray(shoulder,-head,Math.min(216,shaft-65));
    if(!fixed){
      m.rod(upper,dark,xyz(hand,z),xyz(shoulder,z),21,22);
      m.ball(upper,dark,xyz(shoulder,z),20);
      m.sleeve(upper,gold,16.7,13.5)(shoulder,top,z);
      m.sleeve(upper,gun,13.6,side>0?5.8:6.7)(ray(top,-head,-9),top,z);
      m.sleeve(upper,black,14.2,side>0?5.8:6.7)(top,ray(top,-head,2),z);
      m.rod(upper,side>0?d.paint:gun,xyz(ray(shoulder,-head,-26),z),xyz(shoulder,z),18,20);
    }
    return (pos:XY)=>{
      const at=fixed?hand:ray(pos,-head,-slider);
      const tip=along(pos,at,.61);
      forkEnd.position.set(...pos,z);
      rod(plus(pos,ray([0,0],-head,-15)),at,z);
      trim(along(pos,at,.32),tip,z);
      seal?.(at,ray(at,-head,10),z);
      lip?.(ray(at,-head,-2.5),at,z);
      bush?.(ray(at,-head,15),ray(at,-head,31),z);
      // Each shaft is captive in its upper leg and seats on the inside
      // of the moving foot. Compression increases its overlap in the leg.
      shaftRod?.(ray(top,-head,-14),ray(pos,-head,-13),z);
      base?.(ray(pos,-head,-19),ray(pos,-head,-10),z);
    };
  });
  if(!fixed){
    const valve=m.group(upper,...ray(shoulder,-head,-29),-58,"airValve");
    valve.rotation.z=Math.PI/2-head;
    m.rod(valve,silver,[0,-7,0],[0,13,0],4);
    m.rod(valve,black,[0,8,0],[0,15,0],6,8);
  }
  const mount=m.span(lower,gun,9);
  const rail=m.group(lower,0,0,0,"forkMount");
  if(!fixed){
    // One casting joins the two sliders. The bridge travels with the axle
    // and clears the casing throughout compression, independently of the
    // steerer. It must not follow the upper crown or the wheel rotation.
    const leg=ray([0,0],-head,-Math.max(45,shaft-165));
    const x=leg[0]+38,peak=Math.sqrt(Math.max(1,(g.r+35)**2-x*x));
    const arch=(z:number,t:number)=>[leg[0]+19+19*t,leg[1]+(peak-leg[1])*t,z] as XYZ;
    const points:XYZ[]=[arch(-58,0),arch(-58,.35),arch(-48,.81),arch(-32,.967),arch(0,1),
      arch(32,.967),arch(48,.81),arch(58,.35),arch(58,0)];
    m.path(rail,carbon,11.5,...points);
    m.path(rail,gun,3.3,...points.map(([x,y,z])=>[x+9,y-4,z] as XYZ));
    for(const s of [-1,1]){
      m.path(rail,dark,8.5,arch(s*58,-.38),arch(s*59,.23),arch(s*56,.53),arch(s*48,.79));
      m.rod(rail,gun,arch(s*64,-.29),arch(s*64,.59),4);
    }
    m.rod(rail,gun,[leg[0]+10,leg[1]-54,-77],[leg[0]+21,leg[1]-49,-77],5);
  }
  return (p:XY)=>{
    sideShaft.forEach(f=>f(p));rail.position.set(...p,0);
    mount(along(p,fixed?hand:shoulder,.175),plus(p,front.calXY),-58,-60);
  };
}
function rearFrame(m:Drawing,d:Design,g:Datums,k:ReturnType<typeof linkage>,rear:ReturnType<typeof wheel>){
  const soft=d.suspension==="full",swing=m.group(m.root,0,0,0,"swing");
  const {axis,pivot,bb,tube,foot}=g;
  const {joint,tip:tipZ,shoulder,bolt}=linkSpacing(d);
  const xt=soft?k.home.joint:along(bb,tube,.86);
  const trim=(a:XY,b:XY,mm:number)=>along(a,b,Math.min(.44,mm/Math.max(1,length(a,b))));
  const tubes=stays(d,g,xt);
  for(const side of [-1,1]){
    const z=side*76;
    const flip=([x,y,t]:XYZ):XYZ=>[x,y,t*side];
    // A dropped yoke leaves the upper chain run and the chainring clear.
    // It stays outside the tyre until the chainstay clears the casing.
    m.path(swing,d.paint,12,...tubes.lower.map(flip));
    m.path(swing,soft?carbon:d.paint,soft?11:10,...tubes.upper.map(flip));
    if(soft){
      m.path(swing,carbon,10,...tubes.strut.map(flip));
      m.washer(swing,gun,xyz(xt,side*joint),14,4.16,11,28);
    }
    m.dropout(swing,d.paint,xyz(g.rear,z),18,rear.quick?5.3:6.5,11,rear.quick);
  }
  m.rod(swing,gun,xyz(along(g.rear,xt,.18),-84),xyz(plus(g.rear,rear.calXY),-59),8);
  if(soft){
    m.washer(swing,carbon,xyz(pivot),19,6.12,65,30);
    for(const s of [-1,1])m.washer(swing,gun,xyz(pivot,s*32),14,6.12,4,24);
    screw(m,swing,"mainPivot",xyz(pivot,33),12,69,[0,0,1],"hex",1.5);
    const braces=m.group(m.root,0,0,0,"linkMount");
    m.rod(braces,d.paint,xyz(trim(pivot,bb,13)),xyz(trim(bb,pivot,22)),17);
    m.washer(braces,d.paint,xyz(axis),16,4.15,47,28);
    for(const s of [-1,1]){
      m.washer(braces,d.paint,xyz(foot,s*22.5),14,4.16,11,24);
      const tab=m.group(braces,...foot,s*22.5);
      tab.rotation.z=g.incline;
      const height=length(foot,g.mountSeat)-10;
      m.shape(tab,d.paint,[0,0,0],[[-13,-4],[-32,-height],[-13,-height-2],[26,-height],[12,-4]],
        9,1.4,[],[[[-6,-16],[6,-16],[13,5-height],[-14,5-height]]]);
      m.rod(braces,d.paint,xyz(g.mountSeat,s*16),xyz(trim(g.mountSeat,foot,16),s*22),7);
    }
  }
  m.batch(swing);
  if(!soft)return (_mm:number)=>g.rear;
  const rock=m.group(m.root,0,0,0,"rocker");
  const shock=m.group(m.root,0,0,0,"shock");
  const valve=m.group(shock,0,0,0,"shockValve");
  m.rod(valve,gun,[0,0,10],[0,0,35],6);m.disk(valve,silver,[0,0,36],5,8,9);
  // The dogbone and rocker retain their own bearing bosses. A shock
  // eyelet stays with the shock when a through-bolt is withdrawn.
  function web(parent:Node,l:number,c:string){
    const part=m.group(parent),len=Math.max(30,l);
    const a=len*.24,b=len*.76;
    m.shape(part,c,[0,0,0],[[8,-10],[a,-9],[b,-9],[len-8,-10],[len-8,10],[b,9],[a,9],[8,10]],8,.75,[],
      len>47?[[[16,-3],[b-2,-4.6],[len-16,-3],[len-16,3],[a+2,4.6],[16,3]]]:[]);
    return (x:XY,y:XY,z:number,t:number)=>{
      const dx=y[0]-x[0],dy=y[1]-x[1];
      part.position.set(...x,z);part.scale.x=Math.hypot(dx,dy,t-z)/len;
      part.rotation.set(0,-Math.atan2(t-z,Math.hypot(dx,dy)),Math.atan2(dy,dx),"ZYX");
    };
  }
  // Through axles at the frame and damper only. A transverse tube at
  // either dogbone eye would intersect the spinning wheel.
  const eyePin=m.group(rock);
  screw(m,rock,"rockerPivot",xyz(axis,36),8,76,[0,0,1],"hex",1.25);
  screw(m,eyePin,"shockEye",[0,0,29],8,60,[0,0,1],"hex",1.25);
  screw(m,shock,"shockFoot",xyz(foot,29),8,60,[0,0,1],"hex",1.25);
  const arms=[-1,1].map(side=>{
    const dog=m.group(m.root,0,0,0,side>0?"link":"leftLink");
    const lower=m.group(dog),upperPin=m.group(dog);
    screw(m,lower,side>0?"swingEye":"leftSwingEye",[0,0,side*(joint+shoulder+5)],8,bolt,[0,0,side],"hex",1.25);
    screw(m,upperPin,side>0?"rockerEye":"leftRockerEye",[0,0,side*(tipZ+shoulder+5)],8,bolt,[0,0,side],"hex",1.25);
    const rod=web(dog,k.link,gun),upper=web(rock,length(axis,k.home.tip),carbon),bell=web(rock,length(axis,k.home.eye),carbon);
    function lug(host:Node,z:number){
      const mount=m.group(host,0,0,z*side);
      m.washer(mount,host===dog?gun:carbon,[0,0,0],14,9.9,10,24);
      bearingUnit(m,mount,10,4.13,10.5);
      return (xy:XY)=>mount.position.set(...xy,side*z);
    }
    const outer=lug(dog,joint+shoulder),inner=lug(dog,tipZ+shoulder),tip=lug(rock,tipZ),ax=lug(rock,30),eye=lug(rock,23);
    return (p:ReturnType<typeof k.pose>)=>{
      lower.position.set(...p.joint,0);upperPin.position.set(...p.tip,0);
      rod(p.joint,p.tip,side*(joint+shoulder),side*(tipZ+shoulder));
      upper(p.tip,axis,side*tipZ,side*30);bell(axis,p.eye,side*30,side*23);
      outer(p.joint);inner(p.tip);tip(p.tip);ax(axis);eye(p.eye);
    };
  });
  const eyes=[0,1].map(()=>{
    const ring=m.group(shock);
    m.washer(ring,carbon,[0,0,0],15.2,7.82,24,28);
    m.washer(ring,grey,[0,0,0],7.96,4.1,34,26);
    for(const s of [-1,1])m.washer(ring,gun,[0,0,s*13.9],10.1,7.71,4.3,26);
    return ring;
  });
  const can=m.span(shock,carbon,22),rod=m.span(shock,gold,13),sleeve=m.span(shock,d.paint,23),seal=m.span(shock,black,23.5);
  return (mm:number)=>{
    const p=k.pose(mm);
    swing.rotation.z=Math.atan2(pivot[1]-p.x[1],pivot[0]-p.x[0])-Math.atan2(pivot[1]-g.r,pivot[0]);
    const a=swing.rotation.z;
    swing.position.set(pivot[0]*(1-Math.cos(a))+pivot[1]*Math.sin(a),pivot[1]*(1-Math.cos(a))-pivot[0]*Math.sin(a),0);
    for(const move of arms)move(p);
    eyePin.position.set(...p.eye,0);
    const t=(distance:number)=>along(p.eye,foot,Math.min(.91,distance/Math.max(1,p.shock)));
    const len=k.home.shock*.49;
    valve.position.set(...t(len*.48),0);
    eyes[0].position.set(...p.eye,0);eyes[1].position.set(...foot,0);
    rod(t(len*.55),trim(foot,p.eye,11));can(t(11),t(len));sleeve(t(len*.24),t(len*.38));seal(t(len*.92),t(len));
    return p.x;
  };
}

function baggage(m:Drawing,d:Design,g:Datums,kit=emptyKit()){
  const load=baggageLoads(d,kit),[x,y]=g.deck,L=d.rackLength/2;
  if(d.rack==="none")return;
  const post=d.rack==="post",swing=m.items.get("swing")!;
  const p=m.group(post?m.items.get("post")!:swing,0,0,0,"rack");
  const t=d.anchor/100;
  for(const side of [-1,1]){
    const z=side*78;
    m.rod(p,carbon,[x-L,y,z],[x+L,y,z],7);
    if(post){
      const v=along(g.tube,g.saddle,t);
      m.rod(p,gun,xyz(v,side*16),[x+L,y,z],9);
      if(side>0)m.disk(p,carbon,xyz(v),21,44);
      screw(m,p,(side<0?"left":"right")+"RackBolt",xyz(v,side*22),5,14,[0,0,side]);
    }else{
      const soft=d.suspension==="full";
      const body=along(g.rear,soft?linkage(d,g).home.joint:along(g.bb,g.tube,.86),t);
      const tab=soft?(t<.27?81+t*22:t<.64?87-40.5*(t-.27):72-(72-linkSpacing(d).joint)*(t-.64)/.36):76-t*60;
      m.rod(p,gun,xyz(body,side*tab),xyz(body,z+side*3),7);
      m.rod(p,dark,xyz(body,z),[x-L*.72,y,z],6);
      m.rod(p,dark,xyz(body,z),[x+L*.72,y,z],6);
      screw(m,p,(side<0?"left":"right")+"RackBolt",xyz(body,z+side*5),5,16,[0,0,side]);
    }
    const key=side>0?"right":"left",kg=load[key],color=unitColor(kit,key);
    if(!kg&&!kit.parts[key])continue;
    const bag=m.group(p,x+offset(kit,key),y-15,side*146,side>0?"rightBag":"leftBag");
    const h=100+Math.min(215,kg*18),w=Math.min(225,1.62*L);
    m.box(bag,color,[0,-h*.45,0],[w,h,122],18);
    m.box(bag,carbon,[0,-h*.91,0],[w+1,48,123],15);
    m.box(bag,color,[0,0,0],[w+9,54,134],16);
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
  readonly ports:Node[]=[];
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
    baggage(this,d,g,b.config.plan?.kit);accessories(this,d,g,b.config.plan?.kit);
    const [left,right]=this.bars.levers;
    for(const [i,lever] of [left,right].entries()){
      const wheel=i?this.rearWheel:this.frontWheel;
      const line=this.group(this.root,0,0,0,i?"rearHose":"frontHose");
      const ferrule=this.group(wheel.port);this.ports.push(ferrule);
      const end:XYZ=wheel.cable?[0,0,0]:[6,0,0];
      if(!i)this.hose(line,black,2.6,lever,[12,-2,0],[48,-85,40],ferrule,end,[33,207,-34]);
      else{
        const frame=this.items.get("frame")!,bb=xyz(g.bb,-38);
        const port=xyz(along(g.bb,g.crown,.86),-22);
        this.hose(line,black,2.7,lever,[12,0,0],[145,-65,0],frame,port,[112,37,-152]);
        this.hose(line,black,2.7,frame,port,[-71,-54,12],frame,bb,[46,63,28]);
        this.hose(line,black,2.7,frame,bb,[-104,41,-15],ferrule,end,[111,-43,-22]);
        if(d.cogs.length===1)continue;
        const cable=this.bars.shifter.barrel,wire=this.items.get("shiftCable")!;
        this.hose(wire,gun,2.45,cable,[0,0,0],[85,-70,40],frame,xyz(along(g.bb,g.crown,.797),24),[121,48,43]);
        this.hose(wire,gun,2.35,frame,xyz(along(g.bb,g.crown,.797),24),[-56,-58,-17],frame,xyz(g.bb,24),[55,75,-15]);
        this.hose(wire,gun,2.35,frame,xyz(g.bb,24),[-276,10,0],this.drive.knuckle,[0,0,0],[-161,-59,0]);
        if(this.drive.fd&&this.bars.left){
          const inner=this.group(this.root,0,0,0,"fdCable");
          this.hose(inner,gun,2.35,d.bars==="flat"?this.bars.left.barrel:left,[0,-4,0],[150,-120,-30],
            frame,xyz(along(g.bb,g.crown,.76),-25),[150,70,-112]);
          this.hose(inner,gun,2.35,frame,xyz(along(g.bb,g.crown,.76),-25),[-54,-58,12],
            frame,xyz(plus(g.bb,[-25,3]),19),[20,-48,-18]);
          this.hose(inner,grey,.96,frame,xyz(plus(g.bb,[-25,3]),19),[-6,75,5],this.drive.fd.lug,[0,0,4],[1,-24,2]);
        }
      }
    }
    this.pose(0,0,0,0,0,0);
  }
  pose(front:number,rear:number,turns:number,gear:number,frontAngle:number,rearAngle:number,drive?:{error:number;offset:number;tilt:number;open:boolean;absent:boolean;travel?:number;inner?:number;aim?:number;trim?:number;derailed?:boolean;missingMech?:boolean}){
    const {head,r}=this.g;
    const back=this.rearFrame(rear);
    const nose:XY=[this.d.wheelbase-front*Math.cos(head),r+front*Math.sin(head)];
    this.frontWheel.place(nose,frontAngle);this.rearWheel.place(back,rearAngle);
    this.rearWheel.caliper.rotation.z=this.items.get("swing")!.rotation.z;
    this.fork(nose);this.drive.place(back,turns,gear,drive?.error,drive?.offset,drive?.tilt,drive?.open,drive?.absent,drive?.travel,drive?.inner,drive?.aim,drive?.trim,drive?.derailed,drive?.missingMech,this.rearWheel.caliper.rotation.z);this.updateAttachments();
    return {back,nose};
  }
}
