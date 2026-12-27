import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const {browser,p,goto,errors,settle,shot}=await garage("v6-tools","free");
p.setDefaultTimeout(19000);
try{
  await goto();
  await p.waitForFunction(()=>!!window.studio?.bench&&!!window.studioStage?.bike);
  const read=()=>p.evaluate(()=>{
    const b=studioStage.bike,c=b.rearWheel,idx=studio.bench.s.gear;
    const rows={};
    b.root.traverse(o=>{
      if(o.name==="chain.plates")rows.chain=o.material.color.getHex();
      if(o.userData.tooth===idx)rows.sprocket=o.geometry.uuid;
      if(o.userData.socket&&o.parent.userData.part==="faceBolt1")rows.socket=o.geometry.uuid;
    });
    return {...rows,rotor:c.track.scale.z,thick:c.linings[1].scale.z,tread:c.treads.scale.y,piston:c.pistons[1].position.z};
  });
  const original=await read();
  assert(original.chain&&original.socket&&original.sprocket);
  await p.evaluate(()=>studio.bench.bringIn(1));await settle();
  const used=await read();
  assert.notEqual(used.chain,original.chain);
  assert.notEqual(used.sprocket,original.sprocket);
  assert(used.tread<original.tread&&used.rotor<.88&&used.thick<.28&&Math.abs(used.piston)>1);
  for(const [tool,id] of [
    ["chainGauge","chain"],["breaker","chain"],["tension","frontSpoke12"],["bleed","rearCaliper"],
    ["hangerGauge","hanger"],["piston","rearCaliper"],["thermometer","frontRotor"],["sealant","frontTyre"],
    ["patch","rearTyre"],["insert","face"],["oil","chain"],["wash","chain"],["pullBolt","faceBolt1"],
    ["socket","lockring"],["star","rearDiscBolt0"],["torque","frontCaliper0"],["pliers","quickLink"],
    ["lever","rearTyre"],["nipple","rearNipple3"],["whip","cassette"],["preload","preload"],["shockPump","airValve"],
    ["pump","frontValve"],["gauge","rearValve"],["driver","H"],["press","frontBearingR"],
    ["puller","rearBearingL"],["wrench","rightPedal"],["bb","leftCup"],["hex","stemPinch0"],
    ["grease","postBolt"],["leakTest","rearTyre"]
  ]){
    await p.evaluate(([t,id])=>{
      const b=studio.bench;b.take(t==="piston"?"spreader":t);b.select(id,true);
    },[tool,id]);await settle();
    const result=await p.evaluate(()=>{
      const {tools,modelRoot,camera}=studioStage,b=studio.bench;
      const q=tools.point(b.selected).project(camera),h=tools.handle;
      let bad=0,meshes=0;
      h.traverseVisible(o=>{
        if(o.isMesh)meshes++;
        if(!o.matrixWorld.elements.every(Number.isFinite))bad++;
      });
      return {q:q.toArray(),bad,meshes,id:b.selected};
    });
    assert(result.q.every(n=>Number.isFinite(n)&&Math.abs(n)<1)&&!result.bad&&result.meshes>0&&result.id===id,tool+" "+JSON.stringify(result));
    if(["chainGauge","breaker","tension","bleed","hangerGauge","piston","thermometer","sealant","oil","whip"].includes(tool))await shot(tool);
  }
  await p.evaluate(()=>{studio.bench.resetSelection();studio.bench.take("hand");studio.bench.undo()});
  await settle();assert.deepEqual(await read(),original);
  await p.evaluate(()=>{studio.bench.bringIn(2);studio.bench.select("faceBolt1",true)});
  await settle();assert.notEqual((await read()).socket,original.socket);await shot("stripped");
  await p.evaluate(()=>{studio.bench.undo();studio.bench.resetSelection()});await settle();
  assert.deepEqual(await read(),original);
  assert.deepEqual(errors,[]);
  console.log("32 distinct contacts, wear profiles, pistons, friction material, screw socket, tyre and restoration OK");
}catch(e){console.log(errors);await shot("failure");throw e}finally{await browser.close()}
