// The road model shares the seven assembly interfaces with the mountain bike.
// Retain the mount IDs for shared knowledge and existing garage records.
// Only the validated road options below alter the road assembly.
type Slots = Record<string,string>;
export const ROAD_RINGS = [50,34];
export const ROAD_COGS = [34,30,27,24,21,19,17,15,14,13,12,11];
export const ROAD_WIDTH = 30;
export const ROAD_ROLLOUT = Math.PI*(622+2*ROAD_WIDTH)/1000;
export const roadOptions = {
  "road.cassette": [30,32,34],
  "road.rim": [30,45,60],
  "road.width": [25,28,30,32,38],
  "road.bar": [380,400,420,440],
};
export type RoadOption = keyof typeof roadOptions;
export const roadKeys = Object.keys(roadOptions) as RoadOption[];
const defaults: Record<RoadOption,string> = {
  "road.cassette":"34", "road.rim":"45", "road.width":String(ROAD_WIDTH), "road.bar":"400",
};
const cassettes:Record<number,number[]>={
  30:[30,27,24,21,19,17,16,15,14,13,12,11],
  32:[32,28,25,22,19,17,16,15,14,13,12,11],
  34:ROAD_COGS,
};
function option(slots:Readonly<Slots>|undefined,key:RoadOption){
  const value=Number(slots?.[key]);
  return roadOptions[key].includes(value)?value:Number(defaults[key]);
}
export const roadCogs=(slots?:Readonly<Slots>)=>cassettes[option(slots,"road.cassette")];
export const roadRim=(slots?:Readonly<Slots>)=>option(slots,"road.rim");
export const roadWidth=(slots?:Readonly<Slots>)=>option(slots,"road.width");
export const roadBar=(slots?:Readonly<Slots>)=>option(slots,"road.bar");
export const roadRollout=(slots?:Readonly<Slots>)=>Math.PI*(622+2*roadWidth(slots))/1000;
export const roadSelection: Readonly<Slots> = Object.freeze({
  ...defaults,
  "bike.type":"road",
  "slot.rear_frame":"hardtail_alloy_29",
  "slot.fork":"rigid_carbon_fork",
  "slot.drivetrain_front":"crankset_2x_36_26t",
  "slot.drivetrain_rear":"cassette_12s_10_51t_rd",
  "slot.brakes":"hydraulic_disc_2piston_pm",
  "slot.wheelset":"wheelset_29_boost_ta_tubeless",
  "slot.seatpost":"rigid_seatpost_alloy",
});
export function isRoad(slots?:Readonly<Slots>){
  return slots?.["bike.type"]==="road";
}
export function roadIdentity(slots:Readonly<Slots>){
  return isRoad(slots)?"road/"+roadKeys.map(k=>option(slots,k)).join("/")+"/":"";
}
const roadEquipment:Record<string,string>={
  "slot.rear_frame":"公路车架 · 下沉式后上叉",
  "slot.fork":"碳纤维硬叉",
  "slot.drivetrain_front":"50 / 34T 双盘",
  "slot.seatpost":"直座管 · 短鼻坐垫",
};

export function roadLabel(slots:Readonly<Slots>,slot:string){
  if(slot==="slot.drivetrain_rear")return "12 速 · 11–"+roadCogs(slots)[0]+"T";
  if(slot==="slot.wheelset")return "700 × "+roadWidth(slots)+"C · "+roadRim(slots)+" mm 轮圈";
  if(slot==="slot.brakes")return roadBar(slots)+" mm 弯把 · 手变碟刹";
  return roadEquipment[slot];
}

// The text follows the parts the rider can actually select in this model.
const roadParts:Record<string,[string,string,string]>={
  frame_main:["公路车架","Road frame","上管连接头管和座管。较低的后上叉接点使后方三角形变小，给座管上段留出更多空间。"],
  handlebar_grips:["公路弯把与把带","Drop bar and bar tape","沿弯把从上把位移动到手变头和下把位，观察手的支撑位置与刹把的距离。"],
  shifter_cable:["右手变拨片与线管","Right shift paddle","右侧拨片控制后拨。在联动面板换后挡，观察拨片动作和链条的横向移动。"],
  shifter_left_cable:["左手变拨片与线管","Left shift paddle","左侧拨片控制前拨，带动链条在 50T 和 34T 之间切换。"],
  brake_levers_hoses:["手变刹把与油管","Integrated brake levers and hoses","手变将变速拨片和刹把装在一起。试捏刹把和换挡，比较两种操作的转动方向。"],
  crankset_2x:["公路双盘曲柄组","Compact double crankset","固定后齿和踏频，比较 50T 大盘和 34T 小盘每圈带动的链条长度。"],
  cassette_12s:["公路十二速飞轮","Road cassette","相邻两片齿数越接近，换挡时的传动比变化通常越小。"],
  tires_tubeless:["公路真空胎","Road slick tyres","齿比工具用 622 mm 胎圈座直径和两侧胎高估算轮周长。"],
  wheel_front_rim_hub:["700C 前轮组","Front road wheel","轮圈、辐条和花鼓围绕前轴装配。转动车把，观察刚性前叉与前轮共同转向。"],
  wheel_rear_rim_hub:["700C 后轮组","Rear road wheel","踩踏时飞轮经塔基带动后轮。切到滑行后，观察后轮与飞轮转动的差别。"],
  saddle:["短鼻公路坐垫","Short nose saddle","从上方观察中央开槽，从下方观察座弓如何夹在座杆头部。"],
  fork_rigid_carbon:["碳纤维公路硬叉","Rigid road fork","这辆车的前叉没有可调的避震行程。试转车把，观察舵管带动叉腿和前轮转向。"],
};
export function roadPart(id:string,slots?:Readonly<Slots>){
  const item=roadParts[id];
  if(!item)return;
  const width=roadWidth(slots);
  const [nameZh,nameEn,spec]=item;
  if(id==="tires_tubeless"&&width>=38)return {nameZh:"700 × "+width+"C 碎石真空胎",nameEn:"Gravel tubeless tyre",
    spec:"细颗粒胎面，两侧为交错肩齿。试着在同一碎石路段比较胎宽与胎压。"};
  if(id==="tires_tubeless")return {nameZh:"700 × "+width+"C 公路真空胎",nameEn,
    spec:width+" mm 是名义胎宽。"+spec};
  if(id==="cassette_12s")return {nameZh,nameEn,spec:"飞轮由 11T 至 "+roadCogs(slots)[0]+"T 的十二片齿轮组成。"+spec};
  if(id==="handlebar_grips")return {nameZh,nameEn,spec:"把宽 "+roadBar(slots)+" mm。"+spec};
  return {nameZh,nameEn,spec};
}
