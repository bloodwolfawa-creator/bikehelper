# BikeHelper V6.2 · 自由车库与维修挑战

[打开车库](https://bloodwolfawa-creator.github.io/bikehelper/) · 单文件 `BikeHelper-V5.html` 可离线使用。

从自由车库开始。选工具，直接在车上试动、拆装、测量和调校。带着这辆车去试骑，或看几周通勤之后的变化。维修顺序由你决定，接触、预紧、干涉、磨损和载荷共同决定结果。

[版本记录](V5.md) · [实物对照与模型边界](docs/MECHANICS.md) · [自由维修](src/v5/sandbox) · [整车、剖面与试骑](src/v5/design) · [保留的 V4 分支](https://github.com/bloodwolfawa-creator/bikehelper/tree/codex/v4-takeover)

- **设计与分解**　八款车可以分别修改尺寸、传动、轮组和附件。查看整车、总成、逐件、单件四级分解，按需要放大螺纹、轴承座、花键或簧片。内部剖面对照当前配置，原厂图链接按部位提供。
- **维修挑战**　诊断支持随机接车、自选故障和用本车出题。50 种故障与 12 种装车项目按实装配置筛选。修好后验收整车，检查装配、传动和制动，原因可以自己选择何时查看。
- **长期养护**　五类路线，单次模拟 1 至 60 天。比较只骑行、每周补气和每周补气清洁上油的差异。保留零件里程、旧件、耗材与维修记录。
- **车辆收藏**　通过车辆文件、分享码或链接传递当前设计与机械状态。导入的车辆独立保存，网页不向项目服务器上传车辆。
- **整车工位**　本车上架有最多 11 个检查点，10 项调校可按车型保存并试骑。从路上点「停车检修」，只检查时保留回放，保存后可重测并原路复骑。手势控制转动、抽拉、压送和复查。双手模式支持双指或空格配合鼠标。
- **情境练习**　35 个维修情境、16 个押后接车情境、27 张试骑诊断单。18 张诊断单可带工具修复后回到相同路况验收。工坊支持从零装车、预算挑战和飞轮零件盘。
- **自由组车**　8 套预设和 3 种车架平台，可换轮轴、传动、前叉和制动等。31 款附件有 20 个安装位置。山地车可装后货架、驮包、前叉包和休息把。
- **试骑与对比**　六条路况、四种风景、三种光线。调骑手和悬架，试试干湿路制动、连续换挡和满载爬坡，拖时间轴回看。
- **本地运行**　用 Node.js 22 执行 `npm ci`、`npm run dev`。用 `npm run build:preview` 生成单文件，`npm run test:v5` 运行完整回归。浏览器测试需要 Edge 或设置 `BROWSER_CHANNEL=chrome`。

所有工序、压力、扭矩、制动和配件适配均为教学模拟。实车操作请按对应型号的说明书和专业人员意见进行。

## 整车工位与情境练习

- 打开部件时，视角可以留在整车，也可以移近总成或单件。按住前叉、转动车把、试转轮组或刹车，可以观察安装状态下的动作。
- 车库汇集零件检索、检修资料、测量工具和配色。检修手册按车型区分可用工序，查看演示不换件。7 个精调项目与动手工位共用本车参数，只有明确应用时才写入。
- [V5 版本记录](V5.md) · [V4 历史验收](V4.md) · [原始基线](V4-BASELINE.md) · [资料与许可](CREDITS.md)

## 本地运行

使用 Node.js 22 与支持 WebGL 2 的浏览器。Windows PowerShell 可用 `npm.cmd` 代替 `npm`。

```sh
npm ci
npm run dev
```

| 目标 | 命令 |
| --- | --- |
| 单文件离线运行 | `npm run build:preview`，直接打开 `dist-preview/BikeHelper-V5.html` |
| 可安装站点 | 先按托管路径设置 `VITE_BASE_PATH`，再运行 `npm run build`，产物在 `dist/` |
| 类型与资料绑定 | `npm run typecheck` 和 `node scripts/asset-check.mjs` |
| V5 综合回归 | `npm run test:v5`，覆盖整车、车库、装车、诊断、试骑和存档 |
| 整车工作台 | `npm run test:browser`，覆盖部件入口、分解、精调手势、检修资料和不同屏幕尺寸 |
| 调校手势与联动 | `npm run test:tuning`，含单文件构建、模型与离线手势测试 |
| 离线站点 | 构建站点后运行 `npm run test:offline -- --native` |

## 工程入口

- [统一车辆入口](src/v5/Lab.tsx) 管理工作区与当前车辆。[设计器](src/v5/design/studio.ts) 复用 [整车模型](src/v5/design/bicycle.ts)、[自由维修状态](src/v5/sandbox/state.ts) 与 [试骑求解](src/v5/design/analysis.ts)。
- [操作](src/v5/sandbox/operations.ts)、[机械约束](src/v5/sandbox/constraints.ts)、[分解路径](src/v5/sandbox/release.ts) 和 [内部剖面](src/v5/design/sections.ts) 从同一套配件生成。调整结构时同步检查实际接触、分解和回装。
- [长期模拟](src/v5/sandbox/season.ts)、[故障定义](src/v5/sandbox/missions.ts)、[验收](src/v5/sandbox/inspection.ts) 与 [车辆交换](src/v5/sandbox/portable.ts) 共用车型及零件状态校验。

### 整车工位与历史资料

- [应用入口](src/main.tsx) 加载 [整车场景](src/v5/Lab.tsx)。[车库工作台](src/v5/garage/Reception.tsx) 按实装零件关联操作、工具与资料。
- [整车](src/v4/integration/Bike.ts) 与 [精调](src/v5/garage/PrecisionScene.tsx) 复用同一个渲染画布。[查看与试动](src/v5/garage/scope.ts) 管理临时取景、零件高亮和传动恢复。
- [装配](src/v4/integration/body.ts) 汇合 [车头](src/assets/head/geometry)、[车架和轮组等系统](src/assets/systems) 与 [控制线](src/v4/integration/controlLines.ts)。添加变体时同时检查槽位声明、安装点、运动、知识与车库恢复。
- [变速运动](src/motion/drive/mounted.ts) 根据曲柄转数更新链节位置、飞轮转角和后轮相位。[齿位求解](src/motion/drive/stations.ts) 定义可闭合链路与跨齿过渡。[拆解](src/v4/integration/plan.ts) 使用当前安装状态。
- [调校台注册表](src/engine/subsystems/index.ts) 关联零件、参数、相机与动画。扩展后应在 [七台交互测试](scripts/v4-bench-gestures.mjs) 检查进入、操作、零件定位及回到整车。
- 车库沿用已有本地存档键，已有车辆和里程可以继续使用。保留的历史部件 ID 用于资料关联。项目未接入云端存储。

## 资料维护

请按 [数据契约](src/data/schema.ts) 维护 `src/data`。指南的 `stepIndex` 从 1 连续递增，`highlightPartIds`、`targetPartIds` 和 `enterL2SubsystemId` 应指向有效部件或调校台。症状、原理与检车项引用的指南和步骤应可到达。专题用 ID 关联已有内容。安全资料单独维护在 [安全数据](src/data/safety)。

每条 `verifiedRefs` 声明需有来源。标为原始资料核验的条目必须有发布方和 URL。型号不明时不得推定扭矩。变更后运行 `node scripts/asset-check.mjs`。模型以程序化几何生成，GLB 适配器仅供扩展与测试。

## 许可与使用范围

参见 [LICENSE](LICENSE) 和 [CREDITS.md](CREDITS.md)。整车几何、车架间隙、换挡轨迹和展开次序用于教学。具体车型的零件规格、兼容性与维修工序需要匹配的实车资料。

## 维修资料与安全边界

> 规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。
> 本站内容为科普与检修参考，不替代执业医疗诊断：出现危及生命或难以判断的急症，立即停骑并拨打 120。

**机械边界**：检车场景参考任务附件（内部）的一手实战资料，仅吸收通用单车机械、保养与检车经验并独立改写，不含内部行政管理条文。制动与变速指南的技术依据包括 [Shimano 后拨经销商手册](https://si.shimano.com/en/pdfs/dm/MARD001/DM-MARD001-06-ENG.pdf#page=9)、[Shimano 碟刹安全要求](https://si.shimano.com/en/pdfs/dm/MBDBR10/DM-MBDBR10-00-ENG.pdf#page=4)、[Park Tool 机械碟刹校准](https://www.parktool.com/en-us/blog/repair-help/mechanical-disc-brake-alignment) 与 [Park Tool 后拨调整](https://www.parktool.com/en-us/blog/repair-help/rear-derailleur-adjustment)。扭矩条目一律绑定具体型号，未确定型号时显示 `null` 并提示以本体刻字为准。涉及油路放气与换油、无调圈台调圈、断条与严重轮圈变形等场景，界面明确标注「交车店」安全红线。

**医疗与急救边界**：安全急救内容用于骑行风险预防和现场应急科普，**不替代专业医疗诊断、处方、药品说明书、正规急救培训、当地法规或气象预警**。遇危及生命、伤情迅速加重或自己难以判断的情形，立即停止骑行并拨打 120；在境外或急救体系不同地区，应呼叫当地急救服务。调度员的实时指令优先于本内容的一般说明。OTC 用药内容仅作标签核对与避坑提示，不构成用药建议。

**工具边界**：3 大计算器与「我的爱车」是公开通用参考，以零件刻字与原厂标牌为准；导出的自查卡不替代原厂手册，安全、急救与天气判断不在卡内。
