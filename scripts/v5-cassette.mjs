import {assert,sim,close} from "./sandbox-kit.mjs";
const {toolSlots,gearR,cassettePack,packPlanes,splines,toothedPlate,gearStep,cogZ,presets}=sim;
let pairs=0,smallest=1e3,worst=1e3,roller=1e3;
const distance=(p,a,b)=>{
  const x=b[0]-a[0],y=b[1]-a[1],u=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y)));
  return Math.hypot(a[0]-p[0]+u*x,a[1]-p[1]+u*y);
};
function inside(p,loop){
  let yes=false,clear=1e3;
  for(let i=0;i<loop.length;i++){
    const a=loop[i],b=loop[(i+1)%loop.length];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
    clear=Math.min(clear,distance(p,a,b));
  }
  return yes?clear:-clear;
}
function fitted(a,b){
  for(let i=0;i<a.length;i++){
    const p=a[i],q=a[(i+1)%a.length];
    for(let n=0;n<=10;n++){
      const v=inside(p.map((x,j)=>x+(q[j]-x)*n/10),b);
      if(v<=0)throw Error(JSON.stringify({p,q,n,v}));
      smallest=Math.min(v,smallest);pairs++;
    }
  }
}
fitted(toolSlots(false),toolSlots(true));
const measured=[];
for(let n=9;n<=60;n++){
  const r=gearR(n),shape=toothedPlate(n,r);
  for(let i=0;i<shape.length;i++){
    const v=distance([r,0],shape[i],shape[(i+1)%shape.length]);
    roller=Math.min(roller,v-3.76);
    assert(v>3.76);
  }
}
for(const min of [9,10,11,12,16,22,39]){
  const f=cassettePack([min]);fitted(splines(f,false),splines(f,true));
  const margin=gearR(min)-3.85-f.top-.14;
  assert(margin>0);worst=Math.min(worst,margin);
  // Index tooth. Rotating the driver by one slot must be rejected.
  const phase=2*Math.PI/f.teeth;
  assert(splines(f,false).some(([x,y])=>inside([x*Math.cos(phase)-y*Math.sin(phase),x*Math.sin(phase)+y*Math.cos(phase)],splines(f,true))<0));
}
for(let n=1;n<=14;n++)for(let t=9;t+n<=61;t++)measured.push(Array.from({length:n},(_,i)=>t+i));
for(const a of Object.values(presets))measured.push(a);
for(const cogs of measured){
  const f=cassettePack(cogs),n=cogs.length;
  close(Object.values(f.span).reduce((a,b)=>a+b,0),f.total);
  for(const shift of [0,-3,-6.5]){
    const top=cogZ(0,n,shift),planes=packPlanes(f,f.outer,top);
    for(let j=0;j<f.loose;j++)close(planes["cog"+j],cogZ(j,n,shift));
    if(f.span.carrier)close(planes.carrier,0);
    for(const id of f.outer.filter(k=>k.startsWith("spacer"))){
      const moved=packPlanes(f,f.outer.filter(k=>k!==id),top);
      const i=Number(id.slice(6));
      close(moved.cog0,top-f.span[id]);
      if(i+1<f.loose)close(moved["cog"+(i+1)],planes["cog"+(i+1)]);
    }
    assert(cogZ(n-1,n,shift)-f.width/2-(18+shift)>4);
  }
}
const study=cassettePack(presets.林道);
assert.equal(study.teeth,23);
assert.deepEqual(study.outer,["cog0","cog1","cog2","spacer2","cog3","spacer3","cog4","carrier"]);
assert(study.span.spacer2>study.span.spacer3);
close(gearStep(10),3.95);close(gearStep(9),4.34);
console.log({packs:measured.length,pairs,minimumSplineClearance:smallest,minimumWeb:worst,minimumRollerClearance:roller});
