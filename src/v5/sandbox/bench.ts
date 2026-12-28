import {safeRead,safeWrite} from "./storage";
import {limits} from "../design/selector";
import {replacePart} from "./stock";
import {fluids,service,supplies,type Supply} from "./life";
import {accrue,cleanExposure} from "./age";
import type {Span} from "./season";
import {usedBike} from "./secondhand";
import {HandLoad,suspensionContact} from "./response";
import {Blueprint} from "./breakdown";
import {quick,sealed} from "../equipment/plans";
import {mechanical} from "../../data/assembly";
import {checked} from "../design/project";
import type {Studio} from "../design/studio";
import type {Design} from "../design/geometry";
import {clamp} from "../physics";
import {feedback,setFeedback,stopFeedback} from "../../ui/benchFeedback";
import {initialBuild,refit} from "./rebuild";
import {effects,fresh,world,checkedState,hostInTray,parked,ridingSetup,type State,type World} from "./state";
import {grip,sideOf,type Category,type Grip,type Tool} from "./kit";
import {fault,operate,report,type Result,type Stroke} from "./operations";

export type Drawer="jobs"|"assembly"|"shelf"|"share"|"import"|"exam"|"care"|"tools"|"parts"|"snapshots"|"tray"|"settings"|"details"|"issues";
export type Save={drawing:Design;state:State};
type Card=Save&{name:string;time:number};
type File={current:Save;cards:Card[]};
const copy=(state:State):State=>structuredClone(state);
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function equivalent(w:World,d:Design){
  return d.spokes===w.d.spokes&&d.bars===w.d.bars&&d.suspension===w.d.suspension&&d.rack===w.d.rack&&
    equal(d.cogs,w.d.cogs)&&!!d.load===!!w.d.load&&!!d.balance===!!w.d.balance;
}
export class FreeBench{
  w:World;
  s:State;
  key:string;
  cards:Card[]=[];
  history:Save[]=[];
  future:Save[]=[];
  grip:Grip=grip("hand");
  sizes:Partial<Record<Tool,number>>={};
  category:Category="常用";
  selected="";
  incoming="";
  get guest(){return this.owner.access?.visiting}
  get order(){return this.guest?.origin.order}
  spare="";
  isolated="";
  compare="";
  layer?:Drawer;
  text=true;
  sound=false;
  haptic=false;
  labels=true;
  written=true;
  spoke=0;
  indicator=0;
  result?:Result;
  origin?:State;
  amount=0;
  reach=1;
  revision=0;
  shock=0;
  until=0;
  shake=0;
  rotate=0;
  moved=0;
  held=false;
  private dropFrom=0;
  get dropPosition(){
    if(this.held||this.result?.feel!=="press"||!(this.selected==="dropRemote"||this.selected==="saddle"))return this.s.drop;
    const u=this.shake;
    return this.s.drop+(this.dropFrom-this.s.drop)*u*u*(3-2*u);
  }
  focus=(_id:string,_fit=true)=>{};
  exploded?:Blueprint;
  explore(from=this.selected){
    this.cancel();this.layer=undefined;
    this.owner.spring=this.owner.spinning=false;
    this.exploded=new Blueprint(this,from);this.owner.change();
  }
  collapse(target?:string){
    this.exploded=undefined;
    if(target)this.select(target,true);else this.touch();
  }
  private config;
  constructor(readonly owner:Studio){
    const slots=owner.b.config.plan!.slots;
    this.config={dropper:slots["slot.seatpost"]==="dropper_post_internal",quick:slots["slot.wheelset"]===quick,mechanical:slots["slot.brakes"]===mechanical,
      sealed:slots["slot.wheelset"]===sealed,coil:owner.b.s.coil,kit:owner.b.config.plan!.kit,rings:owner.b.gear?.rings.slice()};
    this.w=this.create(owner.drawing);
    this.key=owner.key.replace("/draw/v1/","/bench/v1/");
    const start=this.guest?.origin;
    this.s=checkedState(this.w,start?.state)??initialBuild(this.w,owner.gear,owner.b.config.tune??{});
    try{
      const raw=JSON.parse(safeRead(this.key)??"null") as File|null;
      const prev=raw&&checked(raw.current?.drawing,this.config.quick,this.config.rings);
      if(prev&&equivalent(this.w,prev)){
        const data=checkedState(this.w,raw!.current.state);
        if(data)this.s=data;
      }
      const items=Array.isArray(raw?.cards)?raw.cards:[];
      for(const card of items.slice(0,10)){
        const drawing=checked(card?.drawing,this.config.quick,this.config.rings);
        if(!drawing||typeof card.name!=="string"||!Number.isFinite(card.time))continue;
        const state=checkedState(this.create(drawing),card.state);
        if(state)this.cards.push({drawing,state,name:card.name.slice(0,26),time:card.time});
      }
    }catch{this.written=false}
    this.sync();
  }
  create(d:Design){return world(d,this.owner.b.s,this.config)}
  get rotatable(){
    return /Rebound|forkPreload/.test(this.selected)||this.w.bolts.has(this.selected)||this.selected.endsWith('Nut')||["barrel","H","L","B","driver","cassette"].includes(this.selected)||
      ["hex","driver","star","wrench","socket","nipple","torque"].includes(this.grip.tool);
  }
  get context(){return this.w.parts.get(this.selected)}
  get cut(){
    const id=this.selected,cut=this.context?.cut;
    if(cut==="hub"&&!["driver","cassette","lockring","rearHub","rearWheel"].includes(id))return;
    if(cut==="chain"&&!/^(chain|quickLink|chainring|carrier|cog\d+|innerRing|upperPulley|lowerPulley)$/.test(id))return;
    return cut;
  }
  get notices(){return effects(this.w,this.s)}
  get current():Save{return {drawing:this.w.d,state:copy(this.s)}}
  readonly deflection=new HandLoad();
  // A slow render can cross the deadline after tick() has sampled it.
  // Draw the terminal state once before returning the renderer to idle.
  get active(){return this.shake>0||performance.now()<this.until||this.deflection.moving||this.held&&this.result?.feel==="press"}
  tick(dt:number){
    const sweep=this.selected==="frontHose"&&this.result?.feel==="press";
    this.shake=clamp((this.until-performance.now())/(sweep?1600:340),0,1);
    const pressing=this.result?.feel==="press"&&(this.held||this.shake>0);
    const strength=this.held?Math.abs(this.amount):Math.abs(this.amount)*Math.min(1,this.shake*1.7);
    this.deflection.step(this.w,this.s,dt,pressing?suspensionContact(this.selected):undefined,strength);
    if(sweep){
      const q=this.held?clamp(this.amount,0,1):Math.sin(this.shake*Math.PI)**2;
      this.deflection.front.q=this.owner.strokeMM*q/1000;
      this.deflection.front.v=0;
    }
  }
  get setup(){return ridingSetup(this.w,this.s)}
  get pad(){return this.held?Math.min(1,Math.abs(this.amount)):this.shake}
  private sync(){
    this.owner.gear=this.s.gear;
    this.owner.turns=this.s.turns;
    this.revision++;
  }
  save(){
    try{
      const file:File={current:this.current,cards:this.cards};
      this.written=safeWrite(this.key,JSON.stringify(file));
    }catch{this.written=false}
  }
  setSound(sound:boolean,haptic:boolean){
    this.sound=sound;this.haptic=haptic;setFeedback(sound,haptic);feedback("click");this.touch();
  }
  touch(){this.owner.change()}
  draw(){this.sync();this.touch()}
  open(layer:Drawer){
    if(this.owner.mode!=="free")this.owner.go("free");
    if(this.exploded)this.collapse();
    this.layer=undefined;this.toggle(layer);
  }
  toggle(layer?:Drawer){
    if(layer&&["care","snapshots","jobs","assembly","share","import","shelf","exam"].includes(layer)){this.owner.spinning=false;this.cancel()}
    this.layer=this.layer===layer?undefined:layer;this.touch();
  }
  select(id:string,fit=false){
    if(!this.w.parts.has(id))return;
    this.cancel();
    this.selected=id;this.result=undefined;this.spare="";
    const off=hostInTray(this.w,this.s,id);
    if(this.isolated&&id!==this.isolated&&!off)this.isolated="";
    if(off)this.isolated=off;
    this.layer=undefined;
    if(this.context)this.owner.zone=this.context.zone;
    if(fit||off)this.focus(id,true);
    this.touch();
  }
  resetSelection(){
    this.cancel();this.selected=this.spare=this.isolated=this.compare="";this.layer=undefined;
    this.result=undefined;this.focus("");this.touch();
  }
  take(tool:Tool){
    this.cancel();
    const last=this.grip.tool;
    this.grip=grip(tool,this.sizes[tool],this.grip.limit);
    this.amount=this.shake=0;
    this.layer=undefined;this.result=undefined;
    if(tool!=="hand")this.spare="";
    if(tool==="pliers"&&this.selected==="quickLink"||
        (tool==="cutters"||tool==="hoseTool"||last==="cutters"||last==="hoseTool")&&/Cable|Hose/.test(this.selected)||
        this.selected==="chain"&&["oil","wash","breaker","chainGauge","pliers"].includes(tool)||
        tool==="hangerGauge"&&this.selected==="hanger"||tool==="bleed"&&this.selected.endsWith("Caliper")||
        (tool==="tension"||tool==="nipple")&&/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(this.selected))this.focus(this.selected);
    feedback("click",.47);this.touch();
  }
  size(size:number){this.sizes[this.grip.tool]=size;this.grip.size=size;this.result=undefined;this.touch()}
  stroke(id:string,amount:number,action?:Stroke["action"],source?:string,live=false){
    if(!this.w.parts.has(id))return;
    if(this.origin&&!live)this.cancel();
    const previous=this.origin??this.s,after=copy(previous);
    const r=operate(this.w,after,id,this.grip,{amount,action,source,spoke:this.spoke});
    this.selected=id;
    this.amount=amount;
    if(live){
      this.s=after;this.held=true;
      if(this.result?.feel!==r.feel)feedback(r.fault?"knock":"click",.55);
      this.result=r;
      this.draw();return;
    }
    this.process(previous,after,r);
  }
  begin(id:string){
    this.cancel();this.origin=copy(this.s);this.amount=0;
    this.selected=id;this.layer=undefined;this.held=true;this.result=undefined;this.touch();
  }
  preview(t:number,action?:Stroke["action"]){if(this.origin)this.stroke(this.selected,t,action,undefined,true)}
  commit(){
    if(!this.origin)return;
    const b=this.origin;this.origin=undefined;
    this.process(b,this.s,this.result??report(""));
  }
  cancel(){
    if(this.origin){this.s=this.origin;this.origin=undefined;this.held=false;this.amount=0;this.sync()}
  }
  private process(before:State,after:State,r:Result){
    this.dropFrom=this.held?after.drop:before.drop;
    this.held=false;
    if(!equal(before,after)){
      this.history.push({drawing:this.w.d,state:copy(before)});
      if(this.history.length>100)this.history.shift();
      this.future.length=0;
      this.s=after;this.owner.trial=undefined;this.save();
    }else this.s=before;
    if(r.part)this.selected=r.part;
    if(before.open!==after.open||before.cut!==after.cut||before.staged!==after.staged){
      this.owner.spinning=false;
      if((this.selected==="chain"||this.selected==="quickLink")&&!this.isolated)this.focus(this.selected);
    }
    if(r.fault&&this.selected.endsWith("Wheel")&&parked(this.s,this.selected)&&this.s[sideOf(this.selected)].travel>=1){
      this.selected=sideOf(this.selected)+"Caliper";this.focus(this.selected);
    }
    if(r.feel==="seat"||!parked(this.s,this.spare))this.spare="";
    // Installing e.g. a cartridge into an already removed wheel must
    // return to that wheel, not a hidden anchor at the empty dropout.
    if(this.isolated&&!parked(this.s,this.isolated)){
      this.isolated=hostInTray(this.w,this.s,this.selected)??"";
      this.focus(this.isolated?this.selected:"");
    }
    if(this.selected&&parked(this.s,this.selected)&&!parked(before,this.selected)){
      this.spare="";this.layer="tray";this.selected="";
    }
    this.response(r);
  }
  response(r:Result){
    this.result=r;this.shake=1;this.until=performance.now()+(this.selected==="frontHose"&&r.feel==="press"?1600:340);
    if(this.sound||this.haptic)feedback(r.fault?"knock":r.feel==="flow"?"brake":r.feel==="spin"?"shift":"click",r.fault?.9:.7);
    this.draw();
  }
  install(source:string,target=source){this.stroke(target,1,"install",source)}
  isolate(id:string){
    this.isolated=id;this.layer=undefined;this.spare="";
    if(id)this.select(id,true);else this.resetSelection();
  }
  pickup(id:string){
    this.take("hand");this.spare=id;this.selected=id;this.isolated="";this.focus("");this.touch();
  }
  placeInTray(id:string,x:number,y:number){
    if(!this.s.tray[id])return;
    const after=copy(this.s);Object.assign(after.tray[id],{x:clamp(x,7,93),y:clamp(y,10,90)});
    this.process(this.s,after,report("","free"));
  }
  changeRing(){
    const next=copy(this.s);
    const result=operate(this.w,next,"leftShift",grip("hand"),{amount:next.small?1:-1});
    this.process(this.s,next,result);
  }
  shift(i:number){
    const next=copy(this.s);
    const a=this.setup,{min,max}=limits(next,this.w.d.cogs.length-1);
    next.aim=clamp(a.canShiftRear?i:0,min,max);
    this.process(this.s,next,next.aim===i?report(""):fault(a.canShiftRear?"拨体已抵到限位。":"钢索没有传递拉力。"));
  }
  undo(reverse=false){
    this.cancel();
    const q=reverse?this.future:this.history;
    const prev=q.pop();if(!prev)return;
    (reverse?this.history:this.future).push(this.current);
    this.restore(prev);
  }
  private restore(saved:Save){
    const split=this.s.open&&!this.s.staged||this.s.cut;
    this.cancel();this.deflection.clear();this.s=copy(saved.state);
    if(split!==(this.s.open&&!this.s.staged||this.s.cut)&&(this.selected==="chain"||this.selected==="quickLink"))this.focus(this.selected);
    if(this.w.d!==saved.drawing){
      this.w=this.create(saved.drawing);this.owner.replaceDrawing(saved.drawing);
    }
    this.owner.trial=undefined;this.owner.spinning=false;
    if(!this.w.parts.has(this.selected)||parked(this.s,this.selected))this.selected="";
    if(this.isolated&&!hostInTray(this.w,this.s,this.isolated)){this.isolated="";this.focus("")}
    this.spare="";this.result=undefined;
    this.save();this.draw();
  }
  snapshot(name:string){
    const card={...this.current,name:name.trim().slice(0,26)||"存档 "+(this.cards.length+1),time:Date.now()};
    this.cards.unshift(card);this.cards.length=Math.min(this.cards.length,10);
    this.save();this.touch();
  }
  forget(i:number){this.cards.splice(i,1);this.save();this.touch()}
  load(saved:Save){
    this.history.push(this.current);this.future.length=0;
    this.layer=undefined;this.selected=this.isolated=this.compare="";this.restore(saved);this.focus("");
  }
  renew(id:string,index=-1){
    this.cancel();
    const next=copy(this.s);
    const r=replacePart(this.w,next,id,index);
    this.process(this.s,next,r);
  }
  refill(only?:Supply|"clips"){
    const next=copy(this.s);
    for(const k of fluids)if(!only||k===only)next.life.stock[k]=supplies[k][2];
    if(!only||only==="clips")next.life.clips=5;
    const item=only==="clips"?"备用快扣":only?supplies[only][0]:"全部耗材";
    service(next.life,"补给",item);
    this.process(this.s,next,report(item+" · 已补足"));
  }
  discard(index:number){
    const next=copy(this.s);
    const old=next.life.bin.splice(index,1)[0];
    if(!old)return;
    service(next.life,"回收旧件",this.w.parts.get(old.id)!.name);
    this.process(this.s,next,report("已回收","seat"));
  }
  applyPeriod(period:Span){
    if(period.run<=0||period.old.km!==this.s.life.km||!checkedState(this.w,period.s))return false;
    this.cancel();this.owner.spinning=false;
    this.process(this.s,copy(period.s),report("累计行程 "+period.run.toFixed(1)+" km","measure"));
    return true;
  }
  rest(minutes:number){
    const next=copy(this.s);
    accrue(this.w,next,{...cleanExposure(),seconds:minutes*60});
    service(next.life,"静置 "+minutes+" min","整车");
    this.process(this.s,next,report("静置 "+minutes+" min","measure"));
  }
  bringIn(index:number){
    if(this.order)return;
    if(this.cards.length<10)this.snapshot("接车前 · "+this.s.life.km.toFixed(1)+" km");
    this.load({drawing:this.w.d,state:usedBike(this.w,index,this.owner.gear)});
  }
  newBuild(){
    const original=this.guest?.origin;
    if(original?.order)this.load({drawing:original.drawing,state:copy(original.state)});
    else this.load({drawing:this.w.d,state:fresh(this.w,this.owner.gear)});
  }
  reconfigure(drawing:Design,previous?:State){
    if(drawing===this.w.d&&!previous)return;
    const before=this.w,state=this.s;
    this.w=this.create(drawing);
    this.s=previous?copy(previous):refit(before,this.w,state,this.owner.gear);this.spoke=Math.min(drawing.spokes-1,this.spoke);
    if(!this.w.parts.has(this.selected))this.selected="";
    this.isolated=this.spare="";this.layer=undefined;this.result=undefined;
    this.sync();this.save();
  }
  settle(){
    this.cancel();this.deflection.clear();this.s.turns=this.owner.turns;this.s.gear=this.owner.gear;
    this.layer=undefined;this.isolated=this.spare="";this.save();
  }
  dispose(){this.cancel();if(this.sound||this.haptic)stopFeedback();this.save()}
}
