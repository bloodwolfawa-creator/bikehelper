// SI units internally. Distance follows the road, positive grade climbs.
// Two sprung loads share longitudinal load transfer. Each has its own
// nonlinear spring and damper. Fixed timesteps also drive the A/B tests.
export const routes = {plain:"平直公路",hill:"连续爬坡",gravel:"山地碎石",bumps:"连续减速带",stop:"制动试验场",down:"下坡滑行"};
export type Route=keyof typeof routes;
export const step=1/240, g=9.81;
export const clamp=(x:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,x));
export const dampers={psi:76,negative:94,low:36,high:43,rebound:44,locked:false};
export type Damper=typeof dampers;
export const defaults={
  route:"bumps" as Route, grade:7,wind:0,sideWind:0,wet:false,power:190,start:18,
  front:0,rear:0,bump:55,pressure:1.9,frontPressure:0,road:false,soft:true,rigid:false,coil:false,
  rim:30,width:58,mass:14.2,tyreRadius:.366,body:70,comX:.47,comY:.92,area:.45,
  bikeX:.5,bikeY:.43,bikeZ:0,bagDrag:0,bagSide:0,gravelTyre:false,
  bar:740,ring:32,cog:24,frontDamper:{...dampers},rearDamper:{...dampers,psi:172},
  rub:0,slip:0,index:0,loose:0,runout:0,head:0,brakeLoss:0,shift:0,
};
// A custom drawing supplies its axle spacing in metres. Profiles and
// recordings made on the original chassis retain its original datum.
export type Payload={mass:number;mx:number;my:number;mz:number;wind:number;side:number};
export type WearForces={
  front:number;rear:number;rubF:number;rubR:number;cable:boolean;
  gripF:number;gripR:number;loss:number;skip:number;drag:number;sealF?:number;sealR?:number;
};
export type Setup=typeof defaults & {selector?:import("./design/selector").Selector;wear?:WearForces;ringSet?:number[];frontIndex?:number;frontAim?:number;canShiftFront?:boolean;canShiftRear?:boolean;saddleSet?:import("./design/seat").SeatSet;dropper?:boolean;payload?:Payload;wheelbase?:number; qrAxles?:boolean;forkSweep?:number;forkMM?:number;coilPreload?:number; frontLoss?:number; rearLoss?:number; disconnected?:boolean};
// A zero override keeps earlier one-pressure saves and synchronized controls.
// The rear always reads pressure. Only an independent front wheel overrides it.
export const tyrePressure=(s:Setup,rear=false)=>rear||!(s.frontPressure>0)?s.pressure:s.frontPressure;
export type Link=(mm:number)=>{leverage:number,antiSquat:number,kickbackDeg:number,compression?:number};
export const gradeOf=(s:Setup)=>s.route==="hill"?s.grade:s.route==="down"?-s.grade:0;
export const slope=(s:Setup)=>Math.atan(gradeOf(s)*.01);
export const span=1.095;
export function surface(s:Setup,x:number){
  if(s.route==="bumps"){
    const a=x-4.8;
    if(a<0)return 0;
    const t=(a%3.6)/.72;
    return t<1 ? .0005*s.bump*(1-Math.cos(2*Math.PI*t)):0;
  }
  if(s.route==="gravel")return (.009*Math.sin(x*8)+.005*Math.sin(19*x)+.0035*Math.sin(x*36)+.0018*Math.cos(x*68))*s.bump/55;
  return 0;
}
// A tyre bridges short depressions. Support its circular section on
// the highest terrain sample within the potential contact patch.
export function support(s:Setup,x:number){
  let v=surface(s,x);
  if(s.route==="gravel"||s.route==="bumps"){
    for(let i=1;i<=10;i++){
      const z=i*.024;
      // Small custom wheels can be narrower than the default sampling
      // window. Outside the tyre's projected disc there is no support.
      if(z>=s.tyreRadius)break;
      const d=s.tyreRadius-Math.sqrt(s.tyreRadius**2-z*z);
      v=Math.max(v,surface(s,x-z)-d,surface(s,x+z)-d);
    }
  }
  return v;
}
export function initial(s:Setup){
  const v=s.start/3.6;
  return {t:0,x:0,v,a:0,front:0,rear:0,frontLoad:0,rearLoad:0,frontY:0,rearY:0,
    u:0,w:0,frontBase:0,rearBase:0,frontAngle:0,rearAngle:0,turns:0,rpm:0,
    frontBrake:0,rearBrake:0,lockF:false,lockR:false,tension:0,drag:0,roll:0,push:0,brake:0,side:0,energy:0,heat:0,kinetic:0,stopping:-1,
    stopAt:-1,stoppedFor:0,skid:false,slipping:false,impact:0,peakFront:0,peakRear:0,frontPull:0,rearPull:0,
    cog:s.cog,ring:s.ring,kick:0,shiftShock:0,loss:0,climb:0,frontFlat:0,rearFlat:0};
}
export type Frame=ReturnType<typeof initial>;
// A sealed dual-air fork. Positive volume decreases along the stanchion,
// negative volume increases. The effective negative piston area is
// smaller due to the shaft. A completely vented unit has no spring force.
export function forkGas(q:number,d:Damper,stroke:number){
  const z=clamp(q*1000/Math.max(1,stroke),0,1),atm=.101325;
  if(!d.psi)return {positive:0,negative:0,force:0};
  const p=d.psi*.00689476+atm,n=clamp(d.negative*.01,0,1.25);
  const positive=p*Math.pow(1-.77*z,-1.28)-atm;
  const negative=p*Math.pow(1+4*z,-1.28)-atm;
  return {positive,negative,force:Math.max(0,Math.PI*13.4**2*(positive-n*negative))};
}
export function spring(q:number,d:Damper,rear:boolean,coil:boolean,forkMM=64,preload=0){
  // Equalised positive and negative chambers, approximate polytropic law.
  const z=clamp(q/(rear?.12:.001*Math.max(1,forkMM)),0,1);
  const p=d.psi/(rear?172:76);
  // Retain the response of recorded 60 mm legacy test rigs.
  const force=coil?(z+preload/Math.max(1,forkMM))*1250:
    !rear&&forkMM!==64?forkGas(q,d,forkMM).force:
    p*(rear?740:530)*(Math.pow(1-.72*z,-1.28)-d.negative*.01*Math.pow(1+2.4*z,-1.28));
  return Math.max(0,force)+(d.locked?320000*q:0);
}
export function damperLoss(d:Damper,rate:number,seal=0){
  const damping=rate<0?220+34*d.rebound:280+22*d.low;
  // Smooth dry friction, opposing both directions. The extra term is an
  // estimate for dirty wipers, independent of the oil-valve adjusters.
  const oil=rate<=.23?rate*damping:.23*damping+(rate-.23)*(110+11*d.high);
  return oil+(seal>0?36*seal*seal*Math.tanh(rate/.017):0);
}
// Inline rear shock. x is the actual reduction in eye-to-eye length (m).
// Areas in mm², pressures in MPa. Effective chamber lengths include the
// extra volume around the sleeve. Account for the rod and sliding body
// separately. The chosen top-out balance includes the negative spring.
export const airCan={inner:19.4,body:12.4,rod:4.7,bore:10.6,positive:82,negative:42};
export function shockGas(x:number,d:Damper){
  const c=airCan,atm=.101325,mm=clamp(x*1000,0,72);
  const a=Math.PI*(c.inner**2-c.rod**2),b=Math.PI*(c.inner**2-c.body**2);
  const start=d.psi*.00689476,ratio=clamp(d.negative*.01,0,1.25);
  const pressure=start?(atm+start)*(1-mm/c.positive)**-1.28-atm:0;
  const negative=start?(atm+start*ratio*a/b)*(1+mm/c.negative)**-1.28-atm:0;
  const load=Math.max(0,pressure*a-negative*b)+(d.locked?320000*x:0);
  // Rod intrusion displaces oil towards the gas-backed floating piston.
  return {pressure,negative,load,floating:mm*(c.rod/c.bore)**2};
}
export function shockDrag(d:Damper,speed:number,seal=0){
  // The valve coefficients were specified at the wheel for a 2.1:1
  // fixture. Transform back to the shock, preserving dissipated power.
  return 2.1*damperLoss(d,speed*2.1,seal);
}
export function staticFork(force:number,damper:Damper,rear=false){
  let lo=0,hi=rear?.12:.06;
  for(let i=0;i<18;i++){
    const mid=(lo+hi)/2;
    if(force>spring(mid,damper,rear,false))lo=mid;else hi=mid;
  }
  return 500*(lo+hi);
}
function wheel(f:Frame,s:Setup,rear:boolean,load:number,road:number,link:Link,height:number,h:number){
  const d=rear?s.rearDamper:s.frontDamper;
  const fixed=rear?!s.soft:s.rigid;
  const flat=clamp(load/(1650*tyrePressure(s,rear)*Math.sqrt(s.width/30))*s.width*.0015,0,.021);
  const base=road-flat;
  const oldBase=rear?f.rearBase:f.frontBase;
  let q=(rear?f.rear:f.front)*.001;
  let v=rear?f.w:f.u;
  const max=rear?.120:(s.forkMM??60)*.001;
  // Project the vertical reaction and longitudinal brake force onto
  // the fork axis. In vertical coordinates ds/dy = 1/sin(head).
  const fore=rear?0:clamp((s.forkSweep??0)*1000,-.8,.8);
  const vertical=Math.sqrt(1-fore*fore);
  const inline=rear&&s.forkMM!==undefined;
  function suspension(x:number){
    // Rear load already includes the drive-induced weight transfer.
    // The chain counteracts part of that transfer through the linkage.
    // It does not contribute a second time to tyre compression.
    const p=rear?link(x*1000):null;
    const factor=p?(inline?1/p.leverage:clamp(2.1/p.leverage,.55,1.7)):1;
    const bob=p?f.push*(.31*Math.sin(4*Math.PI*f.turns)-height/(s.wheelbase??span)*p.antiSquat*.01):0;
    // Stroke is the integral of the changing motion ratio, not the final
    // slope multiplied by travel. Legacy links only supply a local ratio.
    const stroke=p?.compression===undefined?x*factor:inline?p.compression*.001:clamp(p.compression*.0021,.55*x,1.7*x);
    const support=inline?shockGas(stroke,d).load:spring(stroke,d,rear,s.coil&&!rear,s.forkMM,s.coilPreload);
    const ratio=factor/vertical;
    const net=Math.max(0,load+bob+fore*f.frontBrake/vertical)-support*ratio;
    return {net,factor:ratio};
  }
  if(fixed){q=0;v=0}
  else if(!h){
    let a=0,b=max;
    for(let i=0;i<18;i++){
      const mid=(a+b)*.5;
      // The motion ratio and anti-squat depend on the trial travel.
      if(suspension(mid).net>0)a=mid;else b=mid;
    }
    q=(a+b)*.5;
    v=0;
  }else{
    const {net,factor}=suspension(q);
    const speed=(base-oldBase)/h;
    // v is the downward sprung-mass speed in the road reference frame.
    const rate=v+speed;
    const loss=(inline?shockDrag:damperLoss)(d,rate*factor,rear?s.wear?.sealR:s.wear?.sealF);
    const m=(s.body+s.mass)*(rear?.53:.47);
    v+=h*(net-loss*factor)/m;
    q+=h*(v+speed)/vertical;
    if(q>=max){q=max;v=Math.min(-speed,v,0);f.impact=Math.max(f.impact,.18)}
    if(q<=0){q=0;v=Math.max(0,v)}
    v=clamp(v,-3,3);
  }
  if(rear){
    f.rearFlat=flat;f.rearBase=base;f.rearY=base;f.w=v;f.rear=q*1000;f.peakRear=Math.max(f.peakRear,f.rear);
  }else{
    f.frontFlat=flat;f.frontBase=base;f.frontY=base;f.u=v;f.front=q*1000;f.peakFront=Math.max(f.peakFront,f.front);
  }
}
export function combinedCentre(s:Setup){
  const kg=s.body+s.mass;
  return {x:(s.body*s.comX+s.mass*s.bikeX)/kg,y:(s.body*s.comY+s.mass*s.bikeY)/kg,z:s.mass*s.bikeZ/kg};
}
export function advance(f:Frame,s:Setup,link:Link,h=step){
  const mass=s.body+s.mass, theta=slope(s), grade=mass*g*Math.sin(theta);
  const n=mass*g*Math.cos(theta), r=s.tyreRadius, ratio=s.ring/s.cog;
  const base=s.wheelbase??span;
  const cg=combinedCentre(s),com=clamp(cg.x,.2,base-.2),height=cg.y;
  const headwind=s.wind/3.6, lateral=s.sideWind/3.6;
  const area=s.area+s.bagDrag+(s.bar-(s.road?400:740))*.0001-(s.rim-30)*.00027+(s.width-30)*.00036;
  const dragAt=(air:number)=>.6125*area*air*Math.hypot(air,lateral);
  f.drag=dragAt(f.v+headwind);
  f.side=.6125*(.45+.0025*s.rim+s.bagSide)*lateral*Math.abs(lateral);
  const ideal=(s.road?4.8:1.9)*Math.sqrt(mass/82)*(s.road?30:58)/s.width;
  const rough=s.route==="gravel";
  const pressure=s.pressure/ideal,frontRatio=tyrePressure(s)/ideal;
  const crr=(p:number)=>(rough?s.gravelTyre?.022:.026:s.gravelTyre?.0068:s.road?.0045:.009)*(.87+.13/p**2+(rough?.34:.08)*p**2);
  const crrR=crr(pressure),crrF=frontRatio===pressure?crrR:crr(frontRatio);
  const common=n*crrR+s.rub*23+s.runout*3+(s.wear?.drag??0);
  const rpm=60*f.v/(2*Math.PI*r*ratio);
  const watts=s.route==="stop"?0:s.power;
  const torque=s.disconnected?0:Math.min(78,watts/Math.max(2.8,rpm*Math.PI/30))*clamp((170-rpm)/40,0,1);
  const load=clamp(torque/42,0,1);
  const wearSkip=s.wear?.skip??0;
  f.slipping=torque>0&&((wearSkip>.12&&load>.16&&((f.turns*2.6)%1)<(.04+.33*load)*wearSkip)||
    (s.slip>.18&&(f.turns*3)%1<.32*s.slip)||
    (s.index>.55&&((f.turns*2)%1)<(.06+.18*load)*s.index));
  f.shiftShock=Math.max(s.shift*load,f.shiftShock-h*3);
  const efficiency=.968*(1-(s.wear?.loss??0))*(1-.16*s.loose)*(1-.44*f.shiftShock)*(f.slipping?.12:1);
  f.tension=torque/(.0127*s.ring/(2*Math.PI));
  const grip=(p:number)=>(s.wet?.43:rough?s.gravelTyre?.62:.55:.91)*clamp(1-.13*Math.abs(p-1),.6,1);
  const mu=grip(pressure)*(s.wear?.gripR??1),muF=grip(frontRatio)*(s.wear?.gripF??1);
  const auto=s.route==="stop"&&f.t>=.7;
  f.frontPull=auto?Math.max(.73,s.front):s.front;
  f.rearPull=auto?Math.max(.4,s.rear):s.rear;
  const wantF=f.frontPull*n*.98*(1-s.brakeLoss)*(1-(s.frontLoss??0));
  const wantR=f.rearPull*n*.68*(1-s.brakeLoss)*(1-(s.rearLoss??0));
  if((wantF+wantR)>0&&f.stopAt<0)f.stopAt=f.x;
  if(wantF+wantR===0){f.stopAt=-1;f.stopping=-1}
  let front=n*com/base,brake=0,roll=0,fCap=0,rCap=0;
  // Quasi-static load transfer with friction limits at each axle.
  for(let i=0;i<7;i++){
    const resistance=common+front*(crrF-crrR);
    fCap=Math.min(wantF,muF*front);rCap=Math.min(wantR,mu*(n-front));
    const capacity=fCap+rCap;
    f.push=Math.min(torque*efficiency/(r*ratio),mu*(n-front));
    // At rest pressure limits the available holding force. Flat ground
    // with no external drive needs zero force, even with both levers held.
    const demand=f.push-f.drag-grade;
    brake=f.v>0?capacity:clamp(demand,-capacity,capacity);
    roll=f.v>0?resistance:clamp(demand-brake,-resistance,resistance);
    const transferred=clamp((n*com+height*(brake+roll-f.push))/base,0,n);
    front=(front+transferred)*.5;
  }
  f.frontLoad=front;f.rearLoad=n-front;
  f.brake=Math.abs(brake);f.roll=Math.abs(roll);
  f.frontBrake=fCap+rCap>0?f.brake*(fCap/(fCap+rCap)):0;
  f.rearBrake=f.brake-f.frontBrake;
  const inertia=2*(.68+s.rim*.005+s.width*.008);
  f.a=clamp((f.push-f.drag-roll-brake-grade)/(mass+inertia),-g,g);
  const old=f.v;
  f.v=Math.max(0,f.v+h*f.a);
  if(!f.v&&f.a<0)f.a=0;
  f.stoppedFor=f.v===0&&old===0?f.stoppedFor+h:0;
  const dx=(old+f.v)*h*.5;
  f.x+=dx;f.t+=h;
  if(f.stopAt>=0)f.stopping=f.x-f.stopAt;
  f.energy+=torque*(2*Math.PI*rpm/60)*h;
  f.heat+=f.brake*dx;
  f.loss+=(f.roll+f.drag)*dx;
  // Integrate with the force at the start of the step, report the drag
  // at the resulting speed. Pausing and reselecting a grip must agree.
  if(old!==f.v)f.drag=dragAt(f.v+headwind);
  f.climb+=grade*dx;
  f.kinetic=.5*(mass+inertia)*f.v*f.v;
  f.cog=s.cog;f.ring=s.ring;
  // Above the cadence ceiling, pedal through a requested shift against
  // the freehub without forcing the crank up to the wheel's speed.
  f.rpm=s.disconnected&&watts>0?Math.min(103,watts*.57):torque>0?rpm+(f.slipping?24:0):s.shift&&watts>0&&f.v>0?120:0;
  f.turns+=f.rpm*h/60;
  const lockF=f.lockF=wantF>muF*front+1,lockR=f.lockR=wantR>mu*(n-front)+1;
  f.frontAngle-=lockF?0:dx/r;f.rearAngle-=lockR?0:dx/r;
  f.skid=f.v>.05&&(lockF||lockR);
  f.impact=Math.max(0,f.impact-h);
  wheel(f,s,true,f.rearLoad,support(s,f.x),link,height,h);
  wheel(f,s,false,front,support(s,f.x+base-(s.forkSweep??.00035)*f.front),link,height,h);
  f.kick=s.soft?link(f.rear).kickbackDeg:0;
  return f;
}
export function simulate(s:Setup,link:Link,seconds=20){
  const f=advance(initial(s),s,link,0);
  const trace=[{...f}];
  let to20=-1;
  for(let i=1;i<=seconds/step;i++){
    advance(f,s,link);
    if(to20<0&&f.v>=20/3.6)to20=f.t;
    if(i%12===0)trace.push({...f});
  }
  return {trace,end:f,to20};
}
