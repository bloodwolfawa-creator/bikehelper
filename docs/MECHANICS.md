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

## 6.0 整车结构的进一步对照

下列链接用于比较装配关系和轮廓。不同型号采用的固定方式并不通用。模型由程序构建，分解不依赖联网，也不分发所参考的商品照片或图册。

| 部位 | 应用范围 | 图册与照片 |
|---|---|---|
| 操纵件与前拨 | 弯把手变保留一体支座，两根拨片进入同一个刹把。前拨在座管侧，导板整体沿连杆移动。 | [ST-R7020 · 手变结构](https://si.shimano.com/es/pdfs/ev/ST-R7020-4341/EV-ST-R7020-4341F.pdf#page=1)、[ST-R7020 · 手变外形](https://bike.shimano.com/products/components/pdp.P-ST-R7020-L.html)、[FD-R7000 · 前拨](https://si.shimano.com/ko/pdfs/ev/FD-R7000-4332/EV-FD-R7000-4332C.pdf#page=1) |
| 碟刹 | 拉线夹器有摇臂、夹线座和内侧调节盘。液压夹器保留油管接头和两侧活塞。六孔碟片的通风孔和安装孔都贯穿片体。 | [BR-M375 · 线刹夹器](https://si.shimano.com/ko/pdfs/ev/SM-RT30-M/EV-BR-M375-F-3229.pdf#page=1)、[BR-M375 · 实物](https://bike.shimano.com/products/components/pdp.P-BR-M375.html)、[SM-RT66 · 六孔碟片](https://bike.shimano.com/en-NA/products/components/pdp.P-SM-RT66.html)、[BR-M7000 · 接头与六孔安装](https://si.shimano.com/ko/pdfs/ev/BR-M7000-3980/EV-BR-M7000-3980E.pdf#page=1) |
| 中轴、曲柄与脚踏 | 模拟一体轴、左右轴碗、防脱片和双夹紧螺栓，区分左脚踏和传动侧英制轴碗的旋向。 | [SHIMANO · 防脱片与预紧盖](https://si.shimano.com/en/pdfs/dm/UAFC001/DM-UAFC001.pdf#page=15)、[SHIMANO · 英制轴碗](https://si.shimano.com/en/pdfs/si/0076A/SI-0076A-002-ENG.pdf#page=1)、[PD-GR500 · 脚踏组件](https://si.shimano.com/de/pdfs/ev/PD-GR500-4223/EV-PD-GR500-4223.pdf#page=1)、[SHIMANO · 脚踏旋向](https://si.shimano.com/en/pdfs/dm/GN0001/DM-GN0001-27-ENG.pdf#page=161) |
| 轮组与把立 | 辐条帽沿各自的辐条方向，快拆杆、偏心凸轮、锥簧、调节螺母与桶轴采用不同的连接逻辑。面盖采用四个固定点。 | [DT Swiss · 辐条帽](https://www.dtswiss.com/en/components/spokes-and-nipples/nipples/dt-pro-head)、[HB-QB400 · 快拆杆](https://si.shimano.com/en/pdfs/ev/HB-QB400-5060/EV-HB-QB400-5060.pdf#page=1)、[Ritchey · 四孔把立](https://ritcheylogic.com/bike/stems/rl1-4-axis-84d-stem) |
| 避震前叉 | 叉肩内管与带一体连接桥的下叉套合。轴杆连接下叉内底，叉底螺栓约束相对退出。 | [RockShox · 前叉外形](https://www.sram.com/en/service/models/fs-pike-ult-c1)、[RockShox · 下叉总成](https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/front-suspension/2023-zeb-lyrik-pike-service-manual.pdf#page=35)、[Pike · 下叉连接桥照片](https://vbike.co.nz/products/rockshox-pike-lower-legs) |
| 尾钩 | 快拆叉口留出槽，桶轴穿孔。尾钩与拨体安装孔分别约束两个不同连接点。 | [快拆尾钩 · 结构照片](https://velofix.com.au/collections/derailleur-hangers)、[桶轴尾钩 · 结构照片](https://soshanger.com/en/accueil/260-gh-199-derailleur-hanger-ktm-8590966391998.html) |
| 连杆与后避震 | 摇臂、推杆各自有轴眼。避震器上下安装孔和衬套随本体移动。各车型实际接合尺寸不同。 | [Trek · 摇臂与枢轴](https://media.trekbikes.com/image/upload/v1696528373/TK_PowerFly_FS_ServiceManual_MY23_Rev1_EN-US_2023-10-03.pdf#page=4)、[Cascade · 摇臂与轴承实物](https://cascadecomponents.bike/products/stumpjumper-alloy-link) |
| 四孔盘片 | 定制的四爪曲柄保留盘片螺栓。盘片小时缩小螺栓圆，未核验每个齿数是否有市售品。 | [FC-M5100-1 · 四孔盘片](https://si.shimano.com/it/pdfs/ev/FC-M5100-1-4668/EV-FC-M5100-1-4668.pdf#page=1) |

### 可分离单元

- 以整车、总成、逐件、单件四级观察。前两级使用同一毫米坐标系，沿螺栓、套筒、轴、座管或接合面法向释放，再为辨认留出空间。导线表示装配关联。静态分解不处理重力、每一处碰撞或实际维修顺序。
- 逐件视图按每件的包围体单独取景，分页包含所有展示单元。计数对应可辨认的维修件或总成，包括螺栓及每根辐条。铆合片组、焊接构件、内部密封、部分轴销弹簧与轴承内件不会任意散开。剖面显示内部原理，并不意味着零件可无损单拆。
- 实际操作按连接、自由空间、气压和啮合限制。螺纹按有效工作圈数计算退出量，预紧后用集总刚度计算扭矩。根据 T ≈ 0.2 F d 估算夹紧载荷。螺纹与配合均为通用示例，未模拟各表面摩擦系数和弹塑性场。
- 轮圈偏摆用相邻七根辐条的张力差近似，对应变形随车轮旋转。每个气室按局部手力与回弹阻尼积分，后悬架使用当前几何的传动比。车库中两轮接地点按刚性平地求解，忽略按压时的骑手重量转移。

## 磨耗、维护和量具

| 对象 | 采用的关系与近似 | 实物和原厂资料 |
|---|---|---|
| 后悬架 | 两侧短轴止于轴眼，穿轴只用于能避开车轮的主轴、摇臂轴及避震器安装点。车架结构采用通用单转点和摇臂推杆。左右支承的位置参考实拍与装配图，没有照搬特定厂商的几何。 | [Transition · 枢轴实物](https://www.transitionbikes.com/SupportFiles/Scout_Sentinel_SBG_Pivot_Bearing_Serivce2.pdf#page=4)、[BOLD · 上连杆与后叉](https://asset-misc.scott-sports.com/Bol/Bold_Linkin_Manual_A4_2022_EN.pdf#page=23) |
| 避震摩擦 | 用带方向的平滑干摩擦项近似润滑不足、尘封污损造成的滑动阻力。气压、压缩阻尼、回弹阻尼各自起作用。 | [RockShox · 摩擦与润滑](https://www.sram.com/en/rockshox/rockshox-technology/friction-story) |
| 尾钩与辐条 | 校正仪轴肩和后拨安装座不能同时占用尾钩。轮圈按同一气门位置转向四个方位。读差采用导轮横向偏差换算的单平面偏角。张力计贴合实际辐条，张力按仿真轮组的等效刚度估计。 | [DAG-3 · 安装与基准](https://www.parktool.com/assets/doc/product/DAG-3_instructions.pdf#page=2)、[TM-1 · 张力计](https://www.parktool.com/en-int/product/spoke-tension-meter-tm-1) |
| 传动 | 链条尺以滚子为接触点，读数由节距与磨耗率换算。用机械功和污染系数估计铰接面与齿形磨损，分开跟踪飞轮各挡与每张盘。新链与磨损齿形配合也会跳齿。 | [Park Tool · 链条磨耗尺与传动级别](https://www.parktool.com/en-us/product/chain-checker-cc-4-2)、[Park Tool · 链条与齿面磨损](https://www.parktool.com/en-us/blog/repair-help/when-to-replace-a-chain-on-a-bicycle)、[SHIMANO · 清洁与传动](https://bike.shimano.com/en-NA/stories/article/a-clean-chain.html)、[CT-3.3 · 截链器](https://www.parktool.com/en-us/product/chain-tool-ct-3-3)、[SR-12.2 · 链鞭](https://www.parktool.com/en-us/product/sprocket-remover-chain-whip-sr-12-2) |
| 制动 | 按轴分配制动力与摩擦功，锁死滑移时能量计入胎面。温升采用集总热容和对流模型。前后制动独立，单动机械夹器固定片与对置液压活塞行为不同。油污可从碟片转移到来令片。 | [SHIMANO · 液压碟刹摩擦面](https://si.shimano.com/en/pdfs/um/8VR0A/UM-8VR0A-010-ENG.pdf#page=4)、[SHIMANO · 刹车片与碟片沾油](https://si.shimano.com/en/pdfs/si/8JZ0A/SI-8JZ0A-004-ENG.pdf#page=1)、[SHIMANO · 碟片与散热](https://bike.shimano.com/stories/article/shimano-road-and-gravel-hydraulic-disc-brakes.html) |
| 排气与回位 | 模拟刹把油杯、夹器注射器、活塞与排气垫块，保留气泡造成的行程损失。接头阀门与油液处理合并在工具动作内，省略油品兼容、排气螺钉转角、拧紧复核与泄漏检查。 | [SHIMANO · 排气系统](https://si.shimano.com/en/pdfs/dm/RADBR10/DM-RADBR10-07-ENG.pdf#page=63)、[SHIMANO · 来令片与活塞回位](https://si.shimano.com/en/pdfs/dm/GN0001/DM-GN0001-30-ENG.pdf#page=110)、[BKM-1.2 · 排气工具](https://www.parktool.com/en-us/product/hydraulic-brake-bleed-kit-mineral-bkm-1-2)、[PP-1.2 · 活塞推片](https://www.parktool.com/en-us/product/hydraulic-brake-piston-press-pp-1-2) |
| 轮组 | 胎面剩余量、胎体破损、内胎漏点、补胎液和轴承阻力分别计算。模型用指数衰减描述慢漏，液体流动和真实撕裂形状均未直接计算。 | [Schwalbe · 外胎磨损与气压](https://www.schwalbe.com/en/technology-faq/tire-wear/)、[Park Tool · 内胎漏点与补片](https://www.parktool.com/en-us/blog/repair-help/inner-tube-repair)、[Schwalbe · 小孔密封](https://www.schwalbe.com/en/technology-faq/puncture-protection/)、[DT Swiss · 花鼓轴承与预载](https://www.dtswiss.com/en/wheels/wheels-technology/bearing-technology) |
| 紧固件 | 套口损伤跟随螺栓，孔壁损伤留在母件。衬套操作是对可修复金属孔的抽象，未判断具体零件的材料、壁厚或返修许可。 | [Park Tool · 螺纹与扭矩](https://www.parktool.com/en-us/blog/repair-help/torque-specifications-and-concepts)、[Böllhoff · 金属螺纹衬套](https://www.boellhoff.com/us-en/products/special-fasteners/repair-solutions/)、[TW-5.2 · 扭力扳手](https://www.parktool.com/en-us/product/ratcheting-click-type-torque-wrench-tw-5-2) |

各处损伤阈值、热参数、消耗量、换件里程与退化系数是为实验设置的近似值。旧车经历为虚构样本。数值测试以模型内部一致性为目标，不能验证实车安全或预测寿命。实际维护需遵循具体型号的说明与检测要求。
