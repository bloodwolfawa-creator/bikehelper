import {budget,neutral,routeRange} from "./routing";
import {tyrePressure} from "../physics";
import {cn,grip,sides,type Tool} from "./kit";
import {fresh,checkedState,type World,type State} from "./state";
import {operate} from "./operations";
import {wearGap} from "./life";

export const systems=["传动","制动","轮胎","轮组","车架","悬架","紧固"] as const;
export type System=typeof systems[number];
export type JobKind="故障"|"装车"|"自拟";
export type Order={kind:JobKind;brief:string;seed:number;ids:string[]};
export type Problem={
  id:string;system:System;part:string;name:string;symptom:string;why:string;
  level:1|2|3;apply:(s:State,random:()=>number)=>void;
};
// Local, repeatable variations within each physical setup. A shared bike
// carries the realised state, so future catalogue edits cannot reroll it.
function dice(seed:number){
  let x=seed>>>0;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
}
const sign=(r:()=>number)=>r()<.5?1:-1;
export function problems(w:World){
  const a:Problem[]=[];
  function add(system:System,level:Problem["level"],id:string,part:string,name:string,symptom:string,why:string,apply:Problem["apply"]){
    if(w.parts.has(part))a.push({system,level,id,name,part,symptom,why,apply});
  }
  add("传动",1,"index","barrel","线张力失准","每换一挡都要等一拍，链条还会来回寻找齿位。","线管止挡改变钢索的有效长度，各挡的导轮位置会一起偏移。",(s,r)=>{s.index=sign(r)*(2+Math.floor(r()*3)*.5)});
  add("传动",1,"high","H","高速端受限","平路提速时最后一挡上不去。","高速限位挡住后拨向外的行程，松线也不能让它继续外移。",s=>{s.high=2});
  add("传动",1,"low","L","低速端受限","爬坡时最轻的挡一直挂不上。","低速限位挡住后拨向辐条侧的行程，继续拉线也不能移到最大齿片。",s=>{s.low=2});
  add("传动",1,"gap","B","导轮距离过大","从小片向大片换挡，链条响应很迟。","导轮离齿尖越远，链条在引导点与啮合点之间越容易横向偏移。",s=>{s.gap=5});
  add("传动",1,"frontLimit","fdHigh","前拨外限位过紧","左手换挡时，大盘总是挂不上。","外限位提前挡住拨叉，链条还没有触及大盘的换挡钉。",s=>{s.fdHigh=3;s.small=true;s.inner=1});
  add("传动",3,"hanger","hanger","尾钩侧偏","车向右倒过一次，微调以后仍不顺。","拨体的安装基准歪斜，导轮轴线与后轴失去平行。用轮圈作基准才能区分线张力和尾钩偏差。",(s,r)=>{s.hanger=sign(r)*1.4});
  add("传动",2,"wire","shiftCable","后变速线阻滞","拨杆回程发涩，换挡迟缓。","线芯与线管滑动阻力升高，弹簧回位和手柄牵拉都会变慢。",s=>{s.life.cable=.91});
  add("传动",1,"dirt","chain","链节积砂","雨后骑了一段土路，脚下沙沙响。","磨粒进入销轴与套筒的接触面。冲掉泥砂也会带走油膜。",s=>{s.life.dirt=.86;s.life.film=.05});
  add("传动",2,"stretch","chain","链节磨耗","重踩时脚下会突然空一下。","销轴和套筒磨损使铰接间距增大，滚子无法同时坐进相邻齿谷。",s=>{s.life.stretch=1.13});
  add("传动",3,"teeth","cassette","常用齿片磨损","链条刚换过，常用挡位重踩还会打滑。","新链的节距与磨出的旧齿廓不合，某些齿片比其他齿片更容易跳齿。",s=>{s.life.sprockets[s.gear]=.89});
  add("传动",2,"lock","lockring","锁环松动","后轮空转时齿片组会横向窜动。","锁环没有把片组压在塔基肩部，齿面相对导轮的横向位置不再固定。",s=>{s.threads.lockring=-.82});
  add("车架",2,"head","capBolt","碗组预紧丢失","捏住前刹前后摇车，头管处有轻响。","把立夹紧后就锁住了舵管上的相对位置。顶盖只在夹口放松时能改变轴向预紧。",s=>{s.threads.capBolt=0;s.head=0});
  add("车架",1,"seat","saddleBolt","座弓俯仰松动","坐上去会往座鼻方向滑。","前移的载荷在夹头处形成力矩，夹持不足时座弓会转动。",s=>{s.threads.saddleBolt=-.3;if(w.build.dropper)s.threads.saddleFrontBolt=-.3;s.pitch=-11});
  add("车架",1,"rack","rightRackBolt","货架固定松动","过坎时车尾一侧有敲击声。","货架支脚少了一侧夹持，载荷交替时会绕另一侧支点摆动。",s=>{s.threads.rightRackBolt=-.4});
  add("紧固",2,"socket","faceBolt1","面盖螺头磨圆","紧过一次车把，有一处工具怎么也咬不住。","内孔受力棱角被压圆，正常批头已经无法传递扭矩。",s=>{s.life.bolts.faceBolt1={thread:.14,socket:.96,lubed:0}});
  add("紧固",3,"strip","faceBolt2","面盖螺纹损伤","把横受力会转，螺钉明明拧到底了。","螺杆与铝制安装孔分别受损，即使出现阻力也未必建立夹紧力。",s=>{s.life.bolts.faceBolt2={thread:.91,socket:0,lubed:0};s.life.holes.faceBolt2=.92});
  for(const part of ["rearHose","shiftCable","fdCable"] as const){
    if(!w.parts.has(part))continue;
    const c=neutral()[part],{min}=routeRange(w.d,part,c),{reserve}=budget(w.d,part,c);
    if(reserve<5||min+5>=-reserve)continue;
    const feed=Math.floor((min-reserve)/2);
    add("车架",2,"route."+part,part,w.parts.get(part)!.name+"外露过短","直行时没什么异样，调头时车把却会被拉住。",
      "外露的那段不够绕开头管和叉冠。转向时一侧先张紧，需要把余线从车架内放出来。",s=>{s.lines[part].feed=feed});
  }
  add("紧固",1,"pedal","leftPedal","左脚踏松动","左脚每踩一圈都能感觉到间隙。","从左侧外面看，左脚踏的螺纹与右脚踏相反，转向弄反会继续退出。",s=>{s.threads.leftPedal=-1});
  add("紧固",1,"clamp","clamp","后拨夹线松脱","向轻挡拨动时，手柄几乎没有牵拉感。","夹线板失去正压力，钢索滑动，弹簧把拨体带向小齿片。",s=>{s.threads.clamp=-.4});
  add("悬架",2,"pivot","rockerPivot","摇臂转轴未夹紧","抬起车尾再放下时，连杆处有敲击声。","转轴的夹持面没有贴紧，负载换向会先走过装配间隙。",s=>{s.threads.rockerPivot=-.35});
  for(const side of sides){
    const p=cn(side),front=side==="front";
    const soft=front?"airValve":"shockValve";
    const gas=w.base[front?"frontDamper":"rearDamper"].psi;
    if(gas>15)add("悬架",1,side+"Soft",soft,p+"气室压力偏低",p+"避震一坐上去就沉得很深。","正气室初压下降，支承同一载荷需要更大的压缩量。",s=>{s[side].gas=Math.round(gas*.34)});
    add("轮胎",1,side+"Flat",side+"Valve",p+"胎气压偏低",p+"轮滚动沉重，过接缝容易压到底。","表压不足时，轮胎要靠更大的接触面积支承相同载荷，胎体变形增大。",s=>{s[side].bar*=.46});
    add("轮胎",2,side+"Leak",side+(w.build.sealed?"Tyre":"Tube"),p+"胎慢漏",p+"轮昨天补过气，今天摸着又软了。","胎腔有泄漏通道。单纯充气只能暂时恢复压力。",s=>{s[side].leak=.22;if(w.build.sealed)s.life[side].latex=0});
    add("轮胎",2,side+"Casing",side+"Tyre",p+"胎胎体撕裂",p+"轮胎侧有一道口子，转弯时不稳。","胎体承受内压产生的张力，内胎补片不能恢复外胎的结构强度。",s=>{s.life[side].tear=.78});
    add("轮组",1,side+"Spoke",side+"Spokes",p+"轮张力失衡",p+"轮转一圈，轮圈有一处明显偏摆。","局部辐条张力下降，另一侧的辐条把轮圈拉向对应法兰。",(s,r)=>{s[side].spokes[Math.floor(r()*w.d.spokes)]=-1.75});
    add("轮组",1,side+"Axle",side+"Axle",p+(w.build.quick?"快拆未夹紧":"轴预紧不足"),p+"轮一摇就有松动。","轮轴没有把端盖夹在两侧叉端之间，间隙会在轮圈处放大。",s=>{
      if(w.build.quick){s[side].qr=false;s[side].nut=1.6}else s.threads[side+"Axle"]=-.45;
    });
    add("轮组",3,side+"Bearing",side+"BearingL",p+"花鼓左轴承损坏",p+"轮推着有颗粒感，夹紧后仍能摇晃。","轴承滚道表面损伤同时增大游隙和摩擦，轮轴夹紧力无法消除内部缺陷。",s=>{s.life[side].bearingL=.9});
    add("制动",2,side+"Rub",side+"Caliper",p+"夹器偏移",p+"轮不捏刹车也一直有摩擦声。","夹器沿轴向偏移占用了单侧间隙，两侧摩擦片无法同时避开碟片。",(s,r)=>{s[side].offset=.68*sign(r)});
    add("制动",2,side+"Oil",side+"Pads",p+"刹摩擦面沾油",p+"刹手感扎实，减速却很弱。","夹紧力仍能建立，渗进摩擦层的油却降低了摩擦系数。污染还可能在片、碟之间转移。",s=>{s.life[side].rotorOil=.74;s.life[side].padOil=.68});
    add("制动",2,side+"Pads",side+"Pads",p+"片过薄",p+"刹行程变长，长下坡制动不稳。","摩擦材料逐渐损耗，间隙与活塞工作位置都发生变化。",s=>{
      const k=s.life[side];k.inboard=.28;k.outboard=.45;if(!w.build.mechanical)k.takeup=wearGap(k);
    });
    add("制动",3,side+"Rotor",side+"Rotor",p+"碟片过薄",p+"刹摩擦轨道有明显台阶，连续刹车容易衰减。","摩擦环磨薄以后热容量降低，移动夹器无法补回流失的材料。",s=>{
      const k=s.life[side];k.rotor=1.35;if(!w.build.mechanical)k.takeup=wearGap(k);
    });
    if(w.build.mechanical){
      add("制动",1,side+"Fixed",side+"InPad",p+"固定片过远",p+"刹要捏得很深才有反应。","拉线夹器只有活动片随摇臂移动，固定片过远会消耗可用行程。",s=>{s[side].fixed=-1.2});
      add("制动",2,side+"Cable",side+"Hose",p+"制动线发涩",p+"刹拉起来很费劲，制动力上不去。","线芯阻力损耗了传到夹器摇臂的拉力。",s=>{s.life[side].cable=.9});
    }else{
      add("制动",3,side+"Air",side+"Caliper",p+"油路进气",p+"刹手感像海绵，行程很长。","可压缩的气泡占用主缸排量，油压和夹紧力建立得更晚。",s=>{s[side].air=.61});
    }
  }
  return a;
}

export function assemblies(w:World){
  const jobs:Problem[]=[];
  function job(id:string,part:string,name:string,system:System,level:Problem["level"],symptom:string,why:string,act:(p:Hands)=>void){
    if(!w.parts.has(part))return;
    jobs.push({id,name,system,part,level,symptom,why,apply:s=>act(hands(w,s))});
  }
  job("shipping","leftPedal","运输箱 · 双脚踏","传动",1,"两只脚踏分开放在盘中。","左右两侧螺纹旋向不同，初步旋入和最后锁紧都影响连接。",p=>{p.free("leftPedal");p.free("rightPedal")});
  job("seatpost","post","座管与鞍座","车架",1,"座管与座垫分别包装，座管夹还在车上。","两处夹持分别决定座高与座弓的固定，同一处拧得更紧无法代替另一处。",p=>{
    p.free("saddleBolt");
    if(w.build.dropper){p.free("saddleFrontBolt");p.lift("upperCradle");p.free("dropAnchor");p.lift("dropWire")}
    p.lift("saddle");p.free("postBolt");p.lift("post");
  });
  job("frontAssembly","frontWheel","前轮总成","轮组",1,"前轮已卸下，车架放在工作架上。","装回轴心还要让两侧叉端获得足够夹持，轮子才能传递侧向载荷。",p=>p.detach("front"));
  job("pack","rearWheel","后轮总成","轮组",1,"后轮与车架分开运输。","飞轮、链条和碟片分别占据不同的装配平面。",p=>p.detach("rear"));
  job("tread","frontTyre","前轮轮胎系统","轮胎",2,"外胎放在盘里，轮圈上还没有气压。","两侧胎唇均落座后，气压才能通过胎体传给圈床。",p=>{
    p.detach("front");p.act("frontValve","hand",-20);
    p.act("frontTyre","lever",-1);if(!w.build.sealed)p.lift("frontTube");p.act("frontTyre","lever",-1);p.lift("frontTyre");
  });
  job("disc","frontRotor","前碟与来令片","制动",2,"刹车的摩擦副和固定件已分装。","碟片依靠花鼓螺钉传递转矩，固定销限制片组轴向移动。",p=>{
    p.detach("front");p.free("frontPadPin");p.lift("frontPads");
    for(let i=0;i<6;i++)p.free("frontDiscBolt"+i);p.lift("frontRotor");
  });
  job("stack","cassette",w.d.cogs.length>1?"飞轮片组与垫圈":"单速齿片","传动",3,"齿片组和锁环散放在盘中，塔基留在后轮上。","片组内侧与塔基台阶相合。齿序或垫圈的位置改变会破坏相邻齿面的轴向距离。",p=>{
    p.detach("rear");p.act("cassette","whip",1);p.free("lockring");
    for(const id of w.outer)p.lift(id);
  });
  job("link","chain","链条与快扣","传动",1,"链条已取下，快扣单独收着。","闭环链路需要快扣两端同时承载。落在齿面上并不意味着扣片已锁止。",p=>{
    p.act("quickLink","pliers",-1);p.lift("quickLink");p.lift("chain");
  });
  job("guide","upperPulley","后拨导板与双导轮","传动",2,"传动链路已打开，两只导轮和内导板单独收着。","内导板和两根螺杆共同支承导轮。拨体平行四边形保持铆接。",p=>{
    if(!p.off("chain")){p.act("quickLink","pliers",-1);p.lift("chain")}
    p.free("upperBolt");p.free("lowerBolt");p.lift("innerPlate");p.lift("upperPulley");p.lift("lowerPulley");
  });
  job("rackFit","rack","后货架","车架",1,"带有两侧支脚的货架还没有装上。","支脚孔对正以后，两处连接共同限制货架转动。",p=>{
    p.free("leftRackBolt");p.free("rightRackBolt");p.lift("rack");
  });
  job("linkage","shock","后避震器","悬架",2,"后胆与上、下固定轴都在盘里。","两端轴眼分别连接摇臂和主车架。只有两处都封闭，后轮位移才会压缩后胆。",p=>{
    p.free("shockEye");p.free("shockFoot");p.lift("shock");
  });
  job("face","face","把立面盖","紧固",2,"把横留在装配架的托座上，面盖和四颗螺栓待装。","两侧夹面共同产生锁紧力，单个角落有预紧不等于整个面盖贴合。",p=>{
    for(let i=0;i<4;i++)p.free("faceBolt"+i);p.lift("face");
  });
  return jobs;
}
type Hands=ReturnType<typeof hands>;
function hands(w:World,s:State){
  const off=(id:string)=>Object.hasOwn(s.tray,id);
  const act=(id:string,tool:Tool,amount:number,size?:number,lift=false)=>{
    const r=operate(w,s,id,grip(tool,size),{amount,action:lift?"lift":"use"});
    if(r.fault)throw Error(id+" · "+r.message);
  };
  const lift=(id:string)=>{if(!off(id))act(id,"hand",1,0,true)};
  const free=(id:string)=>{if(!off(id)){const j=w.bolts.get(id)!;act(id,j.drive,-j.hand*19,j.size)}};
  const detach=(side:"front"|"rear")=>{
    if(off(side+"Wheel"))return;
    if(w.build.quick){act(side+"Axle","hand",-1);act(side+"Nut","hand",-2.5)}
    else free(side+"Axle");
    lift(side+"Wheel");
  };
  return {off,act,free,lift,detach};
}
export function randomSet(pool:Problem[],count:number,seed:number){
  const r=dice(seed),q=pool.slice(),pick:Problem[]=[];
  // Stagger systems when possible, then use remaining candidates.
  while(pick.length<count&&q.length){
    const others=q.filter(p=>!pick.some(v=>v.system===p.system)),list=others.length?others:q;
    const p=list[Math.floor(r()*list.length)];pick.push(p);q.splice(q.indexOf(p),1);
  }
  return pick.map(p=>p.id);
}
export function realise(w:World,kind:Exclude<JobKind,"自拟">,ids:string[],seed:number){
  const pool=kind==="装车"?assemblies(w):problems(w);
  const pick=pool.filter(p=>ids.includes(p.id));
  if(!pick.length||pick.length!==ids.length)throw Error("题目与这辆车的结构不匹配");
  const random=dice(seed);
  const s=fresh(w,Math.floor((w.d.cogs.length-1)/2));
  for(const p of pick)p.apply(s,random);
  if(!checkedState(w,s))throw Error("无法装入这组零件");
  const order:Order={kind,ids:pick.map(p=>p.id),seed,brief:pick.map(p=>p.symptom).join("\n")};
  return {state:s,order};
}
