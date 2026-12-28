import {clamp} from "../physics";
import {datums,linkage,plus,rad,ray,type Design,type Datums,type XY} from "./geometry";

// Every length is measured parallel to the post, from the centre of
// the round rail downwards. Actual rail/shell stack is saddle-dependent.
// A/B/C follow the OneUp V3 length chart for the ø31.6 example.
// The actuator portion below the lower tube can't support the clamp.
const cartridges=[
  [180,489,210,115],[150,424,180,100],[120,356,150,85],[90,291,120,70],
] as const;
export const railStack=44,railWidth=43,railDia=7;
export function seatSpec(d:Design,dropper=false){
  const exposed=d.saddle-d.seatTube-railStack;
  const [stroke,length,stack,min]=dropper
    ?cartridges.find(([,a,b,c])=>exposed>=b+12&&exposed<=a-c-20&&a-exposed<=d.seatTube-37)??cartridges[3]
    :[0,exposed<=239?350:400,23,100];
  const lower=length-stack,diameter=31.6;
  // Stack includes the wiper. 12 mm keeps its flange above the collar.
  const end=dropper?20:0;
  const minHeight=Math.ceil(Math.max(stack+12,length-d.seatTube+37)-exposed);
  const limit=length-min-end-exposed;
  const maxHeight=Math.min(116,925-d.saddle,Math.floor(length-end-exposed-24));
  return {stroke,length,stack,min,end,limit,lower,exposed,diameter,minHeight,maxHeight,dropper};
}
export function seatFrame(g:Datums){
  const rail=ray(g.saddle,g.seat,-railStack);
  const pin=plus(rail,[0,-10]),offset:XY=[g.saddle[0]-pin[0],g.saddle[1]-pin[1]];
  return {pin,rail,offset};
}
export type SeatSet={post:number;drop:number;pitch:number;slide:number};
export function seatPose(g:Datums,s:SeatSet){
  const {pin,offset}=seatFrame(g),angle=s.pitch*rad;
  const lift=ray([0,0],g.seat,s.post),down=ray([0,0],g.seat,-s.drop);
  const axis=plus(plus(pin,lift),down);
  const project=(x=0,y=0):XY=>plus(axis,[
    (x+offset[0]+s.slide)*Math.cos(angle)-(y+offset[1])*Math.sin(angle),
    (x+offset[0]+s.slide)*Math.sin(angle)+(y+offset[1])*Math.cos(angle),
  ]);
  return {axis,project,top:project(),lift,down,angle};
}
// A moving-mounted tail bag follows the saddle. Check the rear tyre's
// entire suspension envelope before permitting a drop. Rail clamp,
// beam rack, bag and tyre have different carriers.
export function dropLimit(d:Design,s:SeatSet,travel:number,bag:boolean,rack:boolean){
  if(!travel)return {mm:0,cause:""};
  const g=datums(d),full=d.suspension==="full",k=full?linkage(d,g):undefined;
  let mm=travel,cause="";
  const points:XY[]=[[-105,-25],[-64,-40],[-20,-49]];
  if(bag)points.push([-160,-126],[-68,-126],[-106,-133]);
  const pose=seatPose(g,{...s,drop:0});
  const down=ray([0,0],g.seat,-1);
  const travelSteps=k?[0,20,40,60,80,100,120]:[0];
  for(const z of travelSteps){
    const wheel=k?k.pose(z).x:g.rear;
    for(const [x,y] of points){
      const p=pose.project(x,y);
      const dx=wheel[0]-p[0],dy=wheel[1]-p[1];
      const cross=dx*down[1]-dy*down[0],d2=(g.r+9)**2-cross*cross;
      if(d2>=0){
        const along=dx*down[0]+dy*down[1],a=along-Math.sqrt(d2);
        if(along>=0&&a<mm){mm=a;cause=y<-75?"尾包与后胎":"座垫与后胎"}
      }
      if(rack){
        const high=g.deck[1]+(d.rack==="post"?s.post:z)+13;
        const a=Math.max(0,(p[1]-high)/-down[1]);
        if(a<mm&&p[0]+down[0]*a<g.deck[0]+d.rackLength/2+12){
          mm=a;cause=y<-75?"尾包与货架":"座垫与货架";
        }
      }
    }
  }
  return {mm:Math.floor(clamp(mm,0,travel)),cause};
}
export function liftResponse(mm:number,force:number,travel:number,seconds:number){
  // Reduced gas spring with quadratic metering and Coulomb seal friction.
  // The valve is closed outside an actuation; s.drop stores the locked
  // height. Force and damping are illustrative, not servicing pressures.
  if(travel<=0)return 0;
  const dt=1/160;
  for(let time=0;time<seconds;time+=dt){
    const gas=88*Math.pow(1/(1-.39*mm/travel),1.23);
    const net=force-gas,v=Math.sign(net)*Math.sqrt(Math.max(0,Math.abs(net)-13)/.0017);
    mm=clamp(mm+Math.min(dt,seconds-time)*v,0,travel);
  }
  return Math.round(100*mm)/100;
}
