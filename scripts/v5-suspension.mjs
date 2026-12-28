import {sim,specimen,sample,assert,close} from "./sandbox-kit.mjs";
const {HandLoad,Trial,linkage,damper,dampers,spring,shockGas,airCan,rigidLoad,telescopic,parameters,ridingSetup}=sim;
let n=0;
for(const coil of [false,true]){
  const {w,s,apply}=sample({coil});
  const hand=(side,amount=1)=>{
    const h=new HandLoad();h.step(w,s,2,side,amount);return h;
  };
  const trial=()=>new Trial(w.d,ridingSetup(w,s));
  const d=w.d,st=trial(),stroke=coil?100:120;
  close(st.s.forkMM,stroke);
  const v=hand("front").front.q,sag=st.f.front;
  close(spring(v,st.s.frontDamper,false,coil,stroke,s.front.preload),475,.25);
  assert(v>.023&&v<.059&&sag>14&&sag<37);
  assert(!apply("forkLock").fault);assert(s.front.locked);
  assert(hand("front").front.q<.0015&&trial().f.front<1.5);
  assert(!apply("forkLock","hand",-1).fault);assert(!s.front.locked);
  const release=()=>{
    const h=hand("front");h.step(w,s,.045);return h.front.q;
  };
  assert(!apply("forkRebound","hand",9).fault);
  const slow=release(),rear=s.rear.rebound;
  assert(!apply("forkRebound","hand",-14).fault);
  assert(release()<slow&&s.rear.rebound===rear);
  assert(!apply("shockRebound","hand",6).fault);
  assert(s.front.rebound===0&&s.rear.rebound>rear);
  close(trial().s.rearDamper.rebound,s.rear.rebound);
  const h=hand("rear"),curve=linkage(d),at=curve.sample(h.rear.q*1000);
  close(shockGas(at.compression/1000,st.s.rearDamper).load*at.ratio,605,.55);
  const initial=parameters(st.s,d,"shock",24);
  for(const psi of [0,55,76,135,240,340])for(const locked of [false,true]){
    const valve={...dampers,psi,locked};
    let previous=0;
    for(let j=0;j<=240;j++){
      const f=telescopic(j*1.9/240,{...initial,air:psi,fork:coil?"coil":"air",valve,force:stroke,clearance:6});
      assert(f.load>=previous-.0001&&f.resistance*f.velocity<=0);
      close(f.load,spring(f.x/1000,valve,false,coil,stroke,6));
      assert(f.x>=0&&f.x<=(locked?1.5:stroke));previous=f.load;
      if(!coil&&!locked&&!psi)close(f.load,0);
      n++;
    }
  }
  if(coil){
    assert(!w.parts.has("airValve"));assert(w.parts.has("forkPreload"));
    assert(!apply("forkPreload","hand",6).fault);close(s.front.preload,8);
    close(hand("front").front.q,v-.006);close(trial().f.front,sag-6,.01);
    assert(apply("fork","shockPump",3).fault);
  }else{
    assert(!w.parts.has("forkPreload"));assert(w.parts.has("airValve"));
    assert(!apply("airValve","hand",10).fault);close(hand("front").front.q,.12);
    assert(!apply("airValve","shockPump",13).fault);assert(hand("front").front.q<v);
    assert(trial().f.front<sag);
  }
  const rest=hand("front");rest.step(w,s,3);close(rest.front.q,0);
}
for(const psi of [0,40,120,170,260,340])for(let j=0;j<=460;j++){
  const p={...parameters(sim.defaults,specimen(),"shock",24),shaftMM:67,force:67,air:psi};
  const f=damper(j*3.8/460,p),d={...dampers,psi},top=shockGas(f.x/1000,d);
  close(f.load,top.load);
  close(f.floating*airCan.bore**2,f.x*airCan.rod**2);
  assert(f.floating<=14&&f.velocity*f.resistance<=0&&f.pressure>=0&&Number.isFinite(f.load));
  if(!psi)close(f.load+f.pressure,0);
  assert(-91-f.floating-4>-115&&-91-f.floating+4+f.x< -28);
  n++;
}
const {w,s}=sample({},specimen(true,false,28));
const g=sim.datums(w.d),p=parameters(w.base,w.d,"shock",24);
const mount={rise:g.crown[1]-g.front[1],reach:g.front[0]-g.crown[0],head:g.head,span:sim.length(g.top,g.crown),quick:false};
for(const weight of [0,240,600,1100])for(let j=0;j<200;j++){
  const f=rigidLoad(j*.02,{...p,mount,force:weight,wear:540});
  close(f.upper+f.lower,weight*Math.cos(g.head)-f.brake*Math.sin(g.head));
  close(f.upper*mount.span+1000*f.moment,0);
  close(f.axial**2+(f.upper+f.lower)**2,weight**2+f.brake**2,.01);n++;
}
const locked=new HandLoad();locked.step(w,s,.5,"front",1.6);close(locked.front.q,0);
console.log("Front/rear controls, force, volume, linkage, full stroke, rebound and rigid steering reactions OK",n);
