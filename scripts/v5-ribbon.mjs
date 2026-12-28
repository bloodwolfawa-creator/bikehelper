import {build} from "esbuild";
import {sim,sample,specimen,assert} from "./sandbox-kit.mjs";
const {outputFiles}=await build({stdin:{contents:'export {Drawing} from "./src/v5/design/art";export {drop} from "./src/v5/design/ribbon"',resolveDir:process.cwd()},bundle:true,write:false,format:"esm"});
const {Drawing,drop}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
let count=0,short=1e5,long=0,worst=0;
for(let w=280;w<=960;w+=20){
  const m=new Drawing({canvas:{clientWidth:1366,clientHeight:820},scene:{environment:null}});
  m.finishes();const handle=m.group(m.root);
  const tapes=[-1,1].map(s=>drop(m,handle,m.group(handle),s*w/2));
  for(const t of tapes){
    const g=t.strip.geometry;
    const initial=g.attributes.position.array.slice();
    short=Math.min(short,t.total);long=Math.max(long,t.total);
    for(const f of [1,.72,.5,.15,.055,0,.25,.82,1]){
      t.set(f);count++;
      const real=t.centreline.slice(1).reduce((v,p,i)=>v+p.distanceTo(t.centreline[i]),0);
      const drift=Math.abs(real/t.total-1);
      worst=Math.max(worst,drift);
      assert(g.boundingSphere.radius>35&&Number.isFinite(real));
      if(f===1)assert.deepEqual(g.attributes.position.array,initial);
      assert.equal(t.finish.visible,f===1);
    }
  }
  assert(Math.abs(tapes[0].total-tapes[1].total)<.005);
}
console.log({count,short,long,worst});
assert(long<=2160&&short>900&&worst<.009);
for(const hand of ["left","right"]){
  const {s,w,apply,install,lift,spin}=sample({},specimen(true,false,26));
  const i=+(hand==="right"),key=i?"rear":"front";
  const grip=hand+"Grip",plug=hand+"Plug",hood=key+"Hood",bolt=key+"LeverBolt";
  const fail=r=>assert(r.fault,JSON.stringify(r)),ok=r=>assert(!r.fault,JSON.stringify(r));
  fail(lift(grip));fail(lift(hood));fail(lift(plug));fail(spin(bolt,-3,5));
  ok(apply(hood,"hand",1));
  ok(lift(hood));ok(install(hood));ok(spin(bolt,-2,5));ok(spin(bolt,2,5));
  ok(apply(hood,"hand",-1));fail(spin(bolt,-2,5));
  fail(apply(grip,"hand",-5));assert.equal(s.wrap[i],.055);
  ok(spin(plug+"Bolt",-2,3));ok(lift(plug));assert(sim.effects(w,s).stop.length);
  ok(apply(grip,"hand",-1));ok(lift(grip));ok(install(grip));
  ok(apply(grip,"hand",2));ok(install(plug));ok(spin(plug+"Bolt",2,3));
  ok(apply(grip,"hand",2));assert.equal(s.wrap[i],1);
  assert.deepEqual(sim.effects(w,s).stop,[]);
  assert.deepEqual(s.tray,{});
}
