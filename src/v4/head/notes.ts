import type { Interaction } from "../foundation/contracts";
const text:Record<string,string>={
  frame_main:"头管包围舵管，是观察转向轴的固定参照。",
  headset_assembly:"上碗组支承舵管上端，最下方的垫圈从这里分开。",
  "g1.lower":"下轴承靠近底档，支承转向。外圈与叉肩的缝隙仅作示意。",
  "g1.race":"底档位于叉肩上方，为下轴承提供支承。",
  "g1.steerer":"舵管穿过头管与后夹，把转向传给前叉。",
  "g1.bottom":"下垫圈位于上碗组和中垫圈之间，支承上方叠层。",
  "g1.middle":"中垫圈夹在上、下垫圈之间，叠放高度影响把立位置。",
  "g1.top":"上垫圈托住把立后夹，沿舵管与中垫圈分开。",
  "g1.back":"后夹环抱舵管，把车把的转动传给前叉。",
  stem:"把立从后夹延伸到面盖，连接舵管与车把。",
  "g1.face":"面盖与把立共同夹持车把，展开时一起移动。",
  "g1.cap":"顶盖位于后夹上方，将预压力传到下方叠层。",
  "g1.preload":"预压螺栓穿过顶盖中心，内部锚固未展示。",
  handlebar_grips:"车把在面盖处与把立相接，供双手控制方向。",
  suspension_fork:"叉肩连接舵管和两侧上管，展开时保持原位。",
  "g1.arch":"叉桥跨在两支底筒之间，让两侧一起运动。",
  "g1.dialR":"拨片位于右肩座，表示前叉调节入口。",
  "g1.retainerR":"中央固定件将拨片保持在肩座上。",
  "g1.airL":"气盖位于左肩座上方，覆盖气阀位置。",
  "g1.preloadL":"左肩旋钮表示弹簧预载调节入口。",
  "g1.plugR":"右肩盖封闭叉腿上端。",
  fork_coil:"弹簧叉的两支上管从叉肩伸入底筒，左肩为预载调节入口。",
  fork_rigid_carbon:"硬叉通过两支固定叉腿把前轮连接到舵管。",
};
export function note(frame:Interaction){
  const id=frame.selectedId || "";
  if(!frame.order.includes("g1.middle"))
    return "原版只展示把立与碗组的分离，垫圈和顶盖未单独建模。";
  if(!id) return frame.level==="assembly"?"沿舵管分开上部总成，头管和前叉保持原位。":
    frame.level==="local"?"拖动滑杆，观察三片垫圈、把立和顶盖沿舵管分开。":"点选垫圈查看相邻件，预压螺栓与顶盖单独分开。";
  if(text[id])return text[id];
  if(id.includes("faceBolt"))return "面盖螺栓将面盖与把立连接，随把立移动。";
  if(id.includes("rearBolt"))return "后夹螺栓用于夹紧舵管，随把立移动。";
  if(id.includes("wiper"))return "防尘唇围绕上管，减少灰尘进入底筒。";
  if(id.includes("upperTube"))return "上管从叉肩伸向底筒，为伸缩提供导向。";
  if(id.includes("leg") && frame.order.includes("fork_rigid_carbon"))return "固定叉腿把叉肩连接到前轮轴。";
  if(id.includes("leg"))return "底筒容纳上管，下端连接前轮轴。";
  if(id.includes("seat"))return "肩座位于上管顶部，承载外部调节件。";
  return "前叉连接转向部件与前轮。";
}
