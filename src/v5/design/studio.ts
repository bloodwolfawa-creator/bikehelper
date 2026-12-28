import {finishRefit} from "../sandbox/carry";
import {projectOf,type Access} from "../sandbox/vault";
import {RoadWear} from "../sandbox/age";
import {playAt} from "../sandbox/life";
import {drawOf,gapOf} from "./preload";
import {stemBolts} from "../sandbox/constraints";
import {held,capPosition,pedal,cableSpec,fluidSpec,type State} from "../sandbox/state";
import {quick} from "../equipment/plans";
import {mechanical} from "../../data/assembly";
import {nominal} from "./actuation";
import {FreeBench} from "../sandbox/bench";
import type {TestBike} from "../runtime";
import {clamp} from "../physics";
import {nearest,review,settings,Trial} from "./analysis";
import {gearR,forkStroke,matched,autoSize,cuts,datums,mapCut,validValue,type Cut,type Design,type Key,type Zone} from "./geometry";
import {parameters,type ForkKind,type Params,type Reading} from "./mechanisms";
import {openProject,projectKey,saveProject,starting,type Project} from "./project";

export type Mode="free"|"design"|"inside"|"ride";
export type Visit={mode:Mode;cut?:Cut;zone?:Zone;part?:string;exploded?:boolean};
export const group:Record<Zone,Key[]>={
  frame:["wheelbase","reach","stack","head","seat","bb","seatTube","saddle"],
  wheel:["depth","width","spokes","cross"],drive:["ring","crank","links"],
  link:["pivotX","pivotY","rocker","eye","mount"],
  cockpit:["bar","stem","rise","offset"],
  rack:["rackX","rackY","rackLength","anchor","load","frontLoad","balance"],
};
export const cutAt=(zone:Zone)=>mapCut[zone];

type Revision={drawing:Design;state?:State};
export class Studio{
  bench?:FreeBench;
  stock:Design;
  key:string;
  data:Project;
  review:ReturnType<typeof review>;
  datums:ReturnType<typeof datums>;
  gear:number;
  turns=0;
  spinning=false;
  stroke=0;
  spring=false;
  written=true;
  dims=true;
  compare=false;
  zone:Zone;
  current:Key="wheelbase";
  last?:{key:string;t:number};
  history:Revision[]=[];
  future:Revision[]=[];
  private stamp?:string;
  mode:Mode;
  cut:Cut;
  params:Params;
  clock=0;
  rate=1;
  active=true;
  labels=true;
  info:{state:string;readings:Reading[]}={state:"",readings:[]};
  trial?:Trial;
  parents:Mode[]=[];
  change=()=>{};
  camera=(_mode:string)=>{};
  paint=()=>{};
  get dropper(){return this.b.config.plan?.slots["slot.seatpost"]==="dropper_post_internal"}
  get quick(){return this.b.config.plan?.slots["slot.wheelset"]===quick}
  get strokeMM(){return forkStroke(this.drawing,this.b.s.coil)}
  // Pointer samples do not replace the installed bicycle, disturb loose parts
  // or write a project. Consume the latest valid dimension once per frame,
  // and create a single undoable fit at the end of the gesture.
  private adjusting?:Key;
  private requested?:number;
  temporary?:Design;
  get drawing(){return this.temporary??this.data.draft}
  beginDimension(key:Key){
    if(this.mode!=="design")return;
    if(this.adjusting!==undefined)this.endDimension();
    this.adjusting=key;this.current=key;this.last=undefined;
  }
  sampleDimension(){
    const key=this.adjusting,value=this.requested;
    if(!key||value===undefined)return;
    this.requested=undefined;
    const original=this.data.draft;
    const d={...original,[key]:value,...(key==="links"?{auto:false}:{})};
    const range=matched(d,this.quick,this.b.gear?.rings);
    if(d.auto)d.links=range.recommended;
    this.temporary=d;this.datums=datums(d);
    this.review=review(d,this.b.s.coil,this.quick,this.dropper,this.b.gear?.rings,range);
  }
  endDimension(cancel=false){
    const key=this.adjusting;
    if(!key)return;
    if(!cancel)this.sampleDimension();
    const d=this.temporary;
    this.requested=this.adjusting=this.temporary=undefined;
    if(!d)return;
    if(!cancel&&(d[key]!==this.drawing[key]||d.auto!==this.drawing.auto)){
      this.edit(d,key);this.last=undefined;
    }else{
      this.datums=datums(this.drawing);
      this.review=review(this.drawing,this.b.s.coil,this.quick,this.dropper,this.b.gear?.rings);
      this.change();
    }
  }
  get cog(){return this.drawing.cogs[this.gear]}
  get riding(){return this.mode==="ride"}
  get running(){if(this.bench?.exploded)return this.bench.exploded.auto;return this.riding?this.trial!.rolling:this.mode==="inside"?this.active:this.spinning||this.spring||this.mode==='free'&&!!this.bench?.active}
  constructor(public b:TestBike,visit:Visit,private navigate:(v?:Visit)=>void,readonly access?:Access){
    const bay=access?.visiting;
    this.key=bay?projectOf(bay.id):projectKey(b);
    this.stock=bay?.origin.drawing??starting(b);
    if(!bay)finishRefit(b,this.stock);
    this.data=openProject(this.key,this.stock,this.quick,b.gear?.rings);
    this.datums=datums(this.drawing);
    this.review=review(this.drawing,this.b.s.coil,this.quick,this.dropper,this.b.gear?.rings);
    this.gear=nearest(this.drawing,b.s.cog);
    this.zone=visit.zone??"frame";
    this.current=group[this.zone][0];
    this.mode=visit.mode;
    this.cut=visit.cut??cutAt(this.zone);
    this.params=this.initialParams();
    if(visit.mode==="free"){
      this.bench=new FreeBench(this);
      if(visit.exploded)this.bench.explore("");
    }
    if(visit.mode==="ride")this.makeTrial();
  }
  save(){this.written=saveProject(this.key,this.data)}
  replaceDrawing(d:Design){this.history=[];this.future=[];this.apply(d)}
  private revision():Revision{
    if(!this.bench)return {drawing:this.drawing};
    // Returning from the stand or the road must never rewind real work
    // done since the edit. Older entries still restore their dimensions.
    if(this.stamp!==undefined&&this.stamp!==JSON.stringify(this.bench.s)){
      for(const v of [...this.history,...this.future])v.state=undefined;
    }
    return this.bench.current;
  }
  private apply(d:Design,state?:State){
    const cog=this.cog;
    this.data.draft=d;
    this.gear=nearest(d,cog);this.review=review(d,this.b.s.coil,this.quick,this.dropper,this.b.gear?.rings);this.datums=datums(d);
    this.trial=undefined;this.bench?.reconfigure(d,state);
    this.stamp=this.bench&&JSON.stringify(this.bench.s);
    this.save();this.change();
  }
  set(key:Key,n:number,dragging=false){
    const d=this.drawing;
    if(!Number.isFinite(n))return;
    const value=validValue(key,n);
    if(this.adjusting===key){
      if(value===(this.requested??d[key])&&(key!=="links"||!d.auto))return;
      this.requested=value;this.paint();return;
    }
    if(value===d[key]&&(key!=="links"||!d.auto))return;
    this.current=key;
    this.edit({[key]:value,...(key==="links"?{auto:false}:{})},key,dragging);
  }
  edit(next:Partial<Design>,key="",dragging=false){
    const t=performance.now();
    if(!key||this.last?.key!==key||(!dragging&&t-this.last.t>550)){
      this.history.push(this.revision());
      if(this.history.length>88)this.history.shift();
    }
    this.last={key,t};this.future=[];
    this.apply(autoSize({...this.drawing,...next},this.quick,this.b.gear?.rings));
  }
  undo(back=true){
    this.endDimension();
    const current=this.revision();
    const item=(back?this.history:this.future).pop();
    if(!item)return;
    (back?this.future:this.history).push(current);this.last=undefined;
    this.apply(item.drawing,item.state);
  }
  select(zone:Zone,key?:Key){
    this.zone=zone;this.current=key??group[zone][0];this.change();
  }
  shift(i:number){
    if(this.riding)this.trial!.target(i);
    else if(this.bench&&this.mode==="free"){this.bench.shift(i);return}
    else {
      this.gear=clamp(i,0,this.drawing.cogs.length-1);
      if(this.bench){this.bench.s.gear=this.bench.s.aim=this.bench.s.guide=this.gear;this.trial=undefined}
    }
    this.change();
  }
  get cableBrake(){return this.bench?.w.build.mechanical??this.b.config.plan?.slots["slot.brakes"]===mechanical}
  get forkType():ForkKind{return this.drawing.suspension==="rigid"?"rigid":this.b.s.coil?"coil":"air"}
  cutName(cut:Cut){
    if(cut==="brake"&&this.cableBrake)return "线拉碟刹";
    if(cut==="shock"&&this.drawing.suspension!=="full")
      return this.forkType==="rigid"?"硬叉":this.forkType==="coil"?"弹簧叉":"气叉";
    return cuts[cut];
  }
  initialParams(sideOverride?:"front"|"rear",bearing?:"head"|"axle"|"hub"|"pedal"){
    const trial=this.trial;
    const settingsNow=trial?.s??settings(this.drawing,this.bench?.setup??this.b.s,this.cog);
    const p=parameters(settingsNow,this.drawing,this.cut,settingsNow.cog);
    const b=this.bench,id=b?.selected??"";
    const side=this.cut==="shock"&&this.drawing.suspension!=="full"?"front":
      sideOverride??(/^(front|fork)|^(lowers|airValve)$/.test(id)?"front":"rear");
    p.side=side;
    if(this.cut==="bearing"){
      p.outer=bearing?bearing==="hub":/^(front|rear)/.test(id);
      if(bearing?bearing==="pedal":id.endsWith("Pedal")){
        p.pedal=true;p.force=370;p.wear=54;
      }
      if(bearing?bearing==="head":/^(cap|headset|upperRace|lowerRace|splitRing|spacers|stem)/.test(id)){
        const {top,crown}=this.datums;
        p.headset={span:Math.round(Math.hypot(top[0]-crown[0],top[1]-crown[1])),
          plug:this.drawing.suspension==="rigid"&&this.drawing.bars==="drop",
          locked:!!b&&stemBolts.some(key=>held(b.w,b.s,key)),retained:drawOf(b?.s.head??1),turn:b?.s.steer??0};
        p.force=0;
        p.wear=drawOf(b?capPosition(b.w,b.s):1);
        p.clearance=gapOf(b?.s.life.upperRace??0,b?.s.life.lowerRace??0);
      }
    }
    if(this.cut==="hub"&&trial?.f.t&&trial.f.tension>0)
      p.force=clamp(Math.round(trial.f.tension*gearR(settingsNow.cog)/1000),0,110);
    if(this.cut==="shock"&&side==="front"){
      p.fork=this.forkType;
      p.valve={...settingsNow.frontDamper};
      p.seal=b?.s.life.front.seal;
      p.air=p.valve.psi;p.wear=p.valve.rebound;
      p.force=Math.round(this.strokeMM*.69);p.clearance=settingsNow.coilPreload??2;
      if(p.fork==="rigid"){
        const g=this.datums;
        p.mount={head:g.head,rise:g.crown[1]-g.front[1],reach:g.front[0]-g.crown[0],
          span:Math.hypot(g.top[0]-g.crown[0],g.top[1]-g.crown[1]),quick:this.quick};
        p.force=Math.round(trial?.f.frontLoad||(settingsNow.mass+settingsNow.body)*4.61);
        p.wear=Math.round(trial?.f.frontBrake||175);
      }
    }
    if(this.cut==="shock"&&side==="rear"){
      p.valve={...settingsNow.rearDamper};p.seal=b?.s.life.rear.seal;
    }
    if(this.cut==="brake"&&this.cableBrake){
      const sample=b?cableSpec(b.w,b.s,side):nominal;
      p.cable=sample;
      p.wear=Number(sample.out.toFixed(2));
      p.clearance=Number(sample.inside.toFixed(2));
    }
    if(b){
      const {life:l}=b.s,c=l[side];
      if(this.cut==="chain"){
        p.wear=Number(l.stretch.toFixed(3));
        p.cog=this.drawing.cogs[b.s.gear];
      }
      if(this.cut==="hub")p.wear=Math.round(l.driver*100);
      if(this.cut==="brake"&&!b.w.build.mechanical){
        p.fluid=fluidSpec(b.w,b.s,side);
        p.wear=Math.round(b.s[side].air*470);
      }
      if(this.cut==="bearing"&&!p.headset&&!p.pedal){
        const id=b.selected;
        const worn=id==="leftCup"||id==="rightCup"||id==="lowerRace"||id==="upperRace"?l[id]:
          id.endsWith("BearingL")?c.bearingL:id.endsWith("BearingR")?c.bearingR:playAt(c);
        p.clearance=Math.round(10+30*worn);
        if(!p.outer)p.wear=Math.round(clamp(12*b.s.bbDraw,0,40));
      }
      if(this.cut==="shock"&&side==="rear"){
        p.air=b.s.rear.gas;p.wear=settingsNow.rearDamper.rebound;
      }
    }
    if(trial?.f.t&&this.cut==="chain"&&trial.f.tension>0)p.force=Math.min(1300,Math.round(trial.f.tension));
    return p;
  }
  bearing(key:"head"|"hub"|"axle"|"pedal"){
    this.params=this.initialParams(undefined,key);this.clock=0;this.change();
  }
  choose(cut:Cut,side?:"front"|"rear"){
    this.cut=cut;this.clock=0;this.params=this.initialParams(side);
    this.change();
  }
  private makeTrial(){
    const b=this.bench,upkeep=b?new RoadWear(b.w,b.s):undefined;
    if(!this.trial)this.trial=new Trial(this.drawing,{...b?.setup??this.b.s,cog:this.cog},upkeep);
    else this.trial.upkeep=upkeep;
  }
  private lastWrite=0;
  checkpoint(){
    this.endDimension();
    const b=this.bench,t=this.trial;
    if(!b)return;
    if(this.riding&&t){
      const {s}=b;
      this.turns=s.turns=t.f.turns;
      s.guide=t.position;
      this.gear=s.gear=Math.round(s.guide);s.aim=t.request;s.travel=t.travel;
      s.inner=t.inner;s.small=!!t.innerTarget;
      s.front.wheel=-t.f.frontAngle;s.rear.wheel=-t.f.rearAngle;
      this.lastWrite=s.life.seconds;
    }
    if(!b.origin)b.save();
  }
  go(mode:Mode,cut?:Cut,returning=false){
    this.endDimension();
    if(mode==="ride"&&!this.review.closed){
      this.zone=this.review.issues.find(i=>i.stop)!.zone;
      if(this.mode!=="design")this.go("design");
      else this.change();
      return;
    }
    if(this.mode===mode)return;
    if(mode==="ride"&&this.bench?.notices.stop.length){
      if(this.mode!=="free")this.go("free");
      this.bench.layer="issues";this.change();return;
    }
    if(this.mode==="free"&&this.bench){this.bench.exploded=undefined;this.bench.settle()}
    if(this.riding&&this.trial){
      this.gear=this.trial.gear;
      this.checkpoint();
      this.trial.rolling=false;
      this.trial.s.front=this.trial.s.rear=0;
    }
    this.spinning=this.spring=false;this.stroke=0;
    if(!returning){
      if(this.parents.includes(mode))this.parents.splice(this.parents.indexOf(mode));
      else this.parents.push(this.mode);
    }
    if(mode==="ride"){
      this.makeTrial();
      if(this.bench){
        const s=this.bench.s,t=this.trial!;
        t.seat(s.guide,t.s.canShiftRear===false?0:s.aim,s.turns,s.travel,-s.front.wheel,-s.rear.wheel);
      }else this.trial!.target(this.gear);
    }
    this.mode=mode;
    if(mode==="free"){
      this.bench??=new FreeBench(this);
      this.bench.s.gear=this.gear;this.bench.s.turns=this.turns;
      this.bench.result=undefined;
    }
    if(mode==="inside"){
      this.cut=cut??cutAt(this.zone);this.clock=0;this.active=true;
      this.params=this.initialParams();
    }
    this.navigate({mode,cut:this.cut,zone:this.zone});
    this.change();
  }
  back(){
    const prev=this.parents.pop();
    if(prev)this.go(prev,undefined,true);else if(this.access?.visiting)this.go("free");else this.navigate();
  }
  close(){if(this.access?.visiting)this.access.switchBike();else this.navigate()}
  tick(dt:number){
    const atlas=this.bench?.exploded;
    if(atlas){
      if(atlas.auto){
        atlas.spread=Math.min(1,atlas.spread+dt*.46);
        if(atlas.spread>=1)atlas.auto=false;
      }
      return;
    }
    if(this.mode==="inside"){if(this.active)this.clock+=this.rate*dt}
    else if(this.riding){
      const t=this.trial!;
      if(t.rolling){
        t.tick(dt);
        if(this.bench&&(!t.rolling||this.bench.s.life.seconds-this.lastWrite>=5))this.checkpoint();
      }
    }
    else {
      if(this.spinning&&this.bench&&this.mode==="free"){
        pedal(this.bench.w,this.bench.s,dt*.85);
        this.gear=this.bench.s.gear;this.turns=this.bench.s.turns;
      }else if(this.spinning)this.turns+=dt*.85;
      if(this.bench){
        if(this.mode==="free")this.bench.tick(dt);
        this.bench.s.turns=this.turns;
      }
      if(this.spring){this.clock+=dt;this.stroke=(1-Math.cos(this.clock*2.3))*.5}
    }
  }
  toggle(){
    if(this.bench?.exploded){const a=this.bench.exploded;if(a.level<3){if(a.spread===1)a.spread=0;a.auto=!a.auto;this.change()}return}
    if(this.riding){
      const trial=this.trial!;
      if(trial.s.route==="stop"&&trial.f.stoppedFor>.7)trial.reset();
      trial.rolling=!trial.rolling&&!trial.upkeep?.halted;
      if(!trial.rolling)this.checkpoint();
    }else if(this.mode==="inside")this.active=!this.active;
    else this.spinning=!this.spinning;
    this.change();
  }
}
