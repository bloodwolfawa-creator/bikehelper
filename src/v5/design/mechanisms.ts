import type {HeadTest} from "./preload";
import {freeContact} from "./engagement";
import {oilDrive,sealedBrake,type FluidInput,type CamInput} from "./actuation";
import {clamp,damperLoss,dampers,spring,forkGas,shockGas,shockDrag,airCan,type Damper,type Setup} from "../physics";
import {gearR,linkage,pitch,type Cut,type Design} from "./geometry";

const tau=Math.PI*2;
export const controls={
  hub:[["输入扭矩","N·m",0,110,1],["棘爪磨损","%",0,100,1]],
  brake:[["捏把力","N",0,160,1],["管路气泡","µL",0,470,5]],
  shock:[["压缩幅度","mm",5,55,1],["回弹阻尼","%",0,100,1]],
  bearing:[["径向载荷","N",0,1800,10],["等效游隙压减","µm",0,40,1]],
  chain:[["上段张力","N",0,1300,10],["节距磨损","%",0,3,.05]],
} as const;
export type ForkKind="air"|"coil"|"rigid";
export type Params={pedal?:boolean;headset?:HeadTest;outer?:boolean;fluid?:FluidInput;shaftMM?:number;fork?:ForkKind;valve?:Damper;seal?:number;mount?:{rise:number;reach:number;head:number;span:number;quick:boolean};side?:"front"|"rear";cable?:CamInput;force:number;wear:number;clearance:number;drive:boolean;air:number;cog:number;split:number;arrows:boolean};
export function parameters(s:Setup,d:Design,key:Cut,cog:number):Params{
  const rear=d.suspension==="full",damper=rear?s.rearDamper:s.frontDamper;
  const travel=rear?linkage(d).sample(120).compression:55;
  const torque=clamp(s.power/(tau*1.22),4,95);
  const [force,wear]={
    hub:[clamp(torque*cog/d.ring,0,110),s.slip*100],brake:[85,s.brakeLoss*470],
    shock:[clamp(travel*.8,5,55),damper.rebound],
    bearing:[(s.body+s.mass)*4.9,(1-s.loose)*12],
    chain:[torque*1000/gearR(d.ring),0],
  }[key];
  return {shaftMM:rear&&key==="shock"?clamp(Math.round(travel),1,67):undefined,force:Math.round(key==="shock"&&rear?Math.min(force,clamp(travel,1,67)):force),wear:Math.round(wear),clearance:10,drive:false,cog,air:damper.psi,split:0,arrows:true};
}
export type Reading=[string,string,string?];
const read=(key:string,value:number,unit:string,digits=0):Reading=>[key,value.toFixed(digits).replace(/^-0(?=(?:\.0+)?$)/,"0"),unit];

export function ratchet(t:number,p:Params){
  const f=freeContact(t,p.force,p.wear,p.drive);
  const state=f.slip?"失去啮合":f.drive?"承力啮合":f.radius<68.41?"压回爪槽":"滑行越齿";
  const readings:Reading[]=[read("传递扭矩",f.transmitted,"N·m"),read("单爪切向力",f.tangential,"N"),
    read("抬升角",Math.max(0,f.liftDeg),"°",1)];
  return {...f,state,readings};
}

// N/mm² = MPa. Two opposed pistons consume the free stroke first. Any
// trapped air follows Boyle's law. The hose expands with pressure. Solve
// the stroke bound before applying the lever force bound.
export function hydraulic(t:number,p:Params){
  const a=(1-Math.cos(t*tau/3))*.5;
  const input=p.fluid??sealedBrake,f=oilDrive(input,p.force,p.wear,a);
  const readings:Reading[]=[read("油压",f.pressure,"MPa",2),read("两侧法向力",f.force*2,"N"),
    read("主缸行程",f.stroke*5.4,"mm",2)];
  return {...f,readings};
}

export function telescopic(t:number,p:Params){
  const coil=p.fork==="coil",end=coil?100:120,u=t*tau/3.8;
  const valve={...p.valve??dampers,rebound:p.wear,psi:p.air};
  // The cutaway uses a prescribed displacement. A closed compression
  // circuit limits that input to its small elastic take-up.
  const peak=clamp(p.force,0,valve.locked?1.5:end);
  const x=peak*(1-Math.cos(u))*.5,velocity=peak*Math.sin(u)*Math.PI/3.8;
  const gas=coil?undefined:forkGas(x/1000,valve,end);
  const load=spring(x/1000,valve,false,coil,end,p.clearance);
  const resistance=-damperLoss(valve,velocity/1000,p.seal??0);
  const readings:Reading[]=[read("叉腿行程",x,"mm",1),read(valve.locked?"支撑力":coil?"弹簧力":"气室合力",load,"N"),read("阻尼力",resistance,"N",1)];
  const state=valve.locked?"压缩锁定":!coil&&p.air===0?"气室已泄压":Math.abs(velocity)<.05?"行程换向":velocity>0?"压缩阻尼":"回弹阻尼";
  return {readings,state,gas,load,resistance,x,velocity,end};
}
export function rigidLoad(t:number,p:Params){
  // Static reactions in the bicycle plane. Forces on the steering
  // bearings form a couple, with span measured on the steering axis.
  const g=p.mount!,weight=p.force,brake=p.wear*(1-Math.cos(t*tau/3.8))*.5;
  const moment=(g.reach*weight-g.rise*brake)/1000;
  const upper=-moment*1000/g.span;
  const lower=weight*Math.cos(g.head)-brake*Math.sin(g.head)-upper;
  const axial=weight*Math.sin(g.head)+brake*Math.cos(g.head);
  const readings:Reading[]=[read("舵管轴向力",axial,"N"),read("冠座弯矩",moment,"N·m",1),read("上碗径向力",Math.abs(upper),"N")];
  return {state:brake>1?"制动载荷传至头管":"轮轴承载",weight,brake,moment,upper,lower,axial,readings};
}
export function damper(t:number,p:Params){
  const d={...p.valve??dampers,psi:p.air,rebound:p.wear};
  const peak=clamp(p.force,0,d.locked?1.5:p.shaftMM??67);
  const u=t*tau/3.8,x=peak*(1-Math.cos(u))*.5;
  const velocity=peak*Math.sin(u)*Math.PI/3.8;
  const gas=shockGas(x/1000,d),height=airCan.positive;
  const resistance=-shockDrag(d,velocity/1000,p.seal??0);
  const flux=velocity*Math.PI*(airCan.bore**2-airCan.rod**2)*.001;
  const readings:Reading[]=[read("正室表压",gas.pressure,"MPa",2),read("气室合力",gas.load,"N"),
    read("阻尼力",resistance,"N",1)];
  const state=!p.air?"气室已泄压":Math.abs(velocity)<.05?"行程换向":velocity>0?"压缩阀开启":"回弹阀开启";
  return {...gas,x,velocity,resistance,flux,height,readings,state};
}

// Quasi-static, radial loading of one deep-groove cartridge. Inner and
// outer race velocities are signed. The ball spin is absolute, not relative
// to the cage. Diametral clearance is halved at each radial contact.
export function bearing(t:number,p:Params){
  const pitchR=56,ballR=12,inner=pitchR-ballR,outer=pitchR+ballR,angle=t*1.74;
  const a=p.outer?0:angle,b=p.outer?angle:0;
  const cage=(a*inner+b*outer)/(2*pitchR),spin=(b*outer-a*inner)/(2*ballR);
  const offset=(p.wear-p.clearance)*.5;
  const normal=Array.from({length:11},(_,i)=>{
    const u=i*tau/11+cage;
    return [Math.cos(u),Math.sin(u)];
  });
  const loads=normal.map(()=>0);
  // Solve both transverse equilibrium equations. A row of eleven balls
  // rarely has a ball exactly on the load line. Use the tangent stiffness
  // of just the currently loaded contacts, with an energy line search.
  function balance(x:number,y:number,record=false){
    let xx=0,xy=0,yy=0,fx=0,fy=-p.force,potential=-p.force*y;
    for(let i=0;i<normal.length;i++){
      const [nx,ny]=normal[i],d=Math.max(0,nx*x+ny*y+offset);
      const k=6.2*Math.sqrt(d),force=k*d;
      if(record)loads[i]=force;
      fx+=nx*force;fy+=ny*force;potential+=.4*force*d;
      xx+=1.5*k*nx*nx;xy+=1.5*k*nx*ny;yy+=1.5*k*ny*ny;
    }
    return {fx,fy,xx,xy,yy,potential};
  }
  let x=0,y=p.force?Math.max(0,-offset)*1.2+Math.pow(p.force/15,2/3):0;
  if(p.force&&offset<0){
    // At light loads one near-vertical contact can make the tangent
    // singular. Start from the two contacts straddling the load line.
    const j=(Math.floor((Math.PI/2-cage)*11/tau)%11+11)%11;
    const [ax,ay]=normal[j],[bx,by]=normal[(j+1)%11],det=ax*by-ay*bx;
    const u=Math.pow(Math.max(0,-bx*p.force/(6.2*det)),2/3)-offset;
    const v=Math.pow(Math.max(0, ax*p.force/(6.2*det)),2/3)-offset;
    x=(u*by-v*ay)/det;y=(ax*v-bx*u)/det;
  }
  if(p.force)for(let n=0;n<36;n++){
    const {fx,fy,xx,xy,yy,potential}=balance(x,y);
    if(fx*fx+fy*fy<1e-12)break;
    const pin=(xx*yy-xy*xy)<1e-6?.005:0;
    const det=(xx+pin)*(yy+pin)-xy*xy;
    const u=((yy+pin)*fx-xy*fy)/det,v=((xx+pin)*fy-xy*fx)/det;
    let h=1;
    while(h>1e-8&&balance(x-h*u,y-h*v).potential>potential-.0001*h*(u*fx+v*fy)+1e-11)h*=.5;
    x-=h*u;y-=h*v;
  }
  balance(x,y,true);
  const shift=Math.hypot(x,y),drag=.0014*loads.reduce((sum,v)=>sum+v,0)*.0112;
  const readings:Reading[]=[read("轴心偏移",shift,"µm",1),read("最大球载",Math.max(...loads),"N"),read("摩擦矩",drag*1000,"mN·m",1)];
  return {cage,spin,angle,innerAngle:a,outerAngle:b,loads,drag,offset,x,y,shift,pitchR,ballR,readings,
    state:(p.outer?"外圈转动":"内圈转动")+" · "+(offset>0?"预紧接触":offset===0?"零游隙":"存在游隙")};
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
