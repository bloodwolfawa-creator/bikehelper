import { build } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { extname } from "node:path";
import { readFile } from "node:fs/promises";

// --native leaves backend selection to the installed browser. Use
// --timing-only when measuring a revision without the comparison UI.
const native=process.argv.includes("--native");
const timingOnly=process.argv.includes("--timing-only");
const runs=Number(process.argv.find(s=>s.startsWith("--runs="))?.slice(7)??1);
assert.ok(Number.isInteger(runs)&&runs>=1&&runs<=20);
// Production chunks served from RAM, with a fresh browser context per case.
// Isolate the rendering workload from installation and service worker traffic.
const app = await build({ base: "/", logLevel: "error", build: { write: false } });
const files = new Map(app.output.map(p => ["/" + p.fileName, p.code ?? p.source]));
for (const path of ["/manifest.webmanifest", "/icons/icon.svg", "/icons/apple-touch-icon.png"])
  files.set(path, await readFile("public" + path));
const mime = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css",
  ".webmanifest":"application/manifest+json", ".svg":"image/svg+xml", ".png":"image/png" };
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = path === "/" ? "/index.html" : path;
  if (!files.has(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
  res.end(files.get(file));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
let browser;
const errors = [];
const url = "http://127.0.0.1:" + server.address().port + "/?test&structure";

// Count WebGL allocations still owned by the renderer. This is an object
// census, not VRAM usage: the driver may retain released storage or pool it.
function instrument() {
  const live = new WeakMap();
  const proto = WebGL2RenderingContext.prototype;
  for (const kind of ["Buffer", "Texture", "Framebuffer", "Renderbuffer", "VertexArray", "Program"]) {
    const known = new WeakSet();
    for (const action of ["create", "delete"]) {
      const name = action + kind;
      const original = proto[name];
      proto[name] = function(...args) {
        const result = original.apply(this, args);
        if (!live.has(this)) live.set(this, {});
        const counts = live.get(this);
        if (action === "create" && result) {
          known.add(result);
          counts[kind] = (counts[kind] ?? 0) + 1;
        } else if (action === "delete" && known.delete(args[0])) counts[kind]--;
        return result;
      };
    }
  }
  window.gpuCounts = gl => ({ ...live.get(gl) });
}
async function ready(width, height, fail = "") {
  const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });
  await page.addInitScript(instrument);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url + fail);
  await page.waitForFunction(() => window.i1?.body && !window.i1.busy && window.i1.renderer.info.render.calls > 0 &&
    [...document.querySelectorAll("button")].some(b => b.textContent === "分解整车"));
  const stats = await page.evaluate(async () => {
    const b = window.i1;
    const gl = b.renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { readyMs: Math.round(performance.now()), width: innerWidth, height: innerHeight,
      backend: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), detail: b.detail,
      failures: b.failures.length, ...b.renderer.info.render };
  });
  console.log("startup", JSON.stringify(stats));
  return page;
}
// Include the live controls and the real animation scheduler. Measure a full
// rear sweep using the same crank clock as the interactive application.
async function measureRide(page) {
  await page.getByRole("button",{name:"踩踏与换挡"}).click();
  await page.getByRole("button",{name:"演示踩踏",exact:true}).click();
  await page.getByLabel("踏频",{exact:true}).fill("100");
  const stats=await page.evaluate(async()=>{
    const b=window.i1,d=b.body.drive,g=d.gearing;
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    for(let i=0;i<12;i++)await frame();
    const times=[],seated=[g.teeth];
    const start=performance.now();
    let previous=await frame();
    if(!d.shiftTo(11))throw Error("Shift request failed");
    while(g.shifting){
      const now=await frame();
      if(performance.now()-start>60000)throw Error("Shift timed out");
      if(g.teeth!==seated.at(-1))seated.push(g.teeth);
      times.push(now-previous);previous=now;
    }
    const elapsed=performance.now()-start;
    if(seated.join()!==g.options.join())throw Error("Skipped station "+seated);
    times.sort((a,b)=>a-b);
    const q=p=>+times[Math.ceil(p*times.length)-1].toFixed(2);
    return {width:innerWidth,seated,frames:times.length,elapsedMs:Math.round(elapsed),
      frameIntervalMs:{p50:q(.5),p95:q(.95),max:q(1)}};
  });
  console.log("ride",JSON.stringify(stats));
  await page.getByRole("button",{name:"停止踩踏",exact:true}).click();
  await page.getByLabel("飞轮齿位").selectOption("51");
  await page.getByRole("button",{name:"关闭面板"}).click();
}
async function measure(page) {
  const stats = await page.evaluate(async trace => {
    const b = window.i1;
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const input = document.querySelector('[aria-label="分解进度"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const sync = [], next = [];
    const initial = b.renderer.getPixelRatio();
    let minimum = initial;
    const originalTriangles = b.renderer.info.render.triangles;
    const meshes = b.scene.children.filter(o => o.isInstancedMesh);
    const originalGeometry = meshes.map(o => o.geometry);
    let motionTriangles;
    for (let i = 0; i < 40; i++) {
      const value = 5 * (i < 20 ? i + 1 : 39 - i);
      const start = performance.now();
      set.call(input, value);
      input.dispatchEvent(new Event("input", {bubbles: true}));
      sync.push(performance.now() - start);
      minimum = Math.min(minimum, b.renderer.getPixelRatio());
      if (i === 2) motionTriangles = b.renderer.info.render.triangles;
      if (meshes.some((o,i) => o.geometry !== originalGeometry[i])) throw Error("picking geometry changed");
      await frame();
      if (Math.abs(b.frame.progress - value/100) > 1e-5) throw Error("scrub not applied at " + value);
      next.push(performance.now() - start);
    }
    const summarize = a => {
      const sorted = [...a].sort((a,b) => a-b);
      const q = n => +sorted[Math.ceil(n * a.length) - 1].toFixed(2);
      return { samples: a.length, p50: q(.5), p95: q(.95), max: q(1) };
    };
    for(let i=0; i<60 && b.renderer.getPixelRatio()!==initial; i++) await frame();
    const restored = b.renderer.getPixelRatio();
    if (initial!==restored) throw Error("drawing buffer did not recover its static resolution");
    const restoredTriangles = b.renderer.info.render.triangles;
    if (meshes.some((o,i) => o.geometry !== originalGeometry[i])) throw Error("original geometry not restored");
    return { width: innerWidth, initial, minimum, restored, originalTriangles, motionTriangles, restoredTriangles, dispatchMs: summarize(sync), toNextAnimationFrameMs: summarize(next), ...(trace&&{sync,next}) };
  },process.argv.includes("--trace"));
  console.log("scrub", JSON.stringify(stats));
}
async function cycle(page) {
  const rows = await page.evaluate(async () => {
    const b = window.i1;
    const gl = b.renderer.getContext();
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const primary = window.state.getState().slotSelection;
    const preview = { ...primary, "slot.rear_frame": "full_sus_horst_29" };
    const rows = [];
    const show = async spec => {
      const old = b.body;
      await b.compare(spec);
      for (let i = 0; i < 120 && b.busy; i++) await frame();
      if (b.error || b.busy || b.body === old || b.detail !== "low" ||
          b.body.selection["slot.rear_frame"] !== (spec ?? primary)["slot.rear_frame"])
        throw Error(b.error || "incomplete remount");
      await frame();
    };
    for (let round = 0; round < 11; round++) {
      await show(preview);
      await show();
      rows.push({ round, ...b.renderer.info.memory, ...window.gpuCounts(gl),
        labels: document.querySelectorAll(".iv-labels").length });
      if (gl.isContextLost()) throw Error("unexpected WebGL context loss");
    }
    return rows;
  });
  console.log("roundtrips", JSON.stringify(rows));
  const { round, ...baseline } = rows[0]; // warm up both configurations
  for (const { round, ...counts } of rows.slice(1))
    assert.deepEqual(counts, baseline, "WebGL live resource counts changed in cycle " + round);
}
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true,
    args: [...(native?[]:["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]), "--disable-background-timer-throttling"] });
  console.log("Edge/Chromium", browser.version());
  for(let run=0;run<runs;run++) for (const [width, height] of [[1366, 820], [390, 844]]) {
    const page = await ready(width, height);
    await measure(page);
    if(process.argv.includes("--ride"))await measureRide(page);
    if(timingOnly){await page.context().close();continue}
    if (width > 1000) await cycle(page);
    await page.evaluate(() => window.i1.level("local"));
    await page.waitForFunction(() => !window.i1.busy && window.i1.detail === "high");
    console.log(width, "high detail passed");
    await page.context().close();
  }
  if(!timingOnly)for (const fail of ["high", "both"]) {
    const page = await ready(800, 640, "&fail=" + fail);
    if (fail === "high") await page.evaluate(() => window.i1.level("local"));
    await page.waitForFunction(() => !window.i1.busy && window.i1.failures.length > 0);
    assert.equal(await page.evaluate(() => window.i1.detail), fail === "high" ? "low" : "builtin");
    console.log(fail, "fallback passed");
    await page.context().close();
  }
  assert.deepEqual(errors, []);
} finally {
  if (errors.length) console.error(errors);
  await browser?.close();
  server.close();
}
