import {frontTarget,rearTarget,signal} from "../design/selector";
import {advance,clamp,initial,slope,step,tyrePressure,g,type Setup,type Link} from "../physics";
import {motionRatio,review,settings} from "../design/analysis";
import {linkage} from "../design/geometry";
import {accrue,cleanExposure,refreshWear} from "./age";
import {service,thickness,type Life} from "./life";
import {effects,ridingSetup,type World,type State} from "./state";
import {operate} from "./operations";
import {grip,sides} from "./kit";

// One itinerary cycle. Segments are [road distance in km, gradient in %,
// speed ceiling in km/h, full stops per km, loose surface].
type Leg=[number,number,number,number,boolean?];
export const circuits={
  city:{title:"城市通勤",legs:[[1,0,23,2],[1,0,26,1],[1,0,20,3]]},
  road:{title:"平路巡航",legs:[[5,0,36,.08]]},
  mixed:{title:"碎石林道",legs:[[2,0,19,.4,true],[1,4,18,0],[1,-4,22,.4],[4,0,23,.2,true]]},
  hills:{title:"起伏山路",legs:[[2,0,32,.2],[3,6,25,0],[3,-6,31,.3],[2,0,32,.1]]},
  descent:{title:"长坡往返",legs:[[6,9,24,0],[6,-9,32,.16]]},
} satisfies Record<string,{title:string;legs:Leg[]}>;
export type Itinerary={circuit:keyof typeof circuits;days:number;distance:number;weather:"dry"|"wet"|"mixed";power:number;shift:boolean};
export type Routine="self"|"air"|"both";
export const routines={self:"只骑行",air:"每周补气",both:"每周补气、清洁上油"};
export const daily=():Itinerary=>({circuit:"city",days:14,distance:22,weather:"mixed",power:165,shift:true});
const clipped=(n:number,lo:number,hi:number)=>clamp(Number.isFinite(n)?Math.round(n):lo,lo,hi);
export const stamp=(l:Life)=>({
  km:l.km,wear:l.stretch,film:l.film,dirt:l.dirt,rubber:Math.min(l.front.tread,l.rear.tread),
  lining:Math.min(thickness(l.front),thickness(l.rear)),rotor:Math.min(l.front.rotor,l.rear.rotor),
  hub:Math.max(l.front.bearingR,l.front.bearingL,l.rear.bearingR,l.rear.bearingL),
});
const mark=(s:State)=>({...stamp(s.life),pressure:Math.min(s.front.bar,s.rear.bar)});
const peak=(s:State)=>Math.max(s.life.front.temperature,s.life.rear.temperature);
function reason(w:World,s:State){
  const q=effects(w,s);
  if(q.stop.length)return q.stop[0];
  if(q.lost)return "传动没有连续传递动力";
  if(q.losses.front>.74||q.losses.rear>.74)return "制动衰减超过本次模拟的行程上限";
  if(q.runout>1.9)return "轮圈偏摆过大";
  if(s.life.stretch>=1.8)return "链条磨耗超出长途模拟范围";
  for(const side of sides){
    const label=side==="front"?"前":"后",p=s.life[side];
    if(s[side].bar<tyrePressure(w.base,side==="rear")*.46)return label+"胎压过低";
    if(p.tear>.32)return label+"胎体破损扩大";
    if(thickness(p)<=.5||p.rotor<=1.5)return label+"制动件达到仿真磨耗限值";
  }
  return "";
}

function serviceDay(w:World,s:State,choice:Routine){
  if(choice==="self")return "";
  for(const side of sides){
    const goal=tyrePressure(w.base,side==="rear");
    if(s[side].bar<goal){
      s[side].bar=goal;
      service(s.life,"例行补气",w.parts.get(side+"Tyre")!.name);
    }
  }
  if(choice!=="both")return "";
  if(s.life.stock.wash<14||s.life.stock.oil<.92)return "耗材不足，本轮跳过清洁上油";
  operate(w,s,"chain",grip("wash"),{amount:1});
  operate(w,s,"chain",grip("oil"),{amount:1});
  return "";
}

// Estimate a steady cruising point with the actual free-bike road solver.
// No fictitious constant speed up a 9% grade. For each segment the rider
// coasts on descents, and brakes only to hold a ceiling or make stops.
function cruise(w:World,s:State,a:Setup,link:Link,leg:Leg,plan:Itinerary){
  const [,grade,max,,grit]=leg,limit=max/3.6;
  a.route=grit?"gravel":grade>0?"hill":grade<0?"down":"plain";
  a.grade=Math.abs(grade);a.power=grade<0?0:clipped(plan.power,60,420);
  const {cogs}=w.d,roll=2*Math.PI*a.tyreRadius,ring=w.rings;
  const f=initial(a);
  const lower=a.selector?.min??0,upper=a.selector?.max??cogs.length-1;
  let gear=rearTarget(a,s.gear,cogs.length-1),inner=frontTarget(a,Number(s.inner>.5),s.inner);
  function ratio(v:number){
    if(plan.shift&&a.canShiftRear&&cogs.length>1&&grade>=0){
      let cost=Infinity;
      for(let k=lower;k<=upper;k++)for(let j=0;j<ring.length;j++){
        if((!a.canShiftFront&&j!==inner)||frontTarget(a,j,s.inner)!==j)continue;
        const cadence=v*60*cogs[k]/(roll*ring[j]);
        const offset=ring.length>1?Math.abs(k/(cogs.length-1)-j):0;
        const score=Math.abs(cadence-78)+17*offset+(k===s.gear?0:1.3);
        if(score<cost){cost=score;gear=k;inner=j}
      }
    }
    a.cog=cogs[gear];a.ring=ring[inner];
    if(a.selector){const v=signal(a.selector,gear,inner);a.slip=v.slip;a.index=v.index}
  }
  ratio(grade?3.45:limit*.86);
  const trial=(v:number)=>{
    f.v=v;f.turns=.691;f.energy=0;f.shiftShock=0;
    advance(f,a,link,step);
    return f.a;
  };
  let v=limit;
  for(let pass=0;pass<2;pass++){
    let lo=0,hi=limit;
    if(trial(hi)<0)for(let i=0;i<10;i++){
      const mid=(lo+hi)/2;
      if(trial(mid)>0)lo=mid;else hi=mid;
    }else lo=hi;
    v=(lo+hi)*.5;
    if(!pass)ratio(v);
  }
  trial(v);
  const mass=a.mass+a.body,gravity=mass*g*Math.sin(slope(a));
  const resistance=f.roll+f.drag+gravity;
  const brake=Math.max(0,-resistance);
  const needed=Math.max(0,resistance)*v;
  const efficiency=clamp(f.push*v/Math.max(.01,f.energy/step),.16,.977);
  const watts=Math.min(a.power,needed/efficiency);
  const front=clamp(f.frontLoad+brake*(a.comY/(a.wheelbase??1)),0,mass*g*Math.cos(slope(a)));
  const rear=mass*g*Math.cos(slope(a))-front;
  const capacityF=front*(1-(a.frontLoss??0)),capacityR=rear*(1-(a.rearLoss??0));
  return {gear,inner,v,watts,brake,front,rear,share:clamp(1.45*capacityF/Math.max(1,1.45*capacityF+capacityR),0,1),
    over:brake>(capacityF+capacityR)*(a.wet?.39:.71)};
}

export function season(w:World,start:State,plan:Itinerary,choice:Routine){
  const s=structuredClone(start),l=s.life,old=mark(s),history=[old],begin=l.days;
  const a=settings(w.d,ridingSetup(w,s),w.d.cogs[s.gear]),link=motionRatio(linkage(w.d),a,w.d);
  const course=circuits[plan.circuit],legs=course.legs as Leg[];
  let stop=review(w.d,w.build.coil,w.build.quick,w.build.dropper,w.rings).issues.find(i=>i.stop)?.message??reason(w,s);
  let seconds=0,energy=0,heat=0,climb=0,top=peak(s),scheduled=0,shortage="";
  const days=clipped(plan.days,1,60),distance=clipped(plan.distance,1,160);
  for(let i=0;!stop&&i<days;i++){
    const wet=plan.weather==="wet"||plan.weather==="mixed"&&[1,4,5].includes(l.days%9);
    const today=l.km;
    if(choice!=="self"&&l.days%7===0){
      const missing=serviceDay(w,s,choice);
      if(missing)shortage=missing;
      scheduled++;
    }
    let left=distance,part=0,elapsed=0;
    a.wet=wet;
    while(left>1e-8&&!stop){
      const leg=legs[part++%legs.length];
      let stretch=Math.min(left,leg[0]);
      while(stretch>1e-8&&!stop){
        // Shorter intervals catch thermal fade and pressure loss instead
        // of letting a broken bike finish the whole requested distance.
        const small=s.front.leak>0||s.rear.leak>0;
        const km=Math.min(stretch,small?.035:leg[1]<0?.25:1),metres=km*1000;
        refreshWear(a,s,s.gear,s.inner);
        const r=cruise(w,s,a,link,leg,plan);
        if(r.over||r.v<.55){stop=r.over?"制动力不足以维持下坡限速":"当前传动和功率无法维持爬坡";break}
        const dt=metres/r.v,stops=km*leg[3];
        const restarts=stops*.5*(a.mass+a.body+2.1)*r.v**2;
        const descent=r.brake*metres;
        const drive=r.watts*dt+Math.max(0,restarts-descent)/.94;
        const dissipated=Math.max(0,descent-restarts);
        const x=cleanExposure();
        x.grit=!!leg[4];x.wet=wet;x.distance=metres;x.seconds=dt;x.work=drive;
        x.front.force=r.front;x.rear.force=r.rear;
        x.front.heat=dissipated*r.share+metres*a.wear!.rubF*23;
        x.rear.heat=dissipated*(1-r.share)+metres*a.wear!.rubR*23;
        x.gear=r.gear;x.inner=r.inner;
        accrue(w,s,x);
        top=Math.max(top,peak(s));
        if(stops){
          // Pulsed kinetic energy is deposited during the stop, not
          // smeared over the entire city block. On descents part of
          // this energy already came from the loss of elevation.
          const braking=cleanExposure();
          braking.seconds=stops*6;braking.wet=a.wet;braking.grit=x.grit;
          braking.front.heat=restarts*r.share;braking.rear.heat=restarts*(1-r.share);
          accrue(w,s,braking);
        }
        seconds+=x.seconds+stops*6;elapsed+=x.seconds+stops*6;
        energy+=drive;heat+=x.front.heat+x.rear.heat+restarts;
        climb+=Math.max(0,metres*Math.sin(slope(a)));
        const angle=metres/a.tyreRadius;
        s.front.wheel+=angle;s.rear.wheel+=angle;
        if(drive>0){
          const turns=angle*a.cog/(2*Math.PI*a.ring);
          s.turns+=turns;s.travel+=turns*a.ring/w.d.ring;
          s.inner=r.inner;s.small=!!r.inner;
          s.guide=s.aim=s.gear=r.gear;
        }
        top=Math.max(top,peak(s));left-=km;stretch-=km;
        stop=reason(w,s);
      }
    }
    if(l.km>today){
      l.days++;
      if(!stop&&elapsed<86400)accrue(w,s,{...cleanExposure(),seconds:86400-elapsed});
      history.push(mark(s));stop||=reason(w,s);
    }else break;
  }
  const run=l.km-old.km,last=mark(s);
  if(run>0){
    const name=course.title+" · "+routines[choice];
    service(l,name,run.toFixed(1)+" km"+(stop?" · 中断":""));
    l.intervals.unshift({km:l.km,day:l.days,wear:last.wear,rubber:last.rubber,lining:last.lining,name,run,peak:top});
    l.intervals.length=Math.min(l.intervals.length,36);
  }
  return {s,old,history,last,stop,shortage,scheduled,seconds,run,days:l.days-begin,energy,heat,climb,top};
}
export type Span=ReturnType<typeof season>;
