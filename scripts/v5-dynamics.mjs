import assert from "node:assert/strict";
import {build} from "esbuild";
const {outputFiles}=await build({stdin:{contents:["physics","design/analysis","design/geometry","design/project","design/mechanisms"].map(p=>'export * from "./src/v5/'+p+'"').join(";"),resolveDir:process.cwd()},bundle:true,format:"esm",write:false});
const sim=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const {defaults,datums,length,linkage,starting,review,validValue,checked,gearR,tensioner,cogZ,
  Trial,parseCogs,hydraulic,ratchet,bearing,damper,roller,settings,parameters,roadPose,combinedCentre,autoSize}=sim;
const close=(a,b,eps=.0001)=>assert(Math.abs(a-b)<eps,[a,b]);
function specimen(road=false,soft=true,width=58,rim=622){
  return starting({config:{s:{...defaults,road,soft,width},fit:{crank:170,stem:60,rise:5,saddle:700},
    plan:{family:"测试车",kit:{cargo:{},parts:{}},slots:{"slot.wheelset":rim===584?"wheelset_275_qr_tube":"wheelset_29_boost_ta_tube","slot.drivetrain_rear":"many"}}}});
}
for(const d of [specimen(),specimen(false,false,58,584),specimen(true,false,28),specimen(true,false,38),specimen(false,false)]){
  const g=datums(d),k=linkage(d);
  assert.deepEqual(review(d).issues,[]);
  assert.deepEqual(checked(d),d);
  close((g.front[0]-g.top[0])*Math.sin(g.head)-(g.top[1]-g.r)*Math.cos(g.head),d.offset);
  for(let t=0;t<=(d.suspension==="full"?120:0);t++){
    const u=k.sample(t);
    close(length(u.tip,u.joint),k.link);
    close(length(u.tip,g.axis),d.rocker);
    close(length(u.x,g.pivot),length(g.rear,g.pivot));
    assert(u.closed&&u.ratio>0);
    for(const [i,n] of d.cogs.entries()){
      const {path,slack}=tensioner(d,g,u.x,n,cogZ(i,d.cogs.length));
      close(slack,0,.12);
      const pulley=d.cogs.length===12&&d.cogs[0]===10&&d.cogs.at(-1)>=45?13:d.cogs.at(-1)<=34?11:12;
      close(length(path[1],path[2]),gearR(n)+gearR(pulley)+10);
      close(path[2][3],-gearR(pulley));close(path[3][3],gearR(pulley));
      close(length(path[2],path[3]),114);
    }
  }
  const test=new Trial(d,defaults);
  for(let i=0;i<460;i++){
    test.tick(1/60);
    const q=roadPose(d,test.f,test.s,test.k);
    close((Math.sin(q.pitch)*(q.front[0]-q.rear[0])+Math.cos(q.pitch)*(q.front[1]-q.rear[1]))/1000,test.f.frontY-test.f.rearY);
    close(test.f.frontLoad+test.f.rearLoad,(test.s.mass+test.s.body)*9.81);
    assert(Object.values(test.f).every(x=>typeof x==="boolean"||Number.isFinite(x)));
  }
}
const d=specimen(),p=parameters(defaults,d,"brake",24);
assert(checked({...d,cogs:[24,18]})===undefined&&checked({...d,links:107})===undefined);
assert(!parseCogs("11 11")&&!parseCogs("0 -21 60")&&!parseCogs("12,32.5"));
assert.deepEqual(parseCogs("10、12 24，36"),[10,12,24,36]);
assert.equal(validValue("links",131),132);
assert(!review({...d,wheelbase:830}).closed);
assert(!review({...d,spokes:16,cross:3}).closed);
assert(!review({...d,rack:"post",rackY:77}).closed);
assert(review({...d,links:d.links-14}).issues.some(v=>v.zone==="drive"));
assert(checked({...d,bar:Infinity})===undefined);
const bags={...d,rack:"stay",load:18,balance:100};
const cg=combinedCentre(settings(bags,defaults,24));
assert(cg.x<combinedCentre(settings({...bags,frontLoad:100},defaults,24)).x&&cg.z>0);
assert(gearR(45)>gearR(30));
const shift=new Trial(d,defaults);shift.rolling=true;shift.target(0);shift.target(11);shift.tick(5);
assert.equal(shift.f.cog,51);shift.target(0);shift.tick(9);assert.equal(shift.f.cog,10);
const slack=new Trial({...d,links:d.links+30},defaults);
assert(slack.s.slip>.5);
const air=hydraulic(1.5,{...p,wear:395});
const good=hydraulic(1.5,p);
assert(good.pressure>air.pressure&&air.volume<395&&good.remaining===0);
close(good.pressure,p.force*3.8/(Math.PI*25));
close(hydraulic(1.5,{...p,force:0}).pressure,0);
assert(ratchet(1,{...p,drive:true,wear:95}).slip);
assert(!ratchet(1,{...p,drive:true,wear:0}).slip);
const shock=parameters(defaults,d,"shock",24);
assert(damper(1.9,shock).pressure>damper(0,shock).pressure);
for(let i=0;i<=560;i++){
  const t=i/70,a=damper(t,shock),b=bearing(t,{...p,force:540,wear:5}),h=ratchet(t,p);
  assert(a.resistance*a.velocity<=0);
  close(b.loads.reduce((acc,x,j)=>acc+x*Math.sin(j*Math.PI*2/11+b.cage),0),540,.02);
  close(b.cage*b.pitchR,-b.spin*b.ballR);
  assert(h.radius>=68.39&&h.radius<=74.31);
  for(const n of [9,10,11,12,25,51,60]){
    const c=roller(t,{...p,cog:n,wear:i%4});
    for(let j=-5;j<=c.count+3;j++)close(length(c.at(j),c.at(j+1)),c.elongated);
  }
}
let seed=585;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
for(let i=0;i<800;i++){
  const raw={...d};
  for(const [k,[,min,max]] of Object.entries(sim.fields))raw[k]=validValue(k,min+random()*(max-min));
  const sample=autoSize(raw),check=review(sample);
  assert(checked(sample));
  assert(!/NaN|Infinity/.test(JSON.stringify(check)));
  const trial=new Trial(sample,defaults);
  trial.tick(.12);
  assert(Object.values(trial.f).every(x=>typeof x==="boolean"||Number.isFinite(x)));
}
console.log("Dimensions, all gears over full travel, static and dynamic loads, 5 cutaways, 800 seeded designs OK");
