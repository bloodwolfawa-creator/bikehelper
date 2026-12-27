import type {Cut,Zone} from "./geometry";

import type {Plate} from "../sandbox/breakdown";

// Links are optional. Geometry and labels have no network dependencies.
const images={
  breakerTool:["CT-3.3 · 截链器","https://www.parktool.com/en-us/product/chain-tool-ct-3-3"],
  pistonTools:["PP-1.2 · 活塞推片","https://www.parktool.com/en-us/product/hydraulic-brake-piston-press-pp-1-2"],
  bleedTool:["BKM-1.2 · 排气工具","https://www.parktool.com/en-us/product/hydraulic-brake-bleed-kit-mineral-bkm-1-2"],
  cassetteTool:["SR-12.2 · 链鞭","https://www.parktool.com/en-us/product/sprocket-remover-chain-whip-sr-12-2"],
  torqueTools:["TW-5.2 · 扭力扳手","https://www.parktool.com/en-us/product/ratcheting-click-type-torque-wrench-tw-5-2"],
  wearChain:["Park Tool · 链条磨耗尺与传动级别","https://www.parktool.com/en-us/product/chain-checker-cc-4-2"],
  wearPads:["SHIMANO · 液压碟刹摩擦面","https://si.shimano.com/en/pdfs/um/8VR0A/UM-8VR0A-010-ENG.pdf#page=4"],
  wearTire:["Schwalbe · 外胎磨损与气压","https://www.schwalbe.com/en/technology-faq/tire-wear/"],
  wearHub:["DT Swiss · 花鼓轴承与预载","https://www.dtswiss.com/en/wheels/wheels-technology/bearing-technology"],
  toolsPatch:["Park Tool · 内胎漏点与补片","https://www.parktool.com/en-us/blog/repair-help/inner-tube-repair"],
  bikeThread:["Park Tool · 螺纹与扭矩","https://www.parktool.com/en-us/blog/repair-help/torque-specifications-and-concepts"],
  tubelessref:["Schwalbe · 小孔密封","https://www.schwalbe.com/en/technology-faq/puncture-protection/"],
  spokeHandle:["TM-1 · 张力计","https://www.parktool.com/en-int/product/spoke-tension-meter-tm-1"],
  hangerSetup:["DAG-3 · 对边与气嘴基准","https://www.parktool.com/assets/doc/product/DAG-3_instructions.pdf#page=2"],
  wiperDrag:["RockShox · 滑动摩擦与润滑","https://www.sram.com/en/rockshox/rockshox-technology/friction-story"],
  oilCup:["SHIMANO · 排气块与油杯","https://si.shimano.com/en/pdfs/dm/RADBR10/DM-RADBR10-07-ENG.pdf#page=63"],
  hangerTool:["DAG-3 · 尾钩校正仪","https://www.parktool.com/en-us/product/derailleur-hanger-alignment-gauge-dag-3"],
  wearDirty:["SHIMANO · 清洁与传动","https://bike.shimano.com/en-NA/stories/article/a-clean-chain.html"],
  brakesReset:["SHIMANO · 来令片与活塞回位","https://si.shimano.com/en/pdfs/dm/GN0001/DM-GN0001-30-ENG.pdf#page=110"],
  threadFix:["Böllhoff · 金属螺纹衬套","https://www.boellhoff.com/us-en/products/special-fasteners/repair-solutions/"],
  wearCog:["Park Tool · 链条与齿面磨损","https://www.parktool.com/en-us/blog/repair-help/when-to-replace-a-chain-on-a-bicycle"],
  wearHeat:["SHIMANO · 碟片与散热","https://bike.shimano.com/stories/article/shimano-road-and-gravel-hydraulic-disc-brakes.html"],
  chainOil:["SHIMANO · 刹车片与碟片沾油","https://si.shimano.com/en/pdfs/si/8JZ0A/SI-8JZ0A-004-ENG.pdf#page=1"],
  stayPin:["Transition · 左右枢轴实物","https://www.transitionbikes.com/SupportFiles/Scout_Sentinel_SBG_Pivot_Bearing_Serivce2.pdf#page=4"],
  linkPins:["BOLD · 两侧短轴与后胆安装图","https://asset-misc.scott-sports.com/Bol/Bold_Linkin_Manual_A4_2022_EN.pdf#page=23"],
  rocker:["Trek · 摇臂与枢轴","https://media.trekbikes.com/image/upload/v1696528373/TK_PowerFly_FS_ServiceManual_MY23_Rev1_EN-US_2023-10-03.pdf#page=4"],
  rockerImg:["Cascade · 摇臂与轴承实物","https://cascadecomponents.bike/products/stumpjumper-alloy-link"],
  spider:["FC-M5100-1 · 四孔盘片","https://si.shimano.com/it/pdfs/ev/FC-M5100-1-4668/EV-FC-M5100-1-4668.pdf#page=1"],
  rear:["SHIMANO RD-M8100 · 后拨分解","https://si.shimano.com/en/pdfs/ev/RD-M8100-4518/EV-RD-M8100-4518A.pdf#page=1"],
  cass:["RD-M8100 · 实物外形","https://bike.shimano.com/products/components/pdp.P-RD-M8100-SGS.html"],
  shifter:["SL-M8100 · 指拨","https://si.shimano.com/de/pdfs/ev/SL-M8100-4520/EV-SL-M8100-4520.pdf#page=1"],
  cluster:["CS-M7100 · 片组与托架","https://si.shimano.com/en/pdfs/ev/CS-M7100-4598/EV-CS-M7100-4598B.pdf#page=1"],
  cassette:["CS-HG500 · 卡式飞轮","https://si.shimano.com/en/pdfs/ev/CS-HG500-10-3861/EV-CS-HG500-10-3861A.pdf#page=1"],
  single:["CT-S500 · 张链器","https://si.shimano.com/zh-CN/pdfs/ev/CT-S500-2630/EV-CT-S500-2630A.pdf#page=1"],
  chain:["SHIMANO · 链条与快扣","https://si.shimano.com/en/pdfs/dm/MACN001/DM-MACN001-04-ENG.pdf#page=5"],
  brake:["BR-M8100 · 夹器与来令片","https://si.shimano.com/en/pdfs/ev/BR-M8100-4505/EV-BR-M8100-4505C.pdf#page=1"],
  brakeimg:["BR-M8100 · 实物外形","https://bike.shimano.com/products/components/pdp.P-BR-M8100.html"],
  brake2:["BL-M8100 · 刹把分解","https://si.shimano.com/en/pdfs/ev/BL-M8100-4504/EV-BL-M8100-4504B.pdf#page=1"],
  fox:["RockShox · 前叉剖面","https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/front-suspension/2023-zeb-lyrik-pike-service-manual.pdf#page=25"],
  shock:["RockShox · 后避震器","https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/rear-suspension/2023-deluxe-service-manual.pdf#page=15"],
  hub:["DT Swiss · 花鼓维修图册","https://www.dtswiss.com/en/support/manuals"],
  pawl:["Ritchey · 棘爪与弹簧","https://ritcheylogic.com/bike/wheels/wcs-hub-rear-service-kit-pawls-and-springs"],
  crank:["FC-M8100 · 曲柄组件","https://si.shimano.com/en/pdfs/ev/FC-M8100-4508/EV-FC-M8100-4508C.pdf#page=1"],
  bb:["FC-MT611 · 轴与轴碗","https://si.shimano.com/en/pdfs/ev/FC-MT611-1-4746/EV-FC-MT611-1-4746B.pdf#page=1"],
  bicycleimg:["SM-BB52 · 螺纹中轴","https://bike.shimano.com/products/components/pdp.P-SM-BB52.html"],
  head:["Cane Creek · 碗组堆叠","https://canecreek.com/wp-content/uploads/2018/02/40-IS-Instructions.pdf#page=1"],
  bearing:["SKF · 滚动轴承剖面","https://cdn.skfmediahub.skf.com/api/public/0901d1968020b9ca/pdf_preview_medium/0901d1968020b9ca_pdf_preview_medium.pdf#page=16"],
  seat:["Ritchey · 座弓夹具","https://ritcheylogic.com/bike/seatposts/wcs-1-bolt-seatpost"],
  rack:["Tubus · 后货架连接图","https://www.tubus.com/fileadmin/user_upload/tubus/downloads/montageanleitungen/hinterradtraeger/1711101_TU_Cargo_Evo_MA_10.0.pdf#page=1"],
  rim:["WH-M8100 · 轮组分解","https://si.shimano.com/en/pdfs/ev/WH-M8100-TL-R12-B-29-4525/EV-WH-M8100-TL-R12-B-29-4525C.pdf#page=1"],
  tyre:["Schwalbe · 轮胎与气门","https://www.schwalbe.com/media/32/85/58/1694006374/Schwalbe-TechInfo-2015_GB.pdf#page=38"],
  lever105:["ST-R7020 · 手变结构","https://si.shimano.com/es/pdfs/ev/ST-R7020-4341/EV-ST-R7020-4341F.pdf#page=1"],
  leverAngle:["ST-R7020 · 手变外形","https://bike.shimano.com/products/components/pdp.P-ST-R7020-L.html"],
  frontSide:["FD-R7000 · 前拨","https://si.shimano.com/ko/pdfs/ev/FD-R7000-4332/EV-FD-R7000-4332C.pdf#page=1"],
  mechBrake:["BR-M375 · 线刹夹器","https://si.shimano.com/ko/pdfs/ev/SM-RT30-M/EV-BR-M375-F-3229.pdf#page=1"],
  cableLook:["BR-M375 · 实物","https://bike.shimano.com/products/components/pdp.P-BR-M375.html"],
  sixRotor:["SM-RT66 · 六孔碟片","https://bike.shimano.com/en-NA/products/components/pdp.P-SM-RT66.html"],
  brakeParts:["BR-M7000 · 接头与六孔安装","https://si.shimano.com/ko/pdfs/ev/BR-M7000-3980/EV-BR-M7000-3980E.pdf#page=1"],
  pedals:["PD-GR500 · 脚踏组件","https://si.shimano.com/de/pdfs/ev/PD-GR500-4223/EV-PD-GR500-4223.pdf#page=1"],
  footThread:["SHIMANO · 脚踏旋向","https://si.shimano.com/en/pdfs/dm/GN0001/DM-GN0001-27-ENG.pdf#page=161"],
  threaded:["SHIMANO · 英制轴碗","https://si.shimano.com/en/pdfs/si/0076A/SI-0076A-002-ENG.pdf#page=1"],
  arm:["SHIMANO · 防脱片与预紧盖","https://si.shimano.com/en/pdfs/dm/UAFC001/DM-UAFC001.pdf#page=15"],
  spokeNut:["DT Swiss · 辐条帽","https://www.dtswiss.com/en/components/spokes-and-nipples/nipples/dt-pro-head"],
  cap:["Ritchey · 四孔把立","https://ritcheylogic.com/bike/stems/rl1-4-axis-84d-stem"],
  frontHub:["HB-QB400 · 快拆杆","https://si.shimano.com/en/pdfs/ev/HB-QB400-5060/EV-HB-QB400-5060.pdf#page=1"],
  airOff:["RockShox · 下叉总成","https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/front-suspension/2023-zeb-lyrik-pike-service-manual.pdf#page=35"],
  forkLook:["RockShox · 前叉外形","https://www.sram.com/en/service/models/fs-pike-ult-c1"],
  forkLeg:["Pike · 下叉连接桥照片","https://vbike.co.nz/products/rockshox-pike-lower-legs"],
  hangerQ:["快拆尾钩 · 结构照片","https://velofix.com.au/collections/derailleur-hangers"],
  hangerT:["桶轴尾钩 · 结构照片","https://soshanger.com/en/accueil/260-gh-199-derailleur-hanger-ktm-8590966391998.html"],
};
export const plates={
  frame:["head","seat","bb"],wheel:["rim","tyre","frontHub","spokeNut","pawl","hub"],
  drive:["cass","rear","shifter","cluster","cassette","frontSide","single","crank","pedals","chain"],
  cockpit:["leverAngle","lever105","brakeimg","brake2","shifter","cap","head"],link:["forkLook","forkLeg","fox","airOff","shock","stayPin","linkPins"],rack:["rack"],
  hub:["pawl","hub","rim"],brake:["brakeimg","brake","brake2"],bearing:["bearing","head","bicycleimg"],
  chain:["chain","rear","cluster","cassette"],shock:["fox","shock"],
} satisfies Record<Cut|Zone,(keyof typeof images)[]>;
const brake=["sixRotor","brakeParts","brakeimg","brake","oilCup","cableLook","mechBrake"] as const;
const subsystems={
  body:["seat","head","hangerQ","hangerT"],head:["head","cap","bearing"],bar:["leverAngle","lever105","shifter","brake2","cap"],
  fork:["forkLook","forkLeg","fox","airOff"],shock:["stayPin","linkPins","shock","rocker","rockerImg","bearing"],
  front:["frontHub","tyre","spokeNut","rim","hub"],rear:["rim","tyre","spokeNut","frontHub","hub"],
  frontBrake:brake,rearBrake:brake,driver:["cluster","cassette","pawl","hub"],
  shift:["cass","rear","single","hangerT","hangerQ"],frontShift:["frontSide","lever105"],
  chain:["chain","cluster"],cranks:["spider","arm","crank","bb","bicycleimg","threaded","pedals","footThread"],
  cables:["brakeParts","brake2","mechBrake","frontSide","rear","shifter"],load:["rack"],
} satisfies Record<Plate,readonly (keyof typeof images)[]>;
const upkeep=["breakerTool","pistonTools","bleedTool","cassetteTool","torqueTools","wearChain","wearCog","wearDirty","wearPads","brakesReset","chainOil","wearHeat","wearTire","wearHub","toolsPatch","tubelessref","bikeThread","threadFix","spokeHandle","hangerTool","hangerSetup","wiperDrag","oilCup"] as const;
export function ServiceSources(){
  return <details className="ds-reference">
    <summary>量具与维修资料</summary>
    <small>按具体型号核对实车规格。里程、热量、损伤和消耗速度为仿真值。</small>
    {upkeep.map(k=><a key={k} href={images[k][1]} target="_blank" rel="noopener noreferrer">{images[k][0]} ↗</a>)}
  </details>;
}
export function Reference({section,assembly,mechanical}:{section:Cut|Zone;assembly?:Plate;mechanical?:boolean}){
  const links=assembly?subsystems[assembly]:plates[section];
  const visible=links.filter(key=>mechanical===undefined||!(mechanical?["brake","brakeimg","brake2","brakeParts","oilCup"]:["mechBrake","cableLook"]).includes(key));
  return <details className="ds-reference" open={assembly?true:undefined}>
    <summary>对照原厂图</summary>
    <small>联网查看外形与装配关系。图中型号仅供对照，仿真车采用通用结构。</small>
    {visible.map(k=><a key={k} href={images[k][1]} target="_blank" rel="noopener noreferrer">{images[k][0]} ↗</a>)}
  </details>;
}
