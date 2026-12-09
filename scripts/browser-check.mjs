import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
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
  async function ready(label) {
    const frame = Number(await page.locator("canvas").getAttribute("data-frame"));
    const sample = await page.waitForFunction((previous) => {
      const data = document.querySelector("canvas")?.dataset;
      if (Number(data?.frame) >= previous + 2 && Number(data?.calls) > 0)
        return Number(data.calls);
    }, frame, { timeout: 30000 });
    const n = await sample.jsonValue();
    assert(n > 0 && n <= 80, label + " " + n);
    if (label === "desktop L1" || label === "mobile L1") assert(n <= 55, label + " " + n);
    counts[label] = n;
  }
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
  async function slider(label, n) {
    const input = page.getByRole("slider", { name: label, exact: true });
    await input.fill(String(n));
  }
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port);
  await ready("desktop L1");
  if (process.env.SAVE_PREVIEWS)
    await page.screenshot({ path: "../bikehelper-desktop.png" });
  await slider("整车爆炸度", 80);
  await click("轮组");
  await ready("wheel isolation");
  await click("全车");
  await click("液压碟刹工作台");
  await page.getByRole("heading", { name: "零件目录" }).waitFor();
  await slider("零件爆炸", 53);
  await slider("捏刹把", 85);
  await click("偏心 0.3 mm 示意");
  await click("外壳剖视");
  for (const name of ["注油口", "油管接头", "左液压活塞"]) {
    await click(name);
    assert(await page.getByRole("heading", { name, exact: true }).isVisible());
    assert(
      await page
        .getByText("进阶规格与扭矩", { exact: true })
        .last()
        .isVisible(),
    );
  }
  await ready("desktop L2");
  if (process.env.SAVE_PREVIEWS)
    await page.screenshot({ path: "../bikehelper-brake.png" });
  await click("返回整车");
  await click("修车与保养");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("蹭碟");
  await click("油压碟刹蹭碟排查与卡钳居中");
  await click("下一步");
  await click("观察内部结构");
  await click("返回整车");
  await page.getByRole("heading", { name: "检查来令片、间隙与污染" }).waitFor();
  await click("上一步");
  await click("全部指南");
  await page.getByRole("textbox", { name: "搜索故障症状" }).fill("");
  await click("机械单边线拉碟刹固线、调闸程与调碟");
  await click("下一步");
  await page.getByRole("heading", { name: "释放旧线并预设微调" }).waitFor();
  await slider("拉动线碟悬臂", 78);
  await ready("cable brake");
  await click("复位视角");
  await ready("mechanical whole bike");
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
  await click("机械原理");
  await page.getByRole("heading", { name: "拉线与悬臂夹紧" }).waitFor();
  await click("碗组：轴向预紧与把立夹紧的载荷分离");
  await click("在模型上查看");
  await click("槽位配置");
  await click("双活塞油压碟刹");
  await click("关闭槽位配置");
  await click("结构探索");
  await page.getByRole("button", { name: /变速与链条专题/ }).click();
  await page.getByRole("heading", { name: "变速与链条专题" }).waitFor();
  await click("聚焦传动系统并隔离高亮");
  await ready("topic drivetrain isolation");
  await click("后变速异响、跳齿与微调");
  await page.getByRole("heading", { name: "清洁并检查链条与后拨路线" }).waitFor();
  await click("全部指南");
  await click("结构探索");
  await page.setViewportSize({ width: 390, height: 844 });
  await ready("mobile L1");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const banner = await page.locator(".safety").evaluate((el) => ({
    overflow: el.scrollWidth - el.clientWidth,
    right: el.getBoundingClientRect().right,
  }));
  assert(banner.overflow <= 0, "safety banner overflows at 390px");
  assert(banner.right <= 390, "safety banner exceeds the 390px viewport");
  if (process.env.SAVE_PREVIEWS)
    await page.screenshot({ path: "../bikehelper-mobile.png" });
  await click("液压碟刹工作台");
  await ready("mobile L2");
  const before = await page.locator("canvas").getAttribute("data-geometries");
  for (let i = 0; i < 3; i++) {
    await click("返回整车");
    await ready("mobile L1");
    await click("液压碟刹工作台");
    await ready("mobile L2");
  }
  assert.equal(
    await page.locator("canvas").getAttribute("data-geometries"),
    before,
  );
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ counts, pageErrors: errors }, null, 2));
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
