# BikeHelper V4 · 了解自行车

在浏览器中切换山地车和弯把公路车，观察装配与运动。可在踩踏时切换齿位，展开整车、局部或单件，随后从实物位置进入部件知识、故障指南和调校台。

[运行与验收记录](V4.md) · [交接说明](HANDOFF-V4.md) · [原始基线](V4-BASELINE.md) · [资料与许可](CREDITS.md)

## 试骑公路车

整车页顶部选「公路车」，点「踩踏与换挡 → 演示踩踏」。在「看弯把」下换一次前盘、一次后挡，看看左右手变拨片分别怎样动作。后齿固定在 17T，踏频调到 90 rpm，换到 34T 小盘后理论车速约为 23.1 km/h。换到 50T 大盘，比较每踩一圈的前进距离。

在「工具 → 配置」或「更多 → 公路车配置」里选原厂、爬坡、平路、长途预设，也能分别改飞轮、轮圈框高、胎宽和弯把宽度。点参数名近看，点「查看 A / 预览 B」比较，再点「应用并试骑」。关闭面板会放弃未应用的预览。已应用的换件可以撤销一次。

后拨、碟刹、碗组、调圈、花鼓和中轴都能调坏、试骑和修复。两种车型的调校独立保存。切回山地车可继续换件和试压气叉。

## 调坏后拨，再试骑

1. 打开「更多 → 调校台 → 后拨」，把「拉线旋钮」调到 1.5 圈，按「回整车试骑」。
2. 看传动侧的链条抬起、越齿，试着连续换挡。面板会分别显示指拨目标和实落齿位。喇叭和振动图标可开启试骑反馈。
3. 按「调后拨 → 微调回中 → 回整车试骑」，用相同踏频再换一次挡。若还改过限位或松了夹线座，可以「复位参数」恢复本台。

正常调校自动记到当前车辆。练习需点「应用并试骑」才会写入。碟刹、碗组、调圈、花鼓、中轴和前叉的效果见 [整车试骑](V4.md#整车试骑)。

## 打开调校台

「更多 → 调校台」可直接进入。拖动零件或带箭头的标记，拖空白处转动视角。「开始练习」会重置本台并设定一个可操作目标。看实时读数，点「精细调校」看完整参数或「零件」读原理。喇叭与振动图标分别控制机械音效和设备触感，默认都关闭。

试着解锁并上推前叉，松手观察回弹。再切到调圈台，拨一下轮圈，看它逐渐停下来。更多交互和实测边界见 [七台调校](V4.md#七台调校)。

## 先试一次连续换挡

1. 从默认的 1×11 硬尾开始。点仪表图标「踩踏与换挡」，也可以打开「工具 → 联动」。
2. 点「演示踩踏」和「看飞轮」。从 51T 选到 11T，观察链条逐片移向小飞轮。用「轻一挡」往大飞轮移动。踩踏中可改选目标。
3. 试试停踏与继续、后刹锁止与释放。分解前让链条完成落齿。回到「看全车」后拖动分解进度，在 15% 和 30% 对照开链位置。
4. 在「换件」中预览并应用双盘配置。后齿在 24T 至 51T 时可以换到 26T 小盘。用「看牙盘」检查前拨动作。

## 本地运行

使用 Node.js 22 与支持 WebGL 2 的浏览器。Windows PowerShell 可用 `npm.cmd` 代替 `npm`。

```sh
npm ci
npm run dev
```

| 目标 | 命令 |
| --- | --- |
| 单文件离线试用 | `npm run build:preview`，直接打开 `dist-preview/BikeHelper-V4.html` |
| 可安装站点 | 先按托管路径设置 `VITE_BASE_PATH`，再运行 `npm run build`，产物在 `dist/` |
| 类型与资料绑定 | `npm run typecheck` 和 `node scripts/asset-check.mjs` |
| 公路车 | `npm run test:road`，含车架、弯把、传动、后拨台、全车取景、换件对比、离线试骑与车型切换。用 `npm run test:road:matrix` 检查全部 144 种配置 |
| 整车调校 | `npm run test:ride`，含传动、转向与制动、轮组与曲柄、七台试骑和修复 |
| 调校手势与联动 | `npm run test:tuning`，含单文件构建、模型与离线手势测试 |
| 机械检查 | `npm run test:matrix`、`npm run test:head`、`npm run test:shift -- --full --sweep`、`npm run test:chain -- --full` |
| 浏览器与离线 | 构建站点后运行 `npm run test:browser` 和 `npm run test:offline` |
| 渲染与性能 | `npm run test:render` 和 `npm run test:perf -- --native --ride` |

## 工程入口

- [应用入口](src/main.tsx) 与 [页面往返](src/features/link/main.ts) 管理导航、选件和调校现场。
- [整车](src/v4/integration/Bike.ts) 与 [工作台场景](src/v4/integration/DeskScene.tsx) 使用同一 V4 渲染和装配体系。工具、百科和指南直接操作当前配置的 V4 整车。七个调校台只装入本台分件。
- [装配](src/v4/integration/body.ts) 汇合 [车头](src/assets/head/geometry)、[车架和轮组等系统](src/assets/systems) 与 [控制线](src/v4/integration/controlLines.ts)。添加变体时同时检查槽位声明、安装点、运动、知识与车库恢复。
- [变速运动](src/motion/drive/mounted.ts) 根据曲柄转数更新链节位置、飞轮转角和后轮相位。[齿位求解](src/motion/drive/stations.ts) 定义可闭合链路与跨齿过渡。[拆解](src/v4/integration/plan.ts) 使用当前安装状态。
- [调校台注册表](src/engine/subsystems/index.ts) 关联零件、参数、相机与动画。扩展后应在 [七台交互测试](scripts/browser-check.mjs) 检查进入、操作、零件定位及回到整车。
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
