import {seatPose,seatSpec} from "./seat";
import {frontTarget,rearTarget,signal} from "./selector";
import type {RoadWear} from "../sandbox/age";
import {advance,clamp,initial,step,support,type Frame,type Link,type Setup} from "../physics";
import {laceTable} from "./spokes";
import {axleSpec} from "./standards";
import {downClearance} from "./members";
import {forkLength,forkStroke,along,cogZ,datums,gearR,length,linkage,matched,pitch,rad,tensioner,type Design,type XY,type Zone} from "./geometry";

export type Issue={zone:Zone;message:string;stop:boolean;point:XY};
function distance(p:XY,a:XY,b:XY){
  const t=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/Math.max(.001,length(a,b)**2);
  return length(p,along(a,b,clamp(t,0,1)));
}
export function review(d:Design,coil=false,quick=d.rim===584,dropper=false,rings?:number[],range?:ReturnType<typeof matched>){
  const g=datums(d),k=linkage(d,g);
  const issues:Issue[]=[];
  function flag(zone:Zone,message:string,point:XY,stop=false){issues.push({zone,message,point,stop})}
  const {front,rear,tube,crown,bb,trail,r,deck}=g;
  const limit=forkStroke(d,coil);
  const full=d.suspension==="full",frontEnd:XY=d.suspension==="rigid"?front:
    [front[0]-limit*Math.cos(g.head),front[1]+limit*Math.sin(g.head)];
  const travel=full?Array.from({length:25},(_,i)=>k.sample(i*5)):[k.sample(0)];
  const clearance=Math.min(...travel.map(p=>distance(p.x,bb,tube)))-r-19;
  const {hand}=forkLength(d,g);
  const forkGap=length(hand,frontEnd)-r-(limit?22:19);
  const sweep=Array.from({length:limit?9:1},(_,j)=>downClearance(d,g,along(front,frontEnd,j/8)));
  const tight=sweep.reduce((a,b)=>a.gap<b.gap?a:b),lower=tight.gap;
  const gap=d.bb-d.crank-11;
  if(bb[0]<=0||g.top[0]>=d.wheelbase)flag("frame","车轴落在车架两支点之间，前后中心无法闭合",bb,true);
  if(d.wheelbase<=2*r)flag("frame","前后轮胎重叠",along(rear,front,.5),true);
  if(clearance<0)flag("frame","后胎与座管干涉 "+Math.ceil(-clearance)+" mm"+(full?"（含压缩行程）":""),along(bb,tube,.28),true);
  if(forkGap<0)flag("link","叉肩侵入胎面 "+Math.ceil(-forkGap)+" mm",crown,true);
  if(lower<0)flag("frame","前胎与下管干涉 "+Math.ceil(-lower)+" mm",tight.point,true);
  const bladeClear=axleSpec(d,quick,true).shoulder-(limit?21:12)-d.width*.5;
  if(bladeClear<0)flag("link","两侧叉腿之间容不下这条外胎",along(hand,front,.48),true);
  if(gap<=0)flag("drive","脚踏最低点到达地面",[bb[0],gap],true);
  else if(gap<(full?119:64))flag("drive","静态脚踏间隙仅 "+gap+" mm",[bb[0],gap]);
  const seatTube=seatSpec(d,dropper);
  if(seatTube.minHeight>0)flag("frame",dropper?"升降座管叠高或插入深度超限":"座管与夹环或五通重叠",tube,true);
  if(seatTube.limit<0)flag("frame","最低插入线高出车架 "+Math.ceil(-seatTube.limit)+" mm",tube,true);
  const headEnd=along(g.top,crown,-61/length(g.top,crown));
  if(distance(g.bar,headEnd,crown)<30.2)
    flag("cockpit","车把中心管与舵管相碰",g.bar,true);
  if(trail<10||trail>150)flag("cockpit","拖曳距 "+Math.round(trail)+" mm，转向几何超出常规范围",front);
  const lacing=720*d.cross/d.spokes;
  if(lacing>90)flag("wheel","编法使辐条从花鼓内侧穿过",front,true);
  const gear=range??matched(d,quick,rings);
  if(gear.min>gear.max)flag("drive","当前飞轮跨度超出导轮架收链范围",rear);
  if(d.links<gear.min)flag("drive","大齿片链长不足 "+(gear.min-d.links)+" 节",rear);
  if(d.links>gear.max)flag("drive","小齿片余链 "+(d.links-gear.max)+" 节",rear);
  if(full){
    if(travel.some(p=>!p.closed))flag("link","行程中连杆无法闭合",g.axis,true);
    else if(travel.some(p=>p.ratio<=0||p.shock<60))flag("link","后胆支点出现反向行程或触底",g.foot,true);
    if(travel.some(p=>[g.pivot,g.axis,g.foot,p.eye].some(q=>length(p.x,q)<g.r+14)))
      flag("link","贯通转轴进入后轮扫掠范围",g.axis,true);
    if(travel.some(p=>distance(g.foot,g.bb,g.down)<(d.bars==="drop"?38:42)||
        distance(p.eye,g.bb,g.tube)<35||distance(along(p.eye,g.foot,.45),g.bb,g.tube)<42||
        distance(g.foot,g.bb,g.tube)<35))
      flag("link","后胆安装空间与车架管壁重叠",g.foot,true);
    if(k.sample(120).compression>67)flag("link","全压缩时后胆行程超过 67 mm",g.foot);
  }
  if(d.rack!=="none"){
    const min=d.rackY-(full&&d.rack==="post"?120:0)-7;
    if(min<=0)flag("rack","货架侵入后轮行程 "+Math.ceil(-min)+" mm",deck,true);
    if(d.rackX+d.rackLength/2>g.saddle[0]&&deck[1]>=g.saddle[1]-55)flag("rack","平台与鞍座有重叠",deck);
    if(d.load*(100-d.frontLoad)>(d.rack==="post"?500:2000))flag("rack","后载超出本模型的货架载荷范围",deck);
  }
  const wheels=[true,false].map(front=>laceTable(d,axleSpec(d,quick,front)));
  return {issues,gear,clearance,lower,forkGap,gap,wheels,closed:!issues.some(i=>i.stop)};
}

export function loads(d:Design){
  const back=d.rack==="none"?0:d.load*(1-d.frontLoad/100);
  const front=d.load*d.frontLoad/100;
  const right=back*d.balance/100;
  return {front,back,left:back-right,right};
}
// Coefficients are for comparing drawings, not for predicting hardware
// capacity. Geometry, pitch lines and wheel reactions use actual units.
export function settings(d:Design,base:Setup,cog:number){
  const g=datums(d),{front,back,right,left}=loads(d);
  const rack=d.rack==="none"?0:(d.rack==="post"?.47:.79)*d.rackLength/342;
  const road=d.bars==="drop";
  const bare=(road?7.6:10.5)+(d.suspension==="full"?3.25:d.suspension==="front"?1.6:0)+
    (d.wheelbase-1000)*.002+(d.rim-584)*.002+(d.width-28)*.023+(d.depth-30)*.009+
    (d.spokes-24)*.012+d.cogs.length*.023+(d.links-108)*.002;
  const load=base.payload??{mass:rack+back+front,mx:((back+rack)*d.rackX+front*g.bar[0])/1000,
    my:((back+rack)*g.deck[1]+front*(g.bar[1]-96))/1000,mz:(right-left)*.175,
    wind:(front?.032:0)+(right?.021:0)+(left?.021:0),side:(front?.027:0)+(back?.052:0)};
  const mass=bare+load.mass+(base.dropper?.18:0),fulcrum=d.wheelbase/1000;
  const bikeX=(bare*fulcrum*.46+load.mx+(base.dropper?.18*g.tube[0]/1000:0))/mass;
  const bikeY=(bare*(d.bb+120)/1000+load.my+(base.dropper?.18*g.tube[1]/1000:0))/mass;
  const bikeZ=load.mz/mass;
  const perch=base.saddleSet?seatPose(g,base.saddleSet).top:g.saddle;
  const comX=(.53*perch[0]+.28*g.bar[0]+.19*g.bb[0])/1000;
  const comY=(.61*perch[1]+.24*g.bar[1]+.15*g.bb[1]+90)/1000;
  const rings=base.ringSet,ring=rings?.[1]?rings[0]+(rings[1]-rings[0])*(base.frontIndex??0):d.ring;
  const s:Setup={...base,road,wheelbase:fulcrum,tyreRadius:g.r/1000,width:d.width,rim:d.depth,
    bar:d.bar,mass,comX,comY,bikeX,bikeY,bikeZ,front:0,rear:0,shift:0,
    soft:d.suspension==="full",rigid:d.suspension==="rigid",coil:base.coil&&d.suspension!=="rigid",forkMM:forkStroke(d,base.coil),
    wear:base.wear&&{...base.wear},frontDamper:{...base.frontDamper},rearDamper:{...base.rearDamper},
    gravelTyre:road&&d.width>=37,ring,cog,bagDrag:load.wind,bagSide:load.side,forkSweep:Math.cos(g.head)/1000,
    area:clamp(base.area+(d.stack-605)*.00025-(d.reach+d.stem-520)*.00023,.2,.74)};
  return s;
}
export type Spring=ReturnType<typeof linkage>;
export function motionRatio(k:Spring,s:Setup,d:Design):Link{
  // Cache the axle curve, independent of the selected gear. Sampling the
  // curve at 240 Hz must not rebuild the drawing or allocate an IK solver.
  const samples=Array.from({length:121},(_,i)=>k.sample(i));
  return (mm:number)=>{
    const q=clamp(mm,0,120),a=samples[Math.floor(q)],b=samples[Math.ceil(q)],t=q%1;
    const stay=a.stay+(b.stay-a.stay)*t;
    return {leverage:clamp(a.leverage+(b.leverage-a.leverage)*t,.85,8),compression:a.compression+(b.compression-a.compression)*t,
      antiSquat:clamp(100*(d.pivotY+gearR(s.cog)-gearR(s.ring))/Math.max(55,k.home.stay*.17),0,200),
      kickbackDeg:(stay-k.home.stay)*360/(s.ring*pitch)};
  };
}
export function roadPose(d:Design,f:Frame,s:Setup,k:Spring){
  const rear=s.soft?k.pose(f.rear).x:k.home.x;
  const front:XY=[d.wheelbase-Math.cos(d.head*rad)*f.front,s.tyreRadius*1000+Math.sin(d.head*rad)*f.front];
  const span=length(front,rear)/1000;
  let base=span;
  for(let i=0;i<4;i++){
    f.frontY=support(s,f.x+base)-f.frontFlat;
    base=Math.sqrt(Math.max(.001,span**2-(f.frontY-f.rearY)**2));
  }
  const pitch=Math.atan2(f.frontY-f.rearY,base)-Math.atan2(front[1]-rear[1],front[0]-rear[0]);
  return {base,rear,front,pitch};
}
export function nearest(d:Design,cog:number){
  return d.cogs.reduce((i,t,j)=>Math.abs(t-cog)<Math.abs(d.cogs[i]-cog)?j:i,0);
}
export class Trial{
  s:Setup;
  f:Frame;
  k:Spring;
  link:Link;
  gear:number;
  request:number;
  shift=0;
  travel=0;
  inner=0;
  innerTarget=0;
  rolling=false;
  residual=0;
  axes=false;
  private g;
  private slip:number;
  constructor(public drawing:Design,base:Setup,public upkeep?:RoadWear){
    this.g=datums(drawing);
    this.gear=this.request=nearest(drawing,base.cog);
    this.s=settings(drawing,base,drawing.cogs[this.gear]);
    this.slip=base.slip;
    this.inner=base.frontIndex??0;this.innerTarget=frontTarget(this.s,base.frontAim??this.inner,this.inner);
    this.k=linkage(drawing,this.g);this.link=motionRatio(this.k,this.s,drawing);
    this.f=initial(this.s);this.reset();
  }
  reset(){
    const keep=this.upkeep?[this.position,this.request,this.f.turns,this.travel,this.f.frontAngle,this.f.rearAngle] as const:undefined;
    this.rolling=false;this.travel=this.residual=this.shift=this.s.shift=this.s.front=this.s.rear=0;
    this.gear=this.request;this.s.cog=this.drawing.cogs[this.gear];
    this.f=advance(initial(this.s),this.s,this.link,0);
    if(keep)this.seat(...keep);
    else this.syncDrive();
  }
  private syncDrive(){
    const d=this.drawing;
    const slack=tensioner(d,this.g,this.k.home.x,this.s.cog,cogZ(this.gear,d.cogs.length,axleSpec(d,this.s.qrAxles??d.rim===584,false).offset),this.s.ring,54-7.5*this.inner).slack;
    let slip=this.slip;
    if(this.s.selector){
      const sig=signal(this.s.selector,this.position,this.inner);
      this.s.index=sig.index;slip=sig.slip;
    }
    this.s.slip=Math.max(slip,clamp(Math.abs(slack)/60,0,1));
  }
  front(){
    if(!this.s.canShiftFront||this.s.ringSet?.length!==2)return;
    this.innerTarget=frontTarget(this.s,1-this.innerTarget,this.inner);
  }
  // The guide follows the cable at rest. A fractional chain position is
  // preserved across the workstand, pauses and back-to-back reversals.
  seat(position:number,target:number,turns:number,travel:number,frontAngle:number,rearAngle:number){
    target=rearTarget(this.s,target,this.drawing.cogs.length-1);
    this.gear=target>=position?Math.floor(position):Math.ceil(position);
    this.shift=Math.abs(position-this.gear);
    this.request=target;
    const n=this.drawing.cogs;
    this.s.cog=n[Math.floor(position)]+(n[Math.ceil(position)]-n[Math.floor(position)])*(position%1);
    this.s.shift=+!!this.shift;
    this.f.turns=turns;this.f.frontAngle=frontAngle;this.f.rearAngle=rearAngle;
    this.travel=travel;this.syncDrive();
    advance(this.f,this.s,this.link,0);
  }
  target(i:number){
    const dest=rearTarget(this.s,i,this.drawing.cogs.length-1);
    if(this.shift&&dest!==this.request&&Math.sign(dest-this.gear)!==Math.sign(this.request-this.gear)){
      this.gear+=Math.sign(this.request-this.gear);this.shift=1-this.shift;
    }
    this.request=dest;
    if(!this.rolling&&!this.s.ringSet){
      this.shift=this.s.shift=0;this.gear=this.request;
      this.s.cog=this.drawing.cogs[this.gear];this.syncDrive();
      advance(this.f,this.s,this.link,0);
    }
  }
  get position(){return this.gear+Math.sign(this.request-this.gear)*this.shift}
  tick(dt:number){
    const {s,f}=this;
    if(this.upkeep?.halted){this.rolling=false;return}
    this.residual+=dt;
    while(this.residual>=step){
      if(this.request!==this.gear&&s.power>0&&!s.disconnected&&s.route!=="stop"){
        this.shift+=step*clamp(f.rpm/22,0,6)/(1+s.index);
        if(this.shift>=1){
          const more=this.shift-1;
          this.shift=0;this.gear+=Math.sign(this.request-this.gear);
          if(this.gear!==this.request)this.shift=more;
          s.cog=this.drawing.cogs[this.gear];this.syncDrive();
        }
      }else if(this.request===this.gear)this.shift=0;
      if(s.ringSet?.length===2&&this.innerTarget!==this.inner&&s.power>0&&!s.disconnected&&s.route!=="stop"){
        const delta=Math.max(0,f.rpm/60)*step*2.9;
        this.inner+=clamp(this.innerTarget-this.inner,-delta,delta);
        s.ring=s.ringSet[0]+(s.ringSet[1]-s.ringSet[0])*this.inner;
        if(this.inner===this.innerTarget)this.syncDrive();
      }
      const cogs=this.drawing.cogs,pos=this.position;
      s.cog=cogs[Math.floor(pos)]+(cogs[Math.ceil(pos)]-cogs[Math.floor(pos)])*(pos%1);
      s.shift=this.request!==this.gear||this.inner!==this.innerTarget?1:0;
      const old=f.turns,x=f.x,energy=f.energy;
      advance(f,s,this.link);
      if(!s.disconnected)this.travel+=(f.turns-old)*s.ring/this.drawing.ring;
      this.residual-=step;
      if(this.upkeep){
        this.upkeep.run(s,f,step,f.x-x,f.energy-energy,pos,this.inner);
        if(this.upkeep.halted){this.residual=0;this.rolling=false;break}
      }
    }
    if(s.route==="stop"&&f.stoppedFor>.7&&f.t>1)this.rolling=false;
  }
}
