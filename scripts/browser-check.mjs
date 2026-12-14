import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const mechanicalGuides = readJson("src/data/repair-maintenance-guides.json");
const safetyGuides = readJson("src/data/safety/safety-guides.json");
const quickNavRaw = readJson("src/data/safety/quick-nav-30s.json");
// The safety pack owns every id it defines, exactly like `mergeGuides` does.
const owned = new Set(safetyGuides.map((g) => g.guideId));
const guideFlows = [
  ...mechanicalGuides.filter((g) => !owned.has(g.guideId)),
  ...safetyGuides,
];

const previewDir = "../previews";
if (process.env.SAVE_PREVIEWS) mkdirSync(previewDir, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
    args: [
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
      "--disable-background-timer-throttling",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 1400, height: 900 },
  });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const counts = {};
  const shot = async (name) => {
    if (process.env.SAVE_PREVIEWS)
      await page.screenshot({ path: previewDir + "/" + name + ".png" });
  };
  async function sample(key) {
    const frame = Number(await page.locator("canvas").getAttribute("data-frame"));
    const handle = await page.waitForFunction(
      ([previous, name]) => {
        const data = document.querySelector("canvas")?.dataset;
        if (Number(data?.frame) >= previous + 2 && Number(data?.calls) > 0)
          return data?.[name];
      },
      [frame, key],
      { timeout: 30000 },
    );
    return handle.jsonValue();
  }
  // A freshly built scene settles over several frames, so sample until the
  // reported value stops moving.
  async function settled(key) {
    let current = await sample(key);
    for (let i = 0; i < 10; i++) {
      const next = await sample(key);
      if (next === current) break;
      current = next;
    }
    return current;
  }
  async function ready(label, budget = 80) {
    const n = Number(await settled("calls"));
    assert(n > 0 && n <= budget, label + " " + n);
    counts[label] = n;
    return n;
  }
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
  async function slider(label, n) {
    const input = page.getByRole("slider", { name: label, exact: true });
    await input.fill(String(n));
  }
  /** The truing HUD owns a normalized 0..1 explode range; other benches use 0..100. */
  async function explode(percent) {
    const input = page.getByRole("slider", { name: "零件爆炸", exact: true });
    const max = Number(await input.getAttribute("max"));
    await input.fill(String(max === 1 ? percent / 100 : percent));
  }
  /** A tuner HUD labels its slider with the control name plus a live hint. */
  const tunerSlider = (label, n) =>
    page.getByRole("slider", { name: label }).first().fill(String(n));
  const toggleSwitch = (name) =>
    page.getByRole("switch", { name }).first().click({ timeout: 8000 });
  const alertText = async () => {
    const alert = page.locator(".bh-tuner-alert[data-visible='true']").first();
    await alert.waitFor({ timeout: 8000 });
    return alert.innerText();
  };
  /** React repaints within one click; poll to the expected state before asserting. */
  async function until(check, label) {
    for (let i = 0; i < 40; i++) {
      if (await check()) return;
      await page.waitForTimeout(50);
    }
    assert.fail(label);
  }
  const fillField = (label, value) =>
    page.getByLabel(label).first().fill(value, { timeout: 8000 });
  /** One `.bh-calc-card` read-out, unit included. */
  const cardValue = async (label) =>
    (
      await page
        .locator(".bh-calc-card")
        .filter({ hasText: label })
        .first()
        .locator(".bh-calc-card__value")
        .innerText()
    ).replace(/\s+/g, "");
  const cardState = (label) =>
    page
      .locator(".bh-calc-card")
      .filter({ hasText: label })
      .first()
      .getAttribute("data-state");
  /** No calculator or tuner may ever print a raw NaN. */
  const assertNoNaN = async (label) => {
    const text = await page.locator("body").innerText();
    assert(!text.includes("NaN"), label + " printed NaN");
  };
  const groundY = async () => {
    const value = await page.locator("canvas").getAttribute("data-ground-y");
    assert(value !== null, "Canvas did not report a ground datum");
    return Number(value);
  };
  const geometriesNow = () => settled("geometries");
  // An L1 part row appends a "进入 L2" badge to its accessible name.
  const partRow = (name) =>
    page.getByRole("button", {
      name: new RegExp(
        "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*(进入 L2)?$",
      ),
    });
  async function openSystems() {
    for (const name of ["车架操控", "避震", "制动", "传动", "轮组"]) {
      const summary = page.locator("summary", {
        hasText: new RegExp("^" + name + "$"),
      });
      if (!(await summary.evaluate((el) => el.parentElement.open)))
        await summary.click();
    }
  }
  async function openSlots() {
    const button = page.getByRole("button", { name: "槽位配置", exact: true });
    if ((await button.getAttribute("aria-expanded")) !== "true")
      await button.click();
  }
  const closeSlots = () => click("关闭槽位配置");
  const resetSlots = async () => {
    const reset = page.getByRole("button", { name: "复位默认预设", exact: true });
    if (await reset.isEnabled()) await reset.click();
  };
  // The bench owning the selected L1 part moves out of the list into its own
  // entry button, so pick whichever the panel currently offers.
  async function enterBench(title) {
    const listed = page.getByRole("button", {
      name: title + "工作台",
      exact: true,
    });
    if (await listed.count()) await listed.click({ timeout: 8000 });
    else
      await page
        .getByRole("button", { name: "进入" + title + " L2", exact: true })
        .click({ timeout: 8000 });
  }

  await page.goto("http://127.0.0.1:" + server.httpServer.address().port);
  await ready("desktop L1");
  const datum29 = await groundY();
  assert(Math.abs(datum29) < 0.02, "29 inch tyre bottom off the ground datum " + datum29);
  await shot("01-desktop-l1-default");

  // --- Seven L2 workbenches: four V3 tuners and the three V2 benches.
  const benches = [
    {
      title: "碟刹调碟与闸程",
      part: "外侧来令片",
      drive: async () => {
        await toggleSwitch("碟片在位");
        assert(
          (await alertText()).includes("碟片已拔除"),
          "pulling the rotor must raise rotor_removed",
        );
        await toggleSwitch("碟片在位");
        await click("单边线碟");
        assert.equal(
          await page
            .getByRole("group", { name: "碟刹制式" })
            .getByRole("button", { name: "单边线碟" })
            .getAttribute("aria-pressed"),
          "true",
        );
        await page.getByRole("slider", { name: "内侧微调旋钮" }).waitFor();
        await tunerSlider("卡钳横向偏移", 0);
        await page.getByText("已回到居中位：PM 螺栓视为已锁紧。").waitFor();
        await click("瞎眼背光法");
        assert.equal(
          await page
            .getByRole("group", { name: "调碟方法" })
            .getByRole("button", { name: "瞎眼背光法" })
            .getAttribute("aria-pressed"),
          "true",
        );
      },
    },
    {
      title: "后拨变速调校台",
      part: "平行四边形连杆",
      drive: async () => {
        await click("松开夹线座");
        await page.getByText("未锁紧", { exact: true }).waitFor();
        await click("按动指拨（0 次）");
        await page.getByRole("button", { name: "按动指拨（1 次）" }).waitFor();
        await alertText();
        await click("重新走线 · 清零按动次数");
        await page.getByRole("button", { name: "按动指拨（0 次）" }).waitFor();
        await click("锁紧夹线座");
        await page.getByText("已锁紧", { exact: true }).waitFor();
        // B 张力螺钉：读数来自 poseInto() 的真实连杆反解，不是滑块回显。
        const bControl = page
          .locator(".bh-dt-ctrl")
          .filter({ hasText: "B 张力螺钉" });
        const bSlider = page.getByRole("slider", { name: "B 间距", exact: true });
        const bGapReadout = async () =>
          Number(
            (
              await bControl.locator(".bh-tuner-ctrl__readout").innerText()
            ).match(/B 间距 (-?[\d.]+) mm/)[1],
          );
        const bAlert = async () => {
          const alert = page.locator(".bh-tuner-alert").first();
          return (await alert.getAttribute("data-visible")) === "true"
            ? (await alert.innerText()).trim()
            : "";
        };
        const setGap = async (mm) => {
          await bSlider.fill(String(mm));
          await until(
            async () => (await bGapReadout()) === mm,
            "B 间距读回应为 " + mm + " mm",
          );
        };
        for (const mm of [0, 6, 12, 16]) await setGap(mm);
        await setGap(8);
        let previous = await bGapReadout();
        for (let i = 0; i < 4; i++) {
          await bControl.getByRole("button", { name: /锁入/ }).click();
          await until(
            async () => (await bGapReadout()) > previous,
            "锁入 B 螺钉必须让间隙变大（当前 " + previous + " mm）",
          );
          previous = await bGapReadout();
        }
        assert.equal(previous, 10, "四次锁入应把 8 mm 撑到 10 mm");
        for (const mm of [6, 9, 12]) {
          await setGap(mm);
          await until(
            async () => (await bAlert()) === "",
            mm + " mm 落在 6–12 mm 绿区，不应触发 B 间距告警",
          );
        }
        await setGap(5);
        await until(
          async () => (await bAlert()).includes("过近"),
          "B 间距 < 6 mm 必须报「过近」",
        );
        await setGap(13);
        await until(
          async () => (await bAlert()).includes("过远"),
          "B 间距 > 12 mm 必须报「过远」",
        );
        await setGap(9);
        await until(async () => (await bAlert()) === "", "恢复 9 mm 后不应有告警");
      },
    },
    {
      title: "碗组预压与晃/涩调校台",
      part: "花芯预压螺栓",
      drive: async () => {
        await tunerSlider("把立夹紧螺栓 ①", 100);
        await tunerSlider("把立夹紧螺栓 ②", 0);
        const headsetAlert = await alertText();
        assert(
          headsetAlert.includes("仍有旷量"),
          "① 锁死、② 松开后预压只剩 15%，必须报「仍有旷量」，实际：" + headsetAlert,
        );
        // The toggle relabels itself while running, so target it by its hint.
        const rock = page.locator("button[aria-describedby='bh-headset-rock-hint']");
        await rock.click();
        assert.equal(await rock.getAttribute("aria-pressed"), "true");
        await rock.click();
        assert.equal(await rock.getAttribute("aria-pressed"), "false");
      },
    },
    {
      title: "辐条拿龙",
      part: "轮圈",
      drive: async () => {
        await tunerSlider("左侧辐条帽", 0.5);
        await page.getByText("轮圈被拉向左侧 0.50 mm").waitFor();
        await click("断条");
        assert(
          (await alertText()).includes("安全红线"),
          "a broken spoke must raise the stop alert",
        );
        await click("复位参数");
        assert.equal(
          await page.getByRole("button", { name: "断条" }).getAttribute("aria-pressed"),
          "false",
        );
      },
    },
    {
      title: "后花鼓与塔基",
      part: "桶轴",
      drive: async () => {
        await click("踩踏驱动");
        await click("塔基剖视");
      },
    },
    {
      title: "中轴与牙盘",
      part: "BSA 73 mm 五通壳体",
      drive: async () => {
        await click("曲柄踩踏旋转");
        await click("五通剖视");
      },
    },
    {
      title: "避震前叉",
      part: "镁合金外管与叉桥",
      drive: async () => {
        await slider("压缩行程", 75);
        await click("锁死");
        await click("外管剖视");
      },
    },
  ];
  for (const [i, bench] of benches.entries()) {
    if (i === 0) await enterBench(bench.title);
    else await click(bench.title);
    await page.getByRole("heading", { name: "零件目录" }).waitFor();
    await explode(53);
    await bench.drive();
    await click(bench.part);
    assert(
      await page.getByRole("heading", { name: bench.part, exact: true }).isVisible(),
      bench.part,
    );
    assert(
      await page.getByText("进阶规格与扭矩", { exact: true }).last().isVisible(),
      bench.part,
    );
    await assertNoNaN(bench.title);
    await ready("L2 " + bench.title);
    await shot("02-l2-" + (i + 1) + "-" + bench.title);
    if (i === benches.length - 1) await click("返回整车");
  }

  // --- L1 <-> several benches must not leak GPU geometry.
  await ready("desktop L1 after benches");
  const geometries = await geometriesNow();
  for (const title of ["碟刹调碟与闸程", "碗组预压与晃/涩调校台", "辐条拿龙"]) {
    await enterBench(title);
    await ready("cycle into " + title);
    await click("返回整车");
    await ready("cycle back from " + title);
  }
  assert.equal(
    await geometriesNow(),
    geometries,
    "L1 and L2 round trips leaked GPU geometry",
  );

  // --- Every variant of every slot switches live.
  const variants = [
    ["铝合金硬尾", "slot rear_frame hardtail"],
    ["四连杆软尾", "slot rear_frame softtail"],
    ["气压避震", "slot fork air"],
    ["100 mm 弹簧叉", "slot fork coil"],
    ["碳纤维硬叉", "slot fork rigid"],
    ["单盘正负齿", "slot front 1x"],
    ["36/26T 双盘", "slot front 2x"],
    ["11 速广域", "slot rear 11s"],
    ["12 速广域", "slot rear 12s"],
    ["单速", "slot rear single"],
    ["双活塞油压碟刹", "slot brakes hydraulic"],
    ["机械单边线拉碟刹", "slot brakes mechanical"],
    ["29 英寸桶轴", "slot wheelset 29 tube"],
    ["27.5 英寸快拆", "slot wheelset 27.5"],
    ["29 英寸桶轴真空胎", "slot wheelset 29 tubeless"],
    ["铝合金直座管", "slot seatpost rigid"],
    ["内走线升降座管", "slot seatpost dropper"],
  ];
  await openSlots();
  for (const [name, label] of variants) {
    await resetSlots();
    await click(name);
    await ready(label);
  }
  await resetSlots();

  // --- Compatibility linkage and the 27.5 inch ground datum.
  const linked = async (name, label) => {
    await click(name);
    await ready(label);
    await closeSlots();
    await openSystems();
  };
  await linked("36/26T 双盘", "linkage 2x");
  assert.equal(await partRow("前拨").count(), 1, "2x must mount the front derailleur");
  assert.equal(
    await partRow("左指拨与线管").count(),
    1,
    "2x must mount the left shifter",
  );
  assert.equal(await partRow("双盘牙盘").count(), 1);
  await openSlots();
  await linked("四连杆软尾", "linkage softtail");
  assert.equal(await partRow("后胆").count(), 1, "softtail must mount the rear shock");
  assert.equal(await partRow("四连杆软尾车架").count(), 1);
  await openSlots();
  await linked("内走线升降座管", "linkage dropper");
  assert.equal(
    await partRow("升降座管线控").count(),
    1,
    "dropper must mount the remote",
  );
  await openSlots();
  await linked("27.5 英寸快拆", "linkage 27.5");
  assert.equal(await partRow("27.5 英寸快拆前轮").count(), 1);
  assert.equal(await partRow("27.5 英寸快拆后轮").count(), 1);
  const datum275 = await groundY();
  assert(
    Math.abs(datum275 - datum29) < 0.01,
    "27.5 inch tyre bottom left the 29 inch datum: " + datum275 + " vs " + datum29,
  );
  await shot("03-desktop-l1-27.5");
  // Single speed hides the rear derailleur and pulls the front back to 1x.
  await openSlots();
  await click("36/26T 双盘");
  await ready("linkage 2x before single speed");
  await click("单速");
  await ready("linkage single speed");
  await closeSlots();
  await openSystems();
  assert.equal(await partRow("后拨链器（含尾钩）").count(), 0, "single speed must hide the rear derailleur");
  assert.equal(await partRow("右变速指拨与线管").count(), 0, "single speed must hide the right shifter");
  assert.equal(await partRow("链条张紧器").count(), 1);
  assert.equal(await partRow("单速齿片").count(), 1);
  assert.equal(await partRow("前拨").count(), 0, "single speed must revert the front to 1x");
  assert.equal(await partRow("单盘牙盘曲柄组").count(), 1);

  // --- Heaviest and representative combinations stay inside the draw budget.
  const combinations = [
    [
      "heaviest softtail 2x 12s dropper hydraulic",
      ["四连杆软尾", "36/26T 双盘", "12 速广域", "内走线升降座管"],
    ],
    [
      "single speed mechanical rigid 27.5",
      ["单速", "机械单边线拉碟刹", "碳纤维硬叉", "27.5 英寸快拆"],
    ],
    ["tubeless coil fork", ["29 英寸桶轴真空胎", "100 mm 弹簧叉"]],
    [
      "softtail 2x 12s dropper tubeless coil",
      [
        "四连杆软尾",
        "36/26T 双盘",
        "12 速广域",
        "内走线升降座管",
        "29 英寸桶轴真空胎",
        "100 mm 弹簧叉",
      ],
    ],
  ];
  await openSlots();
  for (const [label, picks] of combinations) {
    await resetSlots();
    for (const name of picks) await click(name);
    await ready(label);
    if (label.startsWith("heaviest")) await shot("04-desktop-l1-heaviest");
  }
  await resetSlots();
  await closeSlots();

  // --- Topic switching, including the V2.1 safety topics and their lazy chapter.
  await click("结构探索");
  await page.getByRole("button", { name: /变速与链条专题/ }).click();
  await page.getByRole("heading", { name: "变速与链条专题" }).waitFor();
  await click("聚焦传动系统并隔离高亮");
  await ready("topic drivetrain isolation");
  await click("车架几何与骑行适配专题");
  await page.getByRole("heading", { name: "车架几何与骑行适配专题" }).waitFor();
  await click("聚焦车架操控系统并隔离高亮");
  await ready("topic fitting isolation");
  await click("自行车工具与任务选择专题");
  await page.getByRole("heading", { name: "自行车工具与任务选择专题" }).waitFor();
  await click("聚焦车架操控系统并隔离高亮");
  await ready("topic tools isolation");
  await click("行前准备与长途安全");
  await page.getByRole("heading", { name: "行前准备与长途安全" }).waitFor();
  await page.locator(".bh-safety-topic").waitFor();
  assert.equal(
    await page.locator(".bh-safety-topic__levels .bh-risk").count(),
    3,
    "a safety topic must show its red / yellow / green badges",
  );
  await click("阅读完整章节");
  await page.locator(".bh-md").waitFor();
  assert(
    (await page.locator(".bh-md__toc-link").count()) > 0,
    "the lazily loaded chapter must render a table of contents",
  );
  await page.locator(".bh-md__back").first().click();
  await page.locator(".bh-safety-topic").waitFor();
  await click("返回面板");

  // --- The guide player drives slots, camera and the L2 bench.
  await click("修车与保养");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("前拨");
  await click("前拨安装、H/L 限位与多盘蹭链排查");
  await page.getByRole("heading", { name: "识别安装制式与兼容路径" }).waitFor();
  assert.equal(
    await page.locator(".config-chip", { hasText: "36/26T 双盘" }).count(),
    0,
    "the guide step already jumped into its L2 bench",
  );
  await page.getByRole("heading", { name: "后拨变速调校台工作台" }).waitFor();
  await page.locator(".gp-live").waitFor();
  await ready("guide jump L2");
  await shot("05-guide-jump-l2");
  await click("下一步");
  await page.getByRole("heading", { name: "先设高度再校正角度" }).waitFor();
  await click("自动分步联播");
  await page.waitForFunction(
    () => document.querySelector(".gp-head__meta b")?.textContent === "3",
    null,
    { timeout: 20000 },
  );
  await click("暂停联播");
  await click("重播本步 3D 动作");
  await ready("guide replay");
  await click("返回整车");
  assert.equal(
    await page.locator(".config-chip", { hasText: "36/26T 双盘" }).count(),
    1,
    "the guide must have applied its 2x slot requirement",
  );
  await click("全部指南");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("轮圈");
  await click("辐条检查与轮圈拿龙入门");
  await page.getByRole("heading", { name: "区分偏摆、轴承框量和轮胎跳动" }).waitFor();
  await page.getByRole("heading", { name: "辐条拿龙工作台" }).waitFor();
  await ready("guide truing");
  await shot("05b-guide-truing");
  await click("返回整车");
  await click("全部指南");

  // --- Mechanical principle override: the cable guide only opens on a cable
  // build, and the hydraulic principle has to rewrite itself there.
  await openSlots();
  await click("机械单边线拉碟刹");
  await closeSlots();
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("");
  await click("机械单边线拉碟刹固线、调闸程与调碟");
  await click("下一步");
  await page.getByRole("heading", { name: "释放旧线并预设微调" }).waitFor();
  await page.getByRole("heading", { name: "碟刹调碟与闸程工作台" }).waitFor();
  await ready("cable brake");
  await click("返回整车");
  await click("复位视角");
  await ready("mechanical whole bike");
  await click("机械原理");
  await page
    .getByRole("heading", { name: "机械单边线碟：拉线增力、双侧间隙与碟片受弯" })
    .waitFor();
  await openSlots();
  await resetSlots();
  await closeSlots();
  await page
    .getByRole("heading", {
      name: "油压碟刹：帕斯卡增力、密封圈回弹与开放式油路",
    })
    .waitFor();
  await click("碗组：轴向预紧与把立夹紧的载荷分离");
  await click("在模型上查看");
  await click("结构探索");

  // --- Every guide plays from its first step to its last on a default build.
  await openSlots();
  await resetSlots();
  await closeSlots();
  await click("结构探索");
  const geometriesBeforeGuides = await geometriesNow();
  await click("修车与保养");
  await page.getByLabel("维修分类").selectOption("");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("");
  let playedSteps = 0;
  // The panel swaps the two legacy brake guides unless the build matches, so
  // each one is opened on the brakes variant it was authored for.
  const brakesFor = {
    "repair.disc_brake_rub": "双活塞油压碟刹",
    "repair.mechanical_disc_cable_centering": "机械单边线拉碟刹",
  };
  for (const flow of guideFlows) {
    await openSlots();
    await resetSlots();
    if (brakesFor[flow.guideId]) await click(brakesFor[flow.guideId]);
    await closeSlots();
    await click(flow.titleZh);
    await page
      .getByRole("heading", { name: flow.titleZh, exact: true })
      .waitFor({ timeout: 15000 });
    for (const [i, step] of flow.steps.entries()) {
      await page
        .locator(".gp-step h3", { hasText: step.titleZh })
        .waitFor({ timeout: 15000 });
      await page.waitForFunction(
        (n) => document.querySelector(".gp-head__meta b")?.textContent === n,
        String(i + 1),
        { timeout: 15000 },
      );
      playedSteps++;
      if (i < flow.steps.length - 1) await click("下一步");
    }
    await ready("guide " + flow.guideId);
    const back = page.getByRole("button", { name: "返回整车", exact: true });
    if (await back.isVisible()) await back.click();
    await click("全部指南");
  }
  assert.equal(guideFlows.length, 39, "unexpected merged guide count");
  assert.equal(playedSteps, 231, "unexpected merged step count");
  await openSlots();
  await resetSlots();
  await closeSlots();
  await click("结构探索");
  assert.equal(
    await geometriesNow(),
    geometriesBeforeGuides,
    "playing every guide leaked GPU geometry",
  );

  // --- V2.1 safety hub: 30 second nav, 6W call, disclaimer and lazy chapters.
  await click("安全急救");
  await page.locator(".bh-safety-quicknav").waitFor();
  // Every line of the card is read back from the S3-D pack, never from UI copy.
  assert.equal(
    await page.locator(".bh-safety-quicknav h2").innerText(),
    quickNavRaw.titleZh,
  );
  assert.deepEqual(
    await page.locator(".bh-quicknav__order li").allInnerTexts(),
    quickNavRaw.sceneOrderZh,
  );
  assert.equal(
    await page.locator(".bh-call6w__title").innerText(),
    quickNavRaw.emergencyCall6W.titleZh,
  );
  assert(
    (await page.locator(".bh-safety-call6w__intro").textContent()).includes(
      quickNavRaw.emergencyCall6W.introZh,
    ),
    "the 6W intro must come from the pack",
  );
  await click("展开 6W 速查");
  assert.equal(
    await page.locator(".bh-call6w__item").count(),
    quickNavRaw.emergencyCall6W.items.length,
  );
  for (const [i, item] of quickNavRaw.emergencyCall6W.items.entries()) {
    const text = await page.locator(".bh-call6w__item").nth(i).textContent();
    assert(
      text.includes(`${item.key} · ${item.titleZh}`) &&
        text.includes(item.contentZh),
      "6W item " + i + " must keep its authored key, title and content",
    );
  }
  assert.equal(
    await page.getByRole("link", { name: "拨打 120" }).getAttribute("href"),
    "tel:120",
  );
  assert.equal(
    await page.locator(".bh-disclaimer__title").innerText(),
    "院前安全科普声明",
  );
  assert(
    (await page.locator(".bh-disclaimer").textContent()).includes(
      quickNavRaw.disclaimerZh,
    ),
    "the disclaimer body must come from the pack",
  );
  assert.equal(
    await page.locator(".bh-quicknav__row").count(),
    quickNavRaw.levels.length,
  );
  for (const [i, level] of quickNavRaw.levels.entries()) {
    const row = page.locator(".bh-quicknav__row").nth(i);
    if (level.riskLevel !== "green")
      assert(
        (await row.getAttribute("class")).includes("--" + level.riskLevel),
        "row " + i + " must carry its risk level",
      );
    const text = await row.textContent();
    assert(
      text.includes(level.titleZh) &&
        text.includes(level.signalsZh.join("、")) &&
        text.includes(level.actionZh),
      "row " + i + " must render the authored title, signals and action",
    );
  }
  const prohibited = await page.locator(".bh-safety-prohibited").textContent();
  for (const line of quickNavRaw.neverForEveryoneZh)
    assert(prohibited.includes(line), "missing prohibited line " + line);
  await page.getByRole("heading", { name: /完整章节/ }).waitFor();
  assert.equal(await page.locator(".bh-safety-chapters .part-list button").count(), 6);
  await click("院前现场急救");
  await page.locator(".bh-md").waitFor();
  assert(
    (await page.locator(".bh-md h1, .bh-md h2").count()) > 0,
    "the lazy chapter markdown must render headings",
  );
  await page.locator(".bh-md__back").first().click();
  await page.locator(".bh-safety-quicknav").waitFor();
  await ready("safety hub");

  // --- Three linked calculators and 「我的爱车」.
  await click("实用工具");
  await page.locator(".bh-tools").waitFor();
  await fillField("车手体重", "75");
  await fillField("整车重量", "14");
  await fillField("携带物重量", "3");
  await fillField("前胎宽", "60");
  await fillField("后胎宽", "60");
  assert.equal(await cardValue("载荷合计"), "92.0kg");
  await fillField("车手体重", "abc");
  assert.equal(await cardState("载荷合计"), "invalid");
  assert.equal(await cardValue("载荷合计"), "—");
  await fillField("车手体重", "75");
  const travel = Number(
    await page
      .locator(".bh-calc-input")
      .filter({ hasText: "适用总行程" })
      .locator(".bh-tools__readonly")
      .innerText(),
  );
  assert(travel > 0, "the default fork must report a travel");
  await fillField("实测下沉位移", String(travel / 4));
  assert.equal(await cardValue("下沉比例"), "25%");
  assert.equal(await cardValue("3D 联动"), "已驱动");
  await assertNoNaN("tyre calculator");
  await click("齿比");
  await page.getByRole("heading", { name: "齿比 · 行程 · 速度" }).waitFor();
  // The ratio needs a circumference, which comes from a measured rollout or a
  // nominal tyre width; both are empty on a fresh tab.
  await fillField("名义胎宽", "60");
  assert.match(await cardValue("传动比 R"), /^\d+\.\d{3}$/);
  await page.getByLabel("飞轮").selectOption("0");
  await fillField("踏频", "abc");
  await assertNoNaN("gear calculator");
  await click("座高与刹把");
  await page.getByRole("heading", { name: "座高与刹把起始参考" }).waitFor();
  await fillField("内腿长", "800");
  const lemond = await cardValue("0.883 × 内腿长");
  assert.match(lemond, /^\d+(\.\d+)?mm$/);
  assert.equal(await cardValue("座高（当前系数）"), lemond);
  await click("在 3D 中显示标注");
  assert.equal(
    await page.getByRole("button", { name: "关闭 3D 标注" }).getAttribute("aria-pressed"),
    "true",
  );
  await ready("fitting overlay");
  await shot("06-fitting-overlay");
  await click("关闭 3D 标注");
  await assertNoNaN("fitting calculator");
  await click("我的爱车");
  await fillField("车辆名称", "通勤车");
  await click("保存为新车");
  assert.equal(await page.locator(".bh-garage-card__name").innerText(), "通勤车");
  await fillField("本次骑行", "12.5");
  await click("累加里程");
  assert(
    (await page.locator(".bh-garage-card__meta").innerText()).includes("12.5 km"),
  );
  await click("导出纯文本自查卡");
  await page.locator(".bh-tools__preview").waitFor();
  await click("运行边界自检");
  const checkLead = await page.locator(".bh-tools__checks .bh-tools__lead").innerText();
  const [passed, total] = checkLead.match(/(\d+)\/(\d+)/).slice(1).map(Number);
  assert(total > 0 && passed === total, "boundary self-check failed: " + checkLead);
  // Persistence survives a reload.
  await page.reload();
  await ready("desktop L1 after reload");
  await click("实用工具");
  await click("我的爱车");
  assert.equal(await page.locator(".bh-garage-card__name").innerText(), "通勤车");
  assert(
    (await page.locator(".bh-garage-card__meta").innerText()).includes("12.5 km"),
  );
  await click("一键清除全部本地数据");
  await click("再点一次确认清除全部本地数据");
  await page.getByText("还没有保存任何车辆。").waitFor();

  // --- Offline PWA: the precached shell, pack and chapters still work.
  await page.getByText("已可离线使用").waitFor({ timeout: 20000 });
  await page.context().setOffline(true);
  await page.reload();
  await page.getByText("离线模式 · 急救速查可用").waitFor({ timeout: 20000 });
  await ready("offline L1");
  await click("安全急救");
  await page.locator(".bh-safety-quicknav").waitFor();
  await click("院前现场急救");
  await page.locator(".bh-md").waitFor();
  await shot("07-offline-safety");
  await page.context().setOffline(false);
  await page.reload();
  await ready("desktop L1 back online");

  // --- Mobile layout.
  await openSlots();
  await resetSlots();
  await closeSlots();
  await click("结构探索");
  await page.setViewportSize({ width: 390, height: 844 });
  await ready("mobile L1");
  const noOverflow = async (label) =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      label + " overflows horizontally at 390px",
    );
  await noOverflow("mobile L1");
  const banner = await page.locator(".safety").evaluate((el) => ({
    overflow: el.scrollWidth - el.clientWidth,
    right: el.getBoundingClientRect().right,
  }));
  assert(banner.overflow <= 0, "safety banner overflows at 390px");
  assert(banner.right <= 390, "safety banner exceeds the 390px viewport");
  await shot("08-mobile-l1");
  await click("安全检车");
  const checkboxNames = new Set();
  for (const opt of [
    "inspection.pre_ride_full",
    "inspection.post_crash",
    "inspection.pre_descent",
  ]) {
    await page.getByLabel("检车场景").selectOption(opt);
    for (const box of await page.getByRole("checkbox").all()) {
      const label = await box.getAttribute("aria-label");
      assert(label && !checkboxNames.has(label), "Duplicate inspection label " + label);
      checkboxNames.add(label);
    }
    await page.getByRole("checkbox").first().check();
    assert.equal(
      await page.locator("aside progress").evaluate((el) => el.value),
      1,
    );
  }
  await page.getByLabel("检车场景").selectOption("inspection.pre_ride_safety");
  await page.locator(".bh-safety-checklist").waitFor();
  assert(
    (await page.locator(".bh-safety-item").count()) > 0,
    "the V2.1 checklist must render its red / yellow / green items",
  );
  await noOverflow("mobile safety checklist");
  await click("安全急救");
  await page.locator(".bh-safety-quicknav").waitFor();
  await click("展开 6W 速查");
  await noOverflow("mobile quick nav");
  await click("实用工具");
  await page.locator(".bh-tools").waitFor();
  await noOverflow("mobile tools");
  await click("我的爱车");
  await noOverflow("mobile garage");
  await click("结构探索");
  await enterBench("碟刹调碟与闸程");
  await ready("mobile L2");
  await noOverflow("mobile tuner bench");
  await shot("09-mobile-l2");

  // --- 后拨变速调校台窄屏回归（NERE-61）：控件必须互不遮挡且命中自身，滑块必须
  // 能被真实触摸拖动，L1 → L2 必须回到工作台顶部，画布必须保住高度底线。
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  const DT_CONTROLS =
    ".bh-dt-ctrl button, .bh-dt-ctrl input[type=range], .bh-dt-ctrl .bh-tuner-ctrl__label, .bh-dt-ctrl .bh-tuner-ctrl__readout, .bh-dt-ctrl .bh-tuner-ctrl__hint, .bh-dt-ctrl .bh-dt-scale, .bh-dt-ctrl .bh-dt-trend";
  /** Sample the real hit target under every element; anything covered is reported. */
  const covered = (target, selector) =>
    target.evaluate((sel) => {
      const els = [...document.querySelectorAll(sel)];
      const blocked = [];
      let collapsed = 0;
      for (const el of els) {
        el.scrollIntoView({ block: "center" });
        const b = el.getBoundingClientRect();
        // A zero-area box has no surface to cover, so it is counted separately
        // instead of being reported as occluded.
        if (!b.width || !b.height) {
          collapsed++;
          continue;
        }
        let hit = 0,
          total = 0;
        for (let i = 1; i < 12; i++)
          for (let j = 1; j < 6; j++) {
            const x = b.left + (b.width * i) / 12;
            const y = b.top + (b.height * j) / 6;
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
            total++;
            const top = document.elementFromPoint(x, y);
            if (top === el || el.contains(top)) hit++;
          }
        if (!total || hit < total)
          blocked.push(
            (el.getAttribute("aria-label") || el.textContent || el.tagName)
              .trim()
              .slice(0, 24) + ` (${hit}/${total})`,
          );
      }
      window.scrollTo(0, 0);
      return { count: els.length - collapsed, collapsed, blocked };
    }, selector);
  const DT_SLIDERS = [
    ["H 限位档位", "H 限位螺钉", /限位 (-?[\d.]+) 档位/],
    ["L 限位档位", "L 限位螺钉", /限位 (-?[\d.]+) 档位/],
    ["微调旋钮圈数", "微调旋钮（线管有效长度）", /线管 ([+-]?[\d.]+) mm/],
    ["B 间距", "B 张力螺钉（导轮 ↔ 最大飞轮齿尖）", /B 间距 (-?[\d.]+) mm/],
  ];
  const mobileAudit = { viewports: {}, desktop: {} };
  async function auditDrivetrain(width, height, mobile) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    });
    const p = await context.newPage();
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    p.on("pageerror", (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(p);
    const label = width + "x" + height;
    try {
      await p.goto(base);
      await p.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.calls ?? 0) > 0,
        null,
        { timeout: 60000 },
      );
      // Enter L2 from the very bottom of the L1 page, the way a phone user does.
      await p.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      const listed = p.getByRole("button", {
        name: "后拨变速调校台工作台",
        exact: true,
      });
      if (await listed.count()) await listed.click({ timeout: 8000 });
      else
        await p
          .getByRole("button", { name: "进入后拨变速调校台 L2", exact: true })
          .click({ timeout: 8000 });
      await p.locator(".bh-dt-gears button").first().waitFor({ timeout: 30000 });
      assert.equal(
        await p.evaluate(() => window.scrollY),
        0,
        label + ": entering L2 must land on the workbench top",
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        label + " overflows horizontally",
      );

      const canvas = await p.locator(".canvas-wrap").evaluate((el) => {
        const b = el.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, height: b.height };
      });
      const back = p.getByRole("button", { name: "返回整车", exact: true });
      assert(await back.isVisible(), label + ": 返回整车 must stay visible");
      const backBox = await back.boundingBox();
      assert(
        backBox.y >= 0 && backBox.y + backBox.height <= height,
        label + ": 返回整车 must sit inside the first screen",
      );
      if (mobile) {
        assert(
          canvas.height >= 300 && canvas.height >= height * 0.35,
          label + ": the 3D canvas collapsed to " + canvas.height.toFixed(1) + "px",
        );
        assert(
          canvas.top >= 0 && canvas.bottom <= height,
          label + ": the 3D canvas is not inside the first screen",
        );
        // 触控基线：返回整车 / 复位视角 / 工作台切换 / 拆解滑块。
        for (const [name, box] of [
          ["返回整车", backBox],
          [
            "复位视角",
            await p
              .getByRole("button", { name: "复位视角", exact: true })
              .boundingBox(),
          ],
          [
            "工作台切换",
            await p.locator(".hud-slot").first().boundingBox(),
          ],
          [
            "零件爆炸滑块",
            await p
              .getByRole("slider", { name: "零件爆炸", exact: true })
              .boundingBox(),
          ],
        ]) {
          assert(
            box.height >= 44,
            `${label}: ${name} touch target is only ${box.height.toFixed(1)}px tall`,
          );
        }
        assert(
          (await p.getByRole("button", { name: "复位视角", exact: true }).boundingBox())
            .width >= 44,
          label + ": 复位视角 touch target is narrower than 44px",
        );
      }

      const controls = await covered(p, DT_CONTROLS);
      assert(controls.count > 0, label + ": no drivetrain controls were sampled");
      assert.equal(
        controls.collapsed,
        0,
        label + ": a drivetrain control collapsed to zero area",
      );
      assert.deepEqual(
        controls.blocked,
        [],
        label + ": drivetrain controls cover each other",
      );

      // All eleven gears must be tappable and must move the read-out.
      const gearReadout = async () =>
        (
          await p
            .locator(".bh-dt-ctrl")
            .filter({ has: p.locator(".bh-dt-gears") })
            .locator(".bh-tuner-ctrl__readout")
            .innerText()
        ).trim();
      const gearCount = await p.locator(".bh-dt-gears button").count();
      assert.equal(gearCount, 11, label + ": expected 11 gear buttons");
      for (let i = 0; i < gearCount; i++) {
        const button = p.locator(".bh-dt-gears button").nth(i);
        if (mobile) await button.tap({ timeout: 8000 });
        else await button.click({ timeout: 8000 });
        let text = "";
        for (let n = 0; n < 40; n++) {
          text = await gearReadout();
          if (text.startsWith(`第 ${i + 1} 档`)) break;
          await p.waitForTimeout(50);
        }
        assert(
          text.startsWith(`第 ${i + 1} 档`),
          `${label}: gear ${i + 1} did not register, read-out stayed "${text}"`,
        );
      }

      // A real touch drag on each slider must move the value the UI reports.
      if (mobile) {
        for (const [slider, card, pattern] of DT_SLIDERS) {
          const input = p.getByRole("slider", { name: slider, exact: true });
          await input.scrollIntoViewIfNeeded();
          const box = await input.boundingBox();
          const readout = async () =>
            (
              await p
                .locator(".bh-dt-ctrl")
                .filter({ hasText: card })
                .locator(".bh-tuner-ctrl__readout")
                .innerText()
            ).trim();
          const before = (await readout()).match(pattern)[1];
          const y = box.y + box.height / 2;
          const from = { x: box.x + box.width * 0.5, y };
          const to = { x: box.x + box.width * 0.82, y };
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [from],
          });
          for (let s = 1; s <= 6; s++)
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [
                {
                  x: from.x + ((to.x - from.x) * s) / 6,
                  y: from.y + ((to.y - from.y) * s) / 6,
                },
              ],
            });
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          let after = before;
          for (let n = 0; n < 40; n++) {
            after = (await readout()).match(pattern)[1];
            if (after !== before) break;
            await p.waitForTimeout(50);
          }
          assert.notEqual(
            after,
            before,
            `${label}: touch dragging ${slider} left the read-out at ${before}`,
          );
        }
      }

      // Returning to L1 must not strand the reader mid-page either.
      await p.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      await p.evaluate(() => document.querySelector(".hud .row button").click());
      // Rebuilding the whole procedural bike blocks the main thread for a while
      // under SwiftShader, so the L1 summary strip needs a generous budget.
      await p.locator(".config-strip").first().waitFor({ timeout: 30000 });
      assert.equal(
        await p.evaluate(() => window.scrollY),
        0,
        label + ": returning to L1 must land on the workbench top",
      );
      return {
        canvas: +canvas.height.toFixed(1),
        sampled: controls.count,
        blocked: controls.blocked.length,
      };
    } finally {
      await context.close();
    }
  }
  for (const [width, height] of [
    [390, 844],
    [375, 812],
    [360, 800],
  ]) {
    mobileAudit.viewports[width + "x" + height] = await auditDrivetrain(
      width,
      height,
      true,
    );
  }
  mobileAudit.desktop["1280x800"] = await auditDrivetrain(1280, 800, false);

  // The other three tuner benches must keep their narrow-screen layout intact.
  for (const title of ["碟刹调碟与闸程", "碗组预压与晃/涩调校台", "辐条拿龙"]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const p = await context.newPage();
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    p.on("pageerror", (e) => errors.push(e.message));
    try {
      await p.goto(base);
      await p.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.calls ?? 0) > 0,
        null,
        { timeout: 60000 },
      );
      const listed = p.getByRole("button", {
        name: title + "工作台",
        exact: true,
      });
      if (await listed.count()) await listed.click({ timeout: 8000 });
      else
        await p
          .getByRole("button", { name: "进入" + title + " L2", exact: true })
          .click({ timeout: 8000 });
      await p.locator(".bh-tuner-ctrl").first().waitFor({ timeout: 30000 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        title + " overflows horizontally at 390px",
      );
      const rows = await covered(p, ".bh-tuner-ctrl > *");
      assert(rows.count > 0, title + ": no control rows were sampled");
      assert.deepEqual(
        rows.blocked,
        [],
        title + ": control rows cover each other at 390px",
      );
      mobileAudit.viewports["390x844 " + title] = {
        sampled: rows.count,
        collapsed: rows.collapsed,
        blocked: rows.blocked.length,
      };
    } finally {
      await context.close();
    }
  }

  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        counts,
        guides: { played: guideFlows.length, steps: playedSteps },
        groundDatum: { wheelset29: datum29, wheelset275: datum275 },
        mobileDrivetrain: mobileAudit,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
