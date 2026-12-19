import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const file=pathToFileURL(resolve("dist-preview/BikeHelper-V5.html")).href;
const dir=process.env.V4_SCREENSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
  args:process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const errors=[];
const near=(a,b,msg,eps=.0002)=>assert.ok(Math.abs(a-b)<eps,msg+" "+a+" vs "+b);
try{
  const page=await browser.newPage({viewport:{width:1366,height:820},offline:true});
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  const slider=(name,value)=>page.getByRole("slider",{name,exact:true}).fill(String(value));
  const snap=async name=>{if(dir)await page.screenshot({path:resolve(dir,"fork-ground-"+name+".png")})};
  await page.goto(file+"?test&structure");
  await page.waitForFunction(()=>window.i1?.body&&!window.i1.busy);
  await click("踩踏与换挡");
  // Read the rendered matrices. A spinning square box would give false ground motion.
  const measure=()=>page.evaluate(()=>{
    const b=window.i1;
    const tyre=side=>{
      const {mesh}=b.body.wheels.units.find(u=>u.mesh.userData.role==="tyre"&&u.mesh.userData.wheel===side);
      const m=mesh.matrixWorld.elements,ny=m[9],weight=Math.sqrt(Math.max(0,1-ny*ny));
      let depth=0;
      for(const part of mesh.children){
        const p=part.geometry.attributes.position;
        for(let i=0;i<p.count;i++)
          depth=Math.max(depth,Math.hypot(p.getX(i),p.getY(i))*weight-p.getZ(i)*ny);
      }
      return {x:m[12],y:m[13],z:m[14],bottom:m[13]-depth,ny,spin:m[0]};
    };
    const shadows=b.scene.children.filter(o=>o.name==="Tyre contact"&&o.visible)
      .map(o=>o.matrixWorld.elements[13]);
    const stem=b.model.units.find(u=>u.id==="stem").mesh.matrixWorld.elements[13];
    return {front:tyre("front"),rear:tyre("rear"),shadows,stem,eye:b.camera.position.toArray()};
  });
  for(const [label,short] of [["气叉","air"],["弹簧叉","coil"]]){
    if(short==="coil"){
      await page.getByText("快速换件与定位",{exact:true}).click();
      await page.getByLabel("前叉",{exact:true}).selectOption("coil_fork_100mm");
      await page.waitForFunction(()=>!window.i1.busy&&window.i1.body.selection["slot.fork"]==="coil_fork_100mm");
    }
    const base=await measure();
    near(base.front.bottom,base.rear.bottom,label+" initial contact");
    assert.equal(base.shadows.length,2);
    const grounded=p=>{
      for(const side of ["front","rear"])near(p[side].bottom,base.rear.bottom,label+" "+side+" tyre");
      for(const axis of ["x","y","z"])near(p.rear[axis],base.rear[axis],label+" rear axle",1e-7);
      assert.equal(p.shadows.length,2);
      p.shadows.forEach((y,i)=>near(y,base.shadows[i],label+" contact shadow"));
      p.eye.forEach((v,i)=>near(v,base.eye[i],label+" camera",1e-7));
    };
    await slider(label+"压缩",30);
    await page.waitForFunction(()=>window.i1.actual.compressionMm===30);
    const half=await measure();
    grounded(half);
    assert.ok(half.stem<base.stem);
    await slider(label+"压缩",60);
    await page.waitForFunction(()=>window.i1.actual.compressionMm===60);
    const loaded=await measure();
    grounded(loaded);
    assert.ok(loaded.stem<half.stem&&loaded.stem<base.stem-.08&&loaded.front.x<base.front.x,label+" fork should dive");
    await snap(short);
    for(const angle of [45,-45,0]){
      await slider("转向角度",angle);
      await page.waitForFunction(a=>window.i1.actual.angleDeg===a,angle);
      const p=await measure();
      grounded(p);
      if(angle)assert.ok(Math.abs(p.front.ny)>.1,"front wheel should tilt");
    }
    await click("演示踩踏");
    let spin=0;
    for(let i=0;i<12;i++){
      await page.evaluate(()=>new Promise(requestAnimationFrame));
      const p=await measure();
      grounded(p);
      near(p.stem,loaded.stem,label+" pitch while pedalling",1e-7);
      spin=Math.max(spin,Math.abs(p.rear.spin-loaded.rear.spin));
    }
    assert.ok(spin>.001,"rear wheel should turn");
    await click("停止踩踏");
    await slider(label+"压缩",0);
    await page.waitForFunction(()=>window.i1.actual.compressionMm===0);
    const reset=await measure();
    grounded(reset);
    near(reset.stem,base.stem,label+" stem reset",1e-7);
    near(reset.front.x,base.front.x,label+" wheelbase reset",1e-7);
    console.log(short,"ground contact, steering, dive, pedalling and reset passed");
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
