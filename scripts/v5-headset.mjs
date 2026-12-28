import {sample,sim,close,assert,specimen} from "./sandbox-kit.mjs";
const {preloaded,travelOf,lockHead,headFit,seatHeight,gapOf,drawOf,orbitRatio,headSupport,capPosition}=sim;
let count=0,residual=0;
for(let gap=0;gap<=75;gap+=3)for(let draw=0;draw<=240;draw+=3){
  const base=preloaded(draw,gap);
  const test={locked:false,retained:draw};
  lockHead(test,draw,true);
  close(travelOf(test,0),draw);
  lockHead(test,0,false);
  close(travelOf(test,0),0);
  close(base.preload,base.upper);close(base.preload,base.lower);
  close(base.play,Math.max(0,gap-draw));
  close(base.topGap+base.baseGap,base.play);
  let before=-Infinity;
  for(const force of [-1000,-600,-150,-1,-.001,0,.001,1,150,475,1000,1200]){
    const f=preloaded(draw,gap,force);
    residual=Math.max(residual,Math.abs(f.lower-f.upper-force));
    close(f.lower-f.upper,force,1e-6);
    assert(f.shift>=before);before=f.shift;
    assert(f.lower>=0&&f.upper>=0&&f.topGap>=0&&f.baseGap>=0);
    if(f.lower)close(f.baseGap,0);
    if(f.upper)close(f.topGap,0);
    if(f.play)close(f.lower*f.upper,0);
    count++;
  }
}
for(const span of [102,131]){
  close(seatHeight(span,true)+headFit.upper.depth/2,.25);
  close(seatHeight(span,false)-headFit.lower.depth/2,-span-.25);
  close(headFit.cover+headFit.spacers.reduce((s,x)=>s+x)+headFit.clamp,headFit.cap);
  close(headFit.cap-headFit.steerer,3);
  for(const upper of [false,true]){
    const b=upper?headFit.upper:headFit.lower;
    assert(b.bore+2*b.ball<b.od);
    assert(orbitRatio(upper)>0&&orbitRatio(upper)<.5);
    assert((b.bore+b.od)*Math.sin(Math.PI/b.count)>2*b.ball);
  }
}
assert.equal(drawOf(1),60);
assert.equal(gapOf(0,0),17);
for(const road of [false,true]){
  const d=specimen(road,!road,road?28:57);
  assert(sim.review({...d,stem:15}).issues.some(i=>i.stop&&i.zone==="cockpit"));
  assert(!sim.review(d).issues.some(i=>i.stop&&i.zone==="cockpit"));
  for(const first of [0,1]){
    const {w,s,spin}=sample({},d);
    const load=headSupport(s).preload;
    assert(load>0);
    spin("capBolt",-.17);
    close(capPosition(w,s),0);close(headSupport(s).preload,load);
    spin("stemPinch"+first,-1,4);close(headSupport(s).preload,load);
    spin("stemPinch"+(1-first),-1,4);close(s.head,0);assert(headSupport(s).play>0);
    spin("capBolt",2);close(s.head,1);
    close(headSupport(s).preload,load);
    spin("stemPinch"+first,3,4);
    spin("capBolt",-.17);close(s.head,1);
    spin("stemPinch"+first,-1,4);close(s.head,0);
    s.life.bolts.capBolt={...sim.blankBolt(),thread:1};
    spin("capBolt",2);close(s.head,0);
  }
}
console.log({count,residual,stack:"IS42/52",retained:"either clamp",loose:"stripped anchor and free stem"});
