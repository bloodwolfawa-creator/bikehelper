// Assembly and return invariants, not collision or real-world fit certification.
import assert from "node:assert/strict";
import { createServer } from "vite";
const server=await createServer({server:{middlewareMode:true,ws:false}, optimizeDeps:{noDiscovery:true,include:[]}});
const load=name=>server.ssrLoadModule("/src/"+name+".ts");
try{
  const {SwappableSlotRegistry,defaultSelection}=await load("data/assembly");
  const {garageSelection}=await load("v4/integration/garage");
  const {loadBody}=await load("v4/integration/body");
  const {createHead}=await load("assets/head/geometry/index");
  const {Motion}=await load("v4/integration/motion");
  const {planBike}=await load("v4/integration/plan");
  const {compose}=await load("v4/foundation/frame");
  let builds=0,rejected=0,poses=0,maxError=0;
  const linked={drive:0,front:0,rear:0,multi:0,double:0};
  const all=SwappableSlotRegistry.reduce((rows,s)=>rows.flatMap(row=>
    s.variants.map(v=>({...row,[s.slotId]:v.variantId}))),[{}]);
  assert.equal(all.length,432);
  const byFork=new Map();
  try{
    for(const selection of all){
      if(!garageSelection(selection)){
        assert.equal(selection["slot.drivetrain_rear"],"single_speed_kit");
        assert.equal(selection["slot.drivetrain_front"],"crankset_2x_36_26t");
        rejected++;continue;
      }
      const fork=selection["slot.fork"];
      if(!byFork.has(fork))byFork.set(fork,await createHead("low",{...defaultSelection,"slot.fork":fork}));
      const head=byFork.get(fork);
      const body=await loadBody(selection,new AbortController().signal,head,"low");
      try{
        const motion=new Motion(body);
        assert.ok(body.drive.supported&&body.drive.canFeed,"drive rejected a valid configuration");
        const links=body.items.filter(i=>i.unit.id.startsWith("chain_")&&i.unit.mesh.isInstancedMesh)
          .map(i=>i.unit.mesh.instanceMatrix.array);
        assert.equal(links.length,4);
        let closed;
        linked.drive++;
        const g=body.drive.gearing;
        const single=selection["slot.drivetrain_rear"]==="single_speed_kit";
        const double=selection["slot.drivetrain_front"]==="crankset_2x_36_26t";
        assert.equal(g.options.length,single?1:selection["slot.drivetrain_rear"].includes("12s")?12:11);
        assert.deepEqual(g.rings,double?[36,26]:[32]);
        assert.equal(body.drivetrain.units.some(u=>u.id.includes("shifter")),false,"duplicate control");
        if(!single)linked.multi++;
        if(double)linked.double++;
        let zero;
        for(const progress of [0,.15,.258,.35,.5,1,.5,.35,.258,.15,0]){
          const {frame,offsets,visible}=planBike({...head.frame,progress,level:"assembly",selectedId:null},body,"");
          const pose=motion.sample(frame,offsets,0,false,{angleDeg:0,compressionMm:0},false);
          const {world}=compose(pose.presented,{explode:()=>pose.explode,motion:pose.motion});
          body.display(world,visible,"");
          pose.displayChain();
          pose.commit();
          if(!zero){
            for(const side of ["front","rear"]){
              assert.ok(motion.brake[side].chain,side+" brake not bound");
              linked[side]++;
            }
            zero=world;
            closed=links.map(row=>row.slice());
          }
          for(const [id,matrix] of world){
            assert.ok(matrix.elements.every(Number.isFinite),id);
            if(!progress)maxError=Math.max(maxError,...matrix.elements.map((x,i)=>Math.abs(x-zero.get(id).elements[i])));
          }
          for(const [i,row] of links.entries()){
            assert.ok(row.every(Number.isFinite));
            if(!progress)assert.deepEqual(row,closed[i],"unseated chain at zero");
          }
          if(progress===.258){
            const [rollers,pins]=links.slice(2);
            let loose=0;
            for(let k=12;k<pins.length;k+=16)
              if(Math.hypot(...[0,1,2].map(j=>pins[k+j]-rollers[k+j]))>.001)loose++;
            assert.equal(loose,2);
          }
          poses++;
        }
        assert.ok(maxError<1e-7,"return error "+maxError);
        if(++builds%60===0)console.log({builds,rejected,poses,maxError});
      }catch(e){console.error(selection);throw e}
      finally{body.close()}
    }
  }finally {for(const h of byFork.values())h.release()}
  assert.equal(builds,360);assert.equal(rejected,72);
  assert.deepEqual(linked,{drive:360,front:360,rear:360,multi:288,double:144});
  console.log({builds,rejected,poses,maxError,linked});
}finally{await server.close()}
