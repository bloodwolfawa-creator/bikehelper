import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";

// Run against the built site, using the same VITE_BASE_PATH as the build.
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const captures = process.env.V4_SCREENSHOTS;
let browser;
try {
  const url = server.resolvedUrls.local[0];
  const base = new URL(url).pathname;
  const folder = captures && join(captures, base === "/" ? "root" : base.split("/").filter(Boolean).join("-"));
  if (folder) await mkdir(folder, { recursive: true });
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
    args: process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  for (const viewport of [{ width: 1366, height: 820 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport, hasTouch: viewport.width < 600 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const range = (name) => page.getByRole("slider", { name, exact: true });
    const click = (name) => button(name).click();
    const ready = async () => {
      await button("分解整车").waitFor();
      await page.locator('canvas[aria-label="整车拆看"]').waitFor();
    };
    const checkView = async (name) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, name + " horizontal overflow: " + overflow);
      if (folder) {
        await page.screenshot({ path: join(folder, viewport.width + "-" + name + ".png") });
      }
    };
    try {
      await page.goto(url+"?structure");
      await ready();
      await checkView("bike");
      await click("分解整车");
      const progress = range("分解进度");
      await page.waitForFunction(() => Number(document.querySelector('[aria-label="分解进度"]')?.value) > 0);
      await click("暂停");
      await button("继续分解").waitFor();
      await progress.fill("35");
      await page.locator('input[aria-label="分解进度"][aria-valuetext="35%"]').waitFor();
      await checkView("explode");
      await click("一键合拢");
      await ready();
      assert.equal(await progress.inputValue(), "0");
      await click("找零件");
      await page.getByRole("searchbox", { name: "搜索零件" }).fill("后拨");
      await page.getByRole("region", { name: "找零件" }).getByRole("button", { name: /^后拨链器/ }).click();
      await button("后拨指南").waitFor();
      await click("返回整车");
      await ready();
      console.log(viewport.width, "explode, reset and part search passed");

      await click("工具");
      for (const name of ["前刹", "后刹"]) {
        const brake = range(name);
        await brake.fill("0.5");
        await page.getByText(name + " 50%", { exact: true }).waitFor();
        await brake.fill("0");
        await page.getByText(name + " 0%", { exact: true }).waitFor();
      }
      await click("关闭面板");
      await click("指南");
      await page.getByRole("button", { name: /^后拨指南/ }).click();
      for (let step = 1; step <= 6; step++) {
        const current = page.locator('progress[aria-label="指南进度"][value="' + step + '"]');
        await current.waitFor();
        const title = await page.locator(".u3-guide h1").innerText();
        await click("在整车上看后拨");
        await button("近看单件").or(button("查看局部")).waitFor();
        await page.getByRole("heading", { name: /后拨/ }).waitFor();
        if (step === 1) await checkView("focus");
        await click("返回第 " + step + " 步");
        await current.waitFor();
        assert.equal(await page.locator(".u3-guide h1").innerText(), title);
        if (step === 1) await checkView("guide");
        await click(step < 6 ? "下一步" : "完成指南");
      }
      await ready();
      console.log(viewport.width, "brake controls and 6 guide round trips passed");

      await page.getByText("已可离线使用", { exact: true }).waitFor();
      const scope = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.scope);
      assert.equal(scope, url, "worker scope must match the preview base");
      await page.context().setOffline(true);
      const response = await page.reload();
      assert.ok(response?.fromServiceWorker(), "offline document must come from the service worker");
      await ready();
      await page.getByText(/离线模式 · 急救速查可用/).waitFor();
      await click("指南");
      await page.getByRole("button", { name: /^后拨指南/ }).click();
      await button("在整车上看后拨").waitFor();
      assert.deepEqual(errors, []);
      console.log(viewport.width, url, "offline reload and guide opening passed");
    } catch (error) {
      const text = await page.locator("body").innerText({ timeout: 1500 }).catch(() => "");
      console.error(viewport, errors, text.slice(0, 850));
      throw error;
    } finally {
      await page.context().close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
