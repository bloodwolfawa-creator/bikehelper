import type {TestBike} from "../runtime";
import {legGap} from "../practice";
import {tyrePressure} from "../physics";
import type {Call,Probe} from "./calls";
import {canTune} from "./dispatch";
import type {Station} from "./model";

// Personal inspections never generate a fault or give credit for a case.
export const stand:Call={id:"own",name:"本车上架",line:"下压避震、捏刹把、左右摇飞轮。轻点示范，按住曲柄可连续转。",issues:[],choices:[]};
export const options:Record<Probe,Station[]>={
  rim:["disc","rim"],axle:["hub","rim"],drive:["crank","hub","shift"],change:["shift"],pressure:["tube"],
  brake:["disc"],head:["headset"],spring:["fork"],shock:["shock"],seat:["seat"],stack:["hub","shift"],
};
export const tasks=(b:TestBike,key?:Probe)=>(key?options[key]:[...new Set(Object.values(options).flat())]).filter(s=>canTune(s,b));

export function condition(b:TestBike){
  const {s}=b,t=b.config.tune,shift=t.drivetrain_shift;
  const signs=new Set<Probe>();
  if(s.runout>.01||s.rub>.01||t.wheel_truing?.rimDeformed)signs.add("rim");
  if(s.slip>.01||s.loose>.01)signs.add("drive");
  if(s.brakeLoss>.01)signs.add("brake");
  if(s.head>.01)signs.add("head");
  if(b.gear&&b.gear.options.length>1&&
     (s.index>.01||shift?.cableClamped===0||Math.abs(shift?.highLimit??0)>.15||Math.abs((shift?.lowLimit??10)-10)>.15))signs.add("change");
  if(!s.rigid&&!s.coil&&(s.frontDamper.locked||s.frontDamper.rebound>72))signs.add("spring");
  if(s.soft&&(s.rearDamper.locked||s.rearDamper.rebound>72))signs.add("shock");
  if(seatGap(b)>1)signs.add("seat");
  return signs;
}
function seatGap(b:TestBike){
  return legGap({...b.config.fit,pose:"seated"},b.s.road);
}
export function observation(b:TestBike,test:Probe){
  const {s}=b,t=b.config.tune,shift=t.drivetrain_shift,gear=b.gear;
  switch(test){
    case "change":{
      const cog=(gear?.teeth??s.cog)+"T";
      if(shift?.cableClamped===0)return "拨片在动，变速线没有带动导轮。";
      if(Math.abs(shift?.highLimit??0)>.15||Math.abs((shift?.lowLimit??10)-10)>.15)return cog+" · 端点与教具基准有偏差，核对两端限位。";
      if((shift?.bGapMm??9)<6||(shift?.bGapMm??9)>12)return cog+" · 导轮与齿尖距离异常，核对 B 螺钉。";
      if(s.index>.01)return cog+" · 导轮偏向"+((shift?.barrelTurns??0)>0?"大飞":"小飞")+"侧，"+(s.index>.55?"带载时可能跳齿。":"换挡时听到轻微摩擦。");
      return cog+" · 指拨与导轮对应，轻转时链条随动。";
    }
    case "seat":{
      const gap=seatGap(b);
      return "座高 "+b.config.fit.saddle+" mm · "+(gap>1?"最大触及缺口 "+gap.toFixed(1)+" mm，核对骑手尺寸和座高。":"完整一圈都能触及踏板。此项仅检查几何触及。");
    }
    case "stack":return "慢摇飞轮，片组未见轴向窜动。另查塔基的接合和后拨定位。";
    case "axle":return "轮轴晃动检查没有发现相对运动。棘爪啮合要转曲柄另查。";
    case "drive":{
      const notes=[];
      if(s.slip>.01)notes.push("曲柄转动时后轮有一段跟不上");
      if(s.loose>.01)notes.push("左曲柄有侧向松旷");
      if(s.index>.55)notes.push("传动有跳动，再拨后挡检查索引");
      return notes.length?notes.join("，")+"。":"当前挡位传动连续，空载试转未见脱开。";
    }
    case "pressure":return "前胎 "+tyrePressure(s).toFixed(1)+" bar · 后胎 "+s.pressure.toFixed(1)+" bar。"+(s.frontPressure?"两轮独立设置。":"两轮目前同压。");
    case "brake":return s.brakeLoss>.01?"刹把持续下沉，压力不能维持。停止使用，交专业检修。":
      s.rub>.01?"刹把可以回位，但轮子松刹后仍有摩擦。":"制动有阻力，松开后刹把回位。";
    case "rim":return (s.rub>.01?"每一圈都有持续的擦片声。":"未听到持续擦片。")+
      (t.wheel_truing?.brokenSpoke?"有断辐，停止使用。":t.wheel_truing?.rimDeformed?"轮圈严重变形，停止使用。":t.wheel_truing?.radialRunout?"有径向跳动，需另行检查。":s.runout>.01?"轮圈经过基准点时有偏摆。":"轮圈轨迹平顺。");
    case "head":return s.head>.01?((t.headset_threadless?.effectivePreload??.5)<.5?"推拉时碗组有间隙。":"转向阻力偏大，检查是否预紧过度。"):"保持前刹推拉，头管处未见明显窜动。";
    case "spring":case "shock":{
      const d=test==="shock"?s.rearDamper:s.frontDamper;
      return d.psi+" psi · "+(d.locked?"处于锁止位置，压缩行程受限。":d.rebound>72?"回弹慢，第二次加载时仍未复位。":d.rebound<20?"伸展很快，观察卸载时的反冲。":"压缩后回到初始位置。");
    }
  }
}
