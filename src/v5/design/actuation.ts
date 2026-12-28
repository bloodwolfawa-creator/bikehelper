import {clamp} from "../physics";

// Generic single-moving-pad cable disc. Internal units are N, mm, rad.
// The ramp lead and lever ratios belong to this teaching model, not an
// adjustment specification. Virtual work: T R dθ η = F dx, x = lead θ.
export const arm=34,lead=4.35,gripRatio=3.5,maxPull=13.6,wireRate=181;
export type CamInput={out:number;inside:number;friction:number;attached:boolean;rotor:boolean};
export const nominal:CamInput={out:.34,inside:.34,friction:0,attached:true,rotor:true};
export function camDrive(input:CamInput,hand:number,pull=1){
  const {out,inside,attached,rotor}=input;
  const a=clamp(pull,0,1),maxT=attached?Math.max(0,hand)*gripRatio*a:0;
  const limit=maxT?maxPull*a:0;
  const efficiency=.89*(1-clamp(input.friction,0,.9));
  // Rest interference is handled as rub in the wheel model. The cone of
  // travel here starts at that static contact, never a negative gap.
  const first=Math.max(0,out),second=Math.max(0,inside),contact=first+second;
  const bendRate=31,padRate=15400,returnRate=27,initial=5.5;
  const load=(x:number)=>{
    const bend=rotor?clamp(x-first,0,second):0;
    const clampLoad=rotor?Math.max(0,x-contact)*padRate:0;
    return (initial+returnRate*x/lead+(clampLoad+bend*bendRate)*lead/arm)/efficiency;
  };
  let lo=0,hi=lead*limit/arm;
  for(let i=0;i<25&&hi-lo>1e-8;i++){
    const x=(lo+hi)*.5,t=load(x);
    if(t>maxT||x*arm/lead+t/wireRate>limit)hi=x;
    else lo=x;
  }
  const tension=Math.min(maxT,load(lo),limit*wireRate);
  const bend=rotor?clamp(lo-first,0,second):0;
  const force=rotor?Math.max(0,lo-contact)*padRate:0;
  const angle=lo/lead,cable=angle*arm+tension/wireRate;
  return {angle,cable,tension,lift:lo,bend,force,outer:force+bend*bendRate,remaining:Math.max(0,contact-lo),
    state:!attached?"线端脱开":!rotor?"缺少夹持面":force>1?"两片夹紧":cable>maxPull-.01?"行程用尽":
      lo<=first?"活动片靠近":"碟片向固定片挠曲"};
}

// Hydraulic displacement in µL (= mm³), pressure in MPa, hand force in N.
// Separate pad gaps permit one piston to seat before its partner. At that
// point displaced oil is sent entirely to the free side.
export type FluidInput={out:number;inside:number;attached:boolean;rotor:boolean;block:boolean;outPad:boolean;inPad:boolean};
export const sealedBrake:FluidInput={out:.32,inside:.32,attached:true,rotor:true,block:false,outPad:true,inPad:true};
export const circuit={master:Math.PI*5**2,slave:Math.PI*10.5**2,arm:3.8,atmos:.101325,stroke:5.4,compliance:17};
export function oilDrive(input:FluidInput,hand:number,air:number,pull=1){
  const {outPad,inPad,attached,rotor,block}=input;
  const {master,slave,arm,atmos,stroke,compliance}=circuit;
  const a=clamp(pull,0,1),capacity=master*stroke,pressureLimit=Math.max(hand,0)*arm/master;
  const stopped=block||rotor&&inPad&&outPad;
  const out=block?.04:Math.max(0,input.out),inside=block?.04:Math.max(0,input.inside);
  const close=(out+inside)*slave,gas=Math.max(0,air);
  const demand=close+compliance*pressureLimit+gas*pressureLimit/(atmos+pressureLimit);
  const volume=hand<=0?0:a*(!attached||!stopped?capacity:Math.min(capacity,demand));
  const moved=attached?volume/slave:0;
  const left=stopped||rotor&&outPad?out:Infinity,right=stopped||rotor&&inPad?inside:Infinity;
  const outer=Math.min(left,Math.max(moved*.5,moved-right));
  const inner=Math.min(right,Math.max(moved*.5,moved-left));
  const remaining=stopped&&moved<out+inside?out+inside-moved:0;
  const spare=attached&&stopped?Math.max(volume-close,0):0;
  // spare = C*p + V_air*p/(p_atm+p). Use the positive root.
  const b=atmos*compliance+gas-spare;
  const pressure=Math.min(pressureLimit,Math.max(0,(Math.sqrt(b*b+4*compliance*spare*atmos)-b)/(2*compliance)));
  const force=pressure*slave;
  const state=!attached?"油路开放":!stopped?"活塞失去限位":volume>=capacity-.0001&&pressure<pressureLimit-.001?"行程用尽":
    remaining>.0001?"消除间隙":block?"垫块限位":force>.01?"双侧夹紧":"已贴合";
  return {state,pressure,force,inner,outer,remaining,amount:stopped?(close?Math.min(1,moved*slave/close):1):0,
    stroke:volume/capacity,volume:gas*atmos/(atmos+pressure),displaced:volume,area:slave};
}
