import {sim,sample,close,assert} from "./sandbox-kit.mjs";

function baseFor(f){
  const plan=sim.factory(f),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700};
  const d=sim.starting({config:{s,plan,fit}}),w=sim.mountedWorld(plan,d,s);
  return {plan,s:sim.fresh(w),w};
}

let closed=0;
for(const f of sim.families){
  const {w:bike}=baseFor(f),{d,build}=bike,g=sim.datums(d);
  const road=d.bars==="drop";
  for(const quick of [true,false])for(const front of [true,false]){
    const a=sim.axleSpec(d,quick,front),side=front?"front":"rear";
    const old=quick?(front?100:135):road?(front?100:142):front?110:148;
    close(a.width,old);
    close(a.shoulder-(front?7:5.5),old/2);
    if(!front)close(a.right-2.5,old/2);
    close(a.mount+a.half,front?11:quick?15.5:19);
    close(a.disc+a.half,front?10.1:quick?14.6:18.1);
    close(a.diameter,quick?5:front&&!road?15:12);
    assert(a.hole>a.diameter/2&&a.hole<a.diameter/2+3);
    const {w}=sample({...build,quick},d),joint=w.bolts.get(side+"Axle");
    if(quick)assert(!joint);
    else {
      close(joint.diameter,a.diameter);close(joint.length,2*a.outer);
      assert(joint.threads*joint.pitch<=a.outer-a.half);
    }
    if(!front){
      const z=sim.cogZ(0,d.cogs.length,a.offset);
      assert(a.half-z>=7);
      if(d.cogs.length>1)close(z+a.half*-1,-7);
    }
  }
  assert(sim.review(d,build.coil,build.quick).closed);
  const kit={parts:{bottle:"large",reserve:"large"},cargo:{bottle:.75,reserve:.75},color:"amber",gripping:false};
  const {w,s,apply,spin,install,lift}=sample({...build,kit},d);
  const mass=()=>sim.ridingSetup(w,s).payload.mass;
  const q=mass();
  const sites=["bottle","reserve"].map(key=>sim.cageSite(d,g,key));
  for(const [i,v] of sites.entries()){
    close(sim.length(...v.holes),64);
    const id=i?"fitReserve":"fitBottle",rack=id+"Cage",lo=rack+"Bolt0",hi=rack+"Bolt1";
    assert(w.parts.get(id).host===rack);
    assert(spin(lo,-11,4).fault);
    assert(!lift(id).fault);close(q-mass(),.84);
    assert(!spin(lo,-12,4).fault);
    assert(lift(rack).fault&&sim.effects(w,s).stop.length);
    assert(!spin(hi,-12,4).fault);assert(!lift(rack).fault);
    assert(install(id).fault&&install(lo).fault);close(q-mass(),.882);
    assert(!sim.effects(w,s).stop.length);
    assert(!install(rack).fault);
    for(const bolt of [lo,hi]){
      assert(!install(bolt).fault);assert(!spin(bolt,11,4).fault);
    }
    assert(!install(id).fault);
    close(q,mass());assert(!sim.effects(w,s).stop.length);closed++;
    if(i&&d.suspension==="full"){
      assert(v.back&&v.z< -85);assert(!spin("postAdapterBolt",-11,4).fault);
      assert(!lift("postAdapter").fault&&!sim.inPlace(w,s,id));
      assert(!install("postAdapter").fault&&!install("postAdapterBolt").fault);
      assert(!spin("postAdapterBolt",11,4).fault);
      close(q,mass());
    }
  }
  for(let y=9;y<=209;y+=4)for(let z=9;z<=209;z+=4){
    const [u,v]=sites;
    const r=sim.length(sim.ray(u.at,u.tilt,y),sim.ray(v.at,v.tilt,z));
    assert(Math.hypot(r,v.z)>73,[f,y,z]);
  }
}
console.log("Axle widths, bores, rotor and cassette planes, cage spacing, tool access, load and refit OK",closed);
