import {headTube,steerer,steeringParts,stemBridge} from "./headset";
import {drop,bracket,lockGrip,type Tape} from "./ribbon";
import {perch} from "./post";
import {beams,blade,cageSite} from "./members";
import {formed} from "./tubes";
import type {TestBike} from "../runtime";
import {along,datums,forkLength,length,linkage,linkSpacing,stays,plus,rad,ray,type Datums,type Design,type XY} from "./geometry";
import {offset,emptyKit} from "../equipment/catalog";
import {baggageLoads,unitColor} from "../sandbox/equipment";
import {accessories} from "../sandbox/luggage";
import {aim,screw,bearingUnit} from "../sandbox/fasteners";
import {ringsFor} from "../sandbox/kit";
import {Loom} from "./lines";
import {startAt,brakeZ,shifterZ} from "../sandbox/routing";
import {trigger} from "../garage/shiftingParts";
import {wheel,transmission} from "./hardware";
import {wall,black,bright,carbon,dark,gold,grey,gun,ink,Drawing,polar,rubber,silver,tau,xyz,type Node,type XYZ} from "./art";

function cockpit(m:Bicycle,d:Design,g:Datums){
  const {bar}=g,{block,turn}=steeringParts(m,g);
  stemBridge(m,block,g);
  const front=m.group(m.root,...bar,0,"face");
  m.arc(front,carbon,[0,0,0],22,15.8,44,-1.47,1.47,23);
  m.arc(block,dark,xyz(bar),22,15.8,44,1.65,4.63,23);
  for(const [i,s] of [-1,1].entries()){
    for(const [j,v] of [-1,1].entries()){
      m.box(front,carbon,[5,s*19.8,v*14],[10,10.5,12],2);
      m.box(block,gun,[bar[0]-8,bar[1]+s*19.8,v*14],[13,11,12],2);
      screw(m,front,"faceBolt"+(i*2+j),[10,s*19.8,v*14],5,20,[1,0,0]);
    }
  }
  const handle=m.group(m.root,...bar,0,"bar");
  m.washer(handle,carbon,[0,0,0],15.9,11.1,Math.min(d.bar*.4,d.bars==="flat"?104:152),40);
  const levers:Node[]=[],blades:Node[]=[],tapes:Tape[]=[],covers:((open:boolean)=>void)[]=[];
  const doubled=ringsFor(d,m.b.gear?.rings).length>1;
  const w=d.bar/2;
  for(const side of [-1,1]){
    const z=side*w;
    const grip=m.group(handle,0,0,0,side>0?"rightGrip":"leftGrip");
    let lever:Node;
    const key=side>0?"rear":"front";
    if(d.bars==="drop"){
      const tape=drop(m,handle,grip,z);
      const assembly=bracket(m,handle,tape,z,key);
      lever=assembly.lever;tapes.push(tape);covers.push(assembly.fold);
      const blade=m.group(lever,26,12,0);blades.push(blade);
      m.path(blade,gun,6,[10,0,0],[13,-28,0],[18,-47,0],[13,-71,-5*side],[2,-98,-6*side],[-3,-110,-4*side]);
      m.shape(blade,carbon,[0,0,0],[[2,-4],[21,-6],[21,-29],[25,-49],[16,-78],[6,-94],
        [5,-89],[12,-64],[10,-46],[3,-27]],11,2);
      m.ball(blade,black,[-3,-110,-4*side],6.1);
      if(side>0&&d.cogs.length>1||side<0&&doubled){
        const paddle=m.group(lever,17,8,-side*5,side>0?"shifter":"leftShift");
        m.path(paddle,black,4,[0,0,0],[.5,-37,-side*6],[-5,-68,-side*6]);
        m.box(paddle,ink,[-5,-55,-side*6],[9,31,16],2,-.15);
      }
    }else{
      const inner=brakeZ(d);
      m.path(handle,carbon,11.1,[0,0,0],[0,0,side*inner*.45],[-8,14,side*inner*.76],[-16,23,side*inner]);
      lockGrip(m,handle,grip,side,inner,w);
      lever=m.group(handle,-14,23,side*inner,side>0?"rearLever":"frontLever");
      const band=aim(m.group(lever,2,0,-side*10),[-.21,0,side]);
      m.arc(band,gun,[0,0,0],15.7,11.13,11,.17,tau-.22,26);
      m.box(lever,dark,[13,-7,-side*9],[30,25,18],5);
      m.rod(lever,black,[5,-9,-side*8],[29,-9,-side*15],10.5);
      m.rod(lever,gun,[26,-9,-side*14],[37,-9,-side*16],6.2,10);
      m.rod(lever,grey,[35,-9,-side*16],[42,-9,-side*17],4.6);
      if(!m.frontWheel.cable){
        m.box(lever,black,[15,4,-side*10],[29,10,21],4);
        m.box(lever,gun,[15,9,-side*10],[28,2.3,20],1);
        for(const x of [6,24])m.rod(lever,grey,[x,10,-side*10],[x,11.5,-side*10],2.3,6);
        m.rod(lever,black,[39,-9,-side*16],[44,-9,-side*18],5);
      }else{
        m.rod(lever,gun,[27,-9,-side*14],[32,-9,-side*15],8.2,8);
        m.rod(lever,black,[31,-9,-side*15],[39,-9,-side*16],5.2,9);
      }
      const blade=m.group(lever,22,-12,-side*2);blades.push(blade);
      m.path(blade,gun,5.4,[0,0,0],[19,-7,side*12],[23,-12,side*29],[18,-19,side*55],[14,-24,side*79],[19,-25,side*84]);
      m.path(blade,grey,.82,[25,-9,side*29],[23,-13,side*49],[18,-21,side*75]);
      m.ball(blade,gun,[19,-25,side*84],5.75,14);
      m.rod(lever,black,[22,-19,-side*3],[22,-5,-side*3],7.3);
      m.rod(lever,silver,[22,-20,-side*3],[22,-4,-side*3],4.3,16);
      screw(m,lever,key+"LeverBolt",[3,-16,-side*10],5,20,[0,-1,0]);
      m.box(lever,gun,[3,-12,-side*10],[12,9,12],2);
    }
    levers.push(lever);
  }
  function setupTrigger(left=false){
    if(d.bars==="drop"){
      const lever=levers[+!left];
      const shifter=m.items.get(left?"leftShift":"shifter")??lever;
      const start=startAt(d,left?"fdCable":"shiftCable");
      const axis:XYZ=[.84,-.35,left?.3:-.3];
      const barrel=aim(m.group(handle,...start,left?"leftBarrel":"barrel"),axis);
      if(left||d.cogs.length>1){
        m.disk(barrel,gun,[0,0,-4],5.8,14,12);
        m.ring(barrel,silver,[0,0,1],5.35,.72);
        m.ring(barrel,carbon,[0,0,-7],6.1,1);
        m.box(barrel,gold,[5,0,-2],[1.6,1.8,4],.3);
      }
      return {shifter,barrel};
    }
    const pair=trigger(m,handle,left?"leftShift":"shifter");
    const s=left?-1:1;
    pair.shifter.position.set(-13,20,s*shifterZ(d));
    pair.barrel.rotation.y=Math.PI/2;
    pair.shifter.rotation.y=.48*s;
    if(left)pair.shifter.scale.z=-1;
    screw(m,pair.shifter,left?"leftTriggerBolt":"triggerBolt",[1,-12,8],5,13);
    if(d.cogs.length===1)pair.shifter.visible=false;
    return pair;
  }
  const shifter=setupTrigger();
  const left=doubled?setupTrigger(true):undefined;
  return {handle,levers,blades,shifter,left,tapes,covers,turn};
}
function chassis(m:Drawing,d:Design,g:Datums){
  const {top,head,tube,seat,bb,crown}=g;
  const frame=m.group(m.root,0,0,0,"frame");
  const light=d.bars==="drop",finish=d.paint;
  const shape=beams(d,g),power=light?.81:.88;
  const inset=(a:XY,b:XY,n:number)=>along(a,b,n/Math.max(1,length(a,b)));
  const seatBase=inset(bb,tube,25);
  const lower=(tone:string,a=0,b=1,lip=0)=>formed(m,frame,tone,xyz(shape.a),xyz(shape.b),shape.diagonal,power,a,b,lip);
  const upper=(tone:string,a=0,b=1,lip=0)=>formed(m,frame,tone,xyz(shape.c),xyz(shape.e),shape.upper,power,a,b,lip);
  lower(finish);upper(finish);
  const column=aim(m.group(frame,...along(seatBase,tube,.5)),xyz(ray([0,0],seat,1)));
  m.washer(column,finish,[0,0,0],19,15.94,length(seatBase,tube),26);
  const tubeMount=aim(m.group(frame,...top),xyz(ray([0,0],-head,-1)));
  headTube(m,tubeMount,finish,length(top,crown));
  m.washer(frame,finish,xyz(bb),31,17.4,68,36);
  for(const z of [-1,1]){
    m.washer(frame,finish,xyz(bb,z*29),31.6,17.4,5,36);
  }
  m.washer(column,finish,[0,0,length(seatBase,tube)/2-31],20,15.94,24,28);
  lower(carbon,.056,.183,.29);lower(gold,.191,.205,.34);
  lower(bright,.808,.816,.32);lower(carbon,.831,.906,.28);
  upper(carbon,.676,.764,.28);upper(gold,.652,.663,.34);
  upper(bright,.774,.781,.31);
  const at=along(shape.a,shape.b,.492),angle=g.incline;
  for(const sign of [-1,1]){
    m.label(frame,"B I K E  /  H E L P E R",xyz(at,sign*(shape.thick+.29)),Math.min(252,length(shape.a,shape.b)*.465),31,finish==="#daebe9"?ink:bright)
      .rotation.set(0,sign<0?Math.PI:0,angle,"ZYX");
  }
  for(const key of ["bottle","reserve"] as const){
    const site=cageSite(d,g,key);
    if(site.back)continue;
    for(const hole of site.holes){
      const insert=aim(m.group(frame,...hole),xyz(ray([0,0],site.normal,1)));
      m.washer(insert,gun,[0,0,-3.4],5.98,2.12,6.8,24);
      m.washer(insert,silver,[0,0,-.47],6.21,2.12,.88,24);
      m.disk(insert,black,[0,0,-1.65],2.08,.31,16);
    }
  }
  m.batch(frame);
}
// Small lobed control with an index on the knob, not on the casing.
function dial(m:Drawing,o:Node,r:number,c:string,n=12){
  m.washer(o,black,[0,0,0],r+1,r*.41,2,28);
  m.disk(o,c,[0,0,3],r,5.6,32);
  for(let i=0;i<n;i++){
    const a=i*tau/n;
    m.box(o,c,polar(a,r,3.2),[r*.26,r*.23,4.9],.6,a);
  }
  m.disk(o,gun,[0,0,5.91],r*.33,1.12,6);
  m.box(o,bright,[r*.69,0,5.97],[r*.48,1.44,.78],.18);
}
function fork(m:Drawing,d:Design,g:Datums,front:ReturnType<typeof wheel>){
  m.metal("#ea533f",.63,.22);
  const fixed=d.suspension==="rigid",upper=m.group(m.root,0,0,0,"fork");
  const lower=m.group(m.root,0,0,0,"lowers"),{crown,head}=g;
  const {hand,shoulder,shaft,slider}=forkLength(d,g);
  const steering=aim(m.group(upper,...g.top),xyz(ray([0,0],-head,-1)));
  const spread=front.spec.shoulder;
  steerer(m,steering,length(g.top,crown),fixed&&d.bars==="drop");
  m.rod(upper,dark,xyz(ray(crown,-head,4)),xyz(hand),19);
  if(fixed){
    formed(m,upper,d.paint,xyz(hand,-spread-4),xyz(hand,spread+4),
      [[0,18,16],[.16,22,16],[.48,24,17],[.55,24,17],[.84,22,16],[1,18,16]],.84);
  }else m.disk(upper,carbon,xyz(hand),22,spread*2+6);
  // Translate the fork tubes parallel to the steering axis. The offset
  // belongs at the crown, not in a gap between the two sliding tubes.
  const sideShaft=[-1,1].map(side=>{
    const z=side*spread;
    const forkEnd=m.group(lower,0,0,z);
    m.dropout(forkEnd,fixed?d.paint:carbon,[0,0,0],16,front.spec.hole,14,front.quick);
    if(!fixed){
      const cap=screw(m,forkEnd,(side>0?"right":"left")+"Foot",xyz(ray([0,0],-head,13)),6,18,xyz(ray([0,0],-head,1)));
      if(side>0)dial(m,m.group(cap,0,0,5,"forkRebound"),8,"#ea533f",10);
    }
    if(fixed){
      const {hand:a,end:b,cross}=blade(d,g,front.quick,side);
      const leg=(c:string,lo=0,hi=1,lip=0)=>formed(m,lower,c,xyz(a,z),xyz(b,z),cross,.86,lo,hi,lip);
      leg(d.paint);leg(carbon,.71,.93,.29);leg(gold,.687,.698,.3);leg(bright,.659,.672,.32);
      m.dropout(forkEnd,gun,[0,0,side*7.3],12.5,front.spec.hole,.68,front.quick);
      forkEnd.position.set(...g.front,z);
      return ()=>{};
    }
    const rod=m.sleeve(lower,carbon,21,18);
    const trim=m.sleeve(lower,d.paint,22.4,20.9);
    const seal=m.sleeve(lower,black,22.8,16.85);
    const lip=m.sleeve(lower,gun,20.7,16.81);
    const bush=m.sleeve(lower,wall,18.1,16.85);
    const shaftRod=m.span(upper,side>0?silver:gun,side>0?5.7:6.6,20);
    const base=m.span(lower,dark,19);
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
      const at=ray(pos,-head,-slider);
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
    const up=xyz(ray([0,0],-head,-1)),capped=ray(shoulder,-head,-27);
    const lock=aim(m.group(upper,...capped,spread,"forkLock"),up);
    m.metal("#1264ac",.63,.22);
    dial(m,lock,14,"#1264ac");
    m.box(lock,"#1264ac",[12,0,6],[26,8,4.5],1.4);
    m.box(lock,bright,[20,0,8.6],[3.7,6,.82],.3);
    const left=aim(m.group(upper,...capped,-spread,m.b.s.coil?"forkPreload":"airValve"),up);
    if(m.b.s.coil)dial(m,left,14,gun);
    else{
      m.disk(left,gun,[0,0,1.5],13.9,5,12);
      m.disk(left,silver,[0,0,7],4.6,9,16);
      m.disk(left,black,[0,0,13],6.1,8,10);
      m.ring(left,silver,[0,0,5.5],4.8,.71,18);
    }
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
    const points:XYZ[]=[arch(-spread,0),arch(-spread,.35),arch(-48,.81),arch(-32,.967),arch(0,1),
      arch(32,.967),arch(48,.81),arch(spread,.35),arch(spread,0)];
    m.path(rail,carbon,11.5,...points);
    m.path(rail,gun,3.3,...points.map(([x,y,z])=>[x+9,y-4,z] as XYZ));
    for(const s of [-1,1]){
      m.path(rail,dark,8.5,arch(s*spread,-.38),arch(s*(spread+1),.23),arch(s*(spread-2),.53),arch(s*48,.79));
      m.rod(rail,gun,arch(s*(spread+6),-.29),arch(s*(spread+6),.59),4);
    }
    m.rod(rail,gun,[leg[0]+10,leg[1]-54,-77],[leg[0]+21,leg[1]-49,-77],5);
  }
  return (p:XY)=>{
    sideShaft.forEach(f=>f(p));rail.position.set(...p,0);
    mount(along(p,fixed?hand:shoulder,.175),plus(p,front.calXY),-spread,front.spec.disc-15);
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
    const z=side>0?rear.spec.right:-rear.spec.shoulder;
    const flip=([x,y,t]:XYZ):XYZ=>[x,y,t*side];
    // A dropped yoke leaves the upper chain run and the chainring clear.
    // It stays outside the tyre until the chainstay clears the casing.
    m.path(swing,d.paint,12,...tubes.lower.map(flip));
    m.path(swing,soft?carbon:d.paint,soft?11:10,...tubes.upper.map(flip));
    if(soft){
      m.path(swing,carbon,10,...tubes.strut.map(flip));
      m.washer(swing,gun,xyz(xt,side*joint),14,4.16,11,28);
    }
    m.dropout(swing,d.paint,xyz(g.rear,z),18,rear.spec.hole,side>0?5:11,rear.quick);
  }
  m.rod(swing,gun,xyz(along(g.rear,xt,.18),-84),xyz(plus(g.rear,rear.calXY),rear.spec.disc-14),8);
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
  const rebound=m.group(shock,0,0,-23,"shockRebound");
  rebound.rotation.y=Math.PI;
  m.metal("#ea533f",.63,.22);dial(m,rebound,10,"#ea533f");
  m.disk(rebound,gun,[0,0,-3],10,6);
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
    rebound.position.set(...t(len*.53),-23);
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
  readonly perch;
  readonly loom:Loom;
  readonly ports:Node[]=[];
  readonly rearFrame;
  readonly fork;
  constructor(b:TestBike,readonly d:Design,previous?:Bicycle){
    super(b);this.shapesFrom=previous;
    const g=this.g=datums(d);
    this.finishes();this.metal(d.paint,.31,.25);
    this.root.position.set(0,0,0);this.root.name="prototype";
    this.frontWheel=wheel(this,d,g,true);this.rearWheel=wheel(this,d,g,false);
    chassis(this,d,g);
    this.bars=cockpit(this,d,g);
    this.perch=perch(this,d,g);
    this.rearFrame=rearFrame(this,d,g,linkage(d,g),this.rearWheel);
    this.fork=fork(this,d,g,this.frontWheel);
    this.drive=transmission(this,d,g);
    baggage(this,d,g,b.config.plan?.kit);accessories(this,d,g,b.config.plan?.kit);
    this.loom=new Loom(this);
    this.shapesFrom=undefined;
    this.pose(0,0,0,0,0,0);
  }
  pose(front:number,rear:number,turns:number,gear:number,frontAngle:number,rearAngle:number,drive?:{error:number;offset:number;tilt:number;open:boolean;absent:boolean;cut?:boolean;onTray?:boolean;joinAt?:number;staged?:boolean;travel?:number;inner?:number;aim?:number;trim?:number;derailed?:boolean;missingMech?:boolean}){
    const {head,r}=this.g;
    const back=this.rearFrame(rear);
    const nose:XY=[this.d.wheelbase-front*Math.cos(head),r+front*Math.sin(head)];
    this.frontWheel.place(nose,frontAngle);this.rearWheel.place(back,rearAngle);
    this.rearWheel.caliper.rotation.z=this.items.get("swing")!.rotation.z;
    this.fork(nose);this.drive.place(back,turns,gear,drive?.error,drive?.offset,drive?.tilt,drive?.open,drive?.absent,drive?.travel,drive?.inner,drive?.aim,drive?.trim,drive?.derailed,drive?.missingMech,this.rearWheel.caliper.rotation.z,drive?.cut,drive?.onTray,drive?.joinAt,drive?.staged);
    if(!drive){this.drive.pawls(this.drive.cassette.rotation.z,rearAngle);this.perch.set({drop:0,slide:0,post:0,pitch:0});this.loom.set();this.updateAttachments()}
    return {back,nose};
  }
}
