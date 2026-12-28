import {sim,close,assert} from "./sandbox-kit.mjs";

function baseFor(f){
  const plan=sim.factory(f),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700};
  const d=sim.starting({config:{s,plan,fit}}),w=sim.mountedWorld(plan,d,s);
  return {plan,s:sim.fresh(w),w};
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
let samples=0,release=0,fail=0;
const profiles=new Set();
for(const f of sim.families){
  const {w}=baseFor(f),d=w.d,g=sim.datums(d),spec=sim.axleSpec(d,w.build.quick,false);
  const n=sim.pulleySize(d),last=d.cogs.at(-1),single=d.cogs.length===1;
  profiles.add(n);
  const [a,b]=sim.armLengths(last),mount=spec.hanger+13.5;
  const size=sim.linkSize(d.cogs.length);
  assert(sim.pulleyWidth(single)<size.roller);
  for(let i=0;i<=d.cogs.length-1;i+=.125){
    const t=Math.floor(i),c=Math.ceil(i),teeth=d.cogs[t]+(i-t)*(d.cogs[c]-d.cogs[t]),z=sim.cogZ(i,d.cogs.length,spec.offset);
    for(let tr of d.suspension==="full"?[0,30,60,90,120]:[0]){
      const axle=d.suspension==="full"?sim.linkage(d,g).sample(tr).x:g.rear;
      const swing=tr?Math.atan2(axle[1]-g.pivot[1],axle[0]-g.pivot[0])-Math.atan2(g.rear[1]-g.pivot[1],g.rear[0]-g.pivot[0]):0;
      const h=sim.mountPoint(axle,swing);
      for(const [ringNo,ring] of w.rings.entries()){
        for(const attitude of single?[0]:[0,-1,1,-.35,.35]){
          const pose={offset:attitude*6,tilt:attitude*.12,error:attitude*4.4};
          const {path,slack}=sim.tensioner(d,g,axle,teeth,z,ring,54-7.5*ringNo,0,pose);
          if(attitude===0)assert(Math.abs(slack)<.16,[f,tr,teeth,ring,slack].join("/"));
          const [,C,G,J]=path;
          close(distance(G,J),114);
          close(G[2],z-pose.error);
          close(Math.hypot(G[0]-C[0],G[1]-C[1]),sim.gearR(n)+sim.gearR(teeth)+10+pose.offset);
          close(-G[3],sim.gearR(n));close(J[3],sim.gearR(n));
          const calc=(g,j)=>{
            const p=sim.jointPose(h,mount,g,j,g[2],pose.tilt,last);
            close(distance([...h,mount],[...p.hinge,mount]),a);
            for(const side of [-9,9]){
              close(distance([p.hinge[0],p.hinge[1]+side,mount],[p.pin[0],p.pin[1]+side,p.pin[2]]),b);
            }
            if(attitude===0)close(Math.hypot(...p.shift),0);
            close(Math.hypot(...p.v),Math.hypot(...sim.platePin,sim.plateDepth));
            return p;
          };
          const before=calc(G,J);
          sim.relaxCage(path,pose.tilt,single);
          const [,,u,v]=path;
          close(distance(u,v),114);
          const after=calc(u,v);
          assert(after.angle<=before.angle+.00001);
          if(!single)close(distance(before.pin,after.pin),0);
          else close(distance(G,u),0);
          if(!attitude)assert(after.angle<before.angle-.0001,[f,ring,teeth,tr].join("/"));
          assert(Math.hypot(u[0]-C[0],u[1]-C[1])>=C[3]-u[3]+Math.min(7,10+pose.offset)-.00001);
          if(after.angle<before.angle-.0001)release++;
          if(Math.hypot(...before.shift)>.0001)fail++;
          samples++;
        }
      }
    }
  }
}
assert.deepEqual([...profiles].sort(),[11,12,13]);
assert.equal(fail,0);
for(const size of [28,46,60]){
  for(const r of [.01,180,350]){
    const pose=sim.jointPose([0,0],96,[r,0],[r+114,0],26,.2,size);
    const [a,b]=sim.armLengths(size);
    close(distance([0,0,96],[...pose.hinge,96]),a);
    close(distance([...pose.hinge,96],pose.pin),b);
  }
}
console.log(samples,"gear, cage, tilt, suspension and chainring states,",release,"spring returns,",fail,"stops reached with damaged alignment");
