import type {Loadout,Mount} from "../equipment/catalog";
import {inventoryExtras} from "./equipment";
import type {Design,Zone,Cut} from "../design/geometry";

export type Category="常用"|"紧固"|"传动"|"轮组"|"制动"|"轴承"|"测量"|"养护";
export type Kind="touch"|"socket"|"wrench"|"torque"|"lever"|"pump"|"pliers"|"gauge"|"bottle"|"block"|"press"|"whip";
type ToolSpec={name:string;shape:Kind;category:Category;sizes?:number[];unit?:string};
const hexes=[2,2.5,3,4,5,6,8,10];
const tip=(name:string,shape:Kind,category:Category,sizes?:number[],unit="mm"):ToolSpec=>({name,shape,category,sizes,unit});
export const tools={
  hand:tip("手","touch","常用"),hex:tip("内六角","wrench","紧固",hexes),
  wrench:tip("开口扳手","wrench","紧固",[8,9,10,13,15,17,24]),
  driver:tip("十字起子","wrench","紧固",[1,2],"号"),
  star:tip("梅花扳手","wrench","紧固",[10,15,20,25,30],"T"),
  torque:tip("扭力扳手","torque","紧固",hexes),
  whip:tip("链鞭","whip","传动"),socket:tip("飞轮套筒","socket","传动"),
  breaker:tip("截链器","press","传动"),pliers:tip("快扣钳","pliers","传动"),
  pump:tip("打气筒","pump","轮组"),shockPump:tip("避震气筒","pump","轮组"),
  gauge:tip("气压表","gauge","测量"),nipple:tip("辐条扳手","wrench","轮组",[3.23,3.30,3.45]),
  lever:tip("撬胎棒","lever","轮组"),tension:tip("张力计","gauge","测量"),
  caliper:tip("卡尺","gauge","测量"),chainGauge:tip("链条尺","gauge","测量"),
  spreader:tip("活塞推片","lever","制动"),block:tip("夹器垫块","block","制动"),
  bleed:tip("排气套件","bottle","制动"),
  oil:tip("链条油","bottle","养护"),wash:tip("清洗液","bottle","养护"),
  grease:tip("装配脂","bottle","养护"),patch:tip("自粘补片","block","养护"),
  sealant:tip("补胎液","bottle","养护"),leakTest:tip("检漏液","bottle","测量"),
  pullBolt:tip("断丝取出器","press","紧固"),insert:tip("螺孔衬套","press","紧固"),
  hangerGauge:tip("尾钩校正仪","gauge","测量"),thermometer:tip("红外测温仪","gauge","测量"),
  bb:tip("中轴套筒","socket","轴承"),preload:tip("预紧盖扳手","socket","轴承"),
  puller:tip("内拉拔器","press","轴承"),press:tip("轴承压具","press","轴承")
};
export type Tool=keyof typeof tools;
export type Grip={tool:Tool;size:number;limit:number};
export const favorites:Tool[]=["hand","hex","wrench","driver","whip","socket","pliers","pump","nipple","caliper"];
export const sections:Category[]=["常用","紧固","传动","轮组","制动","轴承","测量","养护"];
export const grip=(tool:Tool,size?:number,limit=5):Grip=>({tool,size:size??({hex:5,torque:5,driver:2,star:25,wrench:15} as Partial<Record<Tool,number>>)[tool]??tools[tool].sizes?.[0]??0,limit});
export const sizeName=(g:Grip)=>g.size?(tools[g.tool].unit==="T"?"T"+g.size:g.size+" "+tools[g.tool].unit):"";
export const sides=["front","rear"] as const;
export type Side=typeof sides[number];
export type Build={quick:boolean;mechanical:boolean;sealed:boolean;coil:boolean;kit?:Loadout;rings?:number[]};
export const sideOf=(id:string):Side=>id.startsWith("front")?"front":"rear";
export const cn=(side:Side)=>side==="front"?"前":"后";
export type Part={id:string;name:string;zone:Zone;cut?:Cut;host?:string;family?:string;size?:string;mount?:Mount};
export type Inventory=Map<string,Part>;

// Only the outer positions are separately replaceable. Each group of
// pinned sprockets rides on one carrier, including its captive spacers.
export function cluster(d:Design){
  const n=d.cogs.length,loose=n<4?n:Math.min(5,Math.ceil(n*.37));
  const outer:string[]=[];
  for(let i=0;i<loose;i++){
    outer.push("cog"+i);
    if(i+1<n&&i>=1)outer.push("spacer"+i);
  }
  if(loose<n)outer.push("carrier");
  return {loose,outer};
}
export function ringsFor(d:Design,rings:number[]=[]){
  const stock=[...new Set(rings)].sort((a,b)=>b-a);
  if(stock.length<2||d.cogs.length===1)return [d.ring];
  const gap=Math.min(18,stock[0]-stock.at(-1)!);
  // Preserve the nominal tooth difference when a stock double is resized.
  const outer=d.ring===stock.at(-1)?stock[0]:d.ring;
  return outer-gap>=20?[outer,outer-gap]:[outer];
}
export const serial=(prefix:string,n:number)=>Array.from({length:n},(_,i)=>prefix+i);
export const pivots=["rockerPivot","swingEye","rockerEye","shockEye","shockFoot","leftSwingEye","leftRockerEye"];
export function inventory(d:Design,build:Build){
  const all:Inventory=new Map();
  const add=(id:string,name:string,zone:Zone,host?:string,cut?:Cut,size?:string,family?:string)=>
    all.set(id,{id,name,zone,host,cut,size,family});
  add("frame","车架","frame");add("swing",d.suspension==="full"?"后摇臂":"后叉","frame","frame");
  add("post","座管","frame","frame",undefined,"Ø 31.2 mm");add("saddle","坐垫","frame","post");
  add("seatClamp","座管夹","frame","frame");
  add("headset","上防尘盖","cockpit","frame","bearing");
  add("upperRace","上碗组轴承","cockpit","frame","bearing");add("lowerRace","下碗组轴承","cockpit","frame","bearing");
  add("splitRing","压紧环","cockpit","frame","bearing");add("spacers","把立垫圈","cockpit","fork","bearing");
  add("face","把立面盖","cockpit","stem");add("stem","把立","cockpit","fork",undefined,d.stem+" mm");
  add("cap","顶盖","cockpit","fork","bearing");add("bar",d.bars==="flat"?"横把":"弯把","cockpit","stem",undefined,d.bar+" mm");
  add("leftGrip",d.bars==="flat"?"左把套":"左把带","cockpit","bar");add("rightGrip",d.bars==="flat"?"右把套":"右把带","cockpit","bar");
  add("fork",d.suspension==="rigid"?"前叉":"叉肩与内管","link","frame",d.suspension==="rigid"?undefined:"shock");
  add("lowers",d.suspension==="rigid"?"一体叉腿":"前叉外管","link","fork",d.suspension==="rigid"?undefined:"shock");
  if(d.suspension!=="rigid"&&!build.coil)add("airValve","气叉气嘴","link","fork","shock");
  if(d.suspension==="full"){
    add("linkMount","主轴座","link","frame","bearing");add("link","右推杆","link","frame","bearing");
    add("leftLink","左推杆","link","frame","bearing");
    add("rocker","摇臂","link","frame","bearing");add("shock","后避震器","link","frame","shock");add("shockValve","后胆气嘴","link","shock","shock");
  }
  for(const side of sides){
    const label=cn(side),host=side==="front"?"lowers":"swing",wheel=side+"Wheel",brake=side+"Caliper";
    const a=(k:string,n:string,parent=wheel,cut:Cut="hub",size?:string)=>add(side+k,label+n,"wheel",parent,cut,size);
    a("Wheel","轮",host);a("Axle",build.quick?"快拆杆":"桶轴",build.quick?wheel:host,"hub",build.quick?"Ø 5 mm":"Ø 12 mm");
    if(build.quick){
      a("Nut","快拆调节螺母",side+"Axle");
      a("ConeL","快拆左锥簧",side+"Axle");a("ConeR","快拆右锥簧",side+"Axle");
    }
    a("Hub","花鼓",wheel,"bearing");a("Tyre","外胎",wheel,"hub",d.width+"–"+d.rim);
    a("Rim","轮圈",wheel,"hub",d.rim+" mm");a("Spokes","辐条",wheel,"hub",d.spokes+" 根");
    a("Valve","轮气门",build.sealed?side+"Rim":side+"Tube");if(!build.sealed)a("Tube","内胎",wheel);
    for(const hand of ["L","R"]){
      const lab=hand==="L"?"左":"右";
      a("End"+hand,lab+"端盖",side+"Hub","bearing");
      a("Bearing"+hand,lab+"花鼓轴承",side+"Hub","bearing");
    }
    a("Spindle","花鼓内轴",side+"Hub","bearing");
    for(let i=0;i<d.spokes;i++){
      a("Spoke"+i,"轮辐条 "+(i+1),side+"Spokes");
      a("Nipple"+i,"轮辐条帽 "+(i+1),side+"Spokes","hub","3.23 mm");
    }
    a("Rotor","碟片",wheel,"brake",d.width>38?"Ø 180 mm":"Ø 160 mm");
    a("Caliper",build.mechanical?"机械夹器":"液压夹器",host,"brake");
    a("Pads","来令片组",brake,"brake");a("Lever",d.bars==="drop"?"手变刹把":"刹把","bar","brake");
    a("Inboard","内侧来令片",side+"Pads","brake");a("Outboard","外侧来令片",side+"Pads","brake");
    a("PadSpring","片簧",side+"Pads","brake");
    a("Hose",build.mechanical?"制动线":"刹车油管",side+"Lever","brake");
    if(build.mechanical)a("InPad","固定片调节盘",brake,"brake");
    if(!build.mechanical)a("Block","夹器垫块",brake,"brake");
  }
  const drive=(id:string,name:string,parent?:string,size?:string,cut:Cut="chain",family?:string)=>add(id,name,"drive",parent,cut,size,family);
  const {loose,outer}=cluster(d),geared=d.cogs.length>1;
  drive("bb","中轴防水套","frame",undefined,"bearing");
  drive("safetyPlate","防脱片","leftArm");drive("crank","右曲柄轴组","frame","Ø 24 mm");drive("chainring","外盘片","crank",ringsFor(d,build.rings)[0]+" T");
  const rings=ringsFor(d,build.rings);
  if(rings.length>1){
    drive("innerRing","内盘片","crank",rings[1]+" T");
    drive("fd","前拨","frame");drive("fdGuard","前拨导板","fd");drive("fdCable","前变速线","leftShift");
    drive("leftShift",d.bars==="drop"?"左手变拨片":"左指拨",d.bars==="drop"?"frontLever":"bar");
    drive("fdLow","前拨内限位","fd");drive("fdHigh","前拨外限位","fd");
  }
  drive("chain","链条",undefined,d.links+" 节");drive("quickLink","快扣","chain","12.7 mm");
  drive("cassette",geared?"飞轮":"单速齿片","driver",d.cogs.length+" 速");
  drive("driver","塔基","rearWheel",undefined,"hub");
  for(const id of outer){
    const i=+(id.match(/\d+/)?.[0]??0);
    if(id==="carrier")drive(id,"铆合片组","cassette",d.cogs.slice(loose).join(" / ")+" T");
    else if(id.startsWith("cog"))drive(id,d.cogs[i]+" T 齿片","cassette",d.cogs[i]+" T","chain","cog");
    else drive(id,"第 "+i+" 垫圈","cassette","1.7 mm","chain","spacer");
  }
  drive("lockring","飞轮锁环","cassette","12 槽","hub");
  for(const side of ["right","left"]){
    const label=side==="left"?"左":"右";
    drive(side+"Arm",label+"曲柄","crank",d.crank+" mm");drive(side+"Pedal",label+"脚踏",side+"Arm",label==="左"?"左旋":"右旋","bearing");
  }
  drive("hanger","尾钩","swing");drive("derailleur",geared?"后拨":"张链器","hanger");
  drive("cage","外导板与转轴","derailleur");drive("innerPlate","内导板","cage");drive("upperPulley","导向轮","cage","12 T");drive("lowerPulley","张力轮","cage","12 T");
  if(geared){
    drive("shifter",d.bars==="flat"?"指拨":"右手变拨片",d.bars==="drop"?"rearLever":"bar");
    drive("shiftCable","后变速线","shifter");
    drive("barrel",d.bars==="flat"?"变速微调旋钮":"线管微调器","shifter");
    drive("B","导轮间隙螺钉","derailleur");drive("H","高速限位螺钉","derailleur");drive("L","低速限位螺钉","derailleur");
    drive("clamp","夹线螺栓","derailleur");
  }
  if(d.rack!=="none"){
    add("rack","后货架","rack",d.rack==="post"?"post":"swing",undefined,d.rackLength+" mm");
  }
  inventoryExtras(all,d,build.kit);
  return all;
}
