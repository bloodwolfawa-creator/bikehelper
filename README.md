# BikeHelper（了解自行车）

> **V4 开发分支** · 请先读[源码交接说明](HANDOFF-V4.md)和[接手验证记录](V4-BASELINE.md)。本分支构建后用 `npm run test:browser:v4` 验证主流程。下文保留 V3 的功能说明和历史测试结果。

互动式可分解山地车结构与修理 Web 应用。默认预设为**硬尾、气压避震前叉、单盘 11 速、油压双活塞碟刹、29 英寸桶轴轮组、铝合金直座管**；**7 个可替换槽位全部实体化**，共 **17 个变体**、**360 个可达槽位组合**，可在槽位配置中实时切换，3D 模型、部件百科与维修步骤同步联动。

**7 个 L2 深度拆解工作台全部实现**，其中 4 座是 V3 新增的**互动调校台**：后拨变速调校台、碟刹调碟与闸程台、碗组预压与晃/涩调校台、辐条拿龙偏摆可视化台。维修指南支持**分步联播**——点选步骤即驱动 3D 视角、爆炸层级与部件高亮，必要时自动钻进对应 L2 工作台。

六大工作模式：**结构探索**（L1 整车爆炸 + 7 个 L2 深度拆解工作台）、**修车与保养**（症状反查 + 分步向导 + 3D 联播）、**安全检车**（5 套互动 Checklist）、**机械原理**（11 篇原理 + 9 个专题）、**安全急救**（路边 30 秒速查、红/黄/绿风险分级、6W 呼救框与按需离线阅读）、**实用工具**（3 大联动计算器 + 「我的爱车」本地存档）。

应用为**离线 PWA**：急救与维修知识可离线阅读，数据全部留在本设备，运行期不发起任何第三方网络请求。

运行环境：Node.js 22 或更高版本，浏览器需支持 WebGL 2。

## 快速上手

```powershell
# Windows PowerShell：若提示「无法加载文件 …npm.ps1，因为在此系统上禁止运行脚本」，
# 请直接用 npm.cmd 调用，绕过 ExecutionPolicy，无需改系统策略。
npm.cmd ci

npm.cmd run dev      # 开发服务器，打开输出的 http://localhost:5173
```

`npm ci` 严格按 `package-lock.json` 复现依赖，首次克隆优先用它；只有需要升级依赖时才用 `npm install`。

### 构建静态站点（双托管路径）

`vite.config.ts` 的 base 由环境变量 `VITE_BASE_PATH` 决定，默认 `/`。同一个产物目录支持两种托管布局：

```powershell
# 根路径托管（Cloudflare Pages / Vercel 等），base = /
npm.cmd run build

# 子目录托管（GitHub Pages 项目站），base = /bikehelper/
$env:VITE_BASE_PATH = "/bikehelper/"; npm.cmd run build
```

```bash
# macOS / Linux 子目录托管
VITE_BASE_PATH=/bikehelper/ npm run build
```

`npm run build` 内部已依次执行 `vite build` 与 `node scripts/generate-sw-manifest.mjs`，后者按同一 base 生成 Service Worker 预缓存清单；**不要**再单独追加 `-- --base=…` 参数，npm 会把它拼到整条命令串末尾，vite 收不到。产物输出到 `dist/`。

> 当前状态：仓库的公网部署**尚未批准、尚未配置**。仓库已转为私有，GitHub Pages 尚未启用；`public/_headers` 属 Cloudflare Pages 机制，GitHub Pages 会忽略它。真正上线前需单独拍板托管方案并复核私有仓的 Pages 套餐支持。

## 验证命令

| 命令 | 作用 | 何时运行 |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` 严格类型检查 | 每次改代码 |
| `npm run build` | Vite 生产构建 + 生成 SW 预缓存清单 | 提交前 |
| `node scripts/asset-check.mjs` | 数据包完整性、引用闭合、内部标记拦截、GLB 适配器单测，以及 360 组合逐个真实构建几何体 | 改 `src/data/` 或 `GlbAssetAdapter` 后；合流 / 发版前 |
| `npm run test:browser` | 无头浏览器端到端自测（桌面 1400×900 + 移动 390×844） | **先 `npm run build`**，再运行 |

`asset-check.mjs` 不带参数时即为 `--mode=full`（全量门禁）；另有 `3d` / `data` / `safety` 三个子模式可用于局部排查。

`npm run test:browser` 依赖本机已安装的 Microsoft Edge（`msedge`）；本机只装了 Chrome 时，先设置环境变量再运行：

```powershell
$env:BROWSER_CHANNEL = "chrome"; npm.cmd run test:browser
```

脚本用 `vite preview` 起本地服务，因此**预览时的 `VITE_BASE_PATH` 必须与构建时一致**，否则资源 404、页面起不来。它会实际测量每个场景的 WebGL draw calls（必须 ≤ 80），逐篇实播全部指南，并在 390px 视口下断言页面无横向溢出、顶部安全横幅不越界。

## V3 数据口径

以下数字与 `node scripts/asset-check.mjs --mode=full` 的实际校验结果一致，是仓库的权威口径。旧文档里残留的 V1 / V2 数字（22 + 3 + 15 部件、10 套指南、20 种症状、31 项检车、6 篇原理、9 条核验、119 个部件绑定、6 个 L2 工作台、19 篇指南、29 条症状、3 套检车、3 个专题）已作废，请勿再沿用。

| 类别 | 数量 | 数据位置 |
| --- | --- | --- |
| 可替换配置槽位 | **7 / 7** 全部实体化 | `src/data/assembly.ts` 的 `SwappableSlotRegistry` |
| 槽位变体 | **17** 个 | `src/data/v2-ids.ts` 的 `slotVariantIds` |
| 可达槽位组合 | **360** 个 | `scripts/asset-check.mjs` 逐个解析并真实构建 |
| `schema_reserved` 残留 | **0** | `scripts/asset-check.mjs` 断言 |
| L2 深度拆解工作台 | **7 / 7** 全部实现 | `src/engine/subsystems/index.ts` 的 `L2SubsystemRegistry` |
| L1 整车基础部件 | **22** 个 | `src/data/catalog.ts` 的 `baseParts` |
| 变体部件 | **19** 个 | `src/data/v2-ids.ts` 的 `partNames` / `variantChanges` |
| L2 零件 | **102** 个（4 座 V3 调校台 71 个 + 3 座既有工作台 31 个） | `src/data/v3-ids.ts` 与 `src/data/v2-ids.ts` 的 `subsystemPartIds` |
| 部件知识条目合计 | **143** 条（恰好覆盖 143 个活跃部件 ID） | `src/data/parts-knowledge.json` |
| 维修保养指南 | **40** 篇 / **234** 步（数据包口径） | `src/data/repair-maintenance-guides.json` + `src/data/safety/safety-guides.json` |
| 症状反查条目 | **43** 条（机械 29 + 安全 14） | `symptom-mappings.json` + `safety/safety-symptoms.json` |
| 安全检车清单 | **5** 套 / **53** 项（机械 3 套 43 项 + 安全 2 套 10 项） | `inspection-checklists.json` + `safety/safety-checklists.json` |
| 机械原理 | **11** 篇（含槽位联动 `variantOverrides`） | `src/data/mechanical-principles.json` |
| 专题模块 | **9** 个（机械 3 + 安全 6） | `topics.json` + `safety/safety-topics.json` |
| 一手权威核验口径 | **138** 条（21 个发布方 / 19 个域名） | 各数据包的 `verifiedRefs` |
| 安全手册章节 | **6** 章 Markdown + 附录 B 权威参考 **18** 条 | `src/data/safety/chapters/` |

**部件 ID 的两个口径**：**143 是活跃绑定数**（22 基础部件 + 19 变体部件 + 102 个 L2 零件），`parts-knowledge.json` 恰好覆盖这 143 个活跃部件 ID。**冻结 ID 总数是 152**，比活跃绑定多出的 **9 个**全部是 V2 `drivetrain_shift` 工作台被 V3 后拨变速调校台取代后不再绑定的零件，其 V2 冻结清单按约定保留不动。两个数字都对，口径不同，不要互相替换。

**指南计数的两个口径**：`asset-check` 按数据包统计为 **40 篇 / 234 步**（机械包 20 篇 136 步 + 安全包 20 篇 98 步）。运行期 `mergeGuides` 让安全包接管它自己定义的 `guideId`，机械包里同名的 `safety.guide.brake_failure`（3 步）被覆盖，因此**实际可播放的是 39 篇 / 231 步**，`browser-check` 逐篇实播的实测值也是 39 篇 / 231 步。两个数字都对，口径不同，不要互相替换。

7 个 L2 工作台：**碟刹调碟与闸程**、**后拨变速调校台**、**碗组预压与晃/涩调校台**、**辐条拿龙**（以上 4 座为 V3 互动调校台）、后花鼓与塔基、BSA 73mm 外挂中轴与牙盘、单气室避震前叉。

### V2.1 安全 / 急救 / 长途 / 气象接入实测计数

| 类别 | 数量 | 数据位置 |
| --- | --- | --- |
| 安全专题 | **6** 个（行前准备与长途安全 / 天气观测与停骑熔断 / 骑行突发安全状况 / 院前现场急救 / 常见伤情与环境伤害 / OTC 应急安全与避坑） | `src/data/safety/safety-topics.json` |
| 安全检车清单 | **2** 套 / **10** 项（人员路线与应急准备、天气熔断） | `src/data/safety/safety-checklists.json` |
| 安全指南 | **20** 篇 / **98** 步 | `src/data/safety/safety-guides.json` |
| 安全症状 | **14** 条 | `src/data/safety/safety-symptoms.json` |
| 风险分级 | **3** 级（红 / 黄 / 绿）+ 决策优先级 **4** 条 | `src/data/safety/risk-levels.json` |
| 路边 30 秒速查 | **3** 个场景顺序 + **3** 级信号 + **5** 条「任何人都不要做」 | `src/data/safety/quick-nav-30s.json` |
| 紧急呼救 6W 框 | **6** 项（Where / What / Who / What condition / Which dangers / Wait） | `src/data/safety/quick-nav-30s.json` |
| 手册章节 | **6** 章 + 附录 B 参考清单 | `src/data/safety/chapters/*.md` |

### 自动化门禁、性能与安全实测

| 命令 / 指标 | 实测结果 |
| --- | --- |
| `npm run typecheck` | 退出码 0 |
| `node scripts/asset-check.mjs --mode=full` | 退出码 0；`combinations: 360`、`minClearance 0.08390597608464123`、`maxGroundError 0`；**143 active bindings / 152 frozen IDs**；40 指南 / 234 步、43 症状、53 检车项、11 原理、9 专题、**138 条一手来源**断言通过 |
| `npm run build`（`/`） | 退出码 0；2299 modules；32 项预缓存；最大 JS 分包 `knowledge-*.js` **423,459 B**；无 >500KB chunk 告警 |
| `npm run build`（`VITE_BASE_PATH=/bikehelper/`） | 退出码 0；32 项预缓存；`base: /bikehelper/`、`appShell: /bikehelper/index.html` |
| `npm audit` | **0 漏洞**（`found 0 vulnerabilities`） |
| copyleft 依赖扫描 | 遍历 `node_modules` 全部 **198** 个 `package.json`，命中 **0** 个 copyleft 许可 |
| `npm run test:browser` | 退出码 0；实播 **39 篇 / 231 步**；`pageErrors: []`；`groundDatum` 全部为 **0** |
| Draw Calls（预算 ≤ 80） | 桌面 L1 **35**；7 个 L2 工作台 **21–46**；最重槽位组合（软尾 + 2x + 12s + 升降座管 + 油压碟刹）**40**；移动端 L1 **36** / L2 **29**；**全站峰值 46**（后拨变速调校台） |
| 轮径接地误差 | 29″ 与 27.5″ 实测均为 **0**（V2 时期 `−0.008` / `−0.0076` 的补偿残差已清零） |
| 运行期第三方网络请求 | **0 个**（S5-A 隐私安全评估实测：遍历全部可交互元素后共 14 条请求，跨域 0；`dist/index.html` 的资源引用亦全部同源） |

## 目录结构

```text
bikehelper/
├─ index.html
├─ vite.config.ts / tsconfig.json / tailwind.config.js / tailwind.preset.js / postcss.config.js
├─ vercel.json                       # 根路径托管的安全响应头与缓存策略
├─ .github/workflows/deploy-pages.yml
├─ public/
│  ├─ sw.js                          # 原生 Service Worker，零第三方依赖
│  ├─ manifest.webmanifest / _headers
│  └─ icons/                         # 7 个自绘图标（SVG + PNG）
├─ scripts/
│  ├─ asset-check.mjs        # 数据引用闭合 + 内部标记与裸枚举拦截 + GLB 适配器夹具单测
│  ├─ browser-check.mjs      # Playwright 端到端、逐篇实播与 draw call 实测
│  └─ generate-sw-manifest.mjs  # 按构建 base 生成 SW 预缓存清单
└─ src/
   ├─ main.tsx               # 顶栏六大模式 + 槽位配置 + Viewport/Panels 装配 + 全站安全横幅
   ├─ state.ts               # Zustand 视图状态与 locate/home/changeSlot/openBench 等动作
   ├─ data/
   │  ├─ schema.ts           # 全部数据契约（槽位、部件、指南、检车、原理、专题、安全实体）
   │  ├─ v2-ids.ts           # 冻结 ID：17 个槽位变体、19 个变体部件、既有 L2 零件清单
   │  ├─ v3-ids.ts           # V3 冻结 ID：安全实体清单、4 座调校台参数键与零件清单
   │  ├─ knowledge.ts        # 机械包与安全包的合并入口（mergeGuides / mergeSymptoms …）
   │  ├─ catalog.ts          # 22 个 L1 基础部件目录
   │  ├─ assembly.ts         # SwappableSlotRegistry + AssemblyResolver + 期望部件全集
   │  ├─ parts-knowledge.json / repair-maintenance-guides.json / symptom-mappings.json
   │  ├─ inspection-checklists.json / mechanical-principles.json / topics.json
   │  └─ safety/             # V2.1 安全包：专题 / 清单 / 指南 / 症状 / 风险分级 / 30 秒速查 / chapters/
   ├─ engine/
   │  ├─ bike.ts             # 程序化整车：配方表、两阶爆炸位移表、可爆炸子 Group
   │  ├─ frameDatums.ts      # 车架基准点：622 mm 胎圈座定标、510 mm 叉长、后轴开档
   │  ├─ chain.ts            # 实例化链条（4 组 InstancedMesh 共用 1 个部件 ID）
   │  ├─ geometry.ts         # Fabricator 图元工厂与调色板
   │  ├─ materials.ts        # PBR 材质、3 点布光、渲染器配置、交互高亮态
   │  ├─ sceneTypes.ts       # Unit / AssetAdapter 契约与资源释放
   │  ├─ GlbAssetAdapter.ts  # 外部 .glb 热插拔适配器（含授权校验，当前为可扩展预留接口）
   │  ├─ subsystems.ts       # 1 行重导出入口，真实实现在 subsystems/
   │  ├─ subsystems/         # 通用 L2 引擎 + 3 座既有工作台生成器
   │  ├─ simulators/         # 4 座 V3 互动调校台：drivetrain / discBrake / headset / wheelTruing
   │  ├─ overlays/           # fittingOverlay（座高与刹把扇区的 3D 标尺叠加）
   │  └─ variants/           # 槽位变体 3D 生成器（前传动 / 后传动 / 前叉 / 后三角 / 座管 / 轮组）
   ├─ ui/
   │  ├─ Viewport.tsx        # Canvas、两阶爆炸插值、相机聚焦、draw call 遥测、接地补偿
   │  ├─ Workbench.tsx       # 底部 HUD 与 L2WorkbenchShell
   │  ├─ Panels.tsx          # 部件百科、指南向导、检车清单、原理面板、L2 零件目录
   │  ├─ Topics.tsx          # 专题视图
   │  ├─ v3Slots.ts          # 调校台与安全数据模块的装配契约
   │  ├─ guidePlayer/        # 指南分步联播：步骤驱动 3D 视角 / 爆炸 / 高亮 / 钻进 L2
   │  ├─ simulators/         # 4 个调校台 HUD
   │  ├─ safety/             # 安全急救阅读器、风险徽标、30 秒速查、6W 呼救框
   │  └─ tools/              # 3 大计算器、我的爱车、运行边界自检
   ├─ pwa/                   # Service Worker 注册、更新应用与离线状态徽标
   ├─ utils/
   │  ├─ calculators.ts      # 胎压 / SAG、齿比 / 踏频 / 速度、座高与刹把倾角
   │  └─ garageStorage.ts    # 「我的爱车」本地存档（`bikehelper.v3.` 前缀，零网络）
   └─ styles/
      ├─ tokens.css / v3-tokens.css / v3-components.css
      ├─ workshop.css / tools.css / safety.css / guide-player.css
      └─ sim-drivetrain.css / sim-discbrake.css / sim-headset.css / sim-truing.css
```

## 架构速览

- **渲染管线**：`AssetAdapter`（`src/engine/sceneTypes.ts`）只有一个 `load(parts)` 方法。生产默认实现 `ProceduralBikeAdapter` 按 `partId` 现场生成几何体，**100% 为程序化原创 Three.js 几何**；`GlbAssetAdapter` 按绑定表加载外部模型，当前作为**可扩展预留接口**，仅由 `asset-check.mjs` 的内联 GLB 夹具验证，生产未启用。两者对 `Viewport` 完全等价，因此「程序化 ↔ 外部模型」是可替换的。
- **两阶爆炸**：`src/engine/bike.ts` 的 `travel` 表为每个部件给出 `[major, minor]` 两组位移。`Viewport` 的 `useFrame` 用 `first = min(1, 2e)`、`second = max(0, 2e-1)` 插值，0→50% 展开大总成，50%→100% 展开次级件。所有位移在 `useFrame` 里直接改 `mesh.position`，不写 React state。
- **槽位**：`SwappableSlotRegistry` 覆盖 7 个山地车槽位（`slot.rear_frame` / `slot.fork` / `slot.drivetrain_front` / `slot.drivetrain_rear` / `slot.brakes` / `slot.wheelset` / `slot.seatpost`），共 17 个变体全部实体化。`AssemblyResolver(selection)` 把「当前激活变体 + 基础目录」解析为本次渲染的部件数组，替换件保留 `baseId` 以便切换时回映射选中项；`state.ts` 用通用的 `slotSelection: Record<slotId, variantId>` 承载全部槽位状态，`changeSlot` 会按变体的 `requires` 自动回切不兼容的依赖槽位。
- **L2 与调校台**：`L2SubsystemRegistry`（`src/engine/subsystems/index.ts`）注册 7 个子系统定义，其中 4 座 V3 调校台来自 `src/engine/simulators/*`，3 座既有工作台来自 `src/engine/subsystems/*`。`buildBench(def, selection)` 把定义转成 `Unit[]`，**没有任何工作台专属分支**；`L2WorkbenchShell` 与 `Panels.tsx` 只消费定义，不关心具体是哪个系统。调校台的 `animate` 回调按 `simulatorParamKeys` 声明的参数键逐帧驱动真实几何。
- **指南联播**：`src/ui/guidePlayer/guideStepEngine.ts` 把每一步的 `highlightPartIds` 解析到当前装配真正携带的部件（基础件 / 变体件 / L2 零件），再驱动 `locate` / 爆炸层级 / `openBench`；步骤带 `enterL2SubsystemId` 时自动钻进对应工作台。支持自动分步联播与暂停。
- **性能护栏**：`dpr={[1,2]}`、单阴影源、L1↔L2 切换走 `release()` 释放几何体与材质；`browser-check.mjs` 内断言 Draw Calls ≤ 80，实测峰值 **46**。
- **离线与隐私**：`public/sw.js` 只接管同源 GET 与静态后缀，接口型路径与 `no-store` 响应永不落盘，跨域请求一律不拦截不缓存。`src/utils/garageStorage.ts` 只写 `localStorage` 的 `bikehelper.v3.` 前缀，**不发任何网络请求**，存储不可用时降级为内存副本且不抛异常；`MyGaragePanel` 提供一键清除。

## 核心扩展开发手册

### 4.1 新增可替换槽位变体

涉及文件：`src/data/v2-ids.ts`、`src/data/assembly.ts`、`src/data/catalog.ts`、`src/engine/bike.ts`、`src/engine/variants/*`、`src/data/parts-knowledge.json`。

1. **登记变体 ID 与改动**：在 `src/data/v2-ids.ts` 的 `slotVariantIds` 里为该槽位追加稳定的 `variantId`，并在 `variantChanges` 里声明 `nameZh`、`partOverrides`（基础 partId → 变体 partId，或 `null` 表示卸下）与 `extraParts`（变体自动挂载的新部件），同时在 `partNames` 里补齐新部件的中文名。`assembly.ts` 的 `SwappableSlotRegistry` 由这两张表推导，**不需要手写变体对象**。
2. **声明可用性**：`schema.ts` 的 `availability` 支持 `implemented_v1` / `implemented_v2` / `schema_reserved` 三态。门禁要求**活跃槽位中 `schema_reserved` 必须为 0**（`asset-check.mjs` 直接断言），且每个 `implemented_v2` 变体必须在 `VariantBuilderRegistry`（`src/engine/variants/index.ts`）里有对应的 3D 构建器，否则 `asset-check` 失败；`variantAvailable(variant)` 决定 UI 上该变体是否可点。
3. **补几何体**：`src/engine/variants/*` 里实现 `VariantBuilder`，为变体部件提供不同于基础件的外形；`bike.ts` 的生成器按 `p.baseId` 查表，未覆盖的替换件默认复用基础件外形。同时确认 `travel[baseId]` 的两阶位移对新外形仍然合理（必要时按 `p.partId` 单独给位移）。轮径变化用变体的 `geometryHints.wheelRadiusScale` 声明，`Viewport` 会据此做接地补偿。
4. **状态与 UI 无需改动**：`state.ts` 已是通用的 `slotSelection: Record<slotId, variantId>`，`changeSlot` 会按变体的 `requires` 自动回切不兼容的依赖槽位；`main.tsx` 的槽位面板与提示文案全部由注册表推导，新增变体不需要写组件代码。
5. **补知识条目**：在 `parts-knowledge.json` 为新 `partId` 增加条目，`relatedGuideIds` 必须指向已存在的指南。`asset-check` 会用 `getAllExpectedPartIds()` + `AssemblyResolver` 推导期望的部件全集并逐条断言，缺一条就失败。
6. **回归**：`npm run typecheck`、`node scripts/asset-check.mjs --mode=full`、`npm run build`、`npm run test:browser`。

### 4.2 新增部件的 L2 深度零件拆解子系统

涉及文件：`src/engine/subsystems/<新工作台>.ts` 或 `src/engine/simulators/<新调校台>.ts`、`src/engine/subsystems/index.ts`、`src/data/v3-ids.ts`（或 `v2-ids.ts`）、`src/ui/Panels.tsx`、`src/ui/Workbench.tsx`、`src/data/parts-knowledge.json`。

1. **定义零件**：用 `detail(key, label, description, axis, build)` 逐个登记，`id` 形如 `l2.<子系统>.<key>`，`build(f)` 里用 `Fabricator` 图元（`box` / `rod` / `ring` / `sleeve` / `cable` / `rotor` / `caliperShell` 等）画几何体。`axis` 是该零件的爆炸方向；已有子总成可以改用 `subPartId` 绑定现成的可枢轴 `Group`，不必重画。
2. **组装定义**：实现一个 `L2SubsystemDefinition`（契约见 `src/engine/subsystems/types.ts`）：

   ```ts
   {
     id, title, subtitle,
     parents: ["所属 L1 partId", ...],   // 哪些 L1 部件能进入该工作台
     parts: DetailPart[],
     controls: L2ControlSpec[],          // 控件数组：{ key, kind: "slider" | "toggle", label, initial }
     defaultCamera: { target, direction, width, height },
     availableWhen: (selection) => boolean,          // 当前槽位选型下该工作台是否可用
     resolveParent: (id, parts) => string | undefined, // L2 零件高亮时映射到哪个 L1 父部件
     buildGroups?: (selection) => Unit[],           // 可选：复用既有子总成
     animate(unit, params, dt) {},                  // 每帧回调，直接改 mesh/material
   }
   ```

3. **注册**：加入 `src/engine/subsystems/index.ts` 的 `L2SubsystemRegistry`，并把零件 ID 清单登记到 `src/data/v3-ids.ts` 的 `subsystemPartIds`（V3 调校台会覆盖 `v2-ids.ts` 里的同名键）。`buildBench(def, selection)` 会自动把它转成 `Unit[]`（含按 `availableWhen` 过滤的零件），`L2WorkbenchShell` 自动渲染零件目录与控件。调校台还要在 `simulatorParamKeys` 里登记参数键，并提供 `src/ui/simulators/<Name>Hud.tsx`。
4. **补知识条目**：每个 `l2.*` 零件都要有对应的 `parts-knowledge.json` 条目，否则 `asset-check` 的部件全集断言失败。
5. **面板无需改动**：`Panels.tsx` 的 `benchFor(part, selection)` 用注册表的 `availableWhen` + `owns` 判定可用性，零件到父部件的映射走 `resolveParent(id, parts)`，全部数据驱动；新增第 8 个工作台不需要写面板代码。

> 后拨工作台的做法可作范例：`rear_derailleur` 与 `shifter_cable` 在 `src/engine/bike.ts` 里通过 `subAssembly()` 构建为**命名、带本地枢轴、可独立爆炸的 `Group`**，每个 Group 都写了 `userData.subPartId`。`drivetrainTuner.ts` 直接用 `buildGroups` 复用这些子 Group 并挂载交互式调校控制器，不需要重写配方。

### 4.3 通过 `GlbAssetAdapter` 热插拔合规外部模型

涉及文件：`src/engine/GlbAssetAdapter.ts`、`src/engine/sceneTypes.ts`、`src/main.tsx`、`CREDITS.md`。

> **当前实态**：`GlbAssetAdapter` 是**可扩展预留接口**，`main.tsx` 并未传入它，生产默认 100% 为程序化原创 Three.js 几何；它唯一的 GLB 输入是 `asset-check.mjs` 里的内联 base64 夹具，用于固化授权校验与世界变换用例。仓库内第三方 3D 模型资产为 **0 个**。本节描述的是接入路径，不是已启用的功能。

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
- **安全包**（`src/data/safety/`）：专题 / 清单 / 指南 / 症状的 id 必须在 `src/data/v3-ids.ts` 登记；指南可用 `riskLevel`、`actionDomain` 与 `markdownChapterId` 挂到章节阅读器。`knowledge.ts` 的 `mergeGuides` 等函数让安全包**接管它自己定义的 `guideId`**，同名机械条目被覆盖。
- **一手核验口径**（`verifiedRefs`）：每条 `claimZh` 必须绑定 `sourceDocRef`。`verificationStatus: "verified_primary"` 时 `publisher` 与 `url` 都不能为空，`asset-check` 会逐条断言。未确定型号的扭矩一律 `rangeNm: null`，界面显示「以本体刻字为准」。
- **文案红线**：面向用户的字符串不得出现内部占位标记或设计文档注记（`asset-check` 用正则拦截，见 4.5）。

### 4.5 维护 `asset-check.mjs` 的自动化校验规则

`scripts/asset-check.mjs` 用 Vite 的 SSR 加载真实 TS/JSON 模块来校验，因此校验的就是运行时用的同一份数据。它当前覆盖：

- **内部标记拦截**：递归扫描全部数据包字符串，任何匹配 `/\[待|核验\]|设计书/` 的展示文案，或任何出现在非元数据字段里的裸 schema 枚举标识符（`safety_critical` / `pending_searcher_check` / `implemented_v1` / `implemented_v2` / `schema_reserved` / `verified_primary`），都会让脚本失败；`severity` / `verificationStatus` / `availability` 等元数据键按约定豁免。新增数据包时要把它加入 `scan` 的对象表。
- **部件全集闭合**：`expected` 集合由 `AssemblyResolver`（7 个槽位的全部 17 个变体）加 7 个 L2 工作台的零件推导，`parts-knowledge.json` 必须**恰好**覆盖它——加部件、加变体、加 L2 零件时这里会自动变严。
- **槽位与变体门禁**：`SwappableSlotRegistry` 必须恰好 7 个槽位；活跃槽位中 `schema_reserved` 残留必须为 **0**；每个 `implemented_v2` 变体必须在 `VariantBuilderRegistry` 里有 3D 构建器；全部可达槽位组合（当前 360 个）逐个解析并真实构建几何体，并断言最小轮胎间隙与接地误差。
- **引用闭合**：指南 `relatedGuideIds`、步骤 `highlightPartIds`、症状 `recommendedGuideId`、检车项、原理的 `whyThisRepair` 步骤索引与 `variantOverrides`、专题的全部 id 与 `extensionSlots` 字段，逐条断言存在。
- **文献口径**：`verifiedRefs` 的 `publisher` 非空，`verified_primary` 必须有 `url`。
- **GLB 适配器**：内联构造一个三角形 GLB，验证世界变换、授权拒绝、缺节点拒绝、重复绑定拒绝。

增删数据后先跑 `node scripts/asset-check.mjs --mode=full`，它失败时给出的路径（如 `parts-knowledge[3].relatedGuideIds[0]`）就是定位点。

## 已知基线限制

V1 阶段记录的三条架构限制已在 V2 清零；**V1 冻结的前三角坐标与后轴开档已在 V3 重构**：`src/engine/frameDatums.ts` 以 622 mm 胎圈座定标整车比例，前叉轴心—叉肩距改由 510 mm 真实叉长推导（V1 冻结值 `0.813` 已作废），后轴开档按 148 mm 桶轴 / 135 mm 快拆分别建模，轮胎与叉桥不再相互侵入；实测最小间隙 `0.08390597608464123`、接地误差 `0`。

当前仍如实存在的限制：

1. **`GlbAssetAdapter` 仍是可扩展预留接口**。生产未启用，仓库内第三方 3D 模型资产为 0 个，全部几何体由本仓库代码生成。
2. **`package.json` 未声明 `license` 字段**，与根目录 MIT `LICENSE` 不一致。本文件与 `CREDITS.md` 的强白名单不覆盖 `package.json`，该项留待单独修复。
3. **未接入任何实时气象接口**。天气观测与停骑熔断是静态知识（Markdown / JSON），可离线阅读；实时预警不是本仓产物，永远不会出现在 Service Worker 缓存里。应用运行期不发起任何跨域请求。
4. **公网部署尚未批准、尚未配置**。仓库已转私有，GitHub Pages 尚未启用；`public/_headers` 属 Cloudflare Pages 机制，GitHub Pages 会忽略它。
5. **`knowledgeOrigin`（原厂 / 实战）未在界面呈现**，属可选增强，未实施。

依赖安全状态：`npm audit` 实测 **0 漏洞**（`found 0 vulnerabilities`），生产依赖与开发依赖均无高危项；copyleft 扫描 198 个 `package.json` 命中 0 个。

## 许可与鸣谢

- 代码、文档与程序化原创 3D 模型：**MIT**，见 [LICENSE](./LICENSE)。
- 第三方 3D 模型资产：**0 个**。全部 **143 个部件绑定**（22 个 L1 基础部件 + 19 个变体部件 + 7 个 L2 工作台的 102 个零件）的几何体均由本仓库代码生成，无外部模型、无品牌贴花。
- 开源依赖许可、字体声明、参考资料鸣谢与技术口径边界：见 [CREDITS.md](./CREDITS.md)。

## 维修资料与安全边界

**全站常驻提示**（`src/main.tsx`，非折叠、非隐藏）：

> 规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。
> 本站内容为科普与检修参考，不替代执业医疗诊断：出现危及生命或难以判断的急症，立即停骑并拨打 120。

**机械边界**：检车场景参考任务附件（内部）的一手实战资料，仅吸收通用单车机械、保养与检车经验并独立改写，不含内部行政管理条文。制动与变速指南的技术依据包括 [Shimano 后拨经销商手册](https://si.shimano.com/en/pdfs/dm/MARD001/DM-MARD001-06-ENG.pdf#page=9)、[Shimano 碟刹安全要求](https://si.shimano.com/en/pdfs/dm/MBDBR10/DM-MBDBR10-00-ENG.pdf#page=4)、[Park Tool 机械碟刹校准](https://www.parktool.com/en-us/blog/repair-help/mechanical-disc-brake-alignment) 与 [Park Tool 后拨调整](https://www.parktool.com/en-us/blog/repair-help/rear-derailleur-adjustment)。扭矩条目一律绑定具体型号，未确定型号时显示 `null` 并提示以本体刻字为准。涉及油路放气与换油、无调圈台调圈、断条与严重轮圈变形等场景，界面明确标注「交车店」安全红线。

**医疗与急救边界**：安全急救内容用于骑行风险预防和现场应急科普，**不替代专业医疗诊断、处方、药品说明书、正规急救培训、当地法规或气象预警**。遇危及生命、伤情迅速加重或自己难以判断的情形，立即停止骑行并拨打 120；在境外或急救体系不同地区，应呼叫当地急救服务。调度员的实时指令优先于本内容的一般说明。OTC 用药内容仅作标签核对与避坑提示，不构成用药建议。

**工具边界**：3 大计算器与「我的爱车」是公开通用参考，以零件刻字与原厂标牌为准；导出的自查卡不替代原厂手册，安全、急救与天气判断不在卡内。
