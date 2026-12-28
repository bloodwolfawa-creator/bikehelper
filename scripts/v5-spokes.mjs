import {sample,sim,specimen,close,assert} from "./sandbox-kit.mjs";
const {lacing,laceTable,axleSpec,leadMM,engagedTurns,trueing}=sim;
close(leadMM*56,25.4);
const d=specimen();
let builds=0,links=0,solutions=0;
for(const front of [false,true])for(const quick of [false,true])for(const bars of ["flat","drop"]){
  const axle=axleSpec({bars},quick,front);
  for(let n=12;n<=48;n+=4)for(let cross=0;cross<=Math.min(5,n/8);cross++)for(const [rim,depth,width] of [[406,12,20],[559,42,55],[622,32,63],[635,98,31]]){
    const design={...d,bars,cross,spokes:n,rim,depth,width};
    const {cells,reference}=laceTable(design,axle),set=new Set();
    let lateral=0;
    builds++;
    for(let i=0;i<n;i++){
      const q=lacing(design,axle,i);
      const k=(Math.round((q.b-q.a)*n/(2*Math.PI)+i)+n)%n;
      assert(!set.has(k)&&k%2===i%2);set.add(k);
      assert(q.length>100&&q.length<340&&q.projection>0);
      close(q.length,cells[i%4].length);
      assert(q.weave>=0&&q.weave<1);
      const t=3*n/4;
      if(i===t-1||i===t)assert.equal(q.hand,i<t?-1:1);
      if(q.weave){
        const other=lacing(design,axle,(i+q.hand*2+n)%n);
        for(const f of [Math.sin,Math.cos]){
          const xy=x=>sim.spokeCircle*f(x.b)*(1-x.weave)+x.seat*f(x.a)*x.weave;
          close(xy(q),xy(other));
        }
        assert((q.start-other.start)*(q.contact-other.contact)<0);
        close(Math.abs(q.contact-other.contact),2.1);
      }
      lateral+=reference[i%2]*q.bracing;
      links++;
    }
    close(lateral,0);
    const t=Array(n).fill(0),before=trueing(design,axle,t);
    close(before.wobble+before.hop,0);
    for(let i=0;i<2;i++){
      t[i]=.23;
      const up=trueing(design,axle,t);
      assert(up.tension[i]>reference[i]&&up.radial[i]<0);
      assert(up.lateral[i]*cells[i].bracing>0);
      assert(up.tension.some((v,j)=>j!==i&&Math.abs(v-reference[j%2])>.001));
      t[i]=-.23;
      const down=trueing(design,axle,t);
      assert(down.tension[i]<reference[i]);
      close(up.lateral[i]+down.lateral[i],0);
      t[i]=-8;
      const slack=trueing(design,axle,t);
      t[i]=-engagedTurns;
      const free=trueing(design,axle,t);
      close(slack.tension[i]+free.tension[i],0);
      close(slack.wobble,free.wobble);
      close(free.slack[i]-slack.slack[i],(engagedTurns-8)*leadMM);
      t[i]=0;
      solutions+=4;
    }
    const random=Array.from({length:n},(_,i)=>((i*37+43)%13-9)*.43);
    const used=trueing(design,axle,random);
    assert(used.tension.every(v=>Number.isFinite(v)&&v>=0));
    assert(used.lateral.every(Number.isFinite)&&used.radial.every(Number.isFinite));
    for(const [i,v] of used.tension.entries())close(v*used.slack[i],0);
    assert.deepEqual(trueing(design,axle,t),before);
    solutions+=2;
  }
}
for(const sealed of [false,true]){
  const {s,w,lift,spin,apply,install}=sample({sealed});
  const ok=r=>assert(!r.fault,JSON.stringify(r));
  const blocked=r=>assert(r.fault,JSON.stringify(r));
  blocked(lift("frontTape"));
  ok(spin("frontAxle",-10,6));ok(lift("frontWheel"));
  ok(apply("frontValve","hand",10));ok(apply("frontTyre","lever",-1));
  if(!sealed)ok(lift("frontTube"));
  ok(apply("frontTyre","lever",-1));ok(lift("frontTyre"));
  if(sealed){blocked(lift("frontTape"));ok(lift("frontValve"))}
  ok(lift("frontTape"));
  if(sealed)ok(install("frontValve"));
  ok(install("frontTyre"));ok(apply("frontTyre","lever",1));
  if(!sealed)ok(install("frontTube"));
  ok(apply("frontTyre","lever",1));
  blocked(apply("frontValve","pump",12));
  close(s.front.bar,0);assert.equal(s.front.leak>0,!sealed);
  assert(sim.effects(w,s).stop.length>0);
}
console.log({builds,links,solutions});
