import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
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
const native = process.argv.includes("--native");
const previews = process.env.SAVE_PREVIEWS ? process.env.V4_SCREENSHOTS || "../previews" : "";
if (previews) await mkdir(previews, { recursive: true });
const origin = "http://127.0.0.1";
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true,
  args: [...(native ? [] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]),
    "--disable-background-networking", "--disable-background-timer-throttling"] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, serviceWorkers: "block" });
  page.setDefaultTimeout(native ? 12000 : 45000);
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
  const more = async key => {
    await click("更多");
    await page.locator('[data-to="' + key + '"]').click();
    await page.locator('.u3[data-active="' + key + '"]').waitFor();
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
  const hud = page.locator(".i-business.tb-zone");
  const slots = hud.getByRole("group", { name: "L2 工作台" });
  const menu = page.locator("details.i-benches");
  const desk = page.locator(".iv-desk canvas");
  const enter = async title => {
    await menu.locator("summary").click();
    assert.equal(await menu.getByRole("button").count(), 7);
    await menu.getByRole("button", { name: title, exact: true }).click();
  };
  const ready = async (id = "") => {
    await page.waitForFunction(id => {
      const stage = window.v4Desk;
      const canvas = document.querySelector(".iv-desk canvas");
      return stage && stage.canvas === canvas && !stage.busy &&
        canvas.dataset.source === (id ? "v4-detail" : "v4-bike") &&
        (canvas.dataset.bench ?? "") === id && window.state.getState().bench === id &&
        stage.renderer.info.render.calls > 0 && !stage.renderer.getContext().isContextLost();
    }, id);
    assert.equal(await desk.count(), 1);
    assert.deepEqual(errors, []);
    return page.evaluate(() => {
      const { renderer, camera, canvas } = window.v4Desk;
      const { calls, triangles, frame } = renderer.info.render;
      const { geometries, textures } = renderer.info.memory;
      if (!camera.position.toArray().every(Number.isFinite) || canvas.clientHeight < 100 ||
          canvas.clientWidth < 100 || triangles <= 0) throw Error("invalid desk camera, canvas or geometry");
      return { calls, triangles, frame, geometries, textures };
    });
  };
  const toggle = async name => {
    const b = hud.locator(".tb-advanced").getByRole("button", { name, exact: true });
    const before = await b.getAttribute("aria-pressed");
    assert.ok(["true", "false"].includes(before));
    await b.click();
    assert.equal(await b.getAttribute("aria-pressed"), before === "true" ? "false" : "true");
  };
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
    page.getByRole("switch", { name }).first().click();
  const alertText = async () => {
    const alert = page.locator(".bh-tuner-alert[data-visible='true']").first();
    await alert.waitFor();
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
  const benches = [
    {
      id: "hydraulic_disc",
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
      id: "drivetrain_shift",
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
      id: "headset_threadless",
      title: "碗组预压与晃/涩调校台",
      part: "花芯预压螺栓",
      drive: async () => {
        await tunerSlider("把立夹紧螺栓 ①", 100);
        await tunerSlider("把立夹紧螺栓 ②", 0);
        await tunerSlider("花芯预压螺栓", 15);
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
      id: "wheel_truing",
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
      id: "rear_hub_freehub",
      title: "后花鼓与塔基",
      part: "桶轴",
      drive: async () => {
        await toggle("踩踏驱动");
        await toggle("塔基剖视");
      },
    },
    {
      id: "bottom_bracket_crank",
      title: "中轴与牙盘",
      part: "BSA 73 mm 五通壳体",
      drive: async () => {
        await toggle("曲柄踩踏旋转");
        await toggle("五通剖视");
      },
    },
    {
      id: "air_suspension_fork",
      title: "避震前叉",
      part: "镁合金外管与叉桥",
      drive: async () => {
        await slider("压缩行程", 75);
        await toggle("锁死");
        await toggle("外管剖视");
      },
    },
  ];
  try {
    await page.goto(origin + "/?test&structure");
    const original = await bike();
    await more("explore");
    const initial = await ready();
    console.log("V4 exploration", initial);
    for (const [i, bench] of benches.entries()) {
      if (i === 0) await enter(bench.title);
      else await slots.getByRole("button", { name: bench.title, exact: true }).click();
      const first = await ready(bench.id);
      await click("精细调校");
      await explode(53);
      await page.waitForFunction(frame => Math.abs(window.state.getState().spread - .53) < 1e-6 &&
        window.v4Desk.renderer.info.render.frame > frame, first.frame);
      await bench.drive();
      await click("零件");
      await page.getByRole("heading", { name: /零件目录/ }).waitFor();
      const part = page.locator(".i-business aside").getByRole("button", { name: bench.part, exact: true });
      await part.click();
      await page.locator("aside").getByRole("heading", { name: bench.part, exact: true }).waitFor();
      assert.equal(await part.getAttribute("aria-pressed"), "true");
      await page.locator(".tb-side").getByText("进阶规格与扭矩", { exact: true }).filter({visible:true}).first().waitFor();
      const state = await page.evaluate(() => {
        const s = window.state.getState();
        return { detail: s.detail, camera: s.cameraId, params: s.l2Params };
      });
      assert.ok(state.detail && state.detail === state.camera);
      assert.ok(Object.values(state.params).every(Number.isFinite));
      assert.doesNotMatch(await page.locator("body").innerText(), /NaN|Infinity/);
      const last = await ready(bench.id);
      assert.ok(last.calls <= 80, bench.title + " exceeds 80 draw calls");
      await click("复位参数");
      await click("动手调");
      if (previews) await page.screenshot({ path: previews + "/bench-" + bench.id + ".png" });
      console.log(bench.title, last);
    }
    await hud.getByRole("button", { name: "返回探索", exact: true }).click();
    const after = await ready();
    assert.equal(after.geometries, initial.geometries);
    assert.equal(after.textures, initial.textures);
    await close();
    assert.deepEqual(await bike(), original);
    console.log("All seven V4 detail benches and return to whole bike passed");
  } catch (error) {
    console.error(await desk.getAttribute("data-bench", { timeout: 500 }).catch(() => ""),
      (await hud.innerText({ timeout: 500 }).catch(() => "")).slice(0, 900), errors.slice(0, 3));
    throw error;
  }
} finally {
  await browser.close();
}
