import {assert,sim,sample,close} from "./sandbox-kit.mjs";
import {Vector3} from "three";
function baseFor(f){
  const plan=sim.factory(f),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700};
  const d=sim.starting({config:{s,plan,fit}}),w=sim.mountedWorld(plan,d,s);
  return {plan,s:sim.fresh(w),w};
}
const loc=(p,z=0)=>new Vector3(...p,z);
function tube(a,b,r){
  const span=b.clone().sub(a),den=Math.max(1,span.lengthSq());
  return p=>{
    const e=p.clone().sub(a);
    return e.addScaledVector(span,-Math.max(0,Math.min(1,span.dot(e)/den))).length()-r;
  };
}
function cubic([a,b,c,d],t){
  const h=1-t;
  return a.clone().multiplyScalar(h**3).addScaledVector(b,3*t*h*h).addScaledVector(c,3*t*t*h).addScaledVector(d,t**3);
}
let count=0,maxError=0,minGap=999,minRadius=999;
for(const f of sim.families){
  const {w,s}=baseFor(f),{d}=w,g=sim.datums(d),origin=loc(g.top),axis=sim.steerAxis(g);
  const rigid=d.suspension==="rigid";
  const {hand,shoulder}=sim.forkLength(d,g),spread=sim.axleSpec(d,w.build.quick,true).shoulder;
  for(let angle=-56;angle<=56;angle+=4){
    close(sim.steering(w,s,angle).angle,angle);
    const turn=x=>x.sub(origin).applyAxisAngle(axis,angle*sim.rad).add(origin);
    const caps=[tube(origin,loc(g.crown),27),tube(loc(g.crown),turn(loc(hand)),19),
      tube(turn(loc(hand,-spread)),turn(loc(hand,spread)),22)];
    for(const z of [-spread,spread]){
      caps.push(tube(turn(loc(hand,z)),turn(loc(rigid?g.front:shoulder,z)),rigid?16:22));
      if(!rigid)caps.push(tube(turn(loc(shoulder,z)),turn(loc(g.front,z)),18));
    }
    for(const compression of rigid?[0]:[0,30,60,90,100,110,120]){
      const nose=loc(g.front).addScaledVector(axis,compression),back=loc(g.rear);
      const q=sim.groundPitch(d,g,g.rear,[nose.x,nose.y],angle);
      const hub=turn(nose.clone()).sub(back).applyAxisAngle(new Vector3(0,0,1),q);
      const n=new Vector3(0,0,1).applyAxisAngle(axis,angle*sim.rad).applyAxisAngle(new Vector3(0,0,1),q);
      const contact=(g.r-d.width/2)*Math.sqrt(1-n.y*n.y)+d.width/2;
      close(hub.y+g.r,contact,.003);
      const other=[];
      for(const id of sim.leads){
        if(!w.parts.has(id))continue;
        const c=s.lines[id],r=sim.budget(d,id,c);
        const points=sim.followLine(d,id,c,angle,compression);
        const {arc,radius}=sim.curveReading(points);
        assert(r.reserve>0&&radius>25,[f,id,angle,r.reserve,radius]);
        maxError=Math.max(maxError,Math.abs(arc-r.length));minRadius=Math.min(minRadius,radius);
        const start=turn(loc(g.bar).add(new Vector3(...sim.startAt(d,id))));
        const end=new Vector3(...sim.entry(d,g,id,c.cross));
        if(id==="frontHose")turn(end.add(nose));
        close(start.distanceTo(points[0]),0);close(end.distanceTo(points[3]),0);
        const samples=[];
        for(let i=0;i<=72;i++){
          const p=cubic(points,i/72);samples.push(p);
          for(const cap of caps.slice(0,id==="frontHose"?1:caps.length)){
            const gap=cap(p);minGap=Math.min(gap,minGap);
            assert(gap>2.6,[f,id,angle,"head/fork",gap]);
          }
          const local=p.clone().sub(origin).applyAxisAngle(axis,-angle*sim.rad).add(origin).sub(nose);
          const wheel=Math.hypot(Math.hypot(local.x,local.y)-g.r+d.width/2,local.z)-d.width/2;
          assert(wheel>4.5,[f,id,angle,"casing",wheel]);
          for(const [peer,ps] of other)for(const a of ps)if(a.distanceToSquared(p)<5**2)
            assert.fail([f,id,peer,angle,"touch",a.distanceTo(p)].join(" "));
        }
        other.push([id,samples]);count++;
      }
    }
  }
  for(const id of sim.leads.slice(1)){
    if(!w.parts.has(id))continue;
    const c=s.lines[id],r=sim.budget(d,id,c);
    const setup=sim.realise(w,"故障",["route."+id],32).state;
    assert(sim.effects(w,setup).stop.some(v=>v.includes("转向")));
    const target=[56,-56].find(a=>sim.steering(w,setup,a).caught===id);
    assert(target&&r.reserve>0);
    const grip=sim.grip("hand");
    assert(sim.operate(w,setup,"bar",grip,{amount:target}).fault);
    assert(Math.abs(setup.steer)<56&&Math.abs(setup.steer)>1);
    assert(sim.turnRoom(d,id,setup.lines[id],setup.steer)>-.01);
    sim.operate(w,setup,id,grip,{amount:-setup.lines[id].feed/15});
    assert(!sim.effects(w,setup).stop.length);
    assert(!sim.operate(w,setup,"bar",grip,{amount:target}).fault);
    assert.equal(setup.steer,target);
  }
}
assert(maxError<.15);
for(const mechanical of [true,false]){
  for(const id of ["rearHose","frontHose","shiftCable"]){
    const {apply,w,s,lift,install}=sample({mechanical});
    const line=s.lines[id],hydraulic=!mechanical&&id.endsWith("Hose");
    const tool=hydraulic?"hoseTool":"cutters",other=hydraulic?"cutters":"hoseTool";
    const anchor=id==="shiftCable"?"clamp":id.replace("Hose","Union"),j=w.bolts.get(anchor);
    assert(apply(id,tool,1,10).fault);assert.equal(line.trim,0);
    assert(!apply(anchor,j.drive,-19*j.hand,j.size).fault);
    assert(apply(id,other,1,10).fault);assert.equal(line.trim,0);
    assert(!apply(id,tool,1,10).fault);assert.equal(line.trim,10);
    if(hydraulic){
      assert(!line.fitted&&install(anchor).fault);
      assert(!apply(id,tool,-1,10).fault&&line.fitted);
    }
    if(id!=="frontHose"){
      const was=line.cross,result=apply(id,"hand",1,0,"slide");
      assert(result.fault||was!==line.cross);
    }
    assert(!lift(id).fault,id);
    assert(!sim.replacePart(w,s,id).fault);assert.equal(line.trim,0);
    assert(!sim.replacePart(w,s,id,0).fault);assert.equal(line.trim,10);
    assert(!install(id).fault);assert(!install(anchor).fault);
    assert(!apply(anchor,j.drive,19*j.hand,j.size).fault);
    assert.deepEqual(sim.checkedState(w,s),s);
    assert(!sim.checkedState(w,{...s,steer:57}));
    const raw=structuredClone(s);raw.lines[id].trim=201;assert(!sim.checkedState(w,raw));
  }
}
console.log(count+" assembled cable paths passed, max arc error "+maxError.toFixed(3)+" mm, min radius "+
  minRadius.toFixed(2)+" mm, clearance "+minGap.toFixed(2)+" mm. Steering stops, cutters, fittings and used housings OK");
