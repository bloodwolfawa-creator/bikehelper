import {drawOf,preloaded,gapOf} from "../design/preload";
import {axleSpec} from "../design/standards";
import {trueing,engagedTurns} from "../design/spokes";
import {camDrive,nominal,oilDrive,sealedBrake,type CamInput,type FluidInput} from "../design/actuation";
import {budget,connected,dragAt,leads,lock,maxFeed,neutral,type Harness} from "./routing";
import {limits,alignment,signal,type Selector} from "../design/selector";
import {clamp,tyrePressure,type Setup} from "../physics";
import {unused,checkedLife,freshBrake,freshRotor,brakeFade,playAt,slipAt,thickness,minPad,minRotor,unit,type Life} from "./life";
import {refreshWear} from "./age";
import {dropLimit,seatSpec} from "../design/seat";
import {mounting} from "./equipment";
import {cluster,inventory,ringsFor,sides,type Inventory,type Part,type Build,type Side} from "./kit";
import {joints,jointState,type Joint} from "./joints";
import type {Design} from "../design/geometry";

export type Position={x:number;y:number;angle:number};
export type Corner={
  bar:number;qr:boolean;nut:number;travel:number;offset:number;tilt:number;air:number;block:boolean;funnel:boolean;
  rebound:number;locked:boolean;preload:number;
  seat:number;spokes:number[];gas:number;wheel:number;leak:number;fixed:number;
};
export type State={
  life:Life;lines:Harness;steer:number;wrap:[number,number];hood:[boolean,boolean];
  tray:Record<string,Position>;threads:Record<string,number>;exchange:Record<string,string>;
  tab:boolean;bbDraw:number;unshipped:boolean;small:boolean;inner:number;fdLow:number;fdHigh:number;head:number;
  front:Corner;rear:Corner;stack:string[];post:number;pitch:number;slide:number;drop:number;
  high:number;low:number;gap:number;index:number;hanger:number;gear:number;aim:number;guide:number;travel:number;
  open:boolean;staged:boolean;joinAt:number;cut:boolean;turns:number;spin:number;whip:boolean;
};
export type World={
  d:Design;build:Build;parts:Inventory;bolts:Map<string,Joint>;
  pack:ReturnType<typeof cluster>;outer:string[];base:Setup;rings:number[];
};
export function world(d:Design,base:Setup,build:Build):World{
  const parts=inventory(d,build),bolts=joints(parts,d,build);
  const pack=cluster(d);
  return {d,base,build,parts,bolts,pack,rings:ringsFor(d,build.rings),outer:pack.outer};
}
export function fresh(w:World,gear=0):State{
  const corner=(side:Side):Corner=>({
    bar:tyrePressure(w.base,side==="rear"),qr:true,nut:0,travel:0,offset:0,tilt:0,air:0,block:false,funnel:false,
    seat:1,spokes:Array.from({length:w.d.spokes},()=>0),gas:w.base[side==="rear"?"rearDamper":"frontDamper"].psi,
    rebound:w.base[side==="rear"?"rearDamper":"frontDamper"].rebound,
    locked:w.base[side==="rear"?"rearDamper":"frontDamper"].locked,preload:side==="front"&&w.build.coil?2:0,
    wheel:0,leak:0,fixed:0,
  });
  const small=w.rings[1]===w.d.ring;
  return {life:unused(w),lines:neutral(),steer:0,wrap:[1,1],hood:[false,false],tray:{},threads:{},exchange:{},tab:true,bbDraw:1,unshipped:false,small,inner:+small,fdLow:0,fdHigh:0,head:1,front:corner("front"),rear:corner("rear"),stack:w.outer.slice(),
    post:0,pitch:0,slide:0,drop:0,high:0,low:0,gap:0,index:0,hanger:0,gear,aim:gear,guide:gear,travel:0,open:false,staged:false,joinAt:0,cut:false,
    turns:0,spin:0,whip:false};
}
export const position=(i:number):Position=>({x:13+(i%4)*24,y:17+(Math.floor(i/4)%3)*32,angle:0});
export const parked=(s:State,id:string)=>Object.hasOwn(s.tray,id);
export const boltIn=(s:State,id:string)=>s.exchange[id]??id;
export const interchangeable=(a?:Joint,b?:Joint)=>!!a&&!!b&&a.hand===b.hand&&a.diameter===b.diameter&&a.pitch===b.pitch&&
  a.drive===b.drive&&["hex","star"].includes(a.drive)&&a.diameter<=6&&!/PadPin|Union/.test(a.id+b.id);
export function connection(w:World,s:State,id:string){
  const j=w.bolts.get(id)!,metal=w.bolts.get(boltIn(s,id))!;
  const delta=metal.length-j.length;
  return {j,metal,delta,short:delta<-.5*j.pitch*j.threads,bottom:Math.max(0,delta-2)};
}
export function thread(w:World,s:State,id:string){
  const {j,metal,delta,short,bottom}=connection(w,s,id);
  const now=jointState(j,s.threads[id]);
  const depth=Math.max(0,Math.min(1,now.engagement+Math.min(0,delta)/j.pitch/j.threads));
  const wear=s.life.bolts[metal.id],threadLoss=Math.max(wear?.thread??0,s.life.holes[id]??0);
  const retention=1-unit((threadLoss-.23)/.69);
  const load=bottom?0:now.load*depth*retention*(1+(wear?.lubed??0)*.22);
  const held=now.held&&!short&&!bottom&&retention>.32;
  return {...now,held,engagement:depth,load,clearance:now.clearance+bottom,threadLoss};
}
export const held=(w:World,s:State,id:string)=>!parked(s,id)&&thread(w,s,id).held;
export function preloadPosition(w:World,s:State,id:"preload"|"capBolt"){
  if(!held(w,s,id))return 0;
  const j=w.bolts.get(id)!;
  // Effective draw accounts for damaged or mismatched threads.
  return clamp(thread(w,s,id).load/(1000*j.target/(.2*j.diameter)),0,4);
}
export function capPosition(w:World,s:State){
  return parked(s,"cap")?0:preloadPosition(w,s,"capBolt");
}
export function headSupport(s:State){
  return preloaded(drawOf(s.head),gapOf(s.life.upperRace,s.life.lowerRace));
}
export function hostInTray(w:World,s:State,id:string){
  let part:Part|undefined=w.parts.get(id);
  while(part){
    if(parked(s,part.id))return part.id;
    part=part.host?w.parts.get(part.host):undefined;
  }
}
export function inPlace(w:World,s:State,id:string){return w.parts.has(id)&&!hostInTray(w,s,id)}
export function wheelShape(w:World,side:Side,c:Corner){
  return trueing(w.d,axleSpec(w.d,w.build.quick,side==="front"),c.spokes);
}
export const runsTrue=(w:World,side:Side,c:Corner)=>wheelShape(w,side,c).wobble;
// World Z increases toward the spokes for a left-hand brake. Positive
// offset closes the outboard gap. The fixed pad advances the other way.
export function padGaps(s:State,side:Side){
  const c=s[side],k=s.life[side];
  const gap=.34+(freshRotor-k.rotor-c.travel-k.takeup)*.5-Math.abs(c.tilt)*.23;
  return {out:gap+(freshBrake-k.outboard)-c.offset,inside:gap+(freshBrake-k.inboard)+c.offset-c.fixed};
}
export function gapAt(s:State,side:Side){
  const {out,inside}=padGaps(s,side);
  return Math.min(out,inside);
}
export function cableSpec(w:World,s:State,side:Side):CamInput{
  const id=side==="front"?"frontHose":"rearHose";
  return {...padGaps(s,side),friction:.48*dragAt(w,s,id),
    attached:held(w,s,side+"Union")&&inPlace(w,s,id)&&inPlace(w,s,side+"Lever")&&inPlace(w,s,side+"Caliper"),
    rotor:["Wheel","Rotor","Pads","Inboard","Outboard"].every(k=>inPlace(w,s,side+k))};
}
export function fluidSpec(w:World,s:State,side:Side):FluidInput{
  const c=s[side],slot=side==="front"?"frontHose":"rearHose";
  return {...padGaps(s,side),block:c.block,
    attached:held(w,s,side+"Union")&&inPlace(w,s,slot)&&s.lines[slot].fitted&&!c.funnel&&
      inPlace(w,s,side+"Lever")&&inPlace(w,s,side+"Caliper"),
    rotor:inPlace(w,s,side+"Wheel")&&inPlace(w,s,side+"Rotor"),
    outPad:inPlace(w,s,side+"Outboard"),inPad:inPlace(w,s,side+"Inboard")};
}
const fullGrip=camDrive(nominal,85).force,fullOil=oilDrive(sealedBrake,85,0).force;
export function lateral(w:World,s:State,gear=s.gear){
  return alignment(s,w.d.cogs.length-1,gear);
}
export function driverPlay(w:World,s:State){
  return (parked(s,"lockring")?8:thread(w,s,"lockring").clearance)+
    Math.max(0,Math.round((w.pack.total-s.stack.reduce((v,id)=>v+w.pack.span[id],0))*1000)/1000);
}
export const ringAt=(w:World,s:State)=>w.rings[0]+((w.rings[1]??w.rings[0])-w.rings[0])*s.inner;
export const uncoupled=(w:World,s:State)=>s.open||s.cut||s.unshipped||!s.stack.length||
  ["chain","quickLink","cassette","driver","derailleur","crank",s.inner>.5?"innerRing":"chainring","rearWheel","innerPlate","upperPulley","lowerPulley"].some(id=>!inPlace(w,s,id));
export function pedal(w:World,s:State,turns:number){
  s.turns+=turns;
  if(uncoupled(w,s))return;
  const {d}=w;
  const old=s.guide,oldRing=ringAt(w,s);
  if(w.rings.length>1&&turns>0){
    const working=held(w,s,"fdAnchor")&&inPlace(w,s,"fdCable")&&inPlace(w,s,"fd");
    const small=!working||s.small;
    const target=s.fdLow>2.1&&s.fdHigh>2.1?Number(s.inner>.5):small&&s.fdLow>2.1?0:!small&&s.fdHigh>2.1?1:+small;
    const speed=2.9*turns*(1-.76*dragAt(w,s,"fdCable"));
    s.inner+=clamp(target-s.inner,-speed,speed);
  }
  const ratio=(oldRing+ringAt(w,s))*.5;
  // The cable can be pulled at rest. Only forward chain travel moves
  // rollers across ramps. Reversing a request continues from that fraction.
  if(turns>0){
    const selected=d.cogs.length>1&&(!held(w,s,"clamp")||!inPlace(w,s,"shiftCable"))?0:s.aim;
    const distance=turns*ratio/(5.2+Math.abs(lateral(w,s))*2.74+Math.max(s.life.cable,dragAt(w,s,"shiftCable"))*5.6);
    const {min,max}=limits(s,d.cogs.length-1);
    const target=clamp(selected,min,max);
    s.guide+=clamp(target-old,-distance,distance);
    s.gear=Math.round(s.guide);
  }
  s.travel+=turns*ratio/d.ring;
  if(turns<=0)return;
  const mid=(old+s.guide)/2,part=mid%1;
  const teeth=(1-part)*d.cogs[Math.floor(mid)]+part*d.cogs[Math.ceil(mid)];
  s.rear.wheel+=turns*(2*Math.PI)*ratio/teeth;
}
export function effects(w:World,s:State){
  const {build,d}=w;
  const stop:string[]=[],notes:string[]=[];
  let rub=0,runout=0;
  const losses={front:0,rear:0},baseLoss={...losses},drag={...losses},life=s.life;
  const fixed=(id:string)=>inPlace(w,s,id)&&(!w.bolts.has(id)||held(w,s,id));
  const missing=(...ids:string[])=>ids.filter(id=>w.parts.has(id)&&!fixed(id));
  const unsafe=(msg:string,...ids:string[])=>{if(missing(...ids).length)stop.push(msg)};
  if(d.bars==="drop"){
    unsafe("把端未封闭或把堵松动","leftPlug","rightPlug","leftPlugBolt","rightPlugBolt");
    unsafe("手变夹环缺失","frontBand","rearBand");
    if(s.wrap.some(x=>x<1)||missing("leftGrip","rightGrip").length)notes.push("把带未收紧");
    if(s.hood.some(Boolean)||missing("frontHood","rearHood").length)notes.push("手变胶套未复位");
  }else if(missing("leftGripBolt","rightGripBolt").length)notes.push("把套夹持不足");
  unsafe("车把夹持不足","bar","face","stem","stemPinch0","stemPinch1","faceBolt0","faceBolt1","faceBolt2","faceBolt3");
  unsafe("转向支承不完整","fork","lowers","lowerRace","upperRace","splitRing","headset","spacers","leftFoot","rightFoot");
  unsafe("后悬架受力路径未闭合","swing","mainPivot","link","leftLink","leftSwingEye","leftRockerEye","rocker","rockerPivot","swingEye","rockerEye","shockEye","shockFoot","shock");
  for(const id of leads){
    if(!connected(w,s,id))continue;
    const c=s.lines[id],name=w.parts.get(id)!.name;
    if(!c.fitted)stop.push(name+"接头未成形");
    if(c.feed||c.cross!==neutral()[id].cross){
      if(budget(d,id,c).reserve<0)stop.push(name+"拉住转向");
      if(dragAt(w,s,id)>.25)notes.push(name+"弯折过急");
    }
  }
  for(const id of ["fitBottleCage","fitReserveCage"])if(w.parts.has(id)&&inPlace(w,s,id)){
    if(missing(id+"Bolt0",id+"Bolt1").length)stop.push(w.parts.get(id)!.name+"没有固定");
  }
  if(w.parts.has("postAdapter")&&inPlace(w,s,"postAdapter"))unsafe("后置转接架未夹紧","postAdapterBolt");
  const support=headSupport(s);
  if(support.play)notes.push("碗组轴向松旷");
  if(support.bind)notes.push("碗组转向发涩");
  if(!parked(s,"crank")){
    if(!parked(s,"leftArm")){
      if(s.bbDraw<.45)notes.push("中轴轴向松旷");
      if(s.bbDraw>1.55)notes.push("中轴预紧过大");
    }
    unsafe("曲柄轴缺少径向支撑","leftCup","rightCup");
    if(!parked(s,"leftArm")&&(!s.tab||missing("armPinch0","armPinch1").length))stop.push("左曲柄未锁紧");
  }
  if(!parked(s,"rack")&&missing("leftRackBolt","rightRackBolt").length)notes.push("后架晃动");
  for(const side of sides){
    const label=side==="front"?"前":"后",c=s[side];
    if(c.funnel)stop.push(label+"刹把排气口仍接着油杯");
    if(!inPlace(w,s,side+"Wheel"))stop.push(label+"轮离车，轮轴缺少支撑");
    else if(parked(s,side+"Axle")||(build.quick?!c.qr||c.nut>.28:!held(w,s,side+"Axle")))stop.push(label+"轮轴没有夹紧");
    else if(parked(s,side+"Tyre")||parked(s,side+"Tube")||c.seat<1||c.bar<.23)stop.push(label+"轮胎无法支承载荷");
    unsafe(label+"花鼓支承不完整",...["Hub","EndR","EndL","Spindle","BearingL","BearingR","Rim","Spokes"].map(k=>side+k));
    const shape=wheelShape(w,side,c);
    const broken=shape.tension.filter((v,i)=>v<1||parked(s,side+"Spoke"+i)||parked(s,side+"Nipple"+i)).length;
    if(broken>1)stop.push(label+"轮多根辐条失去张力");else if(broken)notes.push(label+"轮有松弛辐条");
    const brake=side+"Caliper",rotor=missing(...Array.from({length:6},(_,i)=>side+"DiscBolt"+i)).length;
    const bad=!inPlace(w,s,brake)||!inPlace(w,s,side+"Pads")||
      missing(...["Inboard","Outboard","Union","PadPin","Hose","LeverBolt"].map(k=>side+k)).length>0||rotor>=2||
      !s.lines[side==="front"?"frontHose":"rearHose"].fitted||!inPlace(w,s,side+"Rotor")||!inPlace(w,s,side+"Lever")||s[side].block;
    const free=Number(!held(w,s,brake+"0"))+Number(!held(w,s,brake+"1"));
    const squeeze=bad?0:clamp(-gapAt(s,side)*1.9+(parked(s,side+"PadSpring")?.47:0),0,1);
    rub+=squeeze;drag[side]=squeeze;
    baseLoss[side]=bad||free===2?1:clamp(.35*free+rotor*.27+Math.max(0,-c.fixed-.45)*.49,0,1);
    const used=life[side];
    if(build.mechanical&&!bad){
      const {force}=camDrive(cableSpec(w,s,side),85);
      baseLoss[side]=Math.max(baseLoss[side],unit(1-force/fullGrip));
    }else if(!bad){
      const {force}=oilDrive(fluidSpec(w,s,side),85,c.air*470);
      baseLoss[side]=Math.max(baseLoss[side],unit(1-force/fullOil));
    }
    losses[side]=1-(1-baseLoss[side])*(1-brakeFade(used,w.build.mechanical));
    if(thickness(used)<=minPad&&!bad)notes.push(label+"片摩擦层薄");
    if(used.rotor<=minRotor&&!bad)notes.push(label+"碟片减薄");
    if(used.seal>.61&&(side==="front"?d.suspension!=="rigid":d.suspension==="full"))notes.push(label+"悬架滑动发涩");
    if(playAt(used)>.61)notes.push(label+"花鼓轴承间隙增大");
    if(used.tread<.14||used.tear>.24)notes.push(label+"胎表面受损");
    if(c.leak>.001)notes.push(label+"胎慢漏气");
    if(squeeze>.02)notes.push(label+"碟蹭片");
    if(losses[side]>.14)notes.push(label+"制动衰减");
    const wobble=shape.wobble;
    if(!broken&&shape.tension.some((t,i)=>Math.abs(t/shape.reference[i%2]-1)>.22))notes.push(label+"轮张力偏离设定");
    if(shape.tension.some(t=>t>1600))stop.push(label+"轮辐条过紧");
    runout+=wobble;
    if(wobble>.29)notes.push(label+"轮偏摆 "+wobble.toFixed(1)+" mm");
    if(c.bar<tyrePressure(w.base,side==="rear")*.72)notes.push(label+"胎下沉");
  }
  if(parked(s,"post")||parked(s,"saddle")||parked(s,"seatClamp")||!held(w,s,"postBolt"))stop.push("座垫支撑未固定");
  const play=driverPlay(w,s),drive=d.cogs.length>1;
  const mismatch=w.outer.filter((v,i)=>s.stack[i]&&s.stack[i]!==v&&(!v.startsWith("spacer")||w.pack.span[v]!==w.pack.span[s.stack[i]])).length;
  const last=d.cogs.length-1;
  const selector:Selector={...limits(s,last),last,high:s.high,low:s.low,gap:s.gap,index:s.index,fdHigh:s.fdHigh,fdLow:s.fdLow,
    hanger:s.hanger,slack:play,misplaced:mismatch,double:w.rings.length===2,friction:Math.max(life.cable,dragAt(w,s,"shiftCable")),
    broken:missing("clamp","shiftCable","shifter","triggerBolt").length>0};
  const {scrape:frontDrift,index,slip}=signal(selector,s.gear,s.inner);
  const unbolted=missing("mountBolt","hangerBolt","lowerBolt","upperBolt","ringBolt0","ringBolt1","ringBolt2","ringBolt3",
    "leftArm","leftPedal","rightPedal");
  const lost=uncoupled(w,s)||unbolted.length>0;
  if(drive&&(selector.min||selector.max!==last))notes.push("后拨端点行程受限");
  if(frontDrift>1)notes.push("前拨导板擦链");
  if(lost)notes.push(s.staged?"快扣未锁止 · 仅滑行":"传动断开 · 仅滑行");
  else if(play||mismatch)notes.push(play?"飞轮轴向松旷":"齿片间距异常");
  if(index>.32&&!lost)notes.push("拨链偏移");
  if(!parked(s,"saddle")){
    unsafe("座弓松动","saddleBolt","saddleFrontBolt","upperCradle","lowerCradle","jawL","jawR");
    const post=seatSpec(d,build.dropper);
    if(s.post>post.limit)stop.push("座管低于最小插入量 "+post.min+" mm");
    if(s.post<post.minHeight)stop.push("座管与夹环或五通相碰");
    if(build.dropper){
      if(!fixed("dropWire")||!fixed("dropAnchor")||!fixed("dropRemote"))notes.push("升降线控失去张力");
      if(inPlace(w,s,"dropRemote")&&!held(w,s,"remoteBolt"))notes.push("升降线控夹环松动");
      const r=dropLimit(d,s,post.stroke,inPlace(w,s,"seatBag"),inPlace(w,s,"rack"));
      if(s.drop>r.mm)stop.push(r.cause+"的间隙不足");
    }
  }
  const skip=slipAt(life,s.gear,s.inner);
  if(skip>.12&&!lost)notes.push("负载下可能跳齿");
  if(life.film<.15&&!lost)notes.push("链条干涩");
  if(Math.max(life.leftCup,life.rightCup)>.61)notes.push("中轴转动发涩");
  if(Math.max(life.upperRace,life.lowerRace)>.61)notes.push("碗组转动有卡点");
  return {selector,notes,stop,losses,baseLoss,drag,rub,runout,slip,lost,index,play,skip};
}
export function ridingSetup(w:World,s:State){
  const q=effects(w,s),b=w.base;
  const setup:Setup={...b,selector:q.selector,ringSet:w.rings,frontIndex:s.inner,frontAim:+s.small,canShiftFront:w.rings.length>1&&
      inPlace(w,s,"fdCable")&&inPlace(w,s,"fd")&&held(w,s,"fdAnchor"),
    canShiftRear:inPlace(w,s,"shiftCable")&&held(w,s,"clamp")&&inPlace(w,s,"derailleur"),
    saddleSet:{post:s.post,pitch:s.pitch,slide:s.slide,drop:s.drop},dropper:w.build.dropper,
    payload:mounting(w.d,w.build.kit,id=>inPlace(w,s,id),s.post,s.pitch,s.slide,s.drop,w.build.dropper),pressure:Math.max(.1,s.rear.bar),frontPressure:Math.max(.1,s.front.bar),
    qrAxles:w.build.quick,coil:w.build.coil,coilPreload:s.front.preload,
    frontDamper:{...b.frontDamper,psi:s.front.gas,rebound:s.front.rebound,locked:s.front.locked},
    rearDamper:{...b.rearDamper,psi:s.rear.gas,rebound:s.rear.rebound,locked:s.rear.locked},
    wear:{front:q.baseLoss.front,rear:q.baseLoss.rear,rubF:q.drag.front,rubR:q.drag.rear,cable:w.build.mechanical,
      gripF:1,gripR:1,loss:0,skip:0,drag:0},
    frontLoss:q.losses.front,rearLoss:q.losses.rear,disconnected:q.lost,
    brakeLoss:0,rub:q.rub,index:q.index,slip:q.slip,runout:q.runout,
    head:clamp(Math.abs(s.head-1),0,1),loose:inPlace(w,s,"leftArm")?clamp(Math.abs(1-s.bbDraw),0,1):1};
  refreshWear(setup,s,s.gear,s.inner);
  return setup;
}

// Validate persisted or imported state against a freshly generated parts
// list. Never revive object prototypes, invisible parts or arbitrary keys.
export function checkedState(w:World,raw:unknown){
  if(!raw||typeof raw!=="object")return;
  const src=raw as State;
  const out=fresh(w);
  if(src.life!==undefined){
    const life=checkedLife(w,src.life);
    if(!life)return;
    out.life=life;
  }
  const number=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
  if(src.wrap!==undefined){
    if(!Array.isArray(src.wrap)||src.wrap.length!==2||!src.wrap.every(v=>number(v,0,1)))return;
    out.wrap=[src.wrap[0],src.wrap[1]];
  }
  if(src.hood!==undefined){
    if(!Array.isArray(src.hood)||src.hood.length!==2||!src.hood.every(v=>typeof v==="boolean"))return;
    out.hood=[src.hood[0],src.hood[1]];
  }
  if(src.steer!==undefined){
    if(!number(src.steer,-lock,lock))return;
    out.steer=src.steer;
  }
  if(src.lines!==undefined){
    for(const id of leads){
      const r=src.lines?.[id];
      if(!r||typeof r.cross!=="boolean"||id==="frontHose"&&r.cross||!number(r.feed,-maxFeed,maxFeed))return;
      if(!number(r.trim,0,maxFeed)||typeof r.fitted!=="boolean"||!r.fitted&&(w.build.mechanical||id.endsWith("Cable"))||
        (id==="frontHose"?r.feed!==-r.trim:r.feed>32-r.trim))return;
      out.lines[id]={feed:r.feed,cross:r.cross,trim:r.trim,fitted:r.fitted};
    }
  }
  const map=(o:unknown)=>!!o&&typeof o==="object"&&!Array.isArray(o);
  if(!map(src.tray)||!map(src.threads)||(src.exchange!==undefined&&!map(src.exchange))||!Array.isArray(src.stack)||src.stack.length>w.outer.length)return;
  for(const [id,p] of Object.entries(src.tray)){
    if(!w.parts.has(id)||!p||!number(p.x,0,100)||!number(p.y,0,100)||!number(p.angle,-360,360))return;
    out.tray[id]={x:p.x,y:p.y,angle:p.angle};
  }
  for(const [id,q] of Object.entries(src.threads)){
    const bolt=w.bolts.get(id);
    if(!bolt||!number(q,-bolt.threads,1))return;
    out.threads[id]=q;
  }
  if(src.exchange){
    const pairs=Object.entries(src.exchange);
    if(pairs.length>w.bolts.size)return;
    for(const [id,value] of pairs){
      if(typeof value!=="string"||!interchangeable(w.bolts.get(id),w.bolts.get(value))||!Object.hasOwn(src.exchange,value))return;
      out.exchange[id]=value;
    }
    if(new Set(Object.values(out.exchange)).size!==pairs.length)return;
  }
  for(const key of ["tab","unshipped","small"] as const)if(src[key]!==undefined){
    if(typeof src[key]!=="boolean")return;out[key]=src[key];
  }
  if(src.bbDraw!==undefined){
    if(!number(src.bbDraw,0,4))return;
    out.bbDraw=src.bbDraw;
  }else out.bbDraw=preloadPosition(w,out,"preload");
  for(const key of ["inner","head","fdLow","fdHigh"] as const)if(src[key]!==undefined){
    if(!number(src[key],key==="inner"||key==="head"?0:-6,key==="inner"?1:key==="head"?4:6))return;out[key]=src[key];
  }
  if(w.rings.length<2&&(out.small||out.inner))return;
  if(w.outer.some(id=>src.stack.filter(i=>i===id).length!==Number(!parked(out,id))))return;
  if(src.stack.some(i=>!w.outer.includes(i)))return;
  out.stack=src.stack.slice();
  for(const side of sides){
    const c=src[side],v=out[side];
    if(!c||!Array.isArray(c.spokes)||c.spokes.length!==w.d.spokes||!c.spokes.every(x=>number(x,-engagedTurns,5)))return;
    v.spokes=c.spokes.slice();
    if(c.locked!==undefined&&typeof c.locked!=="boolean"||!number(c.rebound??v.rebound,0,100)||!number(c.preload??v.preload,0,10))return;
    v.rebound=c.rebound??v.rebound;v.locked=c.locked??v.locked;v.preload=c.preload??v.preload;
    if(!number(c.fixed??0,-2,2))return;v.fixed=c.fixed??0;
    for(const key of ["qr","block"] as const){if(typeof c[key]!=="boolean")return;v[key]=c[key]}
    if(c.funnel!==undefined&&(typeof c.funnel!=="boolean"||c.funnel&&w.build.mechanical))return;
    v.funnel=c.funnel??false;
    if(!number(c.nut??0,0,7))return;v.nut=c.nut??0;
    for(const key of ["travel","offset","tilt","air","seat","gas","bar","wheel","leak"] as const){
      if(!number(c[key],-1e9,1e9))return;
      v[key]=c[key];
    }
    if(!number(v.travel,0,4)||!number(v.bar,0,15)||!number(v.gas,0,380)||!number(v.seat,0,1)||
      !number(v.air,0,1)||!number(v.tilt,-2,2)||!number(v.offset,-3,3)||!number(v.leak,0,1))return;
  }
  for(const k of ["open","cut","whip"] as const){if(typeof src[k]!=="boolean")return;out[k]=src[k]}
  if(src.staged!==undefined&&typeof src.staged!=="boolean")return;
  out.slide=src.slide??0;out.drop=src.drop??0;
  if(!number(out.slide,-19,19)||!number(out.drop,0,seatSpec(w.d,w.build.dropper).stroke))return;
  out.staged=src.staged??false;
  if(out.staged&&(!out.open||out.cut||parked(out,"chain")||parked(out,"quickLink")))return;
  out.joinAt=src.joinAt??0;
  if(!number(out.joinAt,-1e8,1e8))return;
  for(const k of ["post","pitch","index","high","low","gap","hanger","gear","turns","spin"] as const){
    if(!number(src[k],-1e8,1e8))return;
    out[k]=src[k];
  }
  out.aim=src.aim??out.gear;out.guide=src.guide??out.gear;out.travel=src.travel??out.turns;
  if(!number(out.aim,0,w.d.cogs.length-1)||!Number.isInteger(out.aim)||!number(out.guide,0,w.d.cogs.length-1)||!number(out.travel,-1e8,1e8))return;
  if(!number(out.post,-180,180)||!number(out.pitch,-25,25)||!Number.isInteger(out.gear)||!number(out.gear,0,w.d.cogs.length-1)||
    [out.index,out.low,out.high,out.gap,out.hanger].some(x=>Math.abs(x)>12))return;
  return out;
}
