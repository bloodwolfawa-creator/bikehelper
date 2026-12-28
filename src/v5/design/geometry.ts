import {clamp} from "../physics";
import {axleSpec} from "./standards";
import {gearStep} from "./gearStack";
import {pitchLength,type Wheel} from "../garage/train";

export const zones={frame:"车架",wheel:"轮组",drive:"传动",link:"悬架",cockpit:"操控",rack:"装载"};
export type Zone=keyof typeof zones;
export const cuts={hub:"塔基",brake:"液压刹车",shock:"避震器",bearing:"轴承",chain:"链条"};
export type Cut=keyof typeof cuts;
export const mapCut:Record<Zone,Cut>={frame:"bearing",wheel:"hub",drive:"chain",link:"shock",cockpit:"brake",rack:"bearing"};
export const colors=["#018982","#e15832","#243f60","#bb8f37","#9074d1","#daebe9","#29373e"];
export const rims=[406,451,507,559,584,622,635];
export const presets={
  "单速":[18],"公路":[11,12,13,14,15,17,19,21,24,27,30,34],
  "林道":[10,12,14,16,18,21,24,28,33,39,45,51],"旅行":[11,13,15,18,21,24,28,32,37,42],
};
// [caption, minimum, maximum, step, unit]. All dimensions are in mm.
export const fields={
  wheelbase:["轴距",800,1480,1,"mm"],reach:["前伸量 Reach",275,590,1,"mm"],
  stack:["堆高 Stack",370,780,1,"mm"],bb:["五通高度",165,475,1,"mm"],
  head:["头管角",52,88,.1,"°"],seat:["座管角",55,90,.1,"°"],
  seatTube:["座管长度",270,620,1,"mm"],saddle:["鞍座高度",400,925,1,"mm"],
  rim:["轮圈直径",406,635,1,"mm"],depth:["框高",12,105,1,"mm"],
  width:["胎宽",20,105,1,"mm"],spokes:["辐条数",12,48,4,"根"],cross:["交叉编法",0,5,1,"交叉"],
  ring:["牙盘",20,68,1,"T"],crank:["曲柄长度",125,205,1,"mm"],
  links:["链条长度",64,190,2,"节"],
  pivotX:["主转轴前移",-65,78,1,"mm"],pivotY:["主转轴高度",18,145,1,"mm"],
  rocker:["摇臂长度",52,134,1,"mm"],eye:["后胆上支点",32,105,1,"mm"],
  mount:["后胆下支点",42,190,1,"mm"],offset:["前叉偏移量",0,110,1,"mm"],
  bar:["车把宽度",280,960,5,"mm"],stem:["把立长度",15,180,1,"mm"],rise:["把立仰角",-32,48,1,"°"],
  rackX:["货架前移",-235,155,1,"mm"],rackY:["货架净高",-55,240,1,"mm"],
  rackLength:["平台长度",190,510,1,"mm"],anchor:["固定点位置",0,85,1,"%"],
  load:["总载荷",0,45,.5,"kg"],frontLoad:["前部占比",0,100,1,"%"],balance:["后包右侧占比",0,100,1,"%"],
} as const;
export type Key=keyof typeof fields;
export type Design=Record<Key,number>&{
  suspension:"full"|"front"|"rigid";bars:"drop"|"flat";rack:"none"|"stay"|"post";
  auto:boolean;paint:string;cogs:number[];
};
export type XY=[number,number];
export const rad=Math.PI/180;
export const pitch=12.7;
export const gearR=(teeth:number)=>pitch/(2*Math.sin(Math.PI/teeth));
export const plus=([x,y]:XY,[a,b]:XY):XY=>[x+a,y+b];
export const minus=([x,y]:XY,[a,b]:XY):XY=>[x-a,y-b];
export const ray=([x,y]:XY,a:number,l:number):XY=>[x+l*Math.cos(a),y+l*Math.sin(a)];
export const length=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const along=([x,y]:XY,[a,b]:XY,t:number):XY=>[x+t*(a-x),y+t*(b-y)];
export function validValue(k:Key,n:number){
  const [,lo,hi,step]=fields[k];
  if(!Number.isFinite(n))return lo;
  if(k==="rim")return rims.reduce((a,v)=>Math.abs(v-n)<Math.abs(a-n)?v:a);
  return +clamp(lo+Math.round((n-lo)/step)*step,lo,hi).toFixed(1);
}
export function parseCogs(input:string){
  if(/[-,，、/·]\s*[-,，、/·]/.test(input))return;
  const values=input.trim().split(/[\s,，、/·-]+/);
  if(values.length>14||!values.every(v=>/^\d{1,2}$/.test(v)))return;
  const list=values.map(Number);
  if(list.every((v,i)=>v>=9&&v<=60&&(!i||v>list[i-1])))return list;
}

// The rear centre is a dependent dimension. This keeps the front axle
// exactly one specified offset (normal to the steering axis) ahead of it.
export function datums(d:Design){
  const r=d.rim/2+d.width,head=d.head*rad,seat=(180-d.seat)*rad;
  const front:XY=[d.wheelbase,r],rear:XY=[0,r];
  const rise=d.stack+d.bb-r;
  const bb:XY=[d.wheelbase-d.reach-(d.offset+rise*Math.cos(head))/Math.sin(head),d.bb];
  const top=plus(bb,[d.reach,d.stack]),tube=ray(bb,seat,d.seatTube),saddle=ray(bb,seat,d.saddle);
  const crown=ray(top,-head,d.bars==="drop"?131:102);
  const stem=ray(top,-head,-48),bar=ray(stem,d.rise*rad,d.stem);
  const pivot=plus(bb,[d.pivotX,d.pivotY]),axis=ray(bb,seat,242);
  // Dimension the tab along the down tube. Its bore is above the
  // tube wall, never on the centre line of the tube itself.
  const down=ray(crown,-head,-23),incline=Math.atan2(down[1]-bb[1],down[0]-bb[0]);
  const mountSeat=along(bb,down,d.mount/Math.max(40,down[0]-bb[0]));
  const foot=ray(mountSeat,incline+Math.PI/2,d.bars==="drop"?44:48);
  const deck:XY=[d.rackX,r*2+d.rackY];
  const trail=(r*Math.cos(head)-d.offset)/Math.sin(head);
  return {bb,head,seat,front,rear,top,tube,saddle,crown,stem,bar,pivot,axis,foot,down,mountSeat,incline,deck,r,trail};
}
export type Datums=ReturnType<typeof datums>;
export const forkStroke=(d:Design,coil=false)=>d.suspension==="rigid"?0:coil?100:120;
export function forkLength(d:Design,g=datums(d)){
  const hand=ray(g.crown,-g.head,28),shoulder=ray(hand,Math.PI/2-g.head,d.offset);
  const shaft=length(g.front,shoulder);
  return {hand,shoulder,shaft,slider:Math.max(30,shaft-150)};
}

// Separate outboard pivots leave the entire swept rim and spoke disc free.
export function linkSpacing(d:Design){
  const joint=Math.max(44,d.width*.5+10),tip=Math.max(37,d.width*.5+9);
  return {joint,tip,shoulder:12,bolt:22};
}
// Lay out stays on the outside of the spoke and tyre envelopes; sweep the
// dropout outboard first so the chain passes between the stays intact.
export function stays(d:Design,g:Datums,xt:XY){
  const soft=d.suspension==="full";
  const hinge=soft?g.pivot:g.bb;
  const trim=(a:XY,b:XY,mm:number)=>along(a,b,Math.min(.44,mm/Math.max(1,length(a,b))));
  const relief=plus(along(g.rear,hinge,.49),[0,soft?-34:-18]);
  const bend=plus(along(g.rear,hinge,.785),[0,soft?-17:-10]);
  const span=d.width*.5+15;
  const seatAt=(t:number,z:number)=>[...along(g.rear,xt,t),z] as [number,number,number];
  const lower:[number,number,number][]=[
    [...trim(g.rear,relief,12),76],[...relief,Math.max(51,span)],[...bend,span],[...trim(hinge,bend,soft?12:24),soft?23:27]];
  const upper:[number,number,number][]=soft?[
    [...trim(g.rear,xt,10),83],seatAt(.27,87),seatAt(.64,72),[...trim(xt,g.rear,9),linkSpacing(d).joint]]:[
    [...trim(g.rear,xt,10),83],seatAt(.18,87),seatAt(.48,64),seatAt(.78,span),[...trim(xt,g.rear,9),16]];
  const arch=(t:number,h:number,z:number)=>[...plus(along(xt,hinge,t),[0,h]),z] as [number,number,number];
  const strut:[number,number,number][]=[
    [...trim(xt,hinge,10),linkSpacing(d).joint],arch(.33,36,span),arch(.54,41,span),arch(.73,31,25),[...trim(hinge,xt,11),23]];
  return {lower,upper,strut};
}
// Single-pivot swingarm driving a two-arm bell crank via a dog bone.
// The link length is cut at rest, then closed by intersecting circles.
export function linkage(d:Design,g=datums(d)){
  const {rear,pivot,axis,foot,bb}=g;
  const arm=length(pivot,rear);
  const ear=plus(along(pivot,rear,.55),[0,112]);
  const coeff=minus(ear,pivot);
  const base=Math.asin(clamp((rear[1]-pivot[1])/Math.max(1,arm),-1,1));
  const link=length(ear,ray(axis,174*rad,d.rocker));
  function pose(travel:number){
    const sy=rear[1]+travel-pivot[1];
    const a=base-Math.asin(clamp(sy/Math.max(1,arm),-1,1));
    const x:XY=[pivot[0]-Math.sqrt(Math.max(0,arm*arm-sy*sy)),rear[1]+travel];
    const joint=plus(pivot,[coeff[0]*Math.cos(a)-coeff[1]*Math.sin(a),coeff[1]*Math.cos(a)+coeff[0]*Math.sin(a)]);
    const L=length(axis,joint),[dx,dy]=minus(joint,axis);
    const cos=(L*L+d.rocker**2-link**2)/Math.max(.001,2*L*d.rocker);
    const angle=Math.atan2(dy,dx)-Math.acos(clamp(cos,-1,1));
    const tip=ray(axis,angle,d.rocker),eye=ray(axis,angle-122*rad,d.eye);
    return {x,joint,tip,eye,travel,shock:length(eye,foot),stay:length(x,bb),
      closed:Math.abs(cos)<=1&&Math.abs(sy)<=arm&&pivot[0]>rear[0]};
  }
  const home=pose(0);
  function sample(mm:number){
    const t=clamp(mm,0,120),p=pose(t);
    const ratio=(pose(Math.max(0,t-.5)).shock-pose(Math.min(120,t+.5)).shock)/(t<.5?.5+t:t>119.5?120.5-t:1);
    return {...p,compression:home.shock-p.shock,ratio,leverage:1/Math.max(.025,ratio)};
  }
  return {pose,sample,home,link};
}

export const cogZ=(i:number,n:number,offset=0)=>n===1?53:67+offset-i*gearStep(n);
// A reverse-wrap guide and a swinging cage take up the spare chain.
// Each candidate uses the same pitch line as the rendered links.
export function ringsFor(d:Design,rings:number[]=[]){
  const stock=[...new Set(rings)].sort((a,b)=>b-a);
  if(stock.length<2||d.cogs.length===1)return [d.ring];
  const gap=Math.min(18,stock[0]-stock.at(-1)!);
  // Preserve the nominal tooth difference when a stock double is resized.
  const outer=d.ring===stock.at(-1)?stock[0]:d.ring;
  return outer-gap>=20?[outer,outer-gap]:[outer];
}
// Cage travel in degrees from plumb. Keep both plates below the
// outgoing upper chain and leave wrap on the reverse guide.
export const cageReturn=-76;
export const pulleySize=(d:Pick<Design,"cogs">)=>d.cogs.length===1?12:
  d.cogs.length===12&&d.cogs[0]===10&&d.cogs.at(-1)!>=45?13:d.cogs.at(-1)!<=34?11:12;
export type GuidePose={error:number;tilt:number;offset:number};
const normalGuide:GuidePose={error:0,tilt:0,offset:0};
export function upperCentre(rear:XY,cog:number,gap=10,pulley=12):XY{
  const reach=gearR(cog)+gearR(pulley)+gap;
  const dx=-29+(cog-10)*.67;
  return plus(rear,[dx,-Math.sqrt(Math.max(0,reach*reach-dx*dx))]);
}
// Beyond the tangent the guide would stop touching the chain. The
// mathematical wrapped length jumps by an entire turn there.
function cageStop(cog:number,pulley:number,offset=0){
  const [x,y]=upperCentre([0,0],cog,Math.max(1,10+offset),pulley);
  const angle=Math.atan2(y,x)+Math.asin((gearR(cog)+gearR(pulley))/Math.hypot(x,y));
  return Math.min(73,(angle+Math.asin(2*gearR(pulley)/114))/rad+85);
}
export function chainPath(d:Design,bb:XY,rear:XY,cog:number,cage:number,z:number,ring=d.ring,ringZ=54,pose:GuidePose=normalGuide):Wheel[]{
  const r=gearR(cog),[x,y]=rear;
  const n=pulleySize(d),p=gearR(n);
  const guide=upperCentre(rear,cog,Math.max(1,10+pose.offset),n),angle=(cage-90)*rad;
  const dx=114*Math.cos(angle),plane=z-pose.error;
  return [[...bb,ringZ,gearR(ring)],[x,y,z,r],[...guide,plane,-p],
    [guide[0]+dx*Math.cos(pose.tilt),guide[1]+114*Math.sin(angle),plane-dx*Math.sin(pose.tilt),p]];
}
export function chainLimits(d:Design,g:Datums,axle:XY,qr=d.rim===584,rings?:number[]){
  const offset=axleSpec(d,qr,false).offset;
  const spans=ringsFor(d,rings).flatMap((ring,j)=>d.cogs.map((t,i)=>{
    const n=(a:number)=>pitchLength(chainPath(d,g.bb,axle,t,a,cogZ(i,d.cogs.length,offset),ring,54-7.5*j))/pitch;
    return {min:n(cageStop(t,pulleySize(d))),max:n(cageReturn)};
  }));
  return {min:Math.max(...spans.map(p=>p.min)),max:Math.min(...spans.map(p=>p.max))};
}
export function tensioner(d:Design,g:Datums,axle:XY,cog:number,z:number,ring=d.ring,ringZ=54,shorten=0,pose:GuidePose=normalGuide){
  let lo=cageReturn,hi=cageStop(cog,pulleySize(d),pose.offset);
  for(let i=0;i<12;i++){
    const a=(lo+hi)/2,path=chainPath(d,g.bb,axle,cog,a,z,ring,ringZ,pose);
    if(pitchLength(path)>pitch*d.links-shorten)lo=a;else hi=a;
  }
  const path=chainPath(d,g.bb,axle,cog,(lo+hi)/2,z,ring,ringZ,pose);
  return {path,slack:pitch*d.links-shorten-pitchLength(path)};
}
export function matched(d:Design,qr=d.rim===584,rings?:number[]){
  const g=datums(d),limits=chainLimits(d,g,g.rear,qr,rings),range=[limits];
  if(d.suspension==="full"){
    const k=linkage(d,g);
    for(const travel of [40,80,120])range.push(chainLimits(d,g,k.pose(travel).x,qr,rings));
  }
  const min=2*Math.ceil(Math.max(...range.map(l=>l.min))/2),max=2*Math.floor(Math.min(...range.map(l=>l.max))/2);
  const recommended=validValue("links",min<=max?Math.round((min+max)/4)*2:min);
  return {min,max,recommended};
}
export const autoSize=(d:Design,qr=d.rim===584,rings?:number[])=>d.auto?{...d,links:matched(d,qr,rings).recommended}:d;
