import type {Cut,Zone} from "./geometry";

// Links are optional. Geometry and labels have no network dependencies.
const images={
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
};
export const plates={
  frame:["head","seat","bb"],wheel:["rim","tyre","pawl","hub"],
  drive:["cass","rear","shifter","cluster","cassette","single","crank","chain"],
  cockpit:["brakeimg","brake2","shifter","head"],link:["fox","shock"],rack:["rack"],
  hub:["pawl","hub","rim"],brake:["brakeimg","brake","brake2"],bearing:["bearing","head","bicycleimg"],
  chain:["chain","rear","cluster","cassette"],shock:["fox","shock"],
} satisfies Record<Cut|Zone,(keyof typeof images)[]>;
export function Reference({section}:{section:Cut|Zone}){
  return <details className="ds-reference">
    <summary>对照原厂图</summary>
    <small>联网查看外形与装配关系。图中型号仅供对照，仿真车采用通用结构。</small>
    {plates[section].map(k=><a key={k} href={images[k][1]} target="_blank" rel="noopener noreferrer">{images[k][0]} ↗</a>)}
  </details>;
}
