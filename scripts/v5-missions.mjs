import {assert,sim,specimen,sample} from "./sandbox-kit.mjs";
const {realise,assemblies,problems,randomSet,verify,inspect,grip,operate,checkedState,replacePart,accrue,cleanExposure}=sim;
let actions=0,jobs=0;
const seen=new Set();
function prove(w,kind,ids,seed=542778){
  const {state:s}=realise(w,kind,ids,seed);
  assert(inspect(w,s).length,ids+" was already solved");
  const before=structuredClone(s);
  assert(!verify(w,s).passed);
  assert.deepEqual(s,before,"dry run mutated bike");
  const off=id=>Object.hasOwn(s.tray,id);
  const act=(id,tool="hand",amount=1,size,action,source)=>{
    actions++;
    const r=operate(w,s,id,grip(tool,size),{amount,action,source});
    if(r.fault)throw Error(ids+" "+id+" "+tool+" "+amount+" "+r.message);
    assert.deepEqual(checkedState(w,JSON.parse(JSON.stringify(s))),s);
  };
  const lift=id=>act(id,"hand",1,0,"lift"),mount=id=>{if(off(id))act(id,"hand",1,0,"install",id)};
  const turn=(id,n)=>{const j=w.bolts.get(id);act(id,j.drive,n*j.hand,j.size)};
  const tighten=id=>{mount(id);turn(id,18)};
  const renew=id=>{const r=replacePart(w,s,id);assert(!r.fault,id+r.message)};
  const loose=id=>turn(id,-18);
  const wheel=side=>{
    if(off(side+"Wheel"))return;
    if(w.build.quick){act(side+"Axle","hand",-1);act(side+"Nut","hand",-2.5)}
    else loose(side+"Axle");
    lift(side+"Wheel");
  };
  const close=side=>{
    mount(side+"Wheel");
    if(w.build.quick){mount(side+"Axle");mount(side+"Nut");act(side+"Nut","hand",10);act(side+"Axle")}
    else tighten(side+"Axle");
  };
  const fill=side=>{
    const ideal=sim.tyrePressure(w.base,side==="rear");
    const capacity=2*Math.PI*(w.d.rim/2+w.d.width*.5)*Math.PI*(w.d.width/2)**2/1e6;
    for(let i=0;i<5&&s[side].bar<ideal*.99;i++)act(side+"Valve","pump",(ideal-s[side].bar)*Math.max(.35,capacity)/.64);
  };
  const rebuild=()=>{
    for(const key of ["leftPedal","rightPedal","rockerPivot","clamp","rightRackBolt"])if(s.threads[key]!==undefined&&!off(key))tighten(key);
    if(off("leftPedal")){tighten("leftPedal");tighten("rightPedal")}
    if(off("rack")){mount("rack");tighten("leftRackBolt");tighten("rightRackBolt")}
    if(off("face")){mount("face");for(const i of [0,2,1,3])tighten("faceBolt"+i)}
    if(off("shock")){mount("shock");tighten("shockFoot");tighten("shockEye")}
    if(off("post")){mount("post");tighten("postBolt");mount("saddle");tighten("saddleBolt")}
    if(off("frontRotor")){
      mount("frontRotor");for(const i of [0,3,1,4,2,5])tighten("frontDiscBolt"+i);
      mount("frontPads");tighten("frontPadPin");
    }
    if(off("frontTyre")){
      mount("frontTyre");act("frontTyre","lever");
      if(w.build.sealed)act("frontTyre","sealant");else mount("frontTube");
      act("frontTyre","lever");fill("front");
    }
    if(off("lockring")){
      for(const id of w.outer.slice().reverse())mount(id);
      tighten("lockring");
    }
    for(const side of sim.sides)if(off(side+"Wheel"))close(side);
    if(off("upperPulley")){
      mount("lowerPulley");mount("upperPulley");mount("innerPlate");tighten("upperBolt");tighten("lowerBolt");
    }
    if(off("chain")){mount("chain");mount("quickLink");act("quickLink","pliers")}
  };
  if(kind==="装车")rebuild();
  else for(const id of ids){
    seen.add(id);
    const side=id.startsWith("front")?"front":"rear",c=s[side],prefix=id.slice(side.length);
    const tyre=side+"Tyre",tube=side+"Tube",cal=side+"Caliper",lever=side+"Lever",rot=side+"Rotor";
    if(id.startsWith("route.")){
      const line=id.slice(6);
      const limit=[-56,56].map(k=>sim.steering(w,s,k));
      assert(limit.some(v=>v.caught));
      act(line,"hand",-s.lines[line].feed/15);
      assert.equal(s.lines[line].feed,0);
    }else if(id==="index")act("barrel","hand",s.index);
    else if(id==="high"||id==="low"||id==="gap"||id==="frontLimit")act(({high:"H",low:"L",gap:"B",frontLimit:"fdHigh"})[id],"driver",-(id==="frontLimit"?s.fdHigh:s[id]));
    else if(id==="dirt"){act("chain","wash");act("chain","oil")}
    else if(id==="stretch"){act("quickLink","pliers",-1);lift("chain");renew("chain");mount("chain");act("quickLink","pliers")}
    else if(id==="teeth"||id==="lock"){
      wheel("rear");
      if(id==="teeth"){act("cassette","whip");loose("lockring");lift("cassette");renew("cassette");mount("cassette")}
      tighten("lockring");close("rear");
    }else if(id==="hanger"||id==="wire"){
      if(w.parts.has("shiftCable")){turn("clamp",-1);lift("shiftCable")}
      if(id==="hanger"){
        act("chain","hand",1,0,"slide");loose("mountBolt");lift("derailleur");
        act("hanger","hangerGauge",-s.hanger/.35);
        mount("derailleur");tighten("mountBolt");act("chain","hand",1,0,"slide");
      }else renew("shiftCable");
      if(w.parts.has("shiftCable")){mount("shiftCable");tighten("clamp")}
    }else if(id==="head"){
      turn("stemPinch0",-1);turn("stemPinch1",-1);tighten("capBolt");tighten("stemPinch1");tighten("stemPinch0");
    }else if(id==="seat"){act("saddle","hand",-s.pitch/5,0,"slide");tighten("saddleBolt")}
    else if(id==="socket"||id==="strip"){
      const bolt=id==="strip"?"faceBolt2":"faceBolt1";
      if(id==="strip"){loose(bolt);act("face","insert")}else act(bolt,"pullBolt",-14);
      renew(bolt);tighten(bolt);
    }else if(id==="pedal"||id==="pivot"||id==="rack"||id==="clamp")tighten(({pedal:"leftPedal",pivot:"rockerPivot",rack:"rightRackBolt",clamp:"clamp"})[id]);
    else if(prefix==="Flat")fill(side);
    else if(prefix==="Spoke"){
      const n=c.spokes.findIndex(v=>v!==0);act(side+"Nipple"+n,"nipple",-c.spokes[n]);
    }else if(prefix==="Soft"){
      const front=side==="front";
      act(front?"airValve":"shockValve","shockPump",(w.base[front?"frontDamper":"rearDamper"].psi-c.gas)/(front?8:13));
    }else if(prefix==="Axle")close(side);
    else if(prefix==="Casing"||prefix==="Leak"){
      wheel(side);act(side+"Valve","hand",-20);act(tyre,"lever",-1);
      if(!w.build.sealed)lift(tube);
      if(prefix==="Casing"){act(tyre,"lever",-1);lift(tyre);renew(tyre);mount(tyre);act(tyre,"lever")}
      else if(!w.build.sealed)act(tube,"patch");
      if(w.build.sealed)act(tyre,"sealant");else mount(tube);
      act(tyre,"lever");fill(side);close(side);
      if(w.build.sealed)accrue(w,s,{...cleanExposure(),distance:40,seconds:12});
    }else if(prefix==="Bearing"){
      wheel(side);
      if(w.build.quick){act(side+"Nut","hand",-10);lift(side+"Axle")}
      lift(side+"EndL");lift(side+"EndR");if(side==="rear")lift("driver");lift(side+"Spindle");
      act(side+"BearingL","puller");renew(side+"BearingL");act(side+"BearingL","press");
      mount(side+"Spindle");if(side==="rear")mount("driver");mount(side+"EndL");mount(side+"EndR");
      close(side);
    }else if(prefix==="Rub"){
      turn(cal+0,-.6);turn(cal+1,-.6);
      if(w.build.mechanical)act(cal,"hand",-2*c.offset);else act(lever);
      tighten(cal+0);tighten(cal+1);
    }else if(prefix==="Fixed")act(side+"InPad","hex",-c.fixed/.49,5);
    else if(prefix==="Cable"){
      loose(side+"Union");lift(side+"Hose");renew(side+"Hose");mount(side+"Hose");tighten(side+"Union");
    }else if(prefix==="Oil"||prefix==="Pads"||prefix==="Air"){
      wheel(side);loose(side+"PadPin");lift(side+"Pads");
      if(!w.build.mechanical)act(cal,"spreader",3);
      if(prefix==="Air"){
        act(cal,"block");act(lever,"bleed");act(cal,"bleed",4);act(lever,"bleed",-1);act(cal,"block");
      }else{if(prefix==="Oil")act(rot,"wash");renew(side+"Pads")}
      mount(side+"Pads");tighten(side+"PadPin");close(side);act(lever);
    }else if(prefix==="Rotor"){
      wheel(side);for(let i=0;i<6;i++)loose(side+"DiscBolt"+i);
      lift(rot);renew(rot);mount(rot);for(const i of [0,3,1,4,2,5])tighten(side+"DiscBolt"+i);
      close(side);
    }else assert.fail("unhandled "+id);
  }
  assert.deepEqual(inspect(w,s),[],ids+JSON.stringify(inspect(w,s)));
  const result=verify(w,s);
  assert(result.passed,ids+JSON.stringify(result));
  jobs++;
}

const bikes=[
  [{},{...specimen(),rack:"post",rackY:162}],
  [{mechanical:true,quick:true,rings:[50,34]},{...specimen(true,false,28),ring:50}],
  [{sealed:true,coil:true},{...specimen(false,false),suspension:"front"}],
  [{quick:true,mechanical:true},{...specimen(false,false),cogs:[17],suspension:"rigid"}],
];
for(const [build,d] of bikes){
  const {w,s}=sample(build,sim.autoSize(d));
  assert(verify(w,s).passed,JSON.stringify(verify(w,s)));
  for(const [pool,kind] of [[problems(w),"故障"],[assemblies(w),"装车"]]){
    assert.equal(pool.length,new Set(pool.map(p=>p.id)).size);
    for(const item of pool)prove(w,kind,[item.id]);
    const r=randomSet(pool,5,1234);
    assert.deepEqual(realise(w,kind,r,1234),realise(w,kind,randomSet(pool,5,1234),1234));
    assert.throws(()=>realise(w,kind,["ghost"],36));
    assert.throws(()=>realise(w,kind,[r[0],r[0]],36));
    if(kind==="装车")prove(w,kind,pool.map(p=>p.id));
    else prove(w,kind,["dirt","rearFlat","frontSpoke","seat","head","pedal"]);
  }
  if(w.d.cogs.length>1){
    for(const [id,target] of [["low",d.cogs.length-1],["high",0]]){
      const q=realise(w,"故障",[id],419).state;
      const trial=new sim.Trial(w.d,{...sim.ridingSetup(w,q),start:18,cog:d.cogs[q.gear],route:"plain"});
      trial.rolling=true;trial.target(target);trial.tick(12);
      assert.notEqual(trial.position,target);
      q.aim=target;sim.pedal(w,q,9);assert.equal(trial.position,q.guide);
    }
    const clean=new sim.Trial(w.d,{...sim.ridingSetup(w,s),start:55,cog:d.cogs.at(-1),route:"plain"});
    clean.rolling=true;clean.target(d.cogs.length-2);clean.tick(.7);assert.equal(clean.position,d.cogs.length-2);
  }
}
console.log(seen.size+" distinct defects, "+jobs+" repairs & assemblies, "+actions+" tool/hand contacts. QR, thru axle, air, coil, rigid, inner tubes, tubeless, discs and double chainring OK");
