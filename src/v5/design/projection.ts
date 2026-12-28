import {clamp} from "../physics";
import {along,plus,ray,type Key,type XY,type Zone} from "./geometry";
import type {Studio} from "./studio";
import {xyz,type XYZ} from "./art";

export type Handle={name:string;key:Key;point:XYZ;along:XYZ;gain:number};
export function handles(s:Studio):Handle[]{
  const d=s.drawing,g=s.datums;
  const h=(key:Key,name:string,xy:XY,along:XYZ=[1,0,0],gain=1,z=0):Handle=>({name,key,point:xyz(xy,z),along,gain});
  const up:XYZ=[0,1,0];
  switch(s.zone){
    case "frame":return [h("wheelbase","轴距",g.rear,[-1,0,0]),h("reach","前伸",g.top),
      h("stack","堆高",along(g.top,g.tube,.46),up),h("bb","五通",g.bb,up),
      h("seat","座管角",g.saddle,[1,0,0],.083),h("head","头管角",g.front,[1,0,0],-.083)];
    case "wheel":return [h("spokes","辐条",g.front,[1,0,0],.072),h("depth","框高",ray(g.rear,Math.PI*.5,d.rim/2-d.depth),up,-1),
      h("width","胎宽",ray(g.front,Math.PI*.28,g.r),up,.21),h("cross","交叉",g.rear,[1,0,0],.013)];
    case "drive":return [h("ring","牙盘",g.bb,up,.14,58),h("links","链节",along(g.bb,g.rear,.57),[1,0,0],.2,57),
      h("crank","曲柄",ray(g.bb,-.5,d.crank),[1,0,0],.25,112)];
    case "link":return d.suspension==="full"?[
      h("pivotX","转轴",g.pivot),h("mount","下支点",g.foot),h("rocker","摇臂",plus(g.axis,[-d.rocker,9]),[-1,0,0],.4),
      h("eye","上支点",plus(g.axis,[d.eye*.59,d.eye*.78]),up,.32)]:[h("offset","前叉偏移",g.front)];
    case "cockpit":return [h("offset","偏移",g.front),h("stem","把立",g.bar),h("bar","把宽",g.bar,[0,0,1],2,d.bar/2),
      h("saddle","鞍高",g.saddle,up)];
    case "rack":return d.rack==="none"?[]:[h("rackX","前移",g.deck),
      h("rackY","净高",plus(g.deck,[-d.rackLength*.5,0]),up),
      h("rackLength","平台",plus(g.deck,[d.rackLength*.5,0]),[1,0,0],2),
      h("anchor","固定点",d.rack==="post"?along(g.tube,g.saddle,d.anchor*.01):along(g.rear,g.tube,d.anchor*.0085),up,.3)];
  }
}
export function zoneOf(id:string):Zone{
  if(/rack|Bag/.test(id))return "rack";
  if(/Rim|Spokes|Rotor|Axle|Wheel|Tyre|Hub/.test(id))return "wheel";
  if(/crank|cog|driver|spacer|lockring|^chain|Pedal|Arm|derailleur|cassette|bb/.test(id))return "drive";
  if(/shock|fork|lower|rock|swing|link/.test(id))return "link";
  if(/bar|stem|Lever|Grip|headset|cap|Caliper|Pads/.test(id))return "cockpit";
  return "frame";
}
export function position(el:HTMLElement,x:number,y:number){
  el.style.transform="translate("+x.toFixed(2)+"px,"+y.toFixed(2)+"px) translate(-50%,-50%)";
}
export function leader(el:HTMLElement,dx:number,dy:number){
  el.style.setProperty("--line",Math.hypot(dx,dy).toFixed(1)+"px");
  el.style.setProperty("--angle",Math.atan2(dy,dx)+"rad");
}
// A cutaway has four numbered landmarks. Pair them with the four
// perimeter positions after projection so an orbit or a turning carrier
// cannot drag an annotation through the others. Hysteresis keeps names
// in place when two assignments differ by only a few screen pixels.
export function leaderSlots(points:XY[],ends:XY[],previous:number[]){
  const order:number[]=[];
  let best=Infinity,result:number[]=[];
  const side=(a:XY,b:XY,c:XY)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const search=(cost:number)=>{
    const i=order.length;
    if(cost>=best)return;
    if(i===points.length){best=cost;result=order.slice();return}
    const a=points[i];
    for(let j=0;j<ends.length;j++){
      if(order.includes(j))continue;
      const b=ends[j];
      let score=cost+Math.hypot(a[0]-b[0],a[1]-b[1])+((previous[i]??i)===j?0:19);
      for(let k=0;k<i;k++){
        const c=points[k],d=ends[order[k]];
        if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)score+=2000;
      }
      order.push(j);search(score);order.pop();
    }
  };
  search(0);
  return result;
}

// Keep callouts apart and on screen without moving their 3D anchors.
export function measure(nodes:ArrayLike<Element>){
  const elements=Array.from(nodes) as HTMLElement[];
  for(const el of elements)if(el.hidden)el.hidden=false;
  return elements.map(el=>el.offsetWidth*.5);
}
export function layout(el:HTMLElement,w:number,h:number,x:number,y:number,px:number,py:number,boxes:XY[],pad=34,size=el.offsetWidth*.5){
  x=clamp(x,size+7,w-size-7);
  y=clamp(y,pad+17,h-pad-18);
  for(let i=0;i<12&&boxes.some(([a,b])=>Math.abs(a-x)<size*2+4&&Math.abs(b-y)<30);i++)
    y=clamp(y+(y<h*.52?31:-31),pad+17,h-pad-18);
  boxes.push([x,y]);position(el,x,y);leader(el,px-x,py-y);
}
