import {engagedTurns} from "../design/spokes";
import {serial,sideOf,type Side} from "./kit";
import {held,inPlace,parked,type State,type World} from "./state";

export const faceBolts=serial("faceBolt",4),stemBolts=serial("stemPinch",2),
  armBolts=serial("armPinch",2),ringBolts=serial("ringBolt",4);
export const discBolts=(side:Side)=>serial(side+"DiscBolt",6);
const seat=(...ids:string[])=>ids;
const retained:Record<string,string[]>={
  cap:seat("capBolt"),face:faceBolts,bar:seat("face"),spacers:seat("stem"),headset:seat("spacers"),
  splitRing:seat("headset"),upperRace:seat("splitRing"),lowerRace:seat("fork"),
  stem:seat("cap"),fork:seat("cap","stem","spacers","headset","splitRing"),
  lowers:seat("leftFoot","rightFoot"),swing:seat("mainPivot","swingEye","leftSwingEye"),
  link:seat("swingEye","rockerEye"),leftLink:seat("leftSwingEye","leftRockerEye"),
  rocker:seat("rockerEye","leftRockerEye","shockEye","rockerPivot"),shock:seat("shockEye","shockFoot"),
  leftArm:seat("preload"),crank:seat("leftArm"),bb:seat("crank","rightCup"),
  leftCup:seat("crank"),rightCup:seat("crank"),
  chainring:ringBolts,innerRing:ringBolts,fd:seat("fdMount","fdCable"),
  jawL:seat("saddleBolt"),jawR:seat("saddleBolt"),dropWire:[],
  lowerCradle:seat("upperCradle","saddle"),upperCradle:seat("saddleBolt"),
  dropRemote:seat("remoteBolt","dropWire"),
  rightPlug:[],leftPlug:[],rearHood:[],frontHood:[],rightGrip:[],leftGrip:[],shiftCable:[],fdCable:[],shifter:seat("shiftCable"),leftShift:seat("fdCable"),
  fitBottleCage:seat("fitBottleCageBolt0","fitBottleCageBolt1"),
  fitReserveCage:seat("fitReserveCageBolt0","fitReserveCageBolt1"),
  postAdapter:seat("postAdapterBolt"),rack:seat("leftRackBolt","rightRackBolt"),hanger:seat("hangerBolt","rearWheel"),
  derailleur:seat("mountBolt","shiftCable"),innerPlate:seat("upperBolt","lowerBolt"),
  upperPulley:seat("upperBolt","innerPlate"),lowerPulley:seat("lowerBolt","innerPlate"),
  driver:seat("rearEndR","rearWheel"),
};
const clampGroups:Record<string,string[]>={
  stem:stemBolts,leftArm:armBolts,safetyPlate:armBolts,
  leftPlug:["leftPlugBolt"],rightPlug:["rightPlugBolt"],
  leftGrip:["leftGripBolt"],rightGrip:["rightGripBolt"],shifter:["triggerBolt"],leftShift:["leftTriggerBolt"],
  dropWire:["dropAnchor"],fdCable:["fdAnchor"],shiftCable:["clamp"],
  frontLever:["frontLeverBolt"],rearLever:["rearLeverBolt"],
};

export const lockedOn=(w:World,s:State,id:string)=>w.bolts.has(id)&&held(w,s,id);
export const attached=(w:World,s:State,id:string)=>w.parts.has(id)&&!parked(s,id);
const connected=(w:World,s:State,prefix:string)=>attached(w,s,prefix+"Hose")&&attached(w,s,prefix+"Union");
function blockers(w:World,id:string){
  const side=sideOf(id),sub=(...ids:string[])=>ids.map(k=>side+k);
  if(id===side+"Nut"&&w.build.quick)return [];
  if(id===side+"ConeL")return sub("Axle");
  if(id===side+"ConeR")return sub("Nut");
  if(id===side+"Rotor")return [...discBolts(side),side+"Wheel"];
  if(id===side+"Caliper")return sub("Caliper0","Caliper1","Union");
  if(id===side+"Hose")return sub("Union");
  if(id===side+"Band")return sub("LeverBolt");
  if(id===side+"Lever")return [...(w.d.bars==="drop"?[side+"LeverBolt"]:[]),
    ...(w.d.bars==="drop"?[side==="front"?"fdCable":"shiftCable"]:[])];
  if(id===side+"Pads")return sub("PadPin");
  if(/(Inboard|Outboard|PadSpring)$/.test(id))return sub("Pads");
  if(/(EndL|EndR)$/.test(id))return sub("Wheel","Axle");
  if(id===side+"Spindle")return [...sub("EndL","EndR"),...side==="rear"?["driver"]:[]];
  if(id.endsWith("BearingR")||id.endsWith("BearingL"))return sub("Spindle");
  if(id===side+"Hub")return [...sub("Wheel","Spokes","Rotor","Axle"),...side==="rear"?["driver"]:[]];
  if(id===side+"Rim")return sub("Wheel","Spokes","Tyre");
  if(id===side+"Spokes")return serial(side+"Spoke",w.d.spokes);
  if(id===side+"Valve"&&w.build.sealed)return sub("Tyre");
  const wire=id.match(/Spoke(\d+)$/),nut=id.match(/Nipple(\d+)$/);
  if(wire)return sub("Nipple"+wire[1]);
  if(id===side+"Tape")return sub("Tyre",w.build.sealed?"Valve":"Tube");
  if(nut)return sub("Tyre","Tape");
  return retained[id];
}

export function limit(w:World,s:State,id:string,returning=false){
  const side=sideOf(id),build=w.build;
  if(w.d.bars==="drop"){
    const i=+(side==="rear");
    if(id.endsWith("Grip")&&!returning&&s.wrap[+(id==="rightGrip")]>0)return "把带仍然缠在弯把上。";
    if(id.endsWith("Hood")&&!returning&&!s.hood[i])return "胶套的定位唇仍卡在手变座后缘。";
    if(id.endsWith("Band")&&(s.wrap[i]>0||attached(w,s,(i?"right":"left")+"Plug")))return "把带或把堵挡住夹环的滑出路径。";
    if(id.endsWith("Lever")&&s.wrap[i]>.25)return "把带还绕过手变座。";
    if(id.endsWith("Lever")&&returning&&parked(s,side+"Band"))return "弯把上没有手变夹环。";
  }
  if(id==="upperCradle"&&held(w,s,"saddleFrontBolt"))return "前螺栓仍将压板压在座弓上。";
  if(id==="upperCradle"&&returning&&parked(s,"lowerCradle"))return "夹头上没有下托。";
  if(id==="dropWire"&&returning&&(parked(s,"post")||parked(s,"dropRemote")))return "控制线缺少座管底端或线控支点。";
  if(id==="lowers"&&w.d.suspension==="rigid"||id==="swing"&&w.d.suspension!=="full")return "这里是连续成形的结构，没有独立的接合面。";
  if(w.d.bars==="drop"&&(id==="shifter"||id==="leftShift"))return "拨片与刹把共用支座，不能单独从车把拔出。";
  if(id==="lowers"&&!build.coil&&s.front.gas>0)return "前叉气室仍带压，禁止释放下叉固定件。";
  if(["upperRace","lowerRace","splitRing","headset","spacers","stem","cap"].includes(id)&&returning){
    // A steerer must be through the lower and upper bearings to centre
    // the compression ring. The bearings themselves seat in the head tube.
    if(!["upperRace","lowerRace"].includes(id)&&parked(s,"fork"))return "头管内没有舵管，环件缺少定位。";
  }
  if(id===side+"Nut"&&w.build.quick){
    if(returning&&parked(s,side+"Axle"))return "快拆杆未穿过花鼓。";
    if(s[side].qr||s[side].nut<6)return "调节螺母仍在快拆杆螺纹内。";
  }
  if(id==="cassette"&&returning&&!parked(s,"lockring"))return "锁环封住了塔基。";
  if(id==="fork"&&returning&&parked(s,"lowerRace"))return "下轴承不在冠座与头管之间。";
  const cableTether=(id==="bar"||id==="stem"&&attached(w,s,"bar"))&&(
    ["front","rear"].some(k=>attached(w,s,k+"Lever")&&connected(w,s,k))||
    attached(w,s,"shiftCable")||attached(w,s,"fdCable")||attached(w,s,"dropWire"));
  if(cableTether)return "整把仍被接到车架的管线牵住，无法完全移到盘中。";
  if(id===side+"Lever"&&connected(w,s,side))return "另一端的管线还接在夹器上。";
  if(id==="swing"&&(connected(w,s,"rear")&&attached(w,s,"rearCaliper")||attached(w,s,"shiftCable")&&attached(w,s,"derailleur")))
    return "后叉上的管线仍跨过车架转轴。";
  if((id==="lowers"||id==="fork"&&attached(w,s,"lowers"))&&attached(w,s,"frontCaliper")&&connected(w,s,"front"))
    return "前夹器还被制动管线牵住。";
  if(id==="leftArm"&&s.tab)return "防脱片的插销仍扣在曲柄轴上。";
  if(id==="safetyPlate"&&s.tab)return "防脱片仍扣在轴孔。";
  if(id==="safetyPlate"&&attached(w,s,"armPinch1"))return "内侧夹紧螺栓仍穿过防脱片的支点孔。";
  if(id==="rack"&&w.d.rack==="none")return "这里没有货架安装面。";
  if((id==="fitBottle"||id==="fitReserve")&&returning&&parked(s,id+"Cage"))return "壶架不在安装位，水壶没有支撑。";
  if(id==="fitReserveCage"&&returning&&parked(s,"postAdapter"))return "座杆转接架不在安装位。";
  if(w.parts.get(id)?.mount)return;
  const chainTaut=attached(w,s,"chain")&&!s.unshipped&&!s.open&&!s.cut;
  if(chainTaut&&(["crank","derailleur","hanger","swing","fd"].includes(id)||id===((s.inner>.5)?"innerRing":"chainring")))
    return "链条仍套在齿面或穿过导板，限制了横向移动。";
  if(id==="chainring"&&attached(w,s,"rightPedal"))return "脚踏平台挡住了外盘片的移出路径。";
  if(id==="innerRing"&&attached(w,s,"crank"))return "内盘片在盘爪内侧，中轴挡住了轴向路径。";
  if(id===side+"Spokes"&&serial(side+"Nipple",w.d.spokes).some(k=>!parked(s,k)))return "圈床里还有辐条帽。";
  const nut=id.match(/Nipple(\d+)$/);
  if(nut&&s[side].spokes[+nut[1]]>-engagedTurns&&!returning)return "辐条帽仍咬合 "+ +(engagedTurns+s[side].spokes[+nut[1]]).toFixed(2)+" 圈。";
  if(/(Spoke|Nipple)\d+$/.test(id)&&returning){
    if(parked(s,side+"Rim")||parked(s,side+"Hub"))return "轮圈与花鼓不在同一装配位置。";
    if(nut&&parked(s,side+"Spoke"+nut[1]))return "辐条帽没有可啮合的辐条。";
  }
  if(clampGroups[id]?.some(k=>lockedOn(w,s,k)))return "夹紧面之间仍有预紧力，无法滑出。";
  const block=blockers(w,id);
  if(!block)return returning?undefined:"这里属于固定或一体化总成，没有单独的退出轴线。";
  const first=block.find(k=>attached(w,s,k));
  if(first){
    if(first.endsWith("Cable")||first.endsWith("Union"))return "管线仍然接在支座上。";
    if(first.endsWith("Wheel"))return "车轮两侧仍受叉端限制。";
    if(first.endsWith("Pads"))return "两侧片与片簧仍在夹器槽内。";
    return w.parts.get(first)!.name+"仍占据装配路径。";
  }
}
export function twistingLimit(w:World,s:State,id:string,turns:number){
  if(w.d.bars==="drop"&&id.endsWith("LeverBolt")&&attached(w,s,sideOf(id)+"Hood")&&!s.hood[+(sideOf(id)==="rear")])
    return "胶套盖住了夹环螺栓的工具孔。";
  if(id.includes("CageBolt")&&attached(w,s,id.split("CageBolt")[0]))return "水壶挡在螺钉上方，内六角无法插入。";
  if(/^(left|right)Foot$/.test(id)&&turns<0&&!w.build.coil&&s.front.gas>0)return "气室仍带压，不能释放叉底螺栓。";
  if(/Cup$/.test(id)&&attached(w,s,"crank"))return "曲柄轴仍穿过两侧轴碗，套筒无法套入。";
  if(id==="preload"&&armBolts.some(k=>lockedOn(w,s,k))&&turns>0)return "夹紧螺栓锁住了左曲柄，预紧盖不能再改变轴向间隙。";
}
export function mountingLimit(w:World,s:State,id:string){
  if(id.includes("CageBolt")){
    const root=id.split("CageBolt")[0];
    if(parked(s,root+"Cage"))return "壶架孔没有与安装座重合。";
    if(attached(w,s,root))return "水壶挡在螺钉上方。";
  }
  if(w.d.bars==="drop"&&id.endsWith("LeverBolt")&&(parked(s,sideOf(id)+"Band")||parked(s,sideOf(id)+"Lever")))return "手变座和夹环没有对齐。";
  if(id==="postAdapterBolt"&&parked(s,"postAdapter"))return "转接架夹口不在座杆上。";
  if(/^(mainPivot|rockerPivot|shockEye|shockFoot|(?:leftS|s)wingEye|(?:leftR|r)ockerEye)$/.test(id)){
    const detached=["swing","link","leftLink","rocker","shock"].find(k=>retained[k].includes(id)&&parked(s,k));
    if(detached)return w.parts.get(detached)!.name+"还没有对准轴孔。";
  }
  if(/Cup$/.test(id)&&attached(w,s,"crank"))return "轴组遮住了中轴孔。";
  if(id==="cassette"&&!parked(s,"lockring"))return "锁环封住了塔基。";
  if(id==="lockring"&&(parked(s,"driver")||parked(s,"cassette")||!s.stack.length))return "没有可压住的片组或塔基。";
  if(/DiscBolt/.test(id)&&parked(s,sideOf(id)+"Rotor"))return "碟片与花鼓安装孔分离。";
  if(/(Union|Caliper\d)$/.test(id)&&parked(s,sideOf(id)+"Caliper"))return "夹器和安装位已经分离。";
  if(id.endsWith("Union")&&parked(s,sideOf(id)+"Hose"))return "管线不在接头内。";
  if(id==="mountBolt"&&(parked(s,"derailleur")||parked(s,"hanger")))return "安装耳与尾钩还没有对齐。";
  if(id==="hangerBolt"&&parked(s,"hanger"))return "尾钩还没有就位。";
  if(/^faceBolt/.test(id)&&parked(s,"face"))return "面盖与把立分离。";
  if(/^ringBolt/.test(id)&&parked(s,"chainring"))return "盘片不在盘爪上。";
  if(/^(left|right)Foot$/.test(id)&&parked(s,"lowers"))return "下叉和轴杆分离。";
  if(/^(upper|lower)Bolt$/.test(id)&&parked(s,"innerPlate"))return "内导板不在导轮螺栓的另一侧。";
  if(id==="fork"&&(inPlace(w,s,"lowerRace")&&parked(s,"cap")===false))return "舵管顶端仍有连接件。";
  if(id==="capBolt"&&parked(s,"cap"))return "顶盖不在安装面上。";
  if(id==="saddleBolt"&&(w.build.dropper?parked(s,"upperCradle"):parked(s,"jawL")||parked(s,"jawR")))return "座弓夹头缺少配对件。";
  if(id==="leftArm"&&parked(s,"crank"))return "花键轴还没有穿出中轴。";
  if(id==="preload"&&parked(s,"leftArm"))return "左曲柄没有就位，轴端缺少受力面。";
  if(id==="safetyPlate"&&parked(s,"leftArm"))return "夹紧槽没有就位。";
  if(id==="frontAxle"||id==="rearAxle"){
    const side=sideOf(id);
    if(w.build.quick&&s[side].qr)return "偏心凸轮仍然合拢。";
  }
  if(["saddle","post","seatClamp","chain","quickLink","cassette"].includes(id)||w.outer.includes(id)||
    /^((rear|front)(Wheel|Axle|Tyre|Tube))$/.test(id)||w.bolts.has(id))return;
  return limit(w,s,id,true);
}
