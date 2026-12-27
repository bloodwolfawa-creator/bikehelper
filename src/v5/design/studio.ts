import {pedal} from "../sandbox/state";
import {FreeBench} from "../sandbox/bench";
import type {TestBike} from "../runtime";
import {clamp} from "../physics";
import {nearest,review,settings,Trial} from "./analysis";
import {autoSize,datums,mapCut,validValue,type Cut,type Design,type Key,type Zone} from "./geometry";
import {parameters,type Params,type Reading} from "./mechanisms";
import {openProject,projectKey,saveProject,starting,type Project} from "./project";

export type Mode="free"|"design"|"inside"|"ride";
export type Visit={mode:Mode;cut?:Cut;zone?:Zone;part?:string};
export const group:Record<Zone,Key[]>={
  frame:["wheelbase","reach","stack","head","seat","bb","seatTube","saddle"],
  wheel:["depth","width","spokes","cross"],drive:["ring","crank","links"],
  link:["pivotX","pivotY","rocker","eye","mount"],
  cockpit:["bar","stem","rise","offset"],
  rack:["rackX","rackY","rackLength","anchor","load","frontLoad","balance"],
};
export const cutAt=(zone:Zone)=>mapCut[zone];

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
  history:Design[]=[];
  future:Design[]=[];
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
  get drawing(){return this.data.draft}
  get cog(){return this.drawing.cogs[this.gear]}
  get riding(){return this.mode==="ride"}
  get running(){return this.riding?this.trial!.rolling:this.mode==="inside"?this.active:this.spinning||this.spring||this.mode==='free'&&!!this.bench?.active}
  constructor(public b:TestBike,visit:Visit,private navigate:(v?:Visit)=>void){
    this.key=projectKey(b);
    this.stock=starting(b);
    this.data=openProject(this.key,this.stock);
    this.datums=datums(this.drawing);
    this.review=review(this.drawing);
    this.gear=nearest(this.drawing,b.s.cog);
    this.zone=visit.zone??"frame";
    this.current=group[this.zone][0];
    this.mode=visit.mode;
    this.cut=visit.cut??cutAt(this.zone);
    this.params=this.initialParams();
    if(visit.mode==="free")this.bench=new FreeBench(this);
    if(visit.mode==="ride")this.makeTrial();
  }
  save(){this.written=saveProject(this.key,this.data)}
  replaceDrawing(d:Design){this.history=[];this.future=[];this.apply(d)}
  private apply(d:Design){
    const cog=this.cog;
    this.data.draft=d;
    this.gear=nearest(d,cog);this.review=review(d);this.datums=datums(d);
    this.trial=undefined;this.bench?.reconfigure(d);
    this.save();this.change();
  }
  set(key:Key,n:number){
    const d=this.drawing;
    if(!Number.isFinite(n))return;
    const value=validValue(key,n);
    if(value===d[key]&&(key!=="links"||!d.auto))return;
    this.current=key;
    this.edit({[key]:value,...(key==="links"?{auto:false}:{})},key);
  }
  edit(next:Partial<Design>,key=""){
    const t=performance.now();
    if(!key||this.last?.key!==key||t-this.last.t>550){
      this.history.push(this.drawing);
      if(this.history.length>88)this.history.shift();
    }
    this.last={key,t};this.future=[];
    this.apply(autoSize({...this.drawing,...next}));
  }
  undo(back=true){
    const item=(back?this.history:this.future).pop();
    if(!item)return;
    (back?this.future:this.history).push(this.drawing);this.last=undefined;
    this.apply(item);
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
  initialParams(){
    const trial=this.trial;
    const settingsNow=trial?.s??settings(this.drawing,this.bench?.setup??this.b.s,this.cog);
    const p=parameters(settingsNow,this.drawing,this.cut,settingsNow.cog);
    if(trial?.f.t&&this.cut==="chain"&&trial.f.tension>0)p.force=Math.min(1300,Math.round(trial.f.tension));
    return p;
  }
  choose(cut:Cut){
    this.cut=cut;this.clock=0;this.params=this.initialParams();
    this.change();
  }
  private makeTrial(){
    if(!this.trial)this.trial=new Trial(this.drawing,{...this.bench?.setup??this.b.s,cog:this.cog});
  }
  go(mode:Mode,cut?:Cut,returning=false){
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
    if(this.mode==="free")this.bench?.settle();
    if(this.riding&&this.trial){
      this.gear=this.trial.gear;
      if(this.bench){
        this.turns=this.trial.f.turns;
        const {s}=this.bench;
        s.gear=s.aim=s.guide=this.gear;
        s.turns=this.turns;s.travel=this.turns;
        s.front.wheel=-this.trial.f.frontAngle;s.rear.wheel=-this.trial.f.rearAngle;
        this.bench.settle();
      }
      this.trial.rolling=false;
      this.trial.s.front=this.trial.s.rear=0;
    }
    this.spinning=this.spring=false;this.stroke=0;
    if(!returning){
      if(this.parents.includes(mode))this.parents.splice(this.parents.indexOf(mode));
      else this.parents.push(this.mode);
    }
    if(mode==="ride"){
      this.makeTrial();this.trial!.target(this.gear);
      if(this.bench)this.trial!.request=this.bench.s.aim;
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
    if(prev)this.go(prev,undefined,true);else this.navigate();
  }
  close(){this.navigate()}
  tick(dt:number){
    if(this.mode==="inside"){if(this.active)this.clock+=this.rate*dt}
    else if(this.riding){if(this.trial!.rolling)this.trial!.tick(dt)}
    else {
      if(this.spinning&&this.bench&&this.mode==="free"){
        pedal(this.bench.w,this.bench.s,dt*.85);
        this.gear=this.bench.s.gear;this.turns=this.bench.s.turns;
      }else if(this.spinning)this.turns+=dt*.85;
      if(this.bench){
        this.bench.shake=clamp((this.bench.until-performance.now())/340,0,1);
        this.bench.s.turns=this.turns;
      }
      if(this.spring){this.clock+=dt;this.stroke=(1-Math.cos(this.clock*2.3))*.5}
    }
  }
  toggle(){
    if(this.riding){
      const trial=this.trial!;
      if(trial.s.route==="stop"&&trial.f.stoppedFor>.7)trial.reset();
      trial.rolling=!trial.rolling;
    }else if(this.mode==="inside")this.active=!this.active;
    else this.spinning=!this.spinning;
    this.change();
  }
}
