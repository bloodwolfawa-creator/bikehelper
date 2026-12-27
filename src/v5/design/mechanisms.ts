import {clamp,type Setup} from "../physics";
import {gearR,linkage,pitch,type Cut,type Design} from "./geometry";

const tau=Math.PI*2;
const mod=(x:number,n:number)=>((x%n)+n)%n;
export const controls={
  hub:[["输入扭矩","N·m",0,110,1],["棘爪磨损","%",0,100,1]],
  brake:[["捏把力","N",0,160,1],["管路气泡","µL",0,470,5]],
  shock:[["压缩幅度","mm",5,55,1],["回弹阻尼","%",0,100,1]],
  bearing:[["径向载荷","N",0,1800,10],["预紧位移","µm",0,40,1]],
  chain:[["上段张力","N",0,1300,10],["节距磨损","%",0,3,.05]],
} as const;
export type Params={force:number;wear:number;clearance:number;drive:boolean;air:number;cog:number;split:number;arrows:boolean};
export function parameters(s:Setup,d:Design,key:Cut,cog:number):Params{
  const rear=d.suspension==="full",damper=rear?s.rearDamper:s.frontDamper;
  const travel=rear?linkage(d).sample(120).compression:55;
  const torque=clamp(s.power/(tau*1.22),4,95);
  const [force,wear]={
    hub:[torque,s.slip*100],brake:[85,s.brakeLoss*470],
    shock:[clamp(travel*.8,5,55),damper.rebound],
    bearing:[(s.body+s.mass)*4.9,(1-s.loose)*12],
    chain:[torque*1000/gearR(d.ring),0],
  }[key];
  return {force:Math.round(force),wear:Math.round(wear),clearance:10,drive:false,cog,air:damper.psi,split:0,arrows:true};
}
export type Reading=[string,string,string?];
const read=(key:string,value:number,unit:string,digits=0):Reading=>[key,value.toFixed(digits),unit];

// t is measured in simulated seconds. A sliding fraction counts the
// number of ratchet teeth passed, including the freewheeling intervals.
export function ratchet(t:number,p:Params){
  const tooth=tau/24,pivot=54,blade=29;
  const drive=p.drive&&p.force>0;
  const capacity=136*(1-p.wear*.01)**1.45;
  const slip=drive&&p.force>capacity;
  const travel=drive?slip?Math.floor(t*3)+Math.min(1,(t*3%1)*5):0:-t*6;
  const delta=mod(travel,1);
  const maxR=74.3-5.7*p.wear*.01;
  const pawlAngle=(r:number)=>Math.acos(clamp((r*r-pivot*pivot-blade*blade)/(2*pivot*blade),-1,1));
  const beta=(r:number)=>Math.asin(blade*Math.sin(pawlAngle(r))/r);
  const phase=beta(maxR);
  let lo=68.4,hi=maxR;
  for(let i=0;i<14;i++){
    const r=(lo+hi)/2;
    const ramp=delta+(beta(r)-phase)/tooth;
    if(r<68.4+5.9*ramp)lo=r;else hi=r;
  }
  const radius=drive&&(!slip||delta<.001)?maxR:(lo+hi)/2;
  const driver=.48*t,hub=driver-travel*tooth+phase+.008;
  const transmitted=drive&&!slip?p.force:0;
  const state=slip?"越齿打滑":drive?"承力啮合":delta>.9?"棘爪弹起":"滑行越齿";
  const readings:Reading[]=[read("传递扭矩",transmitted,"N·m"),read("单爪切向力",transmitted*1000/(3*radius),"N"),
    read("抬升角",(pawlAngle(68.4)-pawlAngle(radius))*360/tau,"°",1)];
  return {radius,driver,hub,pivot,blade,angle:pawlAngle(radius),state,readings,drive,slip,tooth};
}

// N/mm² = MPa. Two opposed pistons consume the free stroke first. Any
// trapped air follows Boyle's law. The hose expands with pressure. Solve
// the stroke bound before applying the lever force bound.
export function hydraulic(t:number,p:Params){
  const a=(1-Math.cos(t*tau/3))*.5;
  const masterArea=Math.PI*5**2,slaveArea=Math.PI*10.5**2,arm=3.8,atmos=.1013;
  const stroke=5.4,gap=.32,compliance=17;
  const available=masterArea*stroke;
  const close=2*gap*slaveArea;
  const volume=(pressure:number)=>close+compliance*pressure+p.wear*pressure/(atmos+pressure);
  let low=0,high=p.force*arm/masterArea;
  for(let i=0;i<20;i++){
    const v=(low+high)/2;
    if(volume(v)>available)high=v;else low=v;
  }
  const input=Math.min(volume(p.force*arm/masterArea),available)*a;
  const travel=p.force?Math.min(close,input):0;
  if(p.wear)high=Math.min(high,10);
  low=0;
  for(let i=0;i<18;i++){
    const v=(low+high)/2;
    if(volume(v)>input)high=v;else low=v;
  }
  const pressure=low;
  const amount=travel/close,remaining=gap*(1-amount);
  const state=remaining>.0001?"消除间隙":p.wear>0&&input>available*.999?"行程用尽":"双侧夹紧";
  const readings:Reading[]=[read("油压",pressure,"MPa",2),read("两侧法向力",pressure*2*slaveArea,"N"),
    read("单侧间隙",remaining,"mm",2)];
  return {amount,pressure,stroke:p.force?input/available:0,remaining,volume:p.wear*atmos/(atmos+pressure),
    readings,state,area:slaveArea};
}

export function damper(t:number,p:Params){
  const u=t*tau/3.8,x=p.force*(1-Math.cos(u))*.5;
  const velocity=p.force*Math.sin(u)*Math.PI/3.8;
  const area=714,height=83,ambient=.1013;
  const pressure=(ambient+p.air*.00689476)*Math.pow(height/(height-x),1.28)-ambient;
  const damping=velocity<0?220+34*p.wear:280+22*36;
  const resistance=-velocity*damping*.001;
  const flux=velocity*.436;
  const readings:Reading[]=[read("气室表压",pressure,"MPa",2),read("弹簧力",area*pressure,"N"),
    read("阻尼力",resistance,"N",1)];
  return {x,velocity,pressure,resistance,flux,height,readings,state:Math.abs(velocity)<.05?"行程换向":velocity>0?"压缩阀开启":"回弹阀开启"};
}

// Fixed outer race. No slip at either rolling contact. Displacement in µm,
// ball loads from a simplified Hertz law. The radial components must balance.
export function bearing(t:number,p:Params){
  const pitchR=56,ballR=12,inner=pitchR-ballR,angle=t*1.74;
  const cage=angle*inner/(2*pitchR),spin=-angle*inner/(2*ballR);
  const offset=p.wear-p.clearance;
  const normals=Array.from({length:11},(_,i)=>Math.cos(i*tau/11+cage-Math.PI/2));
  const forces=(x:number)=>normals.map(n=>6.2*Math.max(0,x*n+offset)**1.5);
  const balance=(x:number)=>forces(x).reduce((a,v,i)=>a+v*normals[i],0);
  let lo=0,hi=120;
  if(p.force)for(let i=0;i<21;i++){const x=(lo+hi)/2;if(balance(x)>p.force)hi=x;else lo=x}
  const loads=forces(lo),drag=.0014*loads.reduce((a,v)=>a+v,0)*.012;
  const readings:Reading[]=[read("轴心偏移",lo,"µm",1),read("最大球载",Math.max(...loads),"N"),read("摩擦矩",drag*1000,"mN·m",1)];
  return {cage,spin,angle,loads,drag,offset,shift:lo,pitchR,ballR,readings,
    state:offset>0?"预紧接触":offset===0?"零游隙":"存在游隙"};
}

export function roller(t:number,p:Params){
  const n=p.cog,r=gearR(n),a=t*2.2,q=a%1;
  const elongated=pitch*(1+p.wear/100),lift=r*(p.wear/100);
  const count=Math.floor(n/2-q+1e-8);
  function at(i:number):[number,number]{
    const angle=Math.PI/2-(clamp(i,0,count)+q)*tau/n;
    let x=(r+lift)*Math.cos(angle),y=(r+lift)*Math.sin(angle);
    if(i<0||i>count){
      const k=Math.max(-i,i-count),line=(i<0?1:-1)*(r+lift);
      x-=Math.sqrt(Math.max(0,elongated**2-(line-y)**2))+(k-1)*elongated;
      y=line;
    }
    return [x,y];
  }
  const readings:Reading[]=[read("实际节距",elongated,"mm",3),read("半径增量",lift,"mm",2),
    read("负载扭矩",p.force*(r+lift)*.001,"N·m",1)];
  return {at,angle:Math.PI/2-q*tau/n,turn:a,elongated,lift,r,count,readings,state:p.wear>.65?"滚子沿齿面抬升":"销轴铰接 · 滚子入齿"};
}
