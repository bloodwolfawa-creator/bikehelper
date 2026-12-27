import {service,wearGap} from "./life";
import {fresh,type World} from "./state";

// Fictional used-bike histories, not failure predictions by mileage.
export const examples=[
  ["雨季通勤","换挡迟滞，后轮慢漏，前刹制动距离变长。",2890],
  ["碎石驮行","重踩偶尔跳齿，前轮摇晃，后轮有摩擦声。",5630],
  ["长期闲置","有一次摔车和一次未完成的检修记录。",4120]
] as const;
export function usedBike(w:World,index:number,gear:number){
  const s=fresh(w,gear),l=s.life;
  l.km=examples[index][2];l.seconds=l.km*190;
  s.front.bar*=.94;s.rear.bar*=.85;
  if(index===0){
    l.wetKm=1430;l.film=.07;l.dirt=.71;
    l.cable=w.d.cogs.length>1?.57:0;l.stretch=.4;
    l.front.inboard=1.21;l.front.outboard=1.02;
    l.front.padOil=.72;l.front.rotorOil=.58;
    if(w.build.sealed)l.rear.latex=0;
    s.rear.leak=.22;
    service(l,"接收 · 雨季通勤","未清洗");
  }else if(index===1){
    l.gritKm=3610;l.wetKm=317;l.stretch=1.21;l.dirt=.57;l.film=.15;
    l.sprockets=l.sprockets.map((_,i)=>i===gear?.92:.27);
    l.rings=l.rings.map(()=>.36);
    l.front.bearingR=.85;l.rear.inboard=.32;l.rear.outboard=.51;l.rear.rotor=1.46;
    s.rear.offset=-.53;l.rear.tread=.27;
    service(l,"接收 · 碎石驮行","长途返程");
  }else{
    l.dirt=.47;l.film=.14;l.leftCup=.73;
    l.rear.tread=.09;l.rear.tear=.73;s.rear.leak=.66;
    s.front.spokes[0]=-2.1;s.front.spokes[3]=.52;
    if(w.d.cogs.length>1)s.hanger=-1.17;
    l.bolts.faceBolt1={socket:.97,thread:.28,lubed:0};
    if(w.build.mechanical)l.front.cable=.58;
    else s.front.air=.56;
    service(l,"接收 · 长期闲置","曾向右侧倒地");
  }
  if(!w.build.mechanical){
    l.front.takeup=wearGap(l.front);
    l.rear.takeup=wearGap(l.rear);
  }
  return s;
}
