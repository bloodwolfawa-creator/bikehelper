#!/usr/bin/env node
// 构建后扫描 dist/，把资产清单与版本号写进 dist/sw.js 的三个占位符。
// 用法：node scripts/generate-sw-manifest.mjs [--dist dist] [--base /bikehelper/]
// base 优先取 --base，其次 VITE_BASE_PATH，最后从 dist/index.html 的入口资源前缀推断，
// 因此对任意 VITE_BASE_PATH 都成立，不必改 vite.config.ts。
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const argv = process.argv.slice(2);
const option = (name) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
};

const distDir = resolve(option("--dist") ?? "dist");
const swPath = join(distDir, "sw.js");
const indexPath = join(distDir, "index.html");

const EXCLUDED_FILES = new Set(["sw.js", "_headers", "vercel.json", ".nojekyll"]);
const EXCLUDED_EXTENSIONS = [".map"];

function normalizeBase(value) {
  if (!value) return null;
  let base = value.trim();
  if (!base) return null;
  if (!base.startsWith("/")) base = "/" + base;
  if (!base.endsWith("/")) base += "/";
  return base;
}

function deriveBase(html) {
  const match = html.match(/["'](\/[^"']*\/assets\/[^"']+\.js)["']/);
  if (!match) return null;
  const entry = match[1];
  return normalizeBase(entry.slice(0, entry.lastIndexOf("/assets/") + 1));
}

function walk(dir, collected = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, collected);
    else collected.push(full);
  }
  return collected;
}

let swSource;
let indexHtml;
try {
  swSource = readFileSync(swPath, "utf8");
} catch {
  console.error("找不到 " + swPath + "，请先执行 npm run build。");
  process.exit(1);
}
try {
  indexHtml = readFileSync(indexPath, "utf8");
} catch {
  console.error("找不到 " + indexPath + "，请先执行 npm run build。");
  process.exit(1);
}

const base =
  normalizeBase(option("--base")) ??
  normalizeBase(process.env.VITE_BASE_PATH) ??
  deriveBase(indexHtml) ??
  "/";

const digest = createHash("sha256");
const urls = [];
let totalBytes = 0;
for (const file of walk(distDir).sort()) {
  const rel = relative(distDir, file).split(sep).join("/");
  const lower = rel.toLowerCase();
  if (EXCLUDED_FILES.has(rel)) continue;
  if (EXCLUDED_EXTENSIONS.some((extension) => lower.endsWith(extension))) continue;
  const content = readFileSync(file);
  totalBytes += content.length;
  digest.update(rel + ":" + createHash("sha1").update(content).digest("hex") + "\n");
  urls.push(base + rel);
}

const version = digest.digest("hex").slice(0, 16);
const appShell = base + "index.html";

const replacements = [
  [/^const SW_VERSION = .*;$/m, `const SW_VERSION = ${JSON.stringify(version)};`],
  [
    /^const PRECACHE_URLS = .*;$/m,
    `const PRECACHE_URLS = ${JSON.stringify(urls)};`,
  ],
  [
    /^const APP_SHELL_URL = .*;$/m,
    `const APP_SHELL_URL = ${JSON.stringify(appShell)};`,
  ],
];

// Vite copies public/sw.js verbatim. Keep checkout line endings out of the site artifact.
let patched = swSource.replace(/\r\n/g, "\n");
for (const [pattern, value] of replacements) {
  if (!pattern.test(patched)) {
    console.error("dist/sw.js 缺少常量 " + pattern + "，请同步 public/sw.js。");
    process.exit(1);
  }
  patched = patched.replace(pattern, value);
}
writeFileSync(swPath, patched);

console.log(
  JSON.stringify(
    { base, version, appShell, precached: urls.length, bytes: totalBytes },
    null,
    2,
  ),
);
