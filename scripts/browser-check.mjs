import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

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

  // --- Six L2 workbenches: enter, explode, drive controls, open a part card.
  const benches = [
    {
      title: "液压碟刹",
      sliders: [["捏刹把", 85]],
      toggles: ["偏心 0.3 mm 示意", "外壳剖视"],
      part: "左液压活塞",
    },
    {
      title: "后拨与变速",
      sliders: [["拉线换挡", 70]],
      toggles: ["稳链器开", "指拨剖视"],
      part: "平行四边形连杆",
    },
    {
      title: "无螺纹碗组",
      sliders: [["预紧力", 80]],
      toggles: ["头管剖视"],
      part: "顶盖",
    },
    {
      title: "后花鼓与塔基",
      sliders: [],
      toggles: ["踩踏驱动", "塔基剖视"],
      part: "桶轴",
    },
    {
      title: "中轴与牙盘",
      sliders: [],
      toggles: ["曲柄踩踏旋转", "五通剖视"],
      part: "BSA 73 mm 五通壳体",
    },
    {
      title: "避震前叉",
      sliders: [["压缩行程", 75]],
      toggles: ["锁死", "外管剖视"],
      part: "镁合金外管与叉桥",
    },
  ];
  for (const [i, bench] of benches.entries()) {
    if (i === 0) await enterBench(bench.title);
    else await click(bench.title);
    await page.getByRole("heading", { name: "零件目录" }).waitFor();
    await slider("零件爆炸", 53);
    for (const [label, value] of bench.sliders) await slider(label, value);
    for (const label of bench.toggles) await click(label);
    await click(bench.part);
    assert(
      await page.getByRole("heading", { name: bench.part, exact: true }).isVisible(),
      bench.part,
    );
    assert(
      await page.getByText("进阶规格与扭矩", { exact: true }).last().isVisible(),
      bench.part,
    );
    await ready("L2 " + bench.title);
    await shot("02-l2-" + (i + 1) + "-" + bench.title);
    if (i === benches.length - 1) await click("返回整车");
  }

  // --- L1 <-> several benches must not leak GPU geometry.
  await ready("desktop L1 after benches");
  const geometries = await geometriesNow();
  for (const title of ["液压碟刹", "无螺纹碗组", "避震前叉"]) {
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

  // --- Topic switching.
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

  // --- A guide switches the slot it needs and jumps into its L2 bench.
  await click("修车与保养");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("前拨");
  await click("前拨安装、H/L 限位与多盘蹭链排查");
  await page.getByRole("heading", { name: "识别安装制式与兼容路径" }).waitFor();
  assert.equal(
    await page.locator(".config-chip", { hasText: "36/26T 双盘" }).count(),
    1,
    "The guide must switch the front drivetrain to 2x",
  );
  await click("观察内部结构");
  await page.getByRole("heading", { name: "后拨与变速工作台" }).waitFor();
  await ready("guide jump L2");
  await shot("05-guide-jump-l2");
  await click("返回整车");
  await click("全部指南");

  // --- Mechanical brake arm control and the V1 principle override.
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("");
  await click("机械单边线拉碟刹固线、调闸程与调碟");
  await click("下一步");
  await page.getByRole("heading", { name: "释放旧线并预设微调" }).waitFor();
  await slider("拉动线碟悬臂", 78);
  await ready("cable brake");
  await click("复位视角");
  await ready("mechanical whole bike");
  await click("机械原理");
  await page
    .getByRole("heading", {
      name: "机械单边线碟：拉线增力、双侧间隙与碟片受弯",
    })
    .waitFor();
  await click("碗组：轴向预紧与把立夹紧的载荷分离");
  await click("在模型上查看");
  await click("结构探索");

  // --- Mobile layout.
  await openSlots();
  await resetSlots();
  await closeSlots();
  await click("结构探索");
  await page.setViewportSize({ width: 390, height: 844 });
  await ready("mobile L1");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile layout overflows horizontally",
  );
  const banner = await page.locator(".safety").evaluate((el) => ({
    overflow: el.scrollWidth - el.clientWidth,
    right: el.getBoundingClientRect().right,
  }));
  assert(banner.overflow <= 0, "safety banner overflows at 390px");
  assert(banner.right <= 390, "safety banner exceeds the 390px viewport");
  await shot("06-mobile-l1");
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
    assert.match(
      await page.locator("aside progress").getAttribute("value"),
      /^1$/,
    );
  }
  await click("结构探索");
  await enterBench("液压碟刹");
  await ready("mobile L2");
  await shot("07-mobile-l2");

  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      { counts, groundDatum: { wheelset29: datum29, wheelset275: datum275 }, pageErrors: errors },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
