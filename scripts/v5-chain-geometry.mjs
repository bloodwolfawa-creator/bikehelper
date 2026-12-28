import {sim,sample,specimen,assert,close} from "./sandbox-kit.mjs";
function baseFor(f){
  const plan=sim.factory(f),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700};
  const d=sim.starting({config:{s,plan,fit}}),w=sim.mountedWorld(plan,d,s);
  return {plan,s:sim.fresh(w),w};
}
const {linkSize,datums,chainPath,runLength,brokenRun,pitch,looseChain,cogZ,uncoupled}=sim;
let paths=0,clearance=Infinity;
for(const f of sim.families){
  const {w}=baseFor(f),{d}=w,g=datums(d),size=linkSize(d.cogs.length);
  assert(size.outer>size.inner+size.wall&&size.outer+size.wall/2<size.pin/2);
  assert(size.roller<size.inside);
  const coil=looseChain(d.links,pitch,[0,0],65);
  assert.equal(coil.length,d.links);
  for(let i=1;i<coil.length;i++)close(runLength([coil[i-1],coil[i]]),pitch);
  close(runLength(coil),(d.links-1)*pitch);
  for(const [i,n] of d.cogs.entries()){
    const base=chainPath(d,g.bb,g.rear,n,-68,cogZ(i,d.cogs.length));
    for(const path of [base,[base[0],...base.slice(2)],base.slice(0,2)]){
      const c=brokenRun(path,d.links,pitch,d.width);
      close(runLength(c),(d.links-1)*pitch);
      assert(c.every(([x,y,z])=>Number.isFinite(x+y+z)&&y>=4.29));
      if(path===base)for(const [x,y,z] of c){
        const q=Math.hypot(x-g.rear[0],y-g.rear[1])-g.r+d.width/2;
        const gap=Math.hypot(q,z)-d.width/2-size.pin/2;
        clearance=Math.min(clearance,gap);assert(gap>0,f+" "+gap);
      }
      paths++;
    }
  }
}
for(const n of [1,8,9,10,11,12]){
  const d=specimen();d.cogs=Array.from({length:n},(_,i)=>11+2*i);
  const {s,w,apply,lift,install}=sample({},d);
  const lock=t=>apply("quickLink","pliers",t);
  assert(apply("quickLink","breaker").fault);assert(!s.cut);
  lock(-.2);assert(!s.open);
  for(let i=0;i<4;i++){
    assert(!lock(-1).fault);assert(s.open&&uncoupled(w,s));
    assert(!lift("quickLink").fault);assert(lock(1).fault);assert(!install("quickLink").fault);
    assert(!lock(1).fault);assert(!s.open&&!uncoupled(w,s));
  }
  assert.equal(s.life.clips,n===1||n>=10?1:4);
  if(n===1||n>=10){
    lock(-1);apply("quickLink","hand");lock(1);lock(-1);apply("quickLink","hand");assert(s.staged&&lock(1).fault&&s.open);
    assert.equal(s.life.clips,0);
  }
}
{
  const {s,apply,lift,install}=sample();
  apply("chain","breaker");assert(!s.open&&s.cut);
  assert(!lift("chain").fault);assert(!install("chain").fault);
  assert(!s.open&&s.cut);
  assert(!apply("quickLink","pliers",-1).fault);assert(s.open&&s.cut);
  assert(apply("quickLink","pliers",1).fault);
}
console.log("Chain shapes, pitch, clearance (mm), lock life, cut and tray OK",paths,clearance);
