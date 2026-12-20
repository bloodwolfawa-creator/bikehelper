import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,take,stroke,operate,path}=await garage("stand-shots");
const snapshot=()=>p.evaluate(()=>JSON.stringify([lab.history.length,lab.s,lab.f,lab.cursor,lab.config.tune]));
const probe=async name=>{
  await click(name);
  await p.waitForFunction(()=>!document.querySelector(".pt-controls [role=status] span").textContent.includes("…"));
  return p.locator(".pt-controls [role=status] span").innerText();
};
const personal=async()=>{
  await click("本车上架");await settle();
  assert(await p.evaluate(()=>service.call.personal));
};
async function selectPart(key){
  // Hit a projected, visible piece of geometry on the actual trial bicycle.
  const result=await p.evaluate(key=>{
    const b=window.lab,c=b.canvas.getBoundingClientRect(),as=b.body.wheels.anchors;
    const item=b.body.items.find(({anchor,unit})=>{
      if(key==="cassette")return anchor.partId.startsWith("cassette")||unit.id.startsWith("cassette");
      return as.some(a=>a.partId===anchor.partId&&a.role==="tyre"&&a.wheel===key);
    });
    if(!item)return {reason:"not found",wheels:as.slice(0,5)};
    const box=item.unit.box,id=item.anchor.partId,mesh=item.unit.mesh;
    const pos=box.min.clone(),center=box.min.clone().lerp(box.max,.5);
    const offsets=key==="cassette"?[.2,.4,.7,.9,0]:[.992,.974,.935,.901];
    for(const r of offsets)for(let i=0;i<32;i++){
      const angle=i/16*Math.PI;
      pos.copy(center);pos.x+=r*Math.cos(angle)*(box.max.x-center.x);pos.y+=r*Math.sin(angle)*(box.max.y-center.y);
      pos.applyMatrix4(mesh.matrixWorld).project(b.camera);
      const x=c.width*(1+pos.x)/2,y=c.height*(1-pos.y)/2;
      if(x<0||x>c.width||y<0||y>c.height||document.elementFromPoint(c.left+x,c.top+y)!==b.canvas)continue;
      const hit=b.pick(x,y);
      if(hit===id||hit===item.unit.id)return {point:[c.left+x,c.top+y],hit};
    }
    return {id,reason:"no reachable triangles"};
  },key);
  assert(result.point,JSON.stringify(result));
  await p.mouse.click(...result.point);await settle();
  await p.locator(".v5-part-action").waitFor();
}
try{
  await goto();await click("试骑");await click("开始试骑");
  await p.waitForFunction(()=>lab.f.x>2.75);await click("暂停");await click("车库");await settle();
  const original=await snapshot();await personal();await shot("personal");
  assert.equal(await p.locator(".pt-pins button:visible").count(),11);
  for(const [name,key,range] of [["捏刹把","rearPull",1],["压前叉","front",60],["压后胆","rear",120],["推拉车头","front",60]]){
    const target=await button(name).boundingBox(),x=target.x+target.width/2,y=target.y+target.height/2;
    const value=()=>p.evaluate(key=>lab.f[key],key);
    const push=n=>name==="推拉车头"?p.mouse.move(x+n,y,{steps:4}):p.mouse.move(x,y+n,{steps:4});
    await p.mouse.move(x,y);await p.mouse.down();await push(30);await settle();
    const low=await value();await push(85);await settle();
    const high=await value();assert(high>low&&low>0&&high<=range,[name,low,high]);
    if(name==="压前叉")await shot("hand-fork");
    assert(await p.locator(".pt-actions .v5-cta").isDisabled());
    await p.mouse.up();
    await p.waitForFunction(()=>!document.querySelector(".pt-controls [role=status] span").textContent.includes("…"));
    assert.equal(await value(),0);
    console.log(name,low.toFixed(3),high.toFixed(3),"released");
  }
  await probe("摇飞轮");
  await click("试座高");await p.waitForFunction(()=>lab.seatCheck===true);await settle();await shot("check-seat");
  await p.waitForFunction(()=>lab.seatCheck===false);
  assert.match(await p.locator(".pt-controls [role=status] span").innerText(),/座高/);
  await click("调座高");assert((await work()).live);await click("返回维修车库");
  await probe("压后胆");await probe("压前叉");
  const dial=await probe("测胎压");assert.match(dial,/前胎 1\.9 bar · 后胎 1\.9 bar/);
  await probe("捏刹把");await probe("推摇轮轴");await probe("推拉车头");
  const target=await button("转曲柄").boundingBox();
  await p.mouse.move(target.x+target.width/2,target.y+target.height/2);await p.mouse.down();
  await p.waitForTimeout(1520);await shot("crank");
  assert(await button("拿工具调校").isDisabled(),"held crank stopped");
  await p.mouse.up();await p.waitForFunction(()=>!service.call.line.includes("…"));
  await probe("拨后轮");await probe("拨后挡");
  await click("试骑");assert.equal(await snapshot(),original);
  await click("返回上架检查");await settle();await click("结束本车检查");assert.equal(await snapshot(),original);
  await personal();await probe("拨后挡");await click("调后拨");await settle();
  await path(["paddle","down"],["gauge","tap","量规"]);
  for(let i=0;i<3;i++)await operate("barrel","turn");
  await click("保存本车调校");await click("返回维修车库");await settle();
  const rough=await probe("拨后挡");assert.match(rough,/跳齿/);await shot("fault");
  await click("调后拨");await path(["paddle","down"],["gauge","tap","量规"]);
  assert.equal((await work()).v.index,-3);
  for(let i=0;i<3;i++)await operate("barrel","turn","手",-1);
  await path(["paddle","down"],["paddle","up"]);await click("保存本车调校");
  const clear=await probe("拨后挡");assert.match(clear,/链条随动/);
  assert.equal(await p.evaluate(()=>lab.s.index),0);
  await click("结束本车检查");await click("试骑");await settle();
  await selectPart("front");await shot("front");await click("调胎压");await settle();
  assert.equal((await work()).v.targetWheel,1);await click("返回维修车库");
  await click("试骑");await settle();await selectPart("rear");await click("调胎压");await settle();
  assert.equal((await work()).v.targetWheel,2);await click("返回维修车库");
  await click("试骑");await settle();await selectPart("cassette");await click("检修");
  await button("接单拆装卡式飞轮").waitFor();await click("接单拆装卡式飞轮");await settle();
  assert.equal((await work()).job.id,"hg");await click("返回维修车库");
  await p.setViewportSize({width:390,height:844});await settle();await personal();
  await probe("压后胆");await shot("stand-mobile");
  for(const [width,height] of [[390,844],[320,740],[844,390],[768,1024]]){
    await p.setViewportSize({width,height});await settle();
    await shot("stand-"+width);
    if(width<=390){
      const point=await button("摇飞轮").evaluate(el=>{
        const c=el.parentElement.getBoundingClientRect(),r=el.getBoundingClientRect();
        return [Number(el.dataset.anchorX),r.x+r.width/2-c.x,c.width];
      });
      assert(Math.abs(point[0]-point[1])<=point[2]*.35,"cassette label drifted across the front wheel");
    }
    const clipped=await p.locator(".pt-pins button:visible").evaluateAll(nodes=>nodes.filter(el=>{
      const r=el.getBoundingClientRect();
      const text=Array.from(el.childNodes).find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
      const range=document.createRange();range.selectNodeContents(text);
      const box=range.getBoundingClientRect();
      const top=document.querySelector(".pt-header").getBoundingClientRect().bottom;
      const bottom=document.querySelector(".pt-controls").getBoundingClientRect().top;
      return box.left<r.left||box.right>r.right||r.x<-1||r.right>innerWidth+1||r.top<top-1||r.bottom>bottom+1||
        nodes.some(other=>{
          if(other===el)return false;
          const rect=other.getBoundingClientRect();
          return r.left<rect.right-1&&r.right>rect.left+1&&r.top<rect.bottom-1&&r.bottom>rect.top+1;
        });
    }).map(el=>[el.textContent,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(clipped,[],"Clipped inspection labels at "+width+": "+JSON.stringify(clipped));
  }
  await click("结束本车检查");await settle();
  assert.deepEqual(errors,[]);
  console.log("Eleven personal probes and four manual drags, hold to crank, original history, indexing fault and repair, direct hits on both tyres and cassette OK");
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}
finally{await browser.close()}
