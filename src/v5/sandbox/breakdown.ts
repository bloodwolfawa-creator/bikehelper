import {hostInTray,type World} from "./state";
import type {FreeBench} from "./bench";
import type {Zone} from "../design/geometry";
import type {XYZ} from "../design/art";

// A unit here is an actual separable service assembly. A selection point
// (tube valve, riveted lever paddle, welded stay) need not be a unit.
export const plates={
  body:["车架与座组","frame"],head:["碗组与把立","cockpit"],bar:["车把与操纵件","cockpit"],
  fork:["前叉","link"],shock:["后悬架","link"],front:["前轮","wheel"],rear:["后轮","wheel"],
  frontBrake:["前制动","brake"],rearBrake:["后制动","brake"],driver:["飞轮与塔基","drive"],
  shift:["后拨与导轮","drive"],frontShift:["前拨","drive"],chain:["链条与快扣","chain"],cranks:["曲柄与中轴","drive"],cables:["管线","cockpit"],load:["装载与附件","rack"],
} as const;
export type Plate=keyof typeof plates;
export type Piece={id:string;name:string;size?:string;plate:Plate;cut?:string;zone:Zone;onTray?:string};
export const names=(id:Plate)=>plates[id][0];

export function solid(w:World,id:string){
  const side=id.startsWith("front")?"front":"rear";
  if(id==="frame"||id==="linkMount"||id==="swing"&&w.d.suspension!=="full")return "frame";
  if(id==="lowers"&&w.d.suspension==="rigid"||id==="airValve")return "fork";
  if(id==="forkLock"||id==="forkPreload")return "fork";
  if(id==="forkRebound")return "rightFoot";
  if(id==="shockValve"||id==="shockRebound")return "shock";
  if(id==="rightArm")return "crank";
  if(id==="fdGuard")return "fd";
  if(id==="shifter"&&w.d.bars==="drop")return "rearLever";
  if(id==="leftShift"&&w.d.bars==="drop")return "frontLever";
  if(id===side+"Valve"&&!w.build.sealed)return side+"Tube";
  if(id===side+"Block")return "";
  if(id===side+"Wheel"||id===side+"Spokes"||id===side+"Pads"||id==="cassette")return "";
  return id;
}
export function plateOf(w:World,id:string):Plate{
  const part=w.parts.get(id)!;
  if(part.zone==="rack")return "load";
  if(id==="dropWire"||/Hose$|Cable$/.test(id))return "cables";
  if(/dropRemote|dropAnchor|remoteBolt|Lever|Hood|Band|Plug|^leftGrip|^rightGrip|^bar$|^barrel$|^shifter$|^leftShift$|riggerBolt/.test(id))return "bar";
  if(part.zone==="cockpit")return "head";
  if(part.zone==="wheel"){
    const front=id.startsWith("front");
    if(/Caliper|Block|Pads|PadPin|Outboard|Inboard|PadSpring|InPad|Union|Rotor|DiscBolt/.test(id))return front?"frontBrake":"rearBrake";
    return front?"front":"rear";
  }
  if(part.zone==="link")return /fork|lowers|^(left|right)Foot|airValve/.test(id)?"fork":"shock";
  if(id==="swing"&&w.d.suspension==="full")return "shock";
  if(part.zone==="drive"){
    if(id==="chain"||id==="quickLink")return "chain";
    if(/^fd/.test(id))return "frontShift";
    if(/^(driver|cassette|lockring|carrier|cog|spacer)/.test(id))return "driver";
    if(/(Arm|Pedal|Cup)$|^(crank|chainring|innerRing|ringBolt|preload|safetyPlate|armPinch|bb)/.test(id))return "cranks";
    return "shift";
  }
  return "body";
}
export function specimen(w:World,id:string){
  const actual=solid(w,id);
  if(actual)return actual;
  if(id==="cassette")return w.outer.at(-1)!;
  const side=id.startsWith("front")?"front":"rear";
  return side+(id.endsWith("Spokes")?"Spoke0":id.endsWith("Pads")?"Outboard":id.endsWith("Block")?"Caliper":"Hub");
}
export function brokenDown(b:FreeBench){
  const {w,s}=b,items:Piece[]=[];
  for(const [id,p] of w.parts){
    if(solid(w,id)!==id)continue;
    const name=id==="crank"?"右曲柄 · 轴与盘爪":id==="frame"?"车架总成":
      id==="fork"&&w.d.suspension==="rigid"?"一体前叉":id==="carrier"?"铆合片组":p.name;
    items.push({id,name,size:p.size,zone:p.zone,plate:plateOf(w,id),cut:p.cut,onTray:hostInTray(w,s,id)});
  }
  // Keep the two matching spoke and nipple stations adjacent.
  for(const plate of ["front","rear"] as const){
    const index=items.filter(x=>x.plate===plate&&!/(Spoke|Nipple)\d+$/.test(x.id));
    const rays=items.filter(x=>x.plate===plate&&/(Spoke|Nipple)\d+$/.test(x.id));
    items.splice(0,items.length,...items.filter(x=>x.plate!==plate),...index,...rays);
  }
  return items;
}
export const overview:Record<Plate,XYZ>={
  body:[0,0,0],head:[156,401,0],bar:[333,442,140],fork:[383,27,0],shock:[-111,175,225],
  front:[492,-430,0],rear:[-510,-425,0],frontBrake:[650,23,-305],rearBrake:[-663,-12,-218],
  driver:[-686,-12,502],shift:[-172,-470,237],frontShift:[70,-150,498],chain:[-109,-216,212],cranks:[87,-407,305],cables:[0,131,-402],load:[-362,398,144],
};
export type Depth=1|2|3|4;
export class Blueprint{
  readonly list:Piece[];
  readonly sections:Plate[];
  level:Depth=1;
  part:string;
  spread=1;
  guides=true;
  labels=true;
  source=false;
  auto=false;
  page=0;
  capacity=10;
  width=0;
  height=0;
  last:Depth=3;
  flip=false;
  detail="";
  details=new Map<string,string[]>();
  inspect(name:string){this.detail=name;this.refresh()}
  constructor(readonly b:FreeBench,from:string){
    this.list=brokenDown(b);
    this.sections=(Object.keys(plates) as Plate[]).filter(k=>this.list.some(it=>it.plate===k));
    this.part=from&&b.w.parts.has(from)?specimen(b.w,from):"derailleur";
    if(from)this.level=2;
  }
  get piece(){return this.list.find(x=>x.id===this.part)??this.list[0]}
  get group(){return this.piece.plate}
  get items(){const group=this.group;return this.list.filter(x=>x.plate===group)}
  get index(){return this.items.findIndex(x=>x.id===this.piece.id)}
  get count(){return Math.ceil(this.items.length/this.capacity)}
  get cells(){return this.items.slice(this.page*this.capacity,(this.page+1)*this.capacity)}
  get space(){
    const width=this.width,height=this.height;
    const compact=height<=385,phone=width<=650;
    const top=compact?52:phone?102:80,bottom=compact?59:phone?121:105;
    const pad=phone?10:32;
    const columns=Math.max(2,Math.min(6,Math.floor((width-2*pad)/(phone?120:161))));
    const rows=Math.max(1,Math.min(4,Math.floor((height-top-bottom)/(compact?86:phone?110:133))));
    return {columns,rows,top,bottom,pad};
  }
  get grid(){
    const q=this.space,n=this.cells.length;
    const w=this.width-q.pad*2,h=this.height-q.top-q.bottom;
    let best=-Infinity,columns=q.columns,rows=q.rows;
    for(let x=1;x<=q.columns;x++){
      const y=Math.ceil(n/x);
      if(!y||y>q.rows)continue;
      const spare=x*y-n;
      const score=Math.min(w/x-25,h/y-39)*(1-.19*spare/n);
      if(score>best){columns=x;rows=y;best=score}
    }
    return {...q,columns,rows};
  }
  resize(w:number,h:number){
    this.width=w;this.height=h;
    const {columns,rows}=this.space;
    this.capacity=columns*rows;this.page=Math.floor(this.index/this.capacity);
  }
  refresh(){this.b.touch()}
  focus(id:string,depth:Depth=this.level){
    if(this.level!==4)this.last=this.level;
    this.source=false;this.auto=false;
    this.part=id;this.level=depth;this.detail="";
    this.page=Math.floor(this.index/this.capacity);
    if(depth!==1&&depth!==2||this.last!==depth)this.spread=1;
    this.refresh();
  }
  choose(k:Plate){
    const part=this.list.find(x=>x.plate===k)!;
    this.focus(part.id,this.level===1?2:this.level);
  }
  more(dir:number){
    if(this.level===1){
      const at=this.sections.indexOf(this.group);
      const p=this.sections[(at+dir+this.sections.length)%this.sections.length];
      this.part=this.list.find(x=>x.plate===p)!.id;this.refresh();return;
    }
    if(this.level===3){
      this.page=(this.page+dir+this.count)%this.count;
      this.part=this.cells[0].id;this.refresh();return;
    }
    const list=this.items;
    this.focus(list[(this.index+dir+list.length)%list.length].id);
  }
  back(){
    if(this.source){this.source=false;this.refresh();return}
    if(this.level===4){this.focus(this.part,this.last===4?3:this.last);return}
    if(this.level>1){this.focus(this.part,this.level===3?2:1);return}
    this.b.collapse();
  }
}
