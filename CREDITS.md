# 版权、许可与第三方资产台账

本文件记录 BikeHelper（了解自行车）V2 的版权归属、第三方资产来源与开源依赖许可，是仓库的合规事实源。新增任何外部素材、模型或依赖前，请先在此登记。

## 一、项目许可

本仓库的源代码、文档与**程序化原创 3D 模型**均以 **MIT License** 发布，版权年 `2026`，版权方为 `BikeHelper Contributors / bloodwolfawa-creator`。完整文本见根目录 [LICENSE](./LICENSE)。

## 二、第三方 3D 模型资产台账

**V2 结论：仓库内第三方二进制 3D / 图片 / 字体资产 0 个。**

V2 采用「参数化程序化建模」，整车、17 个槽位变体与 6 个 L2 工作台的几何体全部由本仓库代码实时生成，仓库内不存在任何 `.glb` / `.gltf` / `.fbx` / `.obj` / `.blend` 等外部模型文件，也不存在任何图片与字体文件：

| 资产范围 | 生成代码 | 第三方资产数 |
| --- | --- | --- |
| 22 个 L1 整车基础部件 | `src/engine/bike.ts`（配方表 `build` 与两阶爆炸位移表 `travel`） | 0 |
| 19 个槽位变体部件（17 个变体） | `src/engine/variants/*`（前传动 / 后传动 / 前叉 / 后三角 / 座管 / 轮组 6 个变体生成器） | 0 |
| 实例化链条（属 L1 基础部件） | `src/engine/chain.ts`（4 组 `InstancedMesh` 共用 1 个部件 ID） | 0 |
| 6 个 L2 工作台的 78 个零件 | `src/engine/subsystems/*`（`detail()` 声明 + `Fabricator` 图元；`subsystems.ts` 现仅为 1 行重导出入口） | 0 |
| 材质与光照 | `src/engine/materials.ts` | 0 |
| 基础几何原语 | `src/engine/geometry.ts`（`Fabricator`、`palette`） | 0 |

合计 **119 个程序化原创部件绑定**（119 个冻结 ID，含 19 个变体部件），与 `node scripts/asset-check.mjs` 的 `119 active bindings, 119 frozen IDs` 实测一致。

`GlbAssetAdapter`（`src/engine/GlbAssetAdapter.ts`）当前为**可扩展预留接口**：生产未启用，`main.tsx` 未传入该适配器；它唯一的 GLB 输入是 `scripts/asset-check.mjs` 内联构造的 base64 三角形夹具，用于固化授权校验与世界变换用例。

由此带来两点实际收益：

- **零商标侵权风险**：模型上没有任何品牌贴花、Logo 或产品外形照搬，不构成对 SRAM、Shimano 等厂商外观设计权的使用。
- **零协议洗白风险**：不存在「CC-BY 素材被当作自有资产」「NC 协议素材被商用」这类需要逐条追溯的授权链条。

### 未来接入外部 `.glb` 模型时的登记规则

后续版本若通过 `GlbAssetAdapter`（`src/engine/GlbAssetAdapter.ts`）热插拔外部模型，必须遵守以下规则，并在本表登记后合入：

1. **协议白名单**：只接受 `CC0-1.0`、`CC-BY-4.0`、`MIT-Original` 三种。`GlbAssetAdapter` 在运行时校验 `licenseMeta.license`，不在白名单内会直接抛错拒载。
2. **必填元数据**：`sourceUrl` 必填；除 `CC0-1.0` 外 `author` 也必填——这是 `licenseMeta` 的硬性校验，缺失同样拒载。
3. **署名义务**：`CC-BY-4.0` 素材必须在界面或本文件中保留作者与协议署名；`CC0-1.0` 建议署名但不强制。
4. **修改说明**：任何缩放、重拓扑、材质替换、节点拆分都要写进「修改说明」，避免与原作混淆。
5. **可追溯哈希**：登记模型文件的 SHA-256 前 12 位，用于确认线上资产与登记时是同一份文件。

登记表模板（暂无数据）：

| partId | 模型文件 / 节点名 | 作者 | 来源 URL | 协议 | 修改说明 | SHA-256（前 12 位） |
| --- | --- | --- | --- | --- | --- | --- |
| _（暂无第三方模型）_ | | | | | | |

哈希取值命令：

```powershell
# Windows PowerShell
Get-FileHash .\model.glb -Algorithm SHA256 | Select-Object -ExpandProperty Hash
```

```bash
# macOS / Linux
sha256sum model.glb
```

## 三、开源代码依赖许可表

下表按仓库真实 `package.json` 核出，版本与协议均读取自已安装依赖的 `package.json`，未做推测。

### 生产依赖

| 依赖 | 版本 | 协议 | 本项目用途 |
| --- | --- | --- | --- |
| `react` | 19.1.0 | MIT | UI 运行时 |
| `react-dom` | 19.1.0 | MIT | DOM 渲染 |
| `three` | 0.177.0 | MIT | WebGL 3D 引擎 |
| `@react-three/fiber` | 9.1.2 | MIT | Three.js 的 React 渲染器 |
| `@react-three/drei` | 10.1.2 | MIT | 环境光贴图（`Environment` / `Lightformer`）与 `OrbitControls` |
| `zustand` | 5.0.5 | MIT | 轻量视图状态管理（`src/state.ts`） |
| `lucide-react` | 0.511.0 | ISC | 界面线性图标 |

### 开发依赖

| 依赖 | 版本 | 协议 | 本项目用途 |
| --- | --- | --- | --- |
| `vite` | 6.4.6 | MIT | 开发服务器与生产构建 |
| `typescript` | 5.8.3 | Apache-2.0 | 严格类型检查 |
| `tailwindcss` | 3.4.17 | MIT | 工具类样式（经 `tailwind.preset.js` 映射设计 Token） |
| `postcss` | 8.5.34 | MIT | CSS 处理管线 |
| `autoprefixer` | 10.4.21 | MIT | 浏览器前缀补全 |
| `playwright-core` | 1.55.0 | Apache-2.0 | `scripts/browser-check.mjs` 端到端自测 |
| `@types/react` | 19.1.6 | MIT | React 类型定义 |
| `@types/react-dom` | 19.1.5 | MIT | React DOM 类型定义 |
| `@types/three` | 0.177.0 | MIT | Three.js 类型定义 |

## 四、字体声明

界面中的 `Inter`（正文与标题）与 `JetBrains Mono`（扭矩、工具规格等工程数字）**仅在 CSS 中以本地字体名称引用**，仓库内没有打包任何字体文件（无 `.woff` / `.woff2` / `.ttf` / `.otf`）：

- 引用位置：`src/styles/tokens.css` 的 `--bh-font-sans`（`"Inter", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei UI", …`）与 `--bh-font-mono`（`"JetBrains Mono", "SF Mono", "Cascadia Mono", "Roboto Mono", …`）。
- 行为：用户本机装有对应字体时按名命中，未安装时自动回退到系统字体，不产生网络请求，也不在本仓库内分发字体软件。
- 若后续版本改为自托管字体文件，须先在本节登记来源，并随字体文件附带其许可文本（两者均以 SIL Open Font License 1.1 发布，Inter 见 <https://github.com/rsms/inter>，JetBrains Mono 见 <https://github.com/JetBrains/JetBrainsMono>）。

## 五、参考资料鸣谢与技术口径边界

### 《CAPU 押后手册 2.1》

项目早期由用户提供的一手实战参考资料，仅用于提炼**通用单车机械、保养与检车经验**。使用边界：

- 内容经**独立改写**后进入 `src/data/` 的知识包，未收录原文副本；
- 已彻底剔除高校车协的**内部行政管理条文**（借包与财务规则、办公室与场地管理、出摊考勤等）：在 `src/` 应用源码与用户可见数据包中检索社团 / 车协内部行政条文，命中 **0 处**（本文件与 `README.md` 中出现的「社团 / 车协」字样属于合规自述，不在检索范围内）；
- 其中带经验色彩的具体数值（如微调旋钮 1/4–1/2 圈、卡第二大飞轮片、链条约 250 km 保养间隔）在界面上一律标注为「属实战经验参考、非原厂统一规范」，不与厂商规范混为一谈。

### 厂商公开技术手册

V2 的扭矩、磨耗阈值与操作口径参照以下公开技术资料；其中标注「V2 新增」的是 V2 数据包实际引用的发布方（`verifiedRefs` 共 **133 条**一手核验口径）。**所有品牌与手册名称仅作客观机械参数与公开技术资料参照，不构成商业授权、背书或导购；3D 渲染画面零品牌商标贴花。**

| 来源 | 参照的技术范围 |
| --- | --- |
| Park Tool（维修帮助中心） | 机械碟刹校准、后拨与前拨调整、链条长度与磨损量尺、真空胎安装、常用工具清单 |
| Shimano（`si.shimano.com` 经销商手册） | 后拨 B 间隙与限位设定、前拨、碟刹安全要求、中轴与花鼓、来令片与碟片磨耗极限、传动兼容性表 |
| SRAM（公开技术文档） | 传动与制动系统的扭矩与装配口径、车架 Fitting 规格 |
| KMC（链条技术资料） | 链条磨损量尺、快扣（Missing Link）类型与复用限制 |
| Cane Creek（碗组技术资料） | 无螺纹碗组产品支持与 IS 一体式碗组安装指南、轴向预紧与轴承结构 |
| WD-40（官方 FAQ / 技术说明） | 除锈与润滑的适用边界，明确禁止直喷轴承、花鼓与塔基 |
| FOX（`tech.ridefox.com` 用户手册）· V2 新增 | 前叉与后胆避震手册、气室压力与避震安全信息 |
| DT Swiss（轮组与花鼓技术手册）· V2 新增 | 轮组、辐条张力与花鼓技术手册 |
| SRAM / RockShox（避震调校手册）· V2 新增 | 避震前叉、后胆与变速系统的设置与调校口径 |
| OneUp Components（升降座管技术文档）· V2 新增 | 升降座管与走线技术文档 |
| Stan's NoTubes（真空胎指南）· V2 新增 | 真空胎密封液与改装指南 |
| Schwalbe（轮胎技术参考）· V2 新增 | 轮胎规格与真空胎 / hookless 技术参考 |
| REI（公开维修科普）· V2 新增 | 基础维修与检车公开科普 |
| Cycling UK（公开骑行安全指南）· V2 新增 | 骑行安全检车与车架尺寸公开指南 |
| Canyon（公开维护与 Fitting 指南）· V2 新增 | 山地车维护与 Fitting 公开指南 |
| Holliday & Swart（PMC 公开学术文献）· V2 新增 | 骑行生物力学公开学术文献 |

### 数值与本体的关系

- 扭矩条目一律绑定**具体型号**（如 `RD-M5100`、`FC-M5100-1`）；未确定型号时 `rangeNm` 置 `null`，界面显示「以本体刻字为准」，不编造数值。
- 全局置顶提示：**规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。**
- 涉及油路放气、换油、无调圈台调圈、断条与严重轮圈变形等场景，界面明确标注「交车店」安全红线，本项目不提供替代专业技师的判断。

## 六、安全与责任边界

本项目是**科普与自助维修引导工具**，不是维修服务提供方。所有步骤、扭矩与磨耗阈值为一般性参考，实际维修须以零件本体标识和对应型号的原厂手册为准；因忽略安全红线、错用扭矩或工具造成的损失，由操作者自行承担。软件本身按 MIT 协议「按原样」提供，不含任何明示或默示担保。
