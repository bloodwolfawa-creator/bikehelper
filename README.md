# BikeHelper（了解自行车）

互动式可分解山地车结构与修理 Web 应用。默认预设为**硬尾、单盘 11 速、油压双活塞碟刹**，可在槽位配置中实时切换为机械单边线拉碟刹，并在不刷新页面的情况下联动替换 3D 模型、部件百科与调碟步骤。

四大工作模式：**结构探索**（L1 整车爆炸、L2 液压碟刹深度拆解）、**修车与保养**（症状反查 + 分步向导）、**安全检车**（3 套互动 Checklist）、**机械原理**（6 大专题 + 1 个变速与链条专题）。

运行环境：Node.js 22 或更高版本，浏览器需支持 WebGL 2。

## 快速上手

```powershell
# Windows PowerShell：若提示「无法加载文件 …npm.ps1，因为在此系统上禁止运行脚本」，
# 请直接用 npm.cmd 调用，绕过 ExecutionPolicy，无需改系统策略。
npm.cmd ci

npm.cmd run dev      # 开发服务器，打开输出的 http://localhost:5173
```

`npm ci` 严格按 `package-lock.json` 复现依赖，首次克隆优先用它；只有需要升级依赖时才用 `npm install`。

构建静态站点：

```powershell
npm.cmd run build    # 产物输出到 dist/
npm.cmd run preview  # 本地预览生产构建
```

## 验证命令

| 命令 | 作用 | 何时运行 |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` 严格类型检查 | 每次改代码 |
| `npm run build` | Vite 生产构建 | 提交前 |
| `node scripts/asset-check.mjs` | 数据包完整性、引用闭合、内部标记拦截与 GLB 适配器单测 | 改 `src/data/` 或 `GlbAssetAdapter` 后 |
| `npm run test:browser` | 无头浏览器端到端自测（桌面 1400×900 + 移动 390×844） | **先 `npm run build`**，再运行 |

`npm run test:browser` 依赖本机已安装的 Microsoft Edge（`msedge`）；本机只装了 Chrome 时，先设置环境变量再运行：

```powershell
$env:BROWSER_CHANNEL = "chrome"; npm.cmd run test:browser
```

脚本会实际测量每个场景的 WebGL draw calls（必须 ≤ 80），并在 390px 视口下断言页面无横向溢出、顶部安全横幅不越界。

## V1 数据口径

以下数字与 `node scripts/asset-check.mjs` 的实际校验结果一致，是仓库的权威口径。旧文档里残留的「14 件 L2 / 9 套指南」已作废，请勿再沿用。

| 类别 | 数量 | 数据位置 |
| --- | --- | --- |
| L1 整车部件 | **22** 个 | `src/data/catalog.ts` 的 `baseParts` |
| 机械线碟实时替换变体部件 | **3** 个 | `src/data/assembly.ts` 的 `replacements` |
| L2 液压碟刹独立选择单元 | **15** 个 | `src/engine/subsystems.ts` 的 `brakeBench.parts`（注油口与油管接头分列两条） |
| 部件知识条目合计 | **40** 条 | `src/data/parts-knowledge.json`（22 + 3 + 15） |
| 修车 / 保养 / 拆飞 / 拿龙指南 | **10** 套 / **64** 步 | `src/data/repair-maintenance-guides.json` |
| 症状反查条目 | **20** 种 | `src/data/symptom-mappings.json` |
| 安全检车清单 | **3** 套 / **31** 项 | `src/data/inspection-checklists.json` |
| 机械原理专题 | **6** 篇 | `src/data/mechanical-principles.json` |
| 跨系统专题 | **1** 个（「变速与链条专题」） | `src/data/topics.json` |
| 一手文献核验口径 | **9** 条 | 各数据包的 `verifiedRefs` |

## 目录结构

```text
bikehelper/
├─ index.html
├─ vite.config.ts / tsconfig.json / tailwind.config.js / tailwind.preset.js / postcss.config.js
├─ scripts/
│  ├─ asset-check.mjs        # 数据引用闭合 + 内部标记拦截 + GLB 适配器单测
│  └─ browser-check.mjs      # Playwright 端到端与 draw call 实测
└─ src/
   ├─ main.tsx               # 顶栏四大模式 + 槽位配置 + Viewport/Panels 装配
   ├─ state.ts               # Zustand 视图状态与 locate/home/changeBrake/openBench 等动作
   ├─ data/
   │  ├─ schema.ts           # 全部数据契约（槽位、部件、指南、检车、原理、专题）
   │  ├─ catalog.ts          # 22 个 L1 部件目录
   │  ├─ assembly.ts         # SwappableSlotRegistry + AssemblyResolver
   │  ├─ parts-knowledge.json / repair-maintenance-guides.json / symptom-mappings.json
   │  ├─ inspection-checklists.json / mechanical-principles.json / topics.json
   ├─ engine/
   │  ├─ bike.ts             # 路线 B+ 程序化整车：配方表、两阶爆炸位移表、可爆炸子 Group
   │  ├─ subsystems.ts       # L2SubsystemRegistry、液压碟刹 15 零件与夹紧动画
   │  ├─ geometry.ts         # Fabricator 图元工厂与调色板
   │  ├─ materials.ts        # PBR 材质、3 点布光、渲染器配置、交互高亮态
   │  ├─ chain.ts            # 实例化链条（4 组 InstancedMesh 共用 1 个部件 ID）
   │  ├─ GlbAssetAdapter.ts  # 外部 .glb 热插拔适配器（含授权校验）
   │  └─ sceneTypes.ts       # Unit / AssetAdapter 契约与资源释放
   ├─ ui/
   │  ├─ Viewport.tsx        # Canvas、两阶爆炸插值、相机聚焦、draw call 遥测
   │  ├─ Workbench.tsx       # 底部 HUD 与 L2WorkbenchShell
   │  ├─ Panels.tsx          # 部件百科、指南向导、检车清单、原理面板、L2 零件目录
   │  └─ Topics.tsx          # 专题视图
   └─ styles/
      ├─ tokens.css          # 设计 Token（颜色、排版、网格、材质观感）
      └─ workshop.css        # 布局、HUD 与移动断点
```

## 架构速览

- **渲染管线**：`AssetAdapter`（`src/engine/sceneTypes.ts`）只有一个 `load(parts)` 方法。默认实现 `ProceduralBikeAdapter` 按 `partId` 现场生成几何体；`GlbAssetAdapter` 按绑定表加载外部模型。两者对 `Viewport` 完全等价，因此「程序化 ↔ 外部模型」是可替换的。
- **两阶爆炸**：`src/engine/bike.ts` 的 `travel` 表为每个部件给出 `[major, minor]` 两组位移。`Viewport` 的 `useFrame` 用 `first = min(1, 2e)`、`second = max(0, 2e-1)` 插值，0→50% 展开大总成，50%→100% 展开次级件。所有位移在 `useFrame` 里直接改 `mesh.position`，不写 React state。
- **槽位**：`SwappableSlotRegistry` 覆盖 7 个山地车槽位（`slot.rear_frame` / `slot.fork` / `slot.drivetrain_front` / `slot.drivetrain_rear` / `slot.brakes` / `slot.wheelset` / `slot.seatpost`）。`AssemblyResolver(selection)` 把「当前激活变体 + 基础目录」解析为本次渲染的部件数组，替换件保留 `baseId` 以便切换时回映射选中项。
- **L2**：`L2SubsystemRegistry` 注册子系统定义（父部件、零件清单、爆炸轴、控件与 `animate` 回调）。`buildBench(def)` 把定义转成 `Unit[]`，`L2WorkbenchShell` 只消费定义，不关心具体是哪个系统。
- **性能护栏**：`dpr={[1,2]}`、单阴影源、L1↔L2 切换走 `release()` 释放几何体与材质，桌面/移动端 draw calls 实测均 ≤ 80（`browser-check.mjs` 内断言）。

## 核心扩展开发手册（面向 V2 持续扩充）

### 4.1 新增可替换槽位变体

涉及文件：`src/data/assembly.ts`、`src/data/catalog.ts`、`src/engine/bike.ts`、`src/state.ts`、`src/main.tsx`、`src/data/parts-knowledge.json`。

1. **注册变体**：`assembly.ts` 的 `slots` 数组里，每个槽位当前生成两个变体，第二个对非制动槽位标记为 `schema_reserved`。要实装，把该变体的 `availability` 改成 `implemented_v1`，给它稳定的 `variantId` 和真实的 `partIds`。注意 `AssemblyResolver` 只接受 `implemented_v1` 的变体，选择预留变体会抛「未实装的槽位变体」。
2. **声明替换件**：在 `assembly.ts` 的 `replacements` 映射里按「基础 partId → `[新 partId, 中文名, 英文名]`」登记。`AssemblyResolver` 通过它把基础部件换成变体部件。
3. **补几何体**：`bike.ts` 的生成器按 `p.baseId` 查表，所以替换件默认复用基础件的外形。需要不同外形时，像机械卡钳的悬臂那样在 `ProceduralBikeAdapter.load()` 里加一段以 `p.partId` 为条件的额外 `add(...)`，或为该变体新增配方并从 `p.baseId` 分支出去。同时确认 `travel[baseId]` 的两阶位移对新外形仍然合理（必要时按 `p.partId` 单独给位移）。
4. **打通状态与 UI**：目前 `state.ts` 只有 `brake` 一个槽位状态，`main.tsx` 用 `s.slotId !== "slot.brakes"` 禁用了其余槽位。接入第二个槽位变体前，请先按「已知架构限制 1」把状态泛化为 `slotSelection: Record<slotId, variantId>`。
5. **补知识条目**：在 `parts-knowledge.json` 为新 `partId` 增加条目，`relatedGuideIds` 必须指向已存在的指南。`asset-check` 会用 `AssemblyResolver` + `brakeBench` 推导期望的部件全集并逐条断言，缺一条就失败。
6. **回归**：`npm run typecheck`、`node scripts/asset-check.mjs`、`npm run build`、`npm run test:browser`。

### 4.2 新增部件的 L2 深度零件拆解子系统

涉及文件：`src/engine/subsystems.ts`、`src/ui/Panels.tsx`、`src/ui/Workbench.tsx`、`src/data/parts-knowledge.json`。

1. **定义零件**：用 `detail(key, label, description, axis, build)` 逐个登记，`id` 形如 `l2.<子系统>.<key>`，`build(f)` 里用 `Fabricator` 图元（`box` / `rod` / `ring` / `sleeve` / `cable` / `rotor` / `caliperShell` 等）画几何体。`axis` 是该零件的爆炸方向。
2. **组装定义**：实现一个 `L2SubsystemDefinition`：

   ```ts
   {
     id, title,
     parents: ["所属 L1 partId", ...],   // 哪些 L1 部件能进入该工作台
     parts: DetailPart[],
     controls: { shell, squeeze, offset },  // 三个控件的中文标签
     animate(unit, pressure, offset, cut) {}, // 每帧回调，直接改 mesh/material
   }
   ```

3. **注册**：加入 `src/engine/subsystems.ts` 的 `L2SubsystemRegistry`。`buildBench(def)` 会自动把它转成 `Unit[]`，`L2WorkbenchShell` 自动渲染零件目录与滑块。
4. **补知识条目**：每个 `l2.*` 零件都要有对应的 `parts-knowledge.json` 条目，否则 `asset-check` 的部件全集断言失败。
5. **打通面板**（当前仍是硬编码，见「已知架构限制 2」）：`Panels.tsx` 的 `benchFor(id, brake)` 用 `brake === hydraulic` 判断可用性、`resolved()` 按 `l2.brake.` 前缀把所有 L2 零件都映射到**前**卡钳与前碟片，且两处直接取 `L2SubsystemRegistry[0]`。接入第二个 L2 子系统时，应把这些判断改为查注册表，并按 `resolveParent(id)` 决定高亮哪个父部件。

> 已为 V2 预留的爆炸结构：`rear_derailleur` 与 `shifter_cable` 在 `src/engine/bike.ts` 里已通过 `subAssembly()` 构建为**命名、带本地枢轴、可独立爆炸的 `Group`**，每个 Group 都写了 `userData.subPartId`，`travel` 表也给了它们的两阶 L1 位移。但它们目前**只作为一块整体参与 L1 爆炸，尚未挂载任何交互式爆炸控制器**——见「已知架构限制 3」。做后拨 L2 工作台时，直接驱动这些子 Group 即可，不需要重写配方。

### 4.3 通过 `GlbAssetAdapter` 热插拔合规外部模型

涉及文件：`src/engine/GlbAssetAdapter.ts`、`src/engine/sceneTypes.ts`、`src/main.tsx`、`CREDITS.md`。

1. **准备绑定表**：以 `partId` 为键，值需包含：

   ```ts
   {
     mode: "glb",
     glbUrl: "/models/xxx.glb",       // 同源静态资源，或已确认 CORS 允许的地址
     glbNodeNames: ["frame", "fork"], // 该 partId 对应的节点；同一节点不可重复绑定
     major: [x, y, z],                // 两阶爆炸位移
     minor: [x, y, z],
     licenseMeta: {
       license: "CC0-1.0" | "CC-BY-4.0" | "MIT-Original",
       sourceUrl: "https://…",        // 必填
       author: "…",                   // 除 CC0-1.0 外必填
       sha256Prefix: "…",             // 文件哈希前 12 位
       modificationsNote: "…",
     },
   }
   ```

2. **接入视口**：`Viewport` 已经接受 `adapter` 属性，`main.tsx` 把 `<Viewport parts={parts} bench={bench} />` 改成传入 `adapter={new GlbAssetAdapter(bindings)}` 即可。只有一个 partId 有 GLB 绑定时也能混合使用——未绑定的部件会因为没有 `mode: "glb"` 而抛错，所以**整表必须覆盖当前渲染到的所有 partId**（这是刻意的失败快，避免静默丢件）。
3. **授权校验（运行时强制）**：协议不在白名单、缺 `sourceUrl`、非 CC0 缺 `author`、节点名不存在、节点内没有网格、同一节点被两个 partId 绑定，都会直接拒绝加载。`asset-check.mjs` 用一段内联 GLB 固化了这些用例，改动适配器后请务必复跑。
4. **登记**：新模型必须先在 `CREDITS.md` 的「第三方 3D 模型资产台账」登记来源、协议、修改说明与 SHA-256 前 12 位，再合入代码。

### 4.4 新增维修/保养指南、检车项、机械原理与专题

涉及文件：`src/data/schema.ts`（契约）、`src/data/*.json`（数据）、`src/ui/Panels.tsx` 与 `src/ui/Topics.tsx`（消费方）。

- **指南**（`repair-maintenance-guides.json`，`RepairGuideFlow`）：`steps[].stepIndex` 必须从 1 连续递增；`highlightPartIds` 必须是已存在的 partId；`targetExplodeLevel` 为 0–1，向导会把它驱动到 3D 视口；需要钻进内部时填 `enterL2SubsystemId`；`toolsRequired`、`pitfallWarningZh`、`stopAndShopConditionZh` 按需填写。面板从 `guideId` 解析全部内容，新增指南不需要改 UI。
- **症状**（`symptom-mappings.json`，`SymptomMapping`）：每个 `possibleCauses[]` 必须给出 `targetPartIds` 与 `recommendedGuideId`，后者必须是已存在的指南，否则反查会点不动。
- **检车**（`inspection-checklists.json`）：每条 `items[]` 需要 `targetPartIds`，`severity` 取 `safety_critical` 或 `ride_experience`（分别对应界面上的「安全红线」与「体验项」标签），可选 `recommendedGuideId`。
- **原理**（`mechanical-principles.json`）：`highlightPartIds` 用于一键定位模型；`whyThisRepair[]` 的 `{guideId, stepIndexes}` 必须指向真实存在的步骤，用来回答「为什么这样修」。
- **专题**（`topics.json`，`TopicDefinition`）：靠纯 id 组合跨系统内容——`focusPartIds`、`principleIds`、`guideIds`、`symptomIds`、`inspectionItemIds` 全部由 `Topics.tsx` 现查，**加一个专题不需要写组件代码**；`extensionSlots` 用来声明尚未接入的深度内容预留位（`slotId` / `titleZh` / `noteZh` 均必填）。
- **一手核验口径**（`verifiedRefs`）：每条 `claimZh` 必须绑定 `sourceDocRef`。`verificationStatus: "verified_primary"` 时 `publisher` 与 `url` 都不能为空，`asset-check` 会逐条断言。未确定型号的扭矩一律 `rangeNm: null`，界面显示「以本体刻字为准」。
- **文案红线**：面向用户的字符串不得出现内部占位标记或设计文档注记（`asset-check` 用正则拦截，见 4.5）。

### 4.5 维护 `asset-check.mjs` 的自动化校验规则

`scripts/asset-check.mjs` 用 Vite 的 SSR 加载真实 TS/JSON 模块来校验，因此校验的就是运行时用的同一份数据。它当前覆盖：

- **内部标记拦截**：递归扫描 6 个数据包的全部字符串，任何匹配 `/\[待|核验\]|设计书/` 的展示文案都会让脚本失败（对应 NERE-7 阻断项 B1 的防复发断言）。新增数据包时要把它加入 `scan` 的对象表。
- **部件全集闭合**：`expected` 集合由 `AssemblyResolver`（两种制动变体）加 `brakeBench.parts` 推导，`parts-knowledge.json` 必须**恰好**覆盖它——加部件、加变体、加 L2 零件时这里会自动变严。
- **引用闭合**：指南 `relatedGuideIds`、步骤 `highlightPartIds`、症状 `recommendedGuideId`、检车项、原理的 `whyThisRepair` 步骤索引、专题的全部 id 与 `extensionSlots` 字段，逐条断言存在。
- **文献口径**：`verifiedRefs` 的 `publisher` 非空，`verified_primary` 必须有 `url`。
- **GLB 适配器**：内联构造一个三角形 GLB，验证世界变换、授权拒绝、缺节点拒绝、重复绑定拒绝。

增删数据后先跑 `node scripts/asset-check.mjs`，它失败时给出的路径（如 `parts-knowledge[3].relatedGuideIds[0]`）就是定位点。

## V1 已知架构限制

以下三条来自 Stage 3 红队终审（NERE-7）的建议项，**当前版本如实存在**，不影响 V1 放行，接入第 2 个同类扩展前需要先还技术债：

1. **槽位替换只有 `slot.brakes` 真正打通**。`assembly.ts` 的 `replacements` 是全局映射，`AssemblyResolver` 给所有替换件写死了同一句 `spec`，`state.ts` 只有 `brake` 一个槽位状态，`main.tsx` 用 `slotId !== "slot.brakes"` 硬编码禁用其余 6 个槽位。接入第二个槽位变体时，建议把 `partOverrides` 下放到 `SlotVariantSpec`，并把状态改为通用的 `slotSelection: Record<slotId, variantId>`，避免同时改三个文件。
2. **`L2SubsystemRegistry` 当前默认绑定液压碟刹工作台**。`Panels.tsx` 固定取 `L2SubsystemRegistry[0]`，`resolved()` 按 `l2.brake.` 前缀把 L2 零件统一映射到前卡钳/前碟片，`benchFor` 用 `brake === hydraulic` 判断可用性，`controls` 固定为 shell/squeeze/offset 三项。接入第二个 L2 子系统时，建议在定义里增加 `availableWhen`、`resolveParent(id)`，并把控件改成数组。
3. **`rear_derailleur` 与 `shifter_cable` 已具备独立可爆炸子 `Group` 结构**（`src/engine/bike.ts` 的 `subAssembly()`，带 `userData.subPartId` 与本地枢轴），当前作为 **V2 L2 爆炸预留结构**，尚未挂载交互式爆炸控制器。

此外，`npm audit` 报出的 2 个高危项均位于开发依赖（`vite` 6.4.1、`postcss`），生产依赖为 0，升级到 `vite ≥ 6.4.6`、`postcss ≥ 8.5.34` 即可，不阻断发布。

## 许可与鸣谢

- 代码、文档与程序化原创 3D 模型：**MIT**，见 [LICENSE](./LICENSE)。
- 第三方 3D 模型资产：**0 个**。V1 全部几何体由代码生成，无外部模型、无品牌贴花。
- 开源依赖许可、字体声明、参考资料鸣谢与技术口径边界：见 [CREDITS.md](./CREDITS.md)。

## 维修资料与安全边界

检车场景参考任务附件《押后手册 2.1》，仅吸收通用单车机械、保养与检车经验并独立改写，不含社团内部行政条文。制动与变速指南的技术依据包括 [Shimano 后拨经销商手册](https://si.shimano.com/en/pdfs/dm/MARD001/DM-MARD001-06-ENG.pdf#page=9)、[Shimano 碟刹安全要求](https://si.shimano.com/en/pdfs/dm/MBDBR10/DM-MBDBR10-00-ENG.pdf#page=4)、[Park Tool 机械碟刹校准](https://www.parktool.com/en-us/blog/repair-help/mechanical-disc-brake-alignment) 与 [Park Tool 后拨调整](https://www.parktool.com/en-us/blog/repair-help/rear-derailleur-adjustment)。

全局置顶提示：**规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。** 扭矩条目一律绑定具体型号，未确定型号时显示 `null` 并提示以本体刻字为准。涉及油路放气与换油、无调圈台调圈、断条与严重轮圈变形等场景，界面明确标注「交车店」安全红线。
