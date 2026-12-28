import {sim,specimen,sample,assert,close} from "./sandbox-kit.mjs";
const {railStack,seatPose,seatSpec,seatFrame,datums,settings,ridingSetup,dropLimit,liftResponse,effects}=sim;
let n=0;
for(const road of [true,false])for(const full of [false,true])for(const dropper of [false,true]){
  const d=specimen(road,full),g=datums(d);
  const r=seatSpec(d,dropper),{pin,offset}=seatFrame(g);
  assert(r.minHeight<=0&&r.limit>=0);
  for(let t=-16;t<=16;t+=.5)for(let slide=-19;slide<=19;slide+=2)for(let drop of [0,r.stroke]){
    const post=19;
    const pose=seatPose(g,{post,pitch:t,slide,drop});
    const a=pose.project(-slide-offset[0],10-offset[1]);
    close(sim.length(pose.axis,a),10);
    close(sim.length(pose.axis,pin),Math.abs(post-drop));
    close(sim.length(pose.project(-slide-offset[0],-offset[1]),pose.axis),0);
    n++;
  }
  const {s,w,spin,apply,lift,install}=sample({dropper},d);
  const report=()=>settings(d,ridingSetup(w,s),d.cogs[s.gear]);
  assert(!effects(w,s).stop.some(k=>/座|垫/.test(k)));
  assert(lift("saddle").fault);
  assert(apply("saddle","hand",1,0,"slide").fault);
  const original=report();
  spin("saddleBolt",-1);
  if(dropper){
    assert(apply("saddle","hand",1,0,"rail").fault);
    spin("saddleFrontBolt",-1);
  }
  apply("saddle","hand",1,0,"slide");apply("saddle","hand",1,0,"rail");
  assert.equal(s.pitch,5);assert.equal(s.slide,10);
  assert(report().comX>original.comX);
  assert(lift("saddle").fault);
  spin("saddleBolt",-16);
  if(dropper){
    assert(lift("saddle").fault);
    spin("saddleFrontBolt",-16);lift("upperCradle");
  }
  assert(!lift("saddle").fault);assert(!install("saddle").fault);
  if(dropper){install("upperCradle");install("saddleFrontBolt");spin("saddleFrontBolt",10)}
  install("saddleBolt");spin("saddleBolt",10);
  if(dropper){
    const before=report();
    const low=apply("dropRemote","hand",2);
    assert(s.drop>0,low.message);
    const after=report();assert(before.comY>after.comY&&before.comX<after.comX);
    const limit=dropLimit(d,s,r.stroke,false,false);
    assert(s.drop<=limit.mm&&s.drop<=r.stroke);
    apply("dropRemote","hand",-4);assert.equal(s.drop,0);
    spin("dropAnchor",-1,3);assert(apply("dropRemote","hand",2).fault);assert.equal(s.drop,0);
    spin("postBolt",-2,4);assert(lift("post").fault);
    assert(!lift("dropWire").fault);
    assert(!lift("post").fault);
  }else{
    spin("postBolt",-2,4);apply("post","hand",20);
    assert(s.post>r.limit);
    assert(effects(w,s).stop.some(k=>k.includes("最小插入")));
  }
}
for(const t of [90,120,150,180]){
  const d={...specimen(),seatTube:430,saddle:430+railStack+t+52};
  const spec=seatSpec(d,true);
  assert.equal(spec.stroke,t);
  for(const F of [0,15,72,88,98,185,450,690]){
    let q=0;
    for(let i=0;i<50;i++){
      const h=liftResponse(q,F,t,.05);
      assert(h>=q&&h<=t);
      if(F<100)assert.equal(h,0);
      q=h;n++;
    }
    if(F>=185)assert.equal(q,t);
    assert.equal(liftResponse(q,0,t,2),0);
  }
}
console.log("Seatpost datum, saddle travel, stroke and rail constraints",n);
