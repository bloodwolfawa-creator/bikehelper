# BikeHelper

互动山地车工作台。默认预设为硬尾、单盘 11 速与液压碟刹，槽位配置可切换为单边线拉碟刹。

## 本地运行

使用 Node.js 22 或更高版本，依次运行 `npm install` 和 `npm run dev`。打开 Vite 输出的本地地址。页面需要 WebGL 2。

## 验证

`npm run typecheck` 检查严格类型，`npm run build` 生成静态站点到 `dist/`。构建后运行 `npm run test:browser`，使用已安装的 Edge 验证桌面与手机尺寸、L1/L2、维修步骤、检车和制动切换，并打印实际 draw calls。已安装 Chrome 时也可将环境变量 `BROWSER_CHANNEL` 设为 `chrome`。

## 集成入口

- NERE-5 的终版语义色、字体与网格位于 `src/styles/tokens.css`，Tailwind 由 `tailwind.preset.js` 映射，材质与灯光读取 `src/engine/materials.ts`。布局和移动断点在 `workshop.css`。
- NERE-6 的五组 JSON 位于 `src/data/`，部件知识、症状与维修步骤契约在 `schema.ts`。指南使用 `highlightPartIds`、`targetExplodeLevel` 和可选的 `enterL2SubsystemId` 驱动视口。新包须保留现有 ID 或同步更新映射。无确定型号时显示原厂手册提示。
- `AssemblyResolver` 按七个槽位解析当前部件。默认模型全部由 `src/engine/bike.ts` 生成。外部模型通过 `GlbAssetAdapter` 传给 `Viewport.adapter`，为每个活动 partId 提供 GLB 地址、节点名、分段位移及来源与授权元数据。
- `src/engine/subsystems.ts` 注册 L2 的父部件、零件、爆炸方向和夹紧控制器。当前 15 个选择单元逐一绑定知识包，注油口和油管接头分别可选。偏心对比为放大的示意，不能用于测量实车间隙。

## 维修资料

检车场景参考任务附件《押后手册 2.1》。后拨固定扭矩仅展示对应型号；制动与变速指南的技术依据包括 [Shimano 后拨经销商手册](https://si.shimano.com/en/pdfs/dm/MARD001/DM-MARD001-06-ENG.pdf#page=9)、[Shimano 碟刹安全要求](https://si.shimano.com/en/pdfs/dm/MBDBR10/DM-MBDBR10-00-ENG.pdf#page=4)、[Park Tool 机械碟刹校准](https://www.parktool.com/en-us/blog/repair-help/mechanical-disc-brake-alignment) 和 [Park Tool 后拨调整](https://www.parktool.com/en-us/blog/repair-help/rear-derailleur-adjustment)。
