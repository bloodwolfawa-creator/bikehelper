import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { extname } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

// Serve only the built manifest. Simulate an upgrade and a rollback by
// changing the shell title and worker version, without touching dist.
const sw=await readFile("dist/sw.js","utf8");
const parse=name=>JSON.parse(sw.match(new RegExp("const "+name+" = (.+);"))[1]);
const base=parse("APP_SHELL_URL").replace(/index\.html$/,"");
const version=parse("SW_VERSION");
const files=new Map(await Promise.all(parse("PRECACHE_URLS").map(async path=>{
  assert.ok(path.startsWith(base)&&!path.includes(".."));
  return [path,await readFile("dist/"+path.slice(base.length))];
})));
const mime={".css":"text/css",".js":"text/javascript",".html":"text/html;charset=utf-8",".png":"image/png",
  ".svg":"image/svg+xml",".webmanifest":"application/manifest+json",".json":"application/json"};
let revision=version;
const server=createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const path=url.pathname===base?base+"index.html":url.pathname;
  let body=files.get(path);
  if(path===base+"sw.js")body=sw.replace(version,revision);
  if(path===base+"index.html")body=String(body).replace("<title>","<title>"+revision+" ");
  if(!body){res.writeHead(404).end();return}
  res.writeHead(200,{"Content-Type":mime[extname(path)]||"application/octet-stream","Cache-Control":"no-cache"});
  res.end(body);
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
let browser;
try{
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
    args: process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const ready=()=>page.getByText("已可离线使用",{exact:true}).waitFor();
  // The full-stage garage has no sidebar. Updates must still be reachable
  // both at the navbar breakpoints and on a phone with a short first row.
  const checkBar=async()=>{
    for(const [width,height] of [[320,568],[844,390],[971,690],[1071,730],[1141,730],[1221,760],[1366,820],[1440,860],[390,844]]){
      await page.setViewportSize({width,height});
      const report=await page.evaluate(()=>{
        const bar=document.querySelector(".v5-bar"),update=bar.querySelector(".bh-update");
        const bad=[];
        for(const item of bar.querySelectorAll("button,select")){
          const r=item.getBoundingClientRect();
          if(!r.width||r.left<-.5||r.right>innerWidth+.5||
            !item.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))bad.push(item.ariaLabel||item.innerText);
        }
        return {bad,update:!!update,overflow:Math.max(0,bar.scrollWidth-innerWidth)};
      });
      assert.deepEqual(report,{bad:[],update:true,overflow:0},"update controls at "+width+" px: "+JSON.stringify(report));
    }
  };
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.goto("http://127.0.0.1:"+server.address().port+base+"?structure");
  await ready();
  for(const target of [version+"-update",version]){
    if(target===version){
      await page.goto("http://127.0.0.1:"+server.address().port+base);
      await ready();await button("多级分解").waitFor();
    }
    const title=await page.title();
    revision=target;
    await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()});
    const update=button("有新版本 · 点击更新");
    await update.waitFor();
    if(target===version)await checkBar();
    assert.equal(await page.title(),title,"unexpected reload before consent");
    await Promise.all([page.waitForEvent("load"),update.click()]);
    await ready();
    assert.ok((await page.title()).startsWith(revision));
    const keys=await page.evaluate(()=>caches.keys());
    assert.deepEqual(keys.filter(k=>!k.endsWith("-runtime")),["bikehelper-"+revision]);
    await page.context().setOffline(true);
    const reload=await page.reload();
    assert.ok(reload.fromServiceWorker());
    assert.ok((await page.title()).startsWith(revision));
    if(target===version){
      await button("多级分解").waitFor();
      await page.getByText("离线模式 · 急救速查可用",{exact:true}).waitFor();
      await button("整车工作台").click();
      await button("检查飞轮").click();
      await button("接单拆装卡式飞轮").click();
      await button("操作后指拨").press("ArrowDown");
      await button("拿取内六角").waitFor();
      await button("返回维修车库").click();
      await button("本车上架").click();
      await button("转曲柄").click();
      await page.waitForFunction(()=>document.querySelector(".pt-pins [data-tested=true]"));
      await button("结束本车检查").click();
    }else await button("合拢整车").click();
    await button("分解整车").waitFor();
    await button("急救").click();
    await page.getByRole("region",{name:"安全急救"}).waitFor();
    await page.getByRole("dialog",{name:"安全急救"}).getByRole("button").nth(1).waitFor();
    await button("关闭急救").click();
    await button("试骑").click();
    await button("开始试骑").click();
    await button("暂停").click();
    await button("车库").click();
    await button("分解整车").waitFor();
    await page.context().setOffline(false);
    await ready();
    console.log({base,revision,offline:true,aid:true,garage:target===version});
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
