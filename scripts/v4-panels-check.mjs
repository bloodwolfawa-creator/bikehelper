import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "playwright-core";
import { build } from "vite";

// Real production chunks, isolated storage. Fulfil every request from RAM
// before it reaches the network. Neither a dev server nor dist is required.
const app = await build({ base: "/", logLevel: "error", build: { write: false } });
const files = new Map(app.output.map(p => ["/" + p.fileName, p.code ?? p.source]));
for (const path of ["/manifest.webmanifest", "/icons/icon.svg", "/icons/apple-touch-icon.png"])
  files.set(path, await readFile("public" + path));
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };
const origin = "http://127.0.0.1";
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true,
  args: process.argv.includes("--native")?["--disable-background-networking"]:["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-background-networking"] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, serviceWorkers: "block" });
  page.setDefaultTimeout(20000);
  const errors = [];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    if (url.origin !== origin || !files.has(path)) {
      errors.push("Unexpected request: " + url.href);
      return route.abort();
    }
    return route.fulfill({ contentType: mime[extname(path)], body: files.get(path) });
  });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const button = name => page.getByRole("button", { name, exact: true });
  const click = name => button(name).click();
  const close = () => click("关闭面板");
  const desk = async (source = "v4-bike") => {
    await page.locator('.iv-desk canvas[data-source="'+source+'"]').waitFor();
    await page.waitForFunction(() => {
      const s = window.v4Desk;
      return s && !s.busy && s.renderer.info.render.calls>0 && !s.renderer.getContext().isContextLost();
    });
    assert.deepEqual(errors, []);
    const size = await page.locator(".iv-desk canvas").boundingBox();
    assert.ok(size.width>=200 && size.height>=125, JSON.stringify(size));
  };
  const more = async key => {
    await click("更多");
    await page.locator('[data-to="' + key + '"]').click();
    await page.locator('.u3[data-active="' + key + '"]').waitFor();
    await desk();
  };
  const bike = async () => {
    await page.locator('.u3[data-active="bike"] canvas[aria-label="整车拆看"]').waitFor();
    await button("分解整车").waitFor();
    await page.waitForFunction(() => {
      const b = window.i1;
      return b?.body && !b.busy && !b.error && !b.selected && b.frame.level === "assembly" &&
        b.frame.progress === 0 && b.renderer.info.render.calls > 0 && !b.renderer.getContext().isContextLost();
    });
    const { slots, model } = await page.evaluate(() => ({
      slots: window.state.getState().slotSelection, model: window.i1.body.selection
    }));
    assert.deepEqual(model, slots, "rendered assembly and store must agree");
    assert.deepEqual(errors, []);
    return model;
  };
  const garage = async () => {
    await more("utilities");
    await click("我的爱车");
  };
  const profile = name => page.locator(".bh-garage-card").filter({ hasText: name });
  const save = async name => {
    await page.getByLabel("车辆名称").fill(name);
    await click("保存为新车");
    await profile(name).getByText(/· 当前/).waitFor();
  };
  const storage = () => page.evaluate(() => JSON.parse(localStorage.getItem("bikehelper.v5.garage.garage")));
  try {
    await page.goto(origin + "/?test&structure");
    const hardtail = await bike();
    assert.equal(hardtail["slot.rear_frame"], "hardtail_alloy_29");

    await click("更多");
    await page.locator('[data-to="slots"]').click();
    await button("预览 B").waitFor();
    assert.equal(await page.locator(".iv-desk").count(),0);
    await close();
    await bike();
    // Use a non-default gear so dropping the tuning state cannot pass silently.
    await click("工具");
    await click("联动");
    await click("打开后拨变速调校台");
    await desk("v4-detail");
    const gear = page.getByRole("group", { name: "档位" }).getByRole("button").nth(4);
    await gear.click();
    assert.equal(await gear.getAttribute("aria-pressed"), "true");
    await click("在整车上看后拨");
    await button("返回调校台").waitFor();
    await page.waitForFunction(() => window.i1?.selected === "rear_derailleur" && !window.i1.busy);
    assert.equal(await page.evaluate(()=>window.i1.body.drive.gearing.teeth),21);
    await click("返回调校台");
    await desk("v4-detail");
    await gear.waitFor();
    assert.equal(await gear.getAttribute("aria-pressed"), "true");
    await close();
    assert.deepEqual(await bike(), hardtail);
    console.log("tuner -> 3D rear derailleur -> tuner (gear retained) -> whole bike passed");

    await more("inspect");
    const slider = page.getByLabel("模型分解进度");
    await slider.fill("35");
    await page.waitForFunction(()=>window.v4Desk.frame.progress===.35);
    await slider.fill("0");
    const scenario = page.getByLabel("检车场景");
    const criteria = page.getByText(/^通过条件 ·/).first();
    await criteria.waitFor();
    const first = await criteria.innerText();
    await scenario.selectOption("inspection.post_crash");
    assert.equal(await scenario.inputValue(), "inspection.post_crash");
    assert.notEqual(await criteria.innerText(), first);
    await page.getByText(/摔车、撞击或车辆被重物压倒/).first().waitFor();
    await close();
    assert.deepEqual(await bike(), hardtail);
    await more("principle");
    const topic = page.locator(".part-list button").nth(1);
    const title = (await topic.innerText()).trim();
    await topic.click();
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    await page.getByText("原理与维修的联系", { exact: true }).click();
    await page.locator(".i-business details[open] p").first().waitFor();
    await close();
    assert.deepEqual(await bike(), hardtail);
    console.log("inspection scenarios and mechanical principles passed");

    await more("utilities");
    for (const tab of ["齿比", "座高与刹把", "胎压 / sag"]) {
      await click(tab);
      assert.equal(await button(tab).getAttribute("aria-pressed"), "true");
      await page.locator(".bh-tools__section input").first().waitFor();
      if(tab==="座高与刹把"){
        if(await button("在 3D 中显示标注").count())await click("在 3D 中显示标注");
        await page.locator(".iv-desk .bh-fit-label:visible").first().waitFor();
        await click("关闭 3D 标注");
        assert.equal(await page.locator(".iv-desk .bh-fit-label").count(),0);
      }
    }
    const sag=page.getByLabel(/实测下沉位移/);
    const wheelHeights=()=>page.evaluate(()=>window.v4Desk.body.wheels.units
      .filter(u=>u.mesh.userData.role==="tyre").map(u=>u.mesh.matrixWorld.elements[13]));
    const unladen=await wheelHeights();
    await sag.fill("24");
    await page.waitForFunction(()=>window.v4Desk.actual.compressionMm===24);
    assert.equal(unladen.length,2);
    assert.ok((await wheelHeights()).every((y,i)=>Math.abs(y-unladen[i])<1e-7),"sag lifted a wheel");
    await click("运行边界自检");
    const checks = page.locator(".bh-tools__check");
    await checks.first().waitFor();
    assert.equal(await checks.count(), await page.locator('.bh-tools__check[data-pass="true"]').count());
    console.log("calculator checks passed", await checks.count());
    await click("我的爱车");
    const name = page.getByLabel("车辆名称");
    await name.fill("硬尾样车");
    await click("急救");
    await page.locator(".bh-safety-chapters button").first().click();
    await page.locator(".bh-md__p").first().waitFor();
    await button("返回急救速查").first().click();
    await page.locator(".bh-safety-hub").waitFor();
    await close();
    assert.equal(await name.inputValue(), "硬尾样车");
    await click("保存为新车");
    await profile("硬尾样车").getByText(/· 当前/).waitFor();
    await close();
    assert.deepEqual(await bike(), hardtail);
    console.log("emergency reader -> unsaved garage form passed");

    // Save a distinct second profile to prove reload and activation really
    // choose a saved vehicle rather than simply recreating the factory default.
    await click("工具");
    await click("换件");
    await page.locator(".iv-compare").getByLabel("后三角").selectOption("full_sus_horst_29");
    await click("预览 B");
    await click("应用 B");
    await button("撤销换件").waitFor();
    await close();
    const full = await bike();
    assert.equal(full["slot.rear_frame"], "full_sus_horst_29");
    await more("utilities");
    await click("胎压 / sag");
    await page.getByLabel(/测量端/).selectOption("shock");
    await page.getByLabel(/后胆冲程/).fill("50");
    const marker=()=>page.evaluate(()=>window.v4Desk.scene.getObjectByName("rear_shock/sag-ring").position.length());
    await sag.fill("0");
    const rest=await marker();
    await sag.fill("15");
    await page.waitForFunction(m=>window.v4Desk.scene.getObjectByName("rear_shock/sag-ring").position.length()<m-1e-4,rest);
    assert.equal(await page.evaluate(()=>window.v4Desk.actual.compressionMm),0);
    await click("我的爱车");
    await save("全避震样车");
    await profile("全避震样车").getByLabel("本次骑行（km）").fill("37.5");
    await profile("全避震样车").getByRole("button", { name: "累加里程" }).click();
    await profile("全避震样车").getByRole("button", { name: "已清洁上油" }).click();
    const saved = await storage();
    assert.equal(saved.bikes.length, 2);
    assert.equal(saved.activeBikeId, saved.bikes[1].id);
    assert.deepEqual(saved.bikes[1].slotSelection, full);
    assert.equal(saved.bikes[1].odometerKm, 37.5);
    assert.equal(saved.bikes[1].lastChainCleanKm, 37.5);
    await close();
    assert.deepEqual(await bike(), full);
    await page.reload();
    assert.deepEqual(await bike(), full);
    assert.deepEqual(await storage(), saved);
    await garage();
    await profile("全避震样车").getByText("累计 37.5 km · 当前").waitFor();
    await profile("硬尾样车").getByRole("button", { name: "设为当前" }).click();
    await profile("硬尾样车").getByText(/· 当前/).waitFor();
    await close();
    assert.deepEqual(await bike(), hardtail);
    await page.reload();
    assert.deepEqual(await bike(), hardtail);
    assert.equal((await storage()).activeBikeId, saved.bikes[0].id);
    console.log("garage save, maintenance, reload, switch and 3D restoration passed");
  } catch (err) {
    console.error((await page.locator("body").innerText({ timeout: 1000 }).catch(() => "")).slice(0, 950), errors.slice(0, 3));
    throw err;
  }
} finally {
  await browser.close();
}
