# BikeHelper V4 开发接手记录

2026-12-16 · 从 [v4-handoff 的 0e3e089](https://github.com/bloodwolfawa-creator/bikehelper/commit/0e3e089a21c4990399c86107cf1912eb84a9f01e49d4e397995d8b38d022adb4) 接手。该快照基于合并 V3 后的 `main`（`22ad1e3`）。当前分支补充浏览器测试和本地验证记录，未改变产品行为，未部署。原始交接范围与七项机械验证见 [HANDOFF-V4.md](HANDOFF-V4.md)。

## 本次复测

在 Windows 上使用 Node.js 22.24.0、Edge 159 无头模式和 SwiftShader 运行本地预览。浏览器使用全新上下文，保留默认硬尾 1×11 配置。窄屏测试使用触控能力模拟，未覆盖手机真机、移动 GPU 或长时性能。

| 检查 | 结果与范围 |
| --- | --- |
| 类型与构建 | TypeScript 检查通过。根站和子站均构建成功，各预缓存 34 项。整车 `Explore` 分包约 513 kB，触发 Vite 体积警告。 |
| 现有资源检查 | `node scripts/asset-check.mjs` 在 Node.js 26.14.0 下通过。脚本枚举了 360 个可达组合，检查了 143 项零件绑定及知识数据。此项未重跑 V4 的整车碰撞采样。 |
| 浏览器主流程 | 下表四组均通过，测试期间未捕获页面异常或控制台错误。 |

| 本地预览路径 | 视口 | 整车、搜索与制动控件 | 后拨指南定位并返回 | 离线刷新及打开指南 |
| --- | --- | --- | --- | --- |
| `/` | 1366 × 820 | 通过 | 6/6 | 通过 |
| `/` | 390 × 844 | 通过 | 6/6 | 通过 |
| `/bikehelper/` | 1366 × 820 | 通过 | 6/6 | 通过 |
| `/bikehelper/` | 390 × 844 | 通过 | 6/6 | 通过 |

[测试脚本](scripts/browser-check-v4.mjs) 走用户界面，检查分解、暂停、定位到 35%、合拢回零、搜索后拨并返回。前后刹分别检查控件读数从 50% 回到 0%。后拨每步都进入整车，再核对返回步号和标题。离线测试核对 Service Worker 作用域、断网重载的文档来源及指南入口。控件读数无法证明几何运动正确，离线测试也未覆盖缓存升级、回滚或所有知识内容。

## 如何复跑

使用已安装的 Edge，或将环境变量 `BROWSER_CHANNEL` 设为 `chrome` 以使用已安装的 Chrome。以下命令在仓库根目录的 PowerShell 中执行。两次构建共用 `dist/`，每次先测完再切路径。

```powershell
npm ci
npm run typecheck
node scripts/asset-check.mjs

$previousBase = $env:VITE_BASE_PATH
$env:VITE_BASE_PATH = '/'
npm run build
npm run test:browser:v4

$env:VITE_BASE_PATH = '/bikehelper/'
npm run build
npm run test:browser:v4
$env:VITE_BASE_PATH = $previousBase
```

可选设置 `V4_SCREENSHOTS` 为仓库外的输出目录，脚本会按站点和视口保存画面。旧命令 `npm run test:browser` 仍依赖 V3 画布统计字段，V4 主界面使用上面的独立命令。

## 下一轮开发建议

1. **先复现链条跳位。** 交接记录中，硬尾和软尾各 8 个停踏相位的拆解首帧均有跳位。先对照 [运动采样](src/v4/integration/motion.ts) 中的 `drive.parkChain()` 与停踏前后链节位姿，记录首帧位移、反向和回零误差。对照实验见 [chainTrial.ts](src/v4/integration/chainTrial.ts) 和 [phaseHold.ts](src/v4/integration/phaseHold.ts)，两者只覆盖特定配置。
2. **独立检查几何交叉。** 原交接记录中 132 销链条存在 264 对链板交叉。复测时同时检查链板、齿面和后叉，避免消除一类交叉时引入另一类。不得用默认硬尾的浏览器通过结果推断软尾净空。
3. **保留软尾限制。** 重新验证后轮轴、飞轮、后胎及后卡钳挂点前，维持[后轮与后刹保护](src/v4/integration/rearNotice.ts)和[干涉提示](src/v4/integration/assemblyLimit.ts)。原记录的 62 条未知兼容关系仍待核实。
