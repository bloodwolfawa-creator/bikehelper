import type {RiderFit} from "../rider/fit";

// Physical actions are independent of the presentation. Pointer, keyboard
// and touch all pass through the same contact and interlock checks.
export const toolNames={
  hand:"手",hex:"内六角",torque:"扭力扳手",block:"运输垫块",socket:"锁环套筒",whip:"链鞭",
  wrench:"活动扳手",free:"旋飞套筒",pump:"打气筒",lever:"撬胎棒",probe:"检胎布",
  patch:"补片",tweezer:"尖嘴钳",tube:"备用内胎",tape:"衬带",ruler:"量规",
  cable:"调线钳",cross:"螺丝刀",air:"高压气筒",spoke:"辐条扳手",link:"魔术扣钳",newLink:"新扣",
  strap:"束带",pin:"保险销",spare:"备件",cap:"预紧盖工具",grease:"指定润滑剂",rag:"清洁布",
} as const;
export type Tool=keyof typeof toolNames;
export const gestures={tap:"点按",cw:"顺时针转",ccw:"逆时针转",up:"向上拉",down:"向下压",left:"向左推",right:"向右拉",
  spin:"拨转",rock:"往复摇动",pump:"上下压送",plunge:"来回抽拉",turn:"双向旋转",lift:"沿座管拖动",slide:"左右平移",scrub:"往复擦拭",press:"按住"} as const;
export type Gesture=keyof typeof gestures;
export const symbols:Record<Gesture,string>={tap:"◎",cw:"↻",ccw:"↺",up:"↑",down:"↓",left:"←",right:"→",spin:"⟳",rock:"↔",pump:"↕",plunge:"↔",turn:"⟲",lift:"↕",slide:"↔",scrub:"↔",press:"●"};
export type Station="seat"|"cassette"|"tube"|"disc"|"headset"|"shift"|"fork"|"shock"|"rim"|"hub"|"crank"|"chain"|"rack";
export const titles:Record<Station,string>={seat:"座高",cassette:"拆飞轮",tube:"轮胎与内胎",disc:"碟刹",headset:"碗组",shift:"后拨",fork:"气叉",shock:"后胆",rim:"轮组校正",hub:"花鼓",crank:"曲柄中轴",chain:"链条",rack:"装载"};
export type Snapshot={fit:RiderFit;qr:boolean;mechanical:boolean;road:boolean;single:boolean;rigid:boolean;coil:boolean;soft:boolean;tubeless:boolean;
  rack:boolean;teeth:number[];at:number;shift:Values;values:Values};
export type Values=Record<string,number>;
export type Job={
  id:string;station:Station;name:string;brief:string;
  why:[string,string,string,string];because:string;
  fault?:Values;stop?:boolean;transfer?:"remove"|"install";
};
export type Note={text:string;kind:"ok"|"wrong"|"info"};
export type Save={v:Values;message:Note;done:boolean;tool:Tool};
export type Work=Save&{
  job:Job;bike:Snapshot;live:boolean;both?:boolean;history:Save[];attempts:number;hints:boolean;
  applied?:string;reasoning?:number;answered:boolean;started:number;counter:number;cycle:number;
};
export type Operation={
  id:string;name:string;tool:Tool;gesture:Gesture;instruction:string;
  perform:(delta:number)=>void;scale?:number;minimum?:number;radians?:boolean;pivot?:string;optional?:boolean
};
export type Board={
  scene:Station|"axle"|"stack";phase:string;reading:string;tools:Tool[];ops:Operation[];
  support?:{id:string;name:string;failure:string};
  progress:number;extra?:(id:string,tool:Tool,delta:number)=>boolean;
};
export const op=(id:string,name:string,tool:Tool,gesture:Gesture,instruction:string,perform:(delta:number)=>void,more?:Partial<Operation>):Operation=>
  ({id,name,tool,gesture,instruction,perform,...more});
export function note(w:Work,text:string,kind:Note["kind"]="ok"){w.message={text,kind}}
export function miss(w:Work,text:string){w.attempts++;note(w,text,"wrong")}
export function finish(w:Work,text:string){w.done=true;note(w,text)}
export function step(w:Work,text:string,next=w.v.step+1,tool:Tool="hand"){
  w.v.step=next;
  // Lay down a finished tool. The mechanic must pick up the next one.
  if(w.tool!==tool)w.tool="hand";
  note(w,text);
}
export function capture(w:Work):Save{
  return {v:{...w.v},message:{...w.message},tool:w.tool,done:w.done};
}
export function undo(w:Work){
  const previous=w.history.pop();
  if(!previous)return;
  Object.assign(w,previous,{reasoning:undefined,answered:false});w.counter++;
}
export function create(job:Job,bike:Snapshot,live=false,guide=true):Work{
  // Training starts from a controlled specimen. An unrelated adjustment
  // on the owner's bike must never change the stated fault or answer.
  const v={...live?bike.values:{seat:1,offset:0,keeper:1,cable:0,high:0,low:0,index:0,gap:0,lock:0,broken:0},...!live?job.fault:{},step:0};
  if(job.station==="seat")Object.assign(v,{height:live?bike.fit.saddle:830});
  if(job.transfer)Object.assign(v,{step:job.transfer==="remove"?6:11,skewer:2,angle:0,out:job.transfer==="remove"?0:5});
  return {job,bike,live,v,history:[],message:{text:live?"直接操作本车，调整结果可带去试骑。":job.brief,kind:"info"},done:false,
    attempts:0,tool:"hand",hints:guide,answered:false,started:Date.now(),counter:0,cycle:Math.floor(Math.random()*3)};
}
export const clockwise=(g:Gesture)=>g==="cw"||g==="ccw"||g==="turn"||g==="spin";
export const direction=(g:Gesture)=>g==="ccw"||g==="left"||g==="up"?-1:1;
export function action(w:Work,board:Board,id:string,delta:number,holding=false){
  if(w.done)return;
  const {tool}=w;
  const next=board.ops.find(a=>a.id===id&&a.tool===tool);
  const previous=capture(w);
  w.counter++;
  if(!next){
    if(!board.extra?.(id,tool,delta)){
      const other=board.ops.find(a=>a.id===id);
      if(other)miss(w,tool==="hand"?"徒手使不上力，先观察接口形状。":toolNames[tool]+"无法在这里正确咬合。");
      else miss(w,"这个部件还受其他零件约束。检查固定点和受力方向。");
    }
  }else{
    const g=next.gesture;
    if(["cw","ccw","left","right","up","down"].includes(g)&&Math.sign(delta)!==direction(g)){
      miss(w,clockwise(g)?"方向相反，阻力增大。先停手再核对方向。":"方向不对，部件仍在原位。");return;
    }
    if(board.support&&w.both&&!holding){
      // Losing counterforce lets the carrier spin with the tool.
      if(board.support.id==="brace")w.v.angle=(w.v.angle||0)-Math.max(-.69,delta);
      miss(w,board.support.failure);
    }else next.perform(delta);
  }
  if(w.done||JSON.stringify(w.v)!==JSON.stringify(previous.v)){
    w.history.push(previous);if(w.history.length>80)w.history.shift();
  }
}
// Default travel in pointer spans. Sliding parts must reach their seats
// on the very frame that the gesture becomes eligible to commit.
export const commitTravel=.62;
export const limit=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
