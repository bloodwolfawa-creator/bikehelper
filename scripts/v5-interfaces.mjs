import {sim,sample,assert,close} from "./sandbox-kit.mjs";
const {crankKey,crankDrive,bottom:b,pedalBall,pedalRows,footLoads,pedalOrbit,effects,ridingSetup}=sim;
let samples=0,peak=0,loadTests=0;
for(let n=0;n<=1500;n+=5)for(let z=15;z<=105;z++){
  const f=footLoads(n,z);
  close(f.inner+f.outer,n,1e-9);
  peak=Math.max(peak,Math.abs(f.inner*20+f.outer*88-f.moment*1000));
  if(z<20&&n)assert(f.outer<0);
  if(z>88&&n)assert(f.inner<0);
  loadTests++;
}
assert(peak<1e-8);
for(const [i,r] of pedalRows.entries()){
  assert(r.pcd*Math.sin(Math.PI/r.count)>2*pedalBall);
  for(let j=-100;j<=100;j++){
    const a=j*.0112;
    close(pedalOrbit(i,a,a),a);
    close(pedalOrbit(i,a,0)+pedalOrbit(i,0,a),a);
  }
}
const polar=(path,a)=>{
  const x=Math.cos(a),y=Math.sin(a);
  let r=0;
  for(const [j,[u,v]] of path.entries()){
    const [p,q]=path[(j+1)%path.length],den=x*(q-v)-y*(p-u);if(!den)continue;
    const s=(u*y-v*x)/den;
    if(s>=-1e-10&&s<=1+1e-10)r=Math.max(r,(u*q-v*p)/den);
  }
  return r;
};
for(const [name,outer,inner,n] of [
  ["cap",crankDrive(true),crankDrive(true,true),8],
  ["cup",crankDrive(false,true),crankDrive(false),16],
  ["axle",crankKey(true),crankKey(),24]
]){
  let min=9,worst=0;
  for(let i=0;i<7200;i++){
    const a=Math.PI*i/3600,root=polar(outer,a),tip=polar(inner,a);
    assert(root>0&&tip>0,name+" missing face");
    min=Math.min(min,root-tip);
    worst=Math.max(worst,polar(inner,a+Math.PI/n)-root);
    samples++;
  }
  assert(min>.012,name+" interference "+min);
  assert(worst>.43,name+" no flank contact");
}
for(const [type,size] of [["driver",2],["star",25],...[3,4,5,6,8].map(n=>["hex",n])]){
  const key=sim.keyProfile(type,size),pocket=sim.keyProfile(type,size,true);
  let grip=0,clearance=9;
  for(let i=0;i<1440;i++){
    const theta=i*Math.PI/720;
    clearance=Math.min(clearance,polar(pocket,theta)-polar(key,theta));
    grip=Math.max(grip,polar(key,theta+Math.PI/(type==="driver"?4:6))-polar(pocket,theta));
    samples++;
  }
  assert(clearance>.09&&grip>.05,[type,size,clearance,grip].join("/"));
}
close(b.land,b.shell+b.cup);
assert(b.boltX-3>12);
close(b.left,b.stop);
assert(b.drive-11>b.stop+.97);
for(const first of [0,1]){
  const {w,s,spin,apply,lift,install}=sample();
  const test=()=>ridingSetup(w,s).loose;
  close(test(),0);
  apply("preload","preload",-9);close(test(),0);
  spin("armPinch"+first,-1);close(test(),0);
  spin("armPinch"+(1-first),-1);
  close(test(),1);assert(effects(w,s).stop.length);
  apply("safetyPlate","hand",-1);
  assert(lift("safetyPlate").fault);
  assert(lift("leftArm").fault===undefined);
  assert(apply("safetyPlate","hand",1).fault);
  assert(!install("leftArm").fault);
  assert(!install("preload").fault);
  assert(!apply("preload","preload",10).fault);close(s.bbDraw,1);
  apply("safetyPlate","hand",1);
  spin("armPinch1",4);spin("armPinch0",4);
  close(test(),0);assert.deepEqual(effects(w,s).stop,[]);
}
console.log({samples,loadTests,peak,contacts:"cup, key, axial preload, captive pin, pedal support"});
