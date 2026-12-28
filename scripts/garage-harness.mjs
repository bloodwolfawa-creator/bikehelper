import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {mkdir} from "node:fs/promises";

// Detached browser profile and offline URL for end-to-end mechanical exercises.
export async function garage(folder,area="workbench"){
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
  const p=await browser.newPage({offline:true,viewport:{width:1366,height:820}});
  const output=process.env.V5_SCREENSHOTS||"dist-preview/"+folder;
  await mkdir(output,{recursive:true});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,320))});
  const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
  const button=name=>p.getByRole("button",{name,exact:true});
  const click=name=>button(name).click();
  const shot=name=>p.screenshot({path:output+"/"+name+".png",timeout:30000});
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const rect=()=>p.locator(".v5-stage canvas:visible").last().boundingBox();

  p.setDefaultTimeout(17000);
  const work=()=>p.evaluate(()=>window.service?.work?{...service.work,history:undefined}:undefined);
  const goto=async()=>{
    await p.goto(file+"?test"+(area==="workbench"?"&workbench":""));
    // Cold WebGL shader compilation may exceed an individual interaction timeout.
    await p.waitForFunction(()=>window.lab?.history.length&&lab.body,undefined,{timeout:20000});await settle();
  };
  const take=tool=>click("拿取"+tool);
  const contact=id=>p.locator('[data-contact="'+id+'"]');
  async function stroke(id,kind,dir=1,tip=false,loops=1){
    const target=contact(id),r=await target.boundingBox();
    assert(r,"missing operation "+id);
    const [anchor,pivot]=await target.evaluate(el=>{
      const a=el.parentElement.getBoundingClientRect(),d=el.dataset;
      return [[a.x+Number(d.anchorX),a.y+Number(d.anchorY)],[a.x+Number(d.pivotX),a.y+Number(d.pivotY)]];
    });
    const [x,y]=tip||bare?anchor:[r.x+r.width/2,r.y+r.height/2];
    const xy=tip||bare?pivot:anchor;
    await p.mouse.move(x,y);await p.mouse.down();
    const d=Math.min((await rect()).width*.103,72);
    if(["cw","ccw","turn","spin"].includes(kind)){
      const da=(kind==="ccw"?-1:kind==="cw"?1:dir)*loops*1.02;
      if(Math.hypot(x-xy[0],y-xy[1])<16)await p.mouse.move(x+Math.sign(da)*d*loops,y,{steps:5});
      else{
        const ax=x-xy[0],ay=y-xy[1];
        for(let i=1;i<=6;i++){
          const f=da*i/6;
          await p.mouse.move(xy[0]+ax*Math.cos(f)-ay*Math.sin(f),xy[1]+ax*Math.sin(f)+ay*Math.cos(f));
        }
      }
    }else if(["rock","scrub","pump","plunge"].includes(kind)){
      await p.mouse.move(x+(kind==="pump"?0:d),y+(kind==="pump"?d:0),{steps:3});await p.mouse.move(x,y,{steps:3});
    }else if(kind==="press")await p.waitForTimeout(420);
    else if(kind!=="tap"){
      await p.mouse.move(x+d*({left:-1,right:1}[kind]||0),y+d*({up:-1,down:1}[kind]||0),{steps:5});
    }
    await p.mouse.up();await settle();
  }

  const params=process.argv.slice(2);
  const tickets=params.includes("--tickets");
  const phone=params.includes("--mobile"),patrol=params.includes("--patrol"),bare=params.includes("--bare");
  async function operate(id,kind,tool="手",sign=1){
    const before=await work();
    if(await button("拿取"+tool).getAttribute("aria-pressed")!=="true")await take(tool);
    await stroke(id,kind,sign);
    const next=await work();
    if(next.counter===before.counter)throw Error(id+" "+kind+" "+next.message.text);
    return next;
  }
  const path=async(...moves)=>{for(const args of moves)await operate(...args)};
  return {browser,p,errors,button,click,shot,settle,work,goto,take,contact,stroke,operate,path,params,phone,bare,patrol,tickets};
}
