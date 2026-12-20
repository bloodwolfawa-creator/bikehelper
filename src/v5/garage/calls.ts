import type {Snapshot} from "./model";
import {lookup} from "./jobs";

export const probes={
  rim:"拨后轮",axle:"推摇轮轴",drive:"转曲柄",change:"拨后挡",pressure:"测胎压",brake:"捏刹把",head:"推拉车头",spring:"压前叉",shock:"压后胆",seat:"试座高",stack:"摇飞轮"
};
export type Probe=keyof typeof probes;
const clear:Record<Probe,string>={
  rim:"后轮自由转动，未见固定角度的偏摆，夹器内无擦响。",
  axle:"两侧轴肩贴合，轻摇时轮轴、花鼓和叉口都没有相对移动。",
  drive:"曲柄传力连续，链节逐一绕过导轮，没有突跳或空踩。",
  change:"轻载试换，导轮能跟随指拨，回程也对准目标齿片。",
  pressure:"表针在样车参考区，复测稳定，胎唇线连续。",
  brake:"捏住后有稳定阻力，松手后刹把复位。此项仅作静态检查。",
  head:"保持前刹轻推，头管与把立之间没有相对窜动。",
  spring:"压缩后能回到初始高度，第二次按压可用行程不变。",
  shock:"后悬架压缩后恢复到原位。",
  seat:"静态模拟整圈踩踏，双脚都能触及踏板。",
  stack:"指尖交替推拉片组，齿片与塔基之间未见相对移动。"
};
type Evidence=Partial<Record<Probe,string>>;
export type Trouble={id:string;need:Probe[];observed:Evidence;after:Probe};
export type Call={id:string;name:string;line:string;issues:Trouble[];choices:string[]};
const trouble=(id:string,need:Probe[],observed:Evidence,after:Probe=need[0]):Trouble=>({id,need,observed,after});
const axle=trouble("axle",["rim","axle"],{
  rim:"还没捏刹车，碟片已经全周擦一侧。整圈听不到安静的一段。",
  axle:"托住后轮轻摇，发现一侧轴肩与定位面没有贴平。停止转动，优先恢复轮轴基准。"
});
const center=trouble("center",["rim","axle"],{rim:"全周都在擦，左右间隙始终一大一小。"});
const index=trouble("index",["change","drive"],{change:"指拨到位后链条仍留在小齿片侧，轻拨第二下才跟过来。",drive:"驱动持续接合，导轮偏在小齿片一侧，链条有细碎摩擦声。"},"change");
const thorn=trouble("thorn",["pressure"],{pressure:"气压低于样车参考区。补压后很快回落，轮胎外面看不出伤口。"});
const play=trouble("play",["brake","head"],{head:"压住前刹轻摇，在上碗口摸到一次清晰的相对移动。"},"head");
const brakes=["center","rotor","axle","true","keeper"];
const drive=["link","index","pawl","gap","loose"];
// A repeated symptom deliberately appears with different causes. Negative
// findings matter: confirming a seated axle can rule out a whole repair.
export const calls:Call[]=[
  {id:"bus",name:"大巴卸车",line:"装回后轮后，推车一直沙沙响。车主还说最后一段上坡换挡很迟。",issues:[axle,index],choices:[...brakes,"index","pawl","link"]},
  {id:"tunnel",name:"隧道口",line:"队友说后轮附近一直擦，刚才有人碰过夹器。请在路边确认原因。",issues:[center],choices:brakes},
  {id:"turn",name:"林道弯后",line:"推车时一下响一下停。骑手记得后轮侧面刚才磕到了台阶。",issues:[trouble("rotor",["rim","axle"],{rim:"每一圈只有同一个角度碰擦，碟片在这个位置明显偏向一侧。"})],choices:brakes},
  {id:"start",name:"红灯起步",line:"队友说脚下偶尔踩空一下，没有看清链条跳到了哪里。",issues:[trouble("pawl",["drive","rim"],{drive:"链条一直咬住飞轮，踏动时后轮却有一小段跟不上。",rim:"反向空转正常。再次正向施力，花鼓壳晚了一拍。"},"drive")],choices:drive},
  {id:"rain",name:"雨后收队",line:"脚下规律地弹一下，转得越快越频繁。只推车却没有这个动静。",issues:[trouble("link",["drive","rim"],{drive:"重复几次总是同一节经过导轮时抬起。飞轮片组并没有横移。"})],choices:drive},
  {id:"rest",name:"补给点",line:"后轮刚补过又瘪了。另一个问题是捏住前刹推车时能听见咯噔。",issues:[thorn,play],choices:["play","bind","airLow","thorn","leak","loose"]},
  {id:"valley",name:"出谷碎石",line:"越过一串小坎后手上越来越震，停一下再压，第一下却正常。",issues:[trouble("pack",["spring","head"],{spring:"第一次压缩能吸收冲击，连续压第二下时前叉还没回到原高度。"})],choices:["lock","pack","play","sag","airHigh"]},
  {id:"hill",name:"坡顶集合",line:"下坡前自检，队友觉得刹把有点软。先做原地检查，决定怎样处置。",issues:[trouble("leak",["brake"],{brake:"保持相同的手力，刹把持续靠近车把。立即停用，检查回路。"})],choices:["leak","center","axle","play","keeper"]},
  {id:"camp",name:"营地出发",line:"整理完装备，队友推车时发现后轮附近有响声。昨晚拆过后轮。",issues:[axle],choices:brakes},
  {id:"ridge",name:"垭口前",line:"车主说上坡发力就像要掉链子，想让你把限位螺钉拧紧一点。",issues:[index],choices:drive},
  {id:"square",name:"广场集合",line:"昨天经过一段铺砖路，前端有咯噔声。队友说可能是刹车问题。",issues:[play],choices:["play","bind","leak","center","axle"]},
  {id:"wheelSwap",name:"换轮前一晚",line:"换上备用后轮，骑手说后面会咔哒响。昨天刚调过变速，先确认响声来自哪里。",
    issues:[trouble("spacer",["axle","stack"],{stack:"轴肩不动，几片齿片却能一起沿轴向窜动。核对这副塔基的装配清单。",drive:"链条持续传力，前后施力时片组附近能听到轻响。"},"stack")],
    choices:["index","link","spacer","axle","pawl"]},
  {id:"borrowed",name:"借车集合",line:"换骑同伴的车后，脚尖总想往下够。骑手担心曲柄松了。",
    issues:[trouble("reach",["drive","seat"],{seat:"模拟转一圈，靠近下止点时脚与踏板分离。曲柄长度没变，先记录座高。"},"seat")],
    choices:["loose","reach","link","play"]},
  {id:"steps",name:"石阶尽头",line:"过连续石阶时车尾越来越沉，第一下却没有明显异常。车主已经调过前叉。",
    issues:[trouble("rearSlow",["shock","spring"],{shock:"压后胆后，下一次受力前仍未完全伸展。第一次的下沉量在参考区内。"},"shock")],
    choices:["rearLock","rearAir","pack","rearSlow"]},
  {id:"ridgeReturn",name:"长坡折返",line:"刚爬完长坡，双手忽然被震得厉害。骑手说刚补过气。",
    issues:[trouble("lock",["spring","pressure"],{spring:"同样的推力下，前叉几乎没有缩短。重新加载时表现相同。"},"spring")],
    choices:["airHigh","pack","lock","bind"]},
  {id:"pump",name:"出发前复查",line:"后胎看着比昨晚扁，备用内胎只有一条。先分清有没有持续漏气。",issues:[trouble("airLow",["pressure"],{pressure:"胎压低于样车参考区。接表复测读数稳定，胎唇没有偏离轮圈。"})],choices:["thorn","pinch","airLow","airHigh","tape"]},
];
export const optionsFor=(bike:Snapshot)=>calls.filter(c=>c.issues.every(({id})=>{
  const s=lookup(id).station;
  if(id==="thorn")return !bike.tubeless;
  if(id==="leak")return !bike.mechanical;
  if(s==="shift"||s==="cassette")return !bike.single;
  if(s==="shock")return bike.soft;
  if(s==="fork")return !bike.coil&&!bike.rigid;
  return true;
}));
const recordKey="bikehelper.patrol.v1";
export function casesPassed():Set<string>{
  try{
    const list=JSON.parse(localStorage.getItem(recordKey)||"[]");
    return new Set(calls.filter(c=>Array.isArray(list)&&list.includes(c.id)).map(c=>c.id));
  }catch{return new Set()}
}

export class Intake{
  fixed=new Set<string>();
  verified=new Set<string>();
  tested=new Map<Probe,string>();
  mistakes=0;
  operations=0;
  seatHeight?:number;
  road?:string;
  changed=false;
  previous=new Map<Probe,string>();
  remember(){
    // Keep the previous observations until a new physical measurement
    // supersedes them. A note from a prior visit is never fresh evidence.
    for(const [key,line] of this.tested)this.previous.set(key,line);
    this.tested.clear();this.revisit=this.selected;this.changed=true;
  }
  selected?:Probe;
  line="点车上的检查点或实际零件，观察反应。找到证据后再选维修项目。";
  released=false;
  storage=true;
  wheel:1|2=2;
  revisit?:Probe;
  constructor(public ticket:Call){
    if(this.personal)this.line="先检查一处，选择工具后可以直接调本车。";
  }
  get personal(){return this.ticket.id==="own"}
  get pending(){return this.ticket.issues.filter(item=>!this.fixed.has(item.id))}
  get stop(){return this.ticket.issues.some(item=>lookup(item.id).stop)}
  get review(){return this.ticket.issues.filter(item=>this.fixed.has(item.id)&&!this.verified.has(item.id))}
  get ready(){return this.pending.length===0&&this.review.length===0}
  has(id:string){return this.pending.some(v=>v.id===id)}
  inspect(key:Probe,observed?:string){
    this.selected=key;
    const abnormal=this.pending.map(v=>v.observed[key]).filter(Boolean);
    const observation=observed||abnormal.join(" ")||clear[key];
    if(this.revisit===key)this.revisit=undefined;
    this.tested.set(key,observation);
    this.line=observation;
    for(const item of this.review)if(key===item.after){
      this.verified.add(item.id);this.line="复查通过。"+observation;
    }
  }
  attempt(id:string){
    if(this.fixed.has(id)){this.line="这项已经处理过，先做整车复查。";return false}
    const item=this.pending.find(v=>v.id===id);
    if(!this.tested.size||item?.need.some(k=>!this.tested.has(k))){
      this.line="检查依据还不够。先在整车上复现症状，排除会造成相似现象的部位。";return false;
    }
    if(!item){
      this.mistakes++;
      this.line="现有证据不支持「"+lookup(id).name+"」。先对照检查记录，别急着拆。";
      return false;
    }
    return true;
  }
  finishPart(id:string,strokes:number,wrong:number,seatHeight?:number){
    if(id==="reach")this.seatHeight=seatHeight;
    this.fixed.add(id);this.operations+=strokes;this.mistakes+=wrong;
    const test=this.ticket.issues.find(t=>t.id===id)!.after;
    this.tested.delete(test);
    if(lookup(id).stop){this.verified.add(id);this.line="停用牌已挂好。保留证据，选择后续处置。"}
    else this.line="已完成「"+lookup(id).name+"」。请回到整车，重新"+probes[test]+"确认变化。";
    this.selected=undefined;
  }
  release(retire:boolean){
    if(this.personal)return;
    if(!this.ready){this.line="还有症状没有消除或复查。暂不交车。";return}
    if(retire!==this.stop){
      this.mistakes++;
      this.line=this.stop?"已确认有部件必须停用，不能交回骑行。":"本单已完成维修与复查，请交回领队复核。";return;
    }
    this.released=true;
    const passed=casesPassed();passed.add(this.ticket.id);
    try{localStorage.setItem(recordKey,JSON.stringify([...passed]))}catch{this.storage=false}
  }
}
