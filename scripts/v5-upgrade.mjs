// Optional arguments are older standalone builds. Read them only. Exercise
// upgrades at a temporary file URL, with ordinary controls and fresh storage.
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { publishPreview } from "./publish-preview.mjs";

const current = resolve(process.env.BIKE_LAB_FILE || "dist-preview/BikeHelper-V5.html");
const previous = process.argv.slice(2);
const next = await readFile(current);
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true });

async function exercise(source) {
  const old = await readFile(source);
  const dir = await mkdtemp(join(tmpdir(), "bikehelper-"));
  const html = join(dir, "BikeHelper-V5.html");
  const url = pathToFileURL(html).href;
  const context = await browser.newContext({ offline: true, viewport: { width: 1366, height: 820 } });
  const errors = [];
  context.on("page", tab => {
    tab.on("pageerror", err => errors.push(err.message));
    tab.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 300)) });
  });
  let page = await context.newPage();
  const button = name => page.getByRole("button", { name, exact: true });
  const slider = name => page.getByRole("slider", { name, exact: true });
  const click = name => button(name).click();
  async function verify(expectedTitle) {
    await click("试骑");
    await button("开始试骑").waitFor();
    assert.equal(await page.title(), expectedTitle);
    assert.equal(await button("连续爬坡").getAttribute("aria-pressed"), "true");
    assert.equal(await slider("踩踏功率").inputValue(), "315");
    assert.equal(await slider("逆风").inputValue(), "13");
    await click("骑手");
    assert.equal(await slider("体重").inputValue(), "87");
    assert.equal(await button("站姿").getAttribute("aria-pressed"), "true");
    await click("试骑");
    await click("开始试骑");
    await click(await button("暂停试骑").isVisible()?"暂停试骑":"暂停");
    assert.equal(await page.evaluate(() => !!window.lab), false);
  }
  try {
    await publishPreview(html, old);
    await page.goto(url);
    const title = await page.title();
    await click("试骑");
    await click("连续爬坡");
    await slider("踩踏功率").fill("315");
    await slider("逆风").fill("13");
    await click("骑手");
    await slider("体重").fill("87");
    await click("站姿");
    await click("保存试验设置");
    await page.getByText("已保存到本车配置", { exact: true }).waitFor();

    // Even a failed write must leave the last known good file readable.
    await assert.rejects(publishPreview(html, null), { code: "ERR_INVALID_ARG_TYPE" });
    assert.deepEqual(await readdir(dir), ["BikeHelper-V5.html"]);
    assert((await readFile(html)).equals(old));
    await publishPreview(html, next);
    await page.reload();
    await button("配车").waitFor();
    const now = await page.title();
    await verify(now);
    await publishPreview(html, old);
    await page.reload();
    await verify(title);
    await page.close();
    await publishPreview(html, next);
    page = await context.newPage();
    await page.goto(url);
    await button("配车").waitFor();
    await verify(now);
    assert.deepEqual(errors, []);
    console.log(title, "→", now, "offline reload, rollback, reopen and save recovery passed");
  } finally {
    await context.close();
    await unlink(html).catch(err => { if (err.code !== "ENOENT") throw err });
    await rmdir(dir);
  }
}

try {
  for (const source of previous.length ? previous : [current]) await exercise(source);
} finally {
  await browser.close();
}
