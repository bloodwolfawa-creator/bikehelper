import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";

const {p,goto,browser,click,settle,shot,errors,phone}=await garage(process.argv.includes("--mobile")?"v6-key-phone":"v6-key","free");
p.setDefaultTimeout(25000);
const wait=async()=>{await settle();await settle()};
const engage=async(id,tool,size)=>{
  await p.evaluate(([id,tool,size])=>{
    const b=studio.bench;b.take(tool);b.size(size);b.select(id,true);
  },[id,tool,size]);await wait();
  const sample=await p.evaluate(([id,tool,size])=>{
    const v=studioStage,h=v.tools.handle,m=v.bike,o=m.items.get(id);
    const nodes=[];h.traverseVisible(o=>{if(o.name==="bit")nodes.push(o)});
    if(nodes.length!==1)return [nodes.length,"number of bits"];
    const point=n=>o.worldToLocal(n.getWorldPosition(o.position.clone()));
    const socket=o.children.find(q=>q.userData.socket).userData.socket;
    const q=nodes[0],tip=point(h),a=point(q);
    const r=o.getWorldQuaternion(o.quaternion.clone()).angleTo(q.getWorldQuaternion(o.quaternion.clone()));
    const fit=size<=socket.size&&socket.type===(tool==="torque"?"hex":tool);
    const z=fit?socket.seat:socket.top;
    const p=q.geometry.attributes.position;
    let low=Infinity,high=-Infinity;
    for(let i=0;i<p.count;i++){
      const w=o.worldToLocal(o.position.clone().fromBufferAttribute(p,i).applyMatrix4(q.matrixWorld));
      low=Math.min(low,w.z);high=Math.max(high,w.z);
    }
    return [r,Math.hypot(tip.x,tip.y,tip.z-z),Math.hypot(a.x,a.y),Math.abs(low-z),Math.max(0,socket.top-high)];
  },[id,tool,size]);
  assert(sample.every(k=>k<.002),id+" "+tool+" "+JSON.stringify(sample));
};
try{
  if(phone)await p.setViewportSize({width:390,height:844});
  await goto();await wait();
  await engage("frontAxle","hex",6);await shot("axle");
  await engage("frontAxle","hex",8);
  await engage("frontDiscBolt0","star",25);await shot("rotor");
  await engage("capBolt","torque",5);await shot("cap");
  await engage("upperBolt","hex",3);await shot("guide-bolt");
  await engage("lowerBolt","torque",3);
  await engage("clamp","hex",4);await shot("clamp");
  for(const id of ["H","L","B"]){
    await engage(id,"driver",2);
    const stroke=async t=>{await p.evaluate(([id,t])=>studio.bench.stroke(id,t),[id,t]);await wait()};
    const pose=()=>p.evaluate(id=>{
      const o=studioStage.bike.items.get(id);
      return [o.position.toArray(),o.quaternion.toArray()];
    },id);
    const [x,q]=await pose();await stroke(.25);
    const [m,r]=await pose();const dist=a=>a.reduce((s,v,i)=>s+(v-x[i])**2,0)**.5;
    assert(Math.abs(dist(m)-.1375)<.001,id+" thread pitch");
    assert(Math.abs(Math.abs(q.reduce((s,v,i)=>s+v*r[i],0))-Math.SQRT1_2)<.0001,id+" thread angle");
    await engage(id,"driver",2);if(id==="L")await shot("limits");
    await stroke(-.25);assert(dist((await pose())[0])<.001);
  }
  await p.evaluate(()=>{studio.bench.take("hand");studio.bench.resetSelection()});await wait();
  await click("多级分解");await wait();
  await p.getByLabel("分解总成").selectOption("shift");await wait();
  const check=await p.evaluate(()=>{
    const c=studioStage.plate;
    return ["upperBolt","lowerBolt"].map(id=>{
      const o=c.units.get(id);return [o.axis.z,o.push.initial.z,o.push.offset.z];
    });
  });
  assert(check.every(([axis,initial,z])=>axis<-.999&&initial<-18&&z<-120));
  await shot("assembly");
  for(const [id,level] of [["upperPulley",3],["upperPulley",4],["derailleur",4],["cage",4],["clamp",4]]){
    await p.evaluate(([k,l])=>studio.bench.exploded.focus(k,l),[id,level]);await wait();await shot(id+level);
  }
  assert.deepEqual(errors,[]);
  console.log("Mesh contact, seat depth, oversized bit, upper and lower pulley bolts, H/L/B and 3D assembly passed",phone);
}catch(e){await shot("failure").catch(()=>{});console.log(errors);throw e}finally{await browser.close()}
