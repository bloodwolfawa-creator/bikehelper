# 版权、许可与第三方资产台账

本文件记录 BikeHelper（了解自行车）V3 的版权归属、第三方资产来源与开源依赖许可，是仓库的合规事实源。新增任何外部素材、模型或依赖前，请先在此登记。

## 一、项目许可

本仓库的源代码、文档与**程序化原创 3D 模型**均以 **MIT License** 发布，版权年 `2026`，版权方为 `BikeHelper Contributors / bloodwolfawa-creator`。完整文本见根目录 [LICENSE](./LICENSE)。

仓库在公开窗口（2026-12-08 至 2026-12-11）内一直以 MIT 授权发布；任何在该窗口内克隆过仓库的第三方都已取得有效且**不可撤销**的 MIT 许可，可复制、修改与再分发。仓库转为私有**不会撤销**已授出的许可，本文件不得写入「保留所有权利」或以任何方式收窄既有授权。

> 已知不一致：根目录 `package.json` 的 `license` 字段为 `undefined`，与 MIT `LICENSE` 不一致，建议补 `"license": "MIT"`。本次文档同步的写权限边界不覆盖 `package.json`，该项留待单独修复。

## 二、第三方 3D 模型资产台账

**V3 结论：仓库内第三方二进制 3D / 图片 / 字体资产 0 个。**

V3 采用「参数化程序化建模」，整车、17 个槽位变体与 7 个 L2 工作台的几何体全部由本仓库代码实时生成，仓库内不存在任何 `.glb` / `.gltf` / `.fbx` / `.obj` / `.blend` 等外部模型文件。仓库内的二进制资产只有 **7 个自绘应用图标**（`public/icons/` 下的 `icon.svg`、`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`icon-maskable-512.svg`、`apple-touch-icon.png`、`apple-touch-icon.svg`），不含任何品牌标识、网图或截图。

| 资产范围 | 生成代码 | 第三方资产数 |
| --- | --- | --- |
| 22 个 L1 整车基础部件 | `src/engine/bike.ts`（配方表 `build` 与两阶爆炸位移表 `travel`） | 0 |
| 19 个槽位变体部件（17 个变体） | `src/engine/variants/*`（前传动 / 后传动 / 前叉 / 后三角 / 座管 / 轮组 6 个变体生成器） | 0 |
| 实例化链条（属 L1 基础部件） | `src/engine/chain.ts`（4 组 `InstancedMesh` 共用 1 个部件 ID） | 0 |
| 4 座 V3 互动调校台的 71 个零件 | `src/engine/simulators/*`（`detail()` 声明 + `Fabricator` 图元 + 逐帧 `animate`） | 0 |
| 3 座既有 L2 工作台的 31 个零件 | `src/engine/subsystems/*`（`detail()` 声明 + `Fabricator` 图元；`subsystems.ts` 现仅为 1 行重导出入口） | 0 |
| 座高与刹把标尺叠加 | `src/engine/overlays/fittingOverlay.ts` | 0 |
| 材质与光照 | `src/engine/materials.ts` | 0 |
| 基础几何原语 | `src/engine/geometry.ts`（`Fabricator`、`palette`） | 0 |

合计 **143 个程序化原创部件绑定**（143 个活跃部件 ID，含 19 个变体部件与 102 个 L2 零件），与 `node scripts/asset-check.mjs --mode=full` 的 `143 active bindings, 152 frozen IDs` 实测一致。冻结 ID 总数是 **152**，比 143 个活跃绑定多出的 **9 个**全部是 V2 `drivetrain_shift` 工作台被 V3 后拨变速调校台取代后不再绑定的零件（`shifter_barrel_cable_group`、`linkage_return_spring`、`shifter_cover`、`takeup_ratchet`、`release_ratchet`、`cable_spool`、`release_pawl`、`front_guide_cage`、`front_cable_linkage`）；它们的 V2 冻结清单按约定保留不动。143 对应的是活跃绑定，不是冻结 ID 总数。

`GlbAssetAdapter`（`src/engine/GlbAssetAdapter.ts`）当前为**可扩展预留接口**：生产未启用，`main.tsx` 未传入该适配器；它唯一的 GLB 输入是 `scripts/asset-check.mjs` 内联构造的 base64 三角形夹具，用于固化授权校验与世界变换用例。

由此带来两点可核验的事实：

- **未发现品牌贴花、外部模型或第三方素材授权链条**：模型上没有任何品牌贴花、Logo 或产品外形照搬，仓库内第三方 3D 模型、图片与字体资产为 0 个。这是对仓库内容的扫描结论，不构成对任何厂商外观设计权的法律判断。
- **本轮未发现协议洗白情形**：本轮扫描未发现「CC-BY 素材被当作自有资产」「NC 协议素材被商用」这类需要逐条追溯的授权链条。后续若接入外部模型，须按下方登记规则先登记再合入。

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

下表按仓库真实 `package.json` 核出，版本与协议均读取自已安装依赖的 `package.json`，未做推测。**copyleft 扫描**：遍历 `node_modules` 全部 **198** 个 `package.json`，按 `^(A?GPL|AGPL|LGPL|SSPL|EUPL|OSL|CC-BY-NC|CC-BY-SA|Commons-Clause)` 匹配许可字段，**命中 0 个**，与 MIT 无兼容性冲突。

### 生产依赖（7 个）

| 依赖 | 版本 | 协议 | 本项目用途 |
| --- | --- | --- | --- |
| `react` | 19.1.0 | MIT | UI 运行时 |
| `react-dom` | 19.1.0 | MIT | DOM 渲染 |
| `three` | 0.177.0 | MIT | WebGL 3D 引擎 |
| `@react-three/fiber` | 9.1.2 | MIT | Three.js 的 React 渲染器 |
| `@react-three/drei` | 10.1.2 | MIT | 环境光贴图（`Environment` / `Lightformer`）与 `OrbitControls` |
| `zustand` | 5.0.5 | MIT | 轻量视图状态管理（`src/state.ts`） |
| `lucide-react` | 0.511.0 | ISC | 界面线性图标 |

### 开发依赖（9 个）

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

Service Worker（`public/sw.js`）为**原生实现、零第三方依赖**，不引入任何额外许可约束。

## 四、字体声明

界面中的 `Inter`（正文与标题）与 `JetBrains Mono`（扭矩、工具规格等工程数字）**仅在 CSS 中以本地字体名称引用**，仓库内没有打包任何字体文件（无 `.woff` / `.woff2` / `.ttf` / `.otf`）：

- 引用位置：`src/styles/tokens.css` 的 `--bh-font-sans`（`"Inter", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei UI", …`）与 `--bh-font-mono`（`"JetBrains Mono", "SF Mono", "Cascadia Mono", "Roboto Mono", …`）。
- 行为：用户本机装有对应字体时按名命中，未安装时自动回退到系统字体，不产生网络请求，也不在本仓库内分发字体软件。
- 若后续版本改为自托管字体文件，须先在本节登记来源，并随字体文件附带其许可文本（两者均以 SIL Open Font License 1.1 发布，Inter 见 <https://github.com/rsms/inter>，JetBrains Mono 见 <https://github.com/JetBrains/JetBrainsMono>）。

## 五、参考资料鸣谢与技术口径边界

### 任务附件（内部）一手实战参考资料

项目早期由用户提供的一手实战参考资料，仅用于提炼**通用单车机械、保养与检车经验**。使用边界：

- 内容经**独立改写**后进入 `src/data/` 的知识包，未收录原文副本；
- 已彻底剔除来源中的**内部行政管理条文**（财务与物资规则、场地管理、考勤等）：在 `src/` 应用源码与用户可见数据包中检索内部行政条文，命中 **0 处**；本文件与 `README.md` 均不点名来源组织与手册书名；
- 其中带经验色彩的具体数值（如微调旋钮 1/4–1/2 圈、卡第二大飞轮片、链条约 250 km 保养间隔）在界面上一律标注为「属实战经验参考、非原厂统一规范」，不与厂商规范混为一谈。

### 一手核验来源（`verifiedRefs` 共 138 条 / 21 个发布方 / 19 个域名）

下表按 `verifiedRefs[].sourceDocRef.publisher` 实测聚合，条数与 `node scripts/asset-check.mjs --mode=full` 的 `138 primary-source claims verified` 一致。**所有品牌与手册名称仅作客观机械参数与公开技术资料参照，不构成商业授权、背书或导购；3D 渲染画面零品牌商标贴花。**

| 发布方 | 条数 | 参照的技术范围 |
| --- | --- | --- |
| Shimano（`si.shimano.com` / `productinfo.shimano.com`） | **58** | 后拨 B 间隙与限位、前拨、碟刹安全要求、链条与魔术扣、中轴与花鼓、来令片与碟片磨耗极限、传动兼容性表、轮组与快拆 |
| FOX（`tech.ridefox.com`） | **20** | 前叉与后胆避震手册、气室压力、SAG 建议、避震安全信息 |
| Park Tool | **16** | 机械碟刹校准、后拨与前拨调整、链条长度与磨损量尺、真空胎安装、调圈、内胎修补、常用工具清单 |
| Cane Creek | **14** | 无螺纹碗组产品支持、IS 一体式碗组安装、轴向预紧与轴承结构 |
| DT Swiss | **6** | 三棘爪花鼓技术手册、轮组与辐条张力 |
| SRAM / RockShox | **4** | 避震调校与 SAG 设置口径 |
| Stan's NoTubes | **3** | 真空胎密封液补充周期与寿命 |
| OneUp Components | **3** | V3 升降座管 FAQ 与缓降排查 |
| 美国国家气象局（NWS） | **2** | 雷电安全与户外运动、热病识别与热射病急症处理 |
| Schwalbe | **1** | Hookless 轮圈与正确胎压 |
| SRAM | **1** | 车架 Fitting 规格与 Maxle Stealth |
| Canyon | **1** | 车架几何与尺寸公开说明 |
| Cycling UK；Canyon | **1** | 车架尺寸选择与几何公开指南 |
| Holliday 与 Swart（PMC 公开学术文献） | **1** | 骑行生物力学：人体测量、柔韧性与训练史对座高后移量的影响 |
| REI 专业技术编辑；Park Tool | **1** | 维修工具包清单与基础维修公开科普 |
| DT Swiss；Shimano | **1** | 花鼓棘爪结构与花鼓安装手册 |
| Shimano；Schwalbe | **1** | 轮组安全要求与 hookless 胎压边界 |
| AAFP | **1** | 运动相关低钠血症：按口渴饮水与过量饮水风险 |
| 国际红十字会与红新月会联合会（IFRC） | **1** | 《International First Aid, Resuscitation and Education Guidelines 2025》 |
| 世界卫生组织（WHO） | **1** | 《Guidelines for the Management of Snakebites》第二版（2016） |
| MedlinePlus | **1** | 对乙酰氨基酚 / 布洛芬的成分、过量与重复用药边界 |

**关于 WD-40 与 KMC 的说明**：这两个品牌名在数据包中**只作为产品名称出现在使用边界提示里**（如「勿将普通 WD-40 直接喷入轴承或塔基」「KMC 专用量规 > 0.8 mm」「KMC MissingLink 复用限制」），对应条目的 `sourceDocRef.publisher` 实测为 **Shimano** 或 **Park Tool**，它们**不是**本项目的独立核验发布方。旧版 CREDITS 把两者列为核验来源的表述已作废。

### 安全 / 急救 / 气象权威来源（手册章节附录 B，18 条）

`src/data/safety/chapters/` 的 6 章 Markdown 与附录 B 另列 **18 条**权威参考，供读者进一步核对。实际操作同时服从所在地最新急救调度、药品说明书、医疗建议、交通法规和气象预警。

| 领域 | 来源 |
| --- | --- |
| 急救与复苏 | 国际红十字会与红新月会联合会《International First Aid, Resuscitation and Education Guidelines 2025》（CPR/AED、气道梗阻、严重出血与止血带、伤口异物、创伤与烧烫伤、骨折固定、脊柱损伤、头部损伤、热病、失温冻伤、高原病、严重过敏、低血糖与脱水） |
| 蛇伤 | 世界卫生组织《Guidelines for the Management of Snakebites》第二版（2016） |
| 高原病 | 美国 CDC Yellow Book 2026：High-Altitude Travel and Altitude Illness（AMS / HACE / HAPE） |
| 雷电 | 美国国家气象局：Lightning Safety and Outdoor Sports Activities；Lightning Rules（墨尔本预报办公室） |
| 热病 | 美国国家气象局：Heat Forecast Tools；Wet Bulb Globe Temperature & Heat Index；Heat Cramps, Exhaustion, Stroke |
| 低钠血症 | AAFP：Exercise-Associated Hyponatremia（WMS 2021 专业摘要） |
| OTC 用药 | MedlinePlus：Acetaminophen / Ibuprofen；英国 NHS：Loratadine / Cetirizine 常见问题 |
| 行程与低温 | 加拿大 Parks Canada：Safety and Guidelines；Health Canada：Extreme Cold |
| 交通规则 | 英国 GOV.UK：Rules for Cyclists 59–82（具体法律义务以所在地为准） |
| 中国区域气象与公共安全 | 江苏省气象灾害预警信号及防御指南；厦门市气象局雷暴大风科普；无锡市公安局蛇咬伤现场处置与预防提示 |
| 观测资料解读 | 美国国家气象局：Radar FAQ；《Weather Spotter's Field Guide》D 条目 |

### 数值与本体的关系

- 扭矩条目一律绑定**具体型号**（如 `RD-M5100`、`FC-M5100-1`）；未确定型号时 `rangeNm` 置 `null`，界面显示「以本体刻字为准」，不编造数值。
- 全局置顶提示：**规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。**
- 涉及油路放气、换油、无调圈台调圈、断条与严重轮圈变形等场景，界面明确标注「交车店」安全红线，本项目不提供替代专业技师的判断。
- 3 大计算器（胎压 / SAG、齿比 / 踏频 / 速度、座高与刹把倾角）是**公开通用参考**，以零件刻字与原厂标牌为准；座高给出 LeMond `0.883` 与近似 `0.88` 两个系数，二者不等价，也不存在「更优」之分。

## 六、安全与责任边界

本项目是**科普与自助维修引导工具**，不是维修服务提供方，也不是医疗器械或急救培训服务。

- **机械边界**：所有步骤、扭矩与磨耗阈值为一般性参考，实际维修须以零件本体标识和对应型号的原厂手册为准；因忽略安全红线、错用扭矩或工具造成的损失，由操作者自行承担。
- **医疗边界**：安全急救内容用于骑行风险预防和现场应急科普，**不替代专业医疗诊断、处方、药品说明书、正规急救培训、当地法规或气象预警**。遇危及生命、伤情迅速加重或自己难以判断的情形，立即停止骑行并拨打 120；在境外或急救体系不同地区，应呼叫当地急救服务。调度员的实时指令优先于本内容的一般说明。OTC 用药内容仅作标签核对与避坑提示，不构成用药建议。
- **气象边界**：天气观测与停骑熔断是静态知识，可离线阅读；本项目**未接入任何实时气象接口**，实时预警不是本仓产物。实际出行以官方预警与现场状况为准。
- **数据边界**：「我的爱车」的存档只写本机 `localStorage` 的 `bikehelper.v3.` 前缀，**不发任何网络请求**，不采集姓名、电话、邮箱、地址、定位或设备标识；面板提供一键清除全部本地数据。导出的自查卡由本机浏览器生成，数据未上传任何服务器。
- **网络边界**：应用运行期不发起任何第三方网络请求（无统计、广告、字体 CDN），外链仅作参考资料跳转，全站已下发 `Referrer-Policy: no-referrer`。
- **软件担保**：软件本身按 MIT 协议「按原样」提供，不含任何明示或默示担保。
