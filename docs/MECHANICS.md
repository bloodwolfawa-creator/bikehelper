# 结构对照与模拟边界

BikeHelper 的几何体由程序生成。下表记录用于核对外形、相对位置和分件边界的资料。图册中的机型仅用于对照，参照某一局部不表示整车、备件编号、接口尺寸或材料数据完全一致。软件用可转动的剖面显示内部接触，隐藏壳体、放大间隙与移动剖切面均不会拆下实体零件。

| 部位 | 建模时核对的关系 | 可打开的对照资料 |
|---|---|---|
| 后拨 | 尾钩固定上端，连杆驱动下端，导向轮与张力轮支承在同一对导板间。链条绕行使两轮反向转动。 | [RD-M8100 · 实物外形](https://bike.shimano.com/products/components/pdp.P-RD-M8100-SGS.html)、[SHIMANO RD-M8100 · 后拨分解](https://si.shimano.com/en/pdfs/ev/RD-M8100-4518/EV-RD-M8100-4518A.pdf#page=1) |
| 指拨 | 操纵杆和微调旋钮位于把横下方，线管通向后拨，限位与间隙螺钉留在拨体上。 | [SL-M8100 · 指拨](https://si.shimano.com/de/pdfs/ev/SL-M8100-4520/EV-SL-M8100-4520.pdf#page=1) |
| 塔基与飞轮 | 将锁环、独立小齿片、独立垫圈和铆合片组分开处理。旋式飞轮的芯体与片组整体旋出。 | [CS-M7100 · 片组与托架](https://si.shimano.com/en/pdfs/ev/CS-M7100-4598/EV-CS-M7100-4598B.pdf#page=1)、[CS-HG500 · 卡式飞轮](https://si.shimano.com/en/pdfs/ev/CS-HG500-10-3861/EV-CS-HG500-10-3861A.pdf#page=1) |
| 链条 | 内外片交替，销轴联接，双滚子端搭接。单速可配弹簧张链器。 | [SHIMANO · 链条与快扣](https://si.shimano.com/en/pdfs/dm/MACN001/DM-MACN001-04-ENG.pdf#page=5)、[CT-S500 · 张链器](https://si.shimano.com/zh-CN/pdfs/ev/CT-S500-2630/EV-CT-S500-2630A.pdf#page=1) |
| 花鼓 | 棘爪方案利用簧片复位与单向接触，花鼓壳和塔基允许相对转动。此原理不涵盖端面棘轮结构。 | [Ritchey · 棘爪与弹簧](https://ritcheylogic.com/bike/wheels/wcs-hub-rear-service-kit-pawls-and-springs)、[DT Swiss · 花鼓维修图册](https://www.dtswiss.com/en/support/manuals) |
| 快拆 | 偏心凸轮单独开合，调节螺母改变开口余量，快拆杆可以与轮组一同移出。 | [SHIMANO · 快拆花鼓示意图](https://si.shimano.com/en/pdfs/um/3000H/UM-3000H-008-ENG.pdf#page=1) |
| 辐条与轮圈 | 左右法兰分别引出，辐条帽位于圈床。跳动与游隙放大显示。特写在到达轮圈前截断辐条。 | [WH-M8100 · 轮组分解](https://si.shimano.com/en/pdfs/ev/WH-M8100-TL-R12-B-29-4525/EV-WH-M8100-TL-R12-B-29-4525C.pdf#page=1) |
| 轮胎、内胎及气压 | 区分胎唇、圈床、气门座与可动阀芯。胎压和挠度采用简化柔顺性。 | [Schwalbe · 轮胎与气门](https://www.schwalbe.com/media/32/85/58/1694006374/Schwalbe-TechInfo-2015_GB.pdf#page=38) |
| 夹器 | 固定座约束两耳，碟片相对固定座转动。对置活塞推动两侧衬片，剖视与侧视显示同一夹器。 | [BR-M8100 · 实物外形](https://bike.shimano.com/products/components/pdp.P-BR-M8100.html)、[BR-M8100 · 夹器与来令片](https://si.shimano.com/en/pdfs/ev/BR-M8100-4505/EV-BR-M8100-4505C.pdf#page=1) |
| 刹把与液路 | 杠杆推动主缸，油管与分泵相连。剖面突出液体位移和气泡压缩。 | [BL-M8100 · 刹把分解](https://si.shimano.com/en/pdfs/ev/BL-M8100-4504/EV-BL-M8100-4504B.pdf#page=1) |
| 前叉 | 叉肩与上管固定，外管和轮轴同移。压缩时满足地面接触和轴向滑动约束。 | [RockShox · 前叉剖面](https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/front-suspension/2023-zeb-lyrik-pike-service-manual.pdf#page=25) |
| 后避震 | 上下安装眼定位，缸筒与活塞杆同轴。气室和节流回路是等效剖面。 | [RockShox · 后避震器](https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/rear-suspension/2023-deluxe-service-manual.pdf#page=15) |
| 曲柄与中轴 | 区分轴碗、轴承、横轴、左曲柄夹紧和轴向预压。 | [FC-M8100 · 曲柄组件](https://si.shimano.com/en/pdfs/ev/FC-M8100-4508/EV-FC-M8100-4508C.pdf#page=1)、[FC-MT611 · 轴与轴碗](https://si.shimano.com/en/pdfs/ev/FC-MT611-1-4746/EV-FC-MT611-1-4746B.pdf#page=1)、[SM-BB52 · 螺纹中轴](https://bike.shimano.com/products/components/pdp.P-SM-BB52.html) |
| 碗组、轴承 | 顶盖、把立、垫圈与上碗分层。滚道、保持架和滚珠在内部剖面可见。 | [Cane Creek · 碗组堆叠](https://canecreek.com/wp-content/uploads/2018/02/40-IS-Instructions.pdf#page=1)、[SKF · 滚动轴承剖面](https://cdn.skfmediahub.skf.com/api/public/0901d1968020b9ca/pdf_preview_medium/0901d1968020b9ca_pdf_preview_medium.pdf#page=16) |
| 座管与坐垫 | 座弓落在夹具上，调高与调角分别作用于座管和座弓。 | [Ritchey · 座弓夹具](https://ritcheylogic.com/bike/seatposts/wcs-1-bolt-seatpost) |
| 装载 | 平台、支腿和锚点支撑货物，袋体跟随对应支架。自定义方案不保证现实安装兼容性。 | [Tubus · 后货架连接图](https://www.tubus.com/fileadmin/user_upload/tubus/downloads/montageanleitungen/hinterradtraeger/1711101_TU_Cargo_Evo_MA_10.0.pdf#page=1) |

## 数值与可核查的近似

- 设计坐标用 mm。轮胎截面按名义宽度近似，头管角相对于水平面，前叉偏移垂直于转向轴。由轮距、把位基准和偏移反求后下叉水平投影。横截胎宽与真实外径存在差异。
- 双避震采用主转点、推杆、摇臂和气胆的平面闭链。连杆闭合来自圆交点，传动比取邻域差分。对几何、轮胎、行程和脚踏间隙做筛查，不模拟焊缝、疲劳强度、全车有限元或每处三维碰撞。
- 链距 12.7 mm，节圆半径 p / (2 sin(π / N))。有向公切线串接链轮，搜索导板角度吸收余链。张紧不足时下支路下垂。链条跨挡时的轨迹、齿形与负荷是连续近似。
- 试骑按 1/240 s 积分。轮距、质量分布、悬架杠杆和路面高度随设计改变。制动、扭矩、抓地和风阻用于同一模拟环境内对照，不能预测现实停车距离。
- 塔基采用理想棘爪相位和负载阈值。液压剖面按排量守恒、气泡压缩与等效管路柔度求解。减震气室使用多变过程和方向相关阻尼。轴承采用简化赫兹接触和无滑动运动学。滚子抬升按链距变化估算。慢放和剖面展开不改变计算参数。
- 工位为了便于接触，会分别放大相隔较远的控制端、受力端以及测量读数。透视和正投影均不能用作比例尺。模拟阈值、油品和扭矩不作为实车维修规范。
