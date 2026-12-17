// Portable local demo. The normal build remains a code-split, installable PWA.
import { build } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
const file = resolve(process.argv[2] || "dist-preview/BikeHelper-V4.html");
const { output } = await build({
  configFile: false,
  base: "./",
  publicDir: false,
  resolve: { alias: { "virtual:h1-assets": resolve("src/v4/integration/assets.json") } },
  build: {
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rollupOptions: {
      input: resolve("src/main.tsx"),
      output: { format: "es", inlineDynamicImports: true },
    },
  },
});
const js = output.find(x => x.type === "chunk" && x.isEntry);
const css = output.find(x => x.type === "asset" && x.fileName.endsWith(".css"));
if (!js || !css || output.length !== 2) throw Error("A new asset needs to be inlined");
const html = (await readFile("index.html", "utf8"))
  .replace(/\s*<link\b[^>]*>/gi, "")
  .replace("</head>", () => "<style>"+String(css.source).replace(/<\/style/gi,"<\\/style")+"</style></head>")
  .replace(/<script type="module" src="\/src\/main.tsx"><\/script>/,
    () => '<script type="module">'+js.code.replace(/<\/script/gi,"<\\/script")+"</script>");
if (/<script[^>]+\ssrc\s*=/i.test(html)) throw Error("External script in preview");
await mkdir(dirname(file), {recursive:true});
await writeFile(file, html);
console.log(file, Buffer.byteLength(html), "bytes");
