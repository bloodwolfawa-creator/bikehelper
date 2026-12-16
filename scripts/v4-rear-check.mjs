// Sample the final transformed meshes. Keep the displayed geometry and its index immutable.
import assert from "node:assert/strict";
import { Box3, BufferGeometry, Float32BufferAttribute, Matrix4, Line3, Plane, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { createServer } from "vite";
// --sweep reproduces the four 360-degree QR sweeps from the handoff.
// --hard tests 135 mm hardtails. --qr isolates Horst quick releases.
// --single sweeps the tensioner against the rotating spoke field.
// --release adds dense samples and loose chain parts against the drive.
const sweep = process.argv.includes("--sweep");
const single = process.argv.includes("--single");
const release = process.argv.includes("--release");
const totals = { cases: 0, spin: 0, qrDegrees: 0, singleDegrees: 0, assembly: 0 };
const stage = await createServer({ server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
const use = path => stage.ssrLoadModule("/src/" + path + ".ts");
const { createHead } = await use("assets/head/geometry/index");
const { loadBody } = await use("v4/integration/body");
const { planBike } = await use("v4/integration/plan");
const { Motion } = await use("v4/integration/motion");
const { assemblyLimit } = await use("v4/integration/assemblyLimit");
const { releaseEnd } = await use("motion/drive/feed");
const { compose } = await use("v4/foundation/frame");
const { bindSide } = await use("motion/brake/bind");
const { solveFront } = await use("motion/steer/index");
const { defaultSelection } = await use("data/assembly");
const { variants } = await use("assets/systems/wheels/index");
const { default: cases } = await stage.ssrLoadModule("/src/v4/integration/release-cases.json");
const model = cases.find(c => c.selection["slot.rear_frame"] === "full_sus_horst_29").selection;

function surface(root) {
  const points = [], indices = [], scratch = new Vector3(), instance = new Matrix4();
  const inv = root.matrixWorld.clone().invert();
  root.traverseVisible(obj => {
    if (!obj.isMesh) return;
    const { index, attributes: { position } } = obj.geometry;
    const base = inv.clone().multiply(obj.matrixWorld);
    for (let n = 0; n < (obj.isInstancedMesh ? obj.count : 1); ++n) {
      if (obj.isInstancedMesh) obj.getMatrixAt(n, instance);
      const tf = obj.isInstancedMesh ? base.clone().multiply(instance) : base;
      const offset = points.length / 3;
      for (let i = 0; i < position.count; ++i) {
        scratch.fromBufferAttribute(position, i).applyMatrix4(tf);
        points.push(scratch.x, scratch.y, scratch.z);
      }
      for (let i = 0; i < (index?.count ?? position.count); ++i)
        indices.push(offset + (index ? index.getX(i) : i));
    }
  });
  assert.ok(indices.length > 0, "missing surface " + root.name);
  const copy = new BufferGeometry().setAttribute("position",new Float32BufferAttribute(points,3)).setIndex(indices);
  return { root, bvh: new MeshBVH(copy) };
}
// Chain matrices can be rewritten after every display, independently of
// the root. Reuse only the BVH of one link. Read each displayed instance.
function table(root) {
  const copy = root.geometry.clone();
  copy.clearGroups();
  const bvh = new MeshBVH(copy);
  const links = Array.from({length:root.count}, () => ({
    root:{matrixWorld:new Matrix4()}, bvh, box:copy.boundingBox.clone()
  }));
  const bounds = new Box3();
  function update() {
    bounds.makeEmpty();
    assert.ok(root.visible && root.count===links.length && root.count>0);
    links.forEach(({root:{matrixWorld},box},i)=>{
      root.getMatrixAt(i,matrixWorld);
      matrixWorld.premultiply(root.matrixWorld);
      box.copy(copy.boundingBox).applyMatrix4(matrixWorld);
      bounds.union(box);
    });
  }
  update();
  return {root,links,update,bounds};
}
// During unthreading the two pulleys spin relative to the rear carrier.
function movingSurface(root) {
  const bounds=new Box3(), links=[];
  root.traverseVisible(obj=>{
    if(!obj.isMesh)return;
    assert.ok(!obj.isInstancedMesh);
    const copy=obj.geometry.clone();
    copy.clearGroups();
    links.push({root:obj,bvh:new MeshBVH(copy),box:new Box3()});
  });
  assert.ok(links.length>0);
  function update(){
    bounds.makeEmpty();
    for(const item of links) {
      item.box.copy(item.bvh.geometry.boundingBox).applyMatrix4(item.root.matrixWorld);
      bounds.union(item.box);
    }
  }
  update();
  return {root,links,update,bounds};
}
const plane = new Plane(), line = new Line3(), eps = 1e-6;
function crossesPlane(a, b) {
  a.getPlane(plane);
  const d = [b.a, b.b, b.c].map(p => plane.distanceToPoint(p));
  return Math.min(...d) < -eps && Math.max(...d) > eps;
}
function collision(a, b, transform = b.root.matrixWorld) {
  if(a.links && b.links) {
    if(!a.bounds.intersectsBox(b.bounds))return;
    for(const link of a.links) {
      if(!link.box.intersectsBox(b.bounds))continue;
      const hit=collision(link,b);
      if(hit)return hit;
    }
    return;
  }
  if(a.links || b.links) {
    const fixed = a.links ? b : a;
    const pose = a.links ? transform : fixed.root.matrixWorld;
    const box = fixed.bvh.geometry.boundingBox.clone().applyMatrix4(pose);
    if(!box.intersectsBox(a.bounds ?? b.bounds))return;
    for(const link of (a.links ?? b.links)) {
      if(!link.box.intersectsBox(box))continue;
      const hit=collision(link,fixed,pose);
      if(hit)return hit;
    }
    return;
  }
  const local = a.root.matrixWorld.clone().invert().multiply(transform);
  const aBox=a.bvh.geometry.boundingBox, bBox=b.bvh.geometry.boundingBox;
  if(aBox && bBox && !aBox.intersectsBox(bBox.clone().applyMatrix4(local)))return;
  const crossed = a.bvh.bvhcast(b.bvh, local, {
    intersectsTriangles(t,u) {
      return crossesPlane(t,u) && crossesPlane(u,t) && t.intersectsTriangle(u,line) && line.distance() > eps;
    }
  });
  if(crossed) return line.start.clone().applyMatrix4(a.root.matrixWorld).toArray().map(x=>+x.toFixed(6));
}

async function sample(selection, detail) {
  const h = await createHead(detail,{...defaultSelection,"slot.fork":selection["slot.fork"]});
  const b = await loadBody(selection, new AbortController().signal, h, detail);
  try {
    const clock = new Motion(b);
    const mesh = id => b.items.find(i=>i.anchor.partId===id).unit.mesh;
    const role = name => mesh(b.wheels.anchors.find(w=>w.wheel==="rear" && w.role===name).partId);
    function show(progress = 0, dt = 0, run = false, coast = false) {
      const plan = planBike({...h.frame, progress, selectedId:null, level:"assembly", camera:"auto"},b,"");
      const pose = clock.sample(plan.frame,plan.offsets,dt,run,{angleDeg:0,compressionMm:0},false,1,coast);
      const { world } = compose(pose.presented,{explode:()=>pose.explode,motion:pose.motion});
      b.display(world,plan.visible,"");
      pose.displayChain();
      for(const {unit} of b.items) unit.mesh.updateMatrixWorld(true);
      pose.commit();
    }
    show();
    const rig = {...h.frame, anchors:b.anchors, order:b.order};
    const air = selection["slot.fork"] === "air_suspension_120mm_boost";
    const request = { angleDeg:12, compressionMm:air?2:0, linesHidden:true };
    const front = solveFront(rig,new Set(),request);
    assert.equal(front.actual.angleDeg,12,JSON.stringify(front.limits));
    assert.equal(front.actual.compressionMm,request.compressionMm);
    assert.equal(clock.brake.rear.chain?.host,b.rearHost);
    assert.equal(clock.rearNotice,"");
    const hard = selection["slot.rear_frame"]==="hardtail_alloy_29";
    const damaged = {...rig,anchors:b.anchors.map(p=>p.role==="caliper" && p.side==="rear"
      ? {...p,parentId:hard?"suspension_fork":"frame_main"}:p)};
    assert.ok("gap" in bindSide(new Map(damaged.anchors.map(p=>[p.partId,p])),selection,"rear"));
    assert.ok(solveFront(damaged,new Set(),request).limits.includes("brake-anchors"));
    const pieces = b.a ? b.items.filter(i=>i.unit.id.startsWith("frame.") || i.unit.id===b.frameId || i.unit.id==="rear_shock").map(i=>i.unit.mesh) :
      [b.items.find(i=>i.unit.id===b.frameId).unit.mesh];
    const frame = pieces.map(surface), tyre = surface(role("tyre")), axle = surface(role("axle"));
    const body = surface(role("body"));
    const cassette = surface(b.items.find(i=>/^cassette|single_speed_cog/.test(i.unit.id)).unit.mesh);
    const chains = b.items.filter(i=>i.unit.mesh.isInstancedMesh && i.unit.id.startsWith("chain")).map(i=>table(i.unit.mesh));
    const rear = movingSurface(b.items.find(i=>["chain_tensioner","rear_derailleur"].includes(i.unit.id)).unit.mesh);
    const rotor = surface(mesh("brake_rotor_rear"));
    const caliper = surface(mesh(b.brake.anchors.find(a=>a.side==="rear" && a.role==="caliper").partId));
    const qr = b.drivetrain.quick;
    const extra = qr ? ["springL","springR","nut"].map(key=>[key,surface(role(key))]) : [];
    const drive = release ? b.items.filter(i=>/^(crankset|pedals|front_derailleur|bottom_bracket)/.test(i.unit.id))
      .map(i=>[i.unit.id,surface(i.unit.mesh)]) : [];
    const hits = {};
    assert.equal(chains.length,4);
    assert.ok(b.drive.canFeed);
    if(!hard && b.drivetrain.config==="front_2x_rear_12s"){
      const warning = progress => assemblyLimit({body:b,motion:clock,openChain:true,
        frame:{progress,level:"assembly"}}).message;
      assert.match(warning(.17),/开链/);
      assert.match(warning(releaseEnd+(1-releaseEnd)*.035),/后叉/);
      assert.equal(warning(1),"");
    }
    assert.ok(frame.length);
    assert.equal(qr,selection["slot.wheelset"]==="wheelset_275_qr_tube");
    function check(label, a, b, n, matrix) {
      if(Array.isArray(a)){ for(const part of a)check(label+"/"+part.root.name,part,b,n,matrix);return; }
      const p = collision(a,b,matrix);
      if(p) {
        hits[label] ??= { p, first:n, count:0 };
        hits[label].count++;
        hits[label].last=n;
      }
    }
    if(process.argv.includes("--barrel")){
      const element=name=>surface(rear.root.getObjectByName(name));
      const pieces=["drive.stop","cable-arm"].map(element);
      const near=["hanger_group","parallelogram_group","p_knuckle_clutch_group","cage_and_pulleys_group"].map(element);
      let count=0;
      for (const teeth of b.drive.gearing.options) {
        assert.ok(b.drive.setTeeth(teeth));
        show();
        count++;
        for(const piece of pieces) {
          for(const obj of near)check("barrel/"+piece.root.name+"/"+obj.root.name,piece,obj,teeth);
          for(const c of chains){c.update();check("barrel/chain",c,piece,teeth)}
          check("barrel/frame",frame,piece,teeth);
          check("barrel/wheel",body,piece,teeth);
          check("barrel/cassette",cassette,piece,teeth);
        }
      }
      console.log(selection["slot.wheelset"],detail,b.drivetrain.config,JSON.stringify({count,hits}));
      assert.deepEqual(hits,{});
      totals.cases++;
      return;
    }
    const spin = role("body").matrixWorld.clone();
    const angles = sweep ? 12 : 6;
    if(single){
      for(let deg=0;deg<360;++deg){
        const turn=spin.clone().multiply(new Matrix4().makeRotationZ(Math.PI*deg/180)).multiply(spin.clone().invert());
        totals.singleDegrees++;
        check("body/rear 360",rear,body,deg,turn.multiply(body.root.matrixWorld));
      }
    }
    if (qr && sweep) {
      for (let deg=0;deg<360;++deg) {
        const turn=spin.clone().multiply(new Matrix4().makeRotationZ(Math.PI*deg/180)).multiply(spin.clone().invert());
        totals.qrDegrees++;
        check("cassette/frame 360",frame,cassette,deg,turn.multiply(cassette.root.matrixWorld));
      }
    }
    for (let i=0; i<angles; ++i) {
      const turn = spin.clone().multiply(new Matrix4().makeRotationZ(Math.PI*2*i/angles)).multiply(spin.clone().invert());
      totals.spin++;
      const rotate = m => turn.clone().multiply(m.root.matrixWorld);
      for(const [name,item] of Object.entries({tyre,body,cassette,rotor})) check(name+"/frame",frame,item,i,rotate(item));
      for(const c of chains) check("tyre/chain",c,tyre,i,rotate(tyre));
      check("body/rear",rear,body,i,rotate(body));
      check("rotor/rear",rear,rotor,i,rotate(rotor));
      check("body/caliper",caliper,body,i,rotate(body));
      check("body/axle",axle,body,i,rotate(body));
      check("body/cassette",cassette,body,i,rotate(body));
      check("rotor/caliper",caliper,rotor,i,rotate(rotor));
    }
    const path=[0,.005,.01,.02,.03,.04,.05,.06,.09,.12,.15,.16,.17,.18,.2,.22,.25,.28,.32,.34,.37,.4,.45,.5,.6,.7,.8,.9,1];
    if(b.drive.canFeed) {
      // The first 30% of progress is now devoted to opening the chain.
      // Keep all previous X2 release samples in the new time basis.
      path.push(...path.map(p=>releaseEnd+(1-releaseEnd)*p));
    }
    if(release) {
      for(let i=0;i<=100;++i)path.push(i/100);
      for(let i=270;i<=300;++i)path.push(i/1000);
    }
    for(const p of [...new Set(path.sort((a,b)=>a-b)),0]) {
      totals.assembly++;
      show(p);
      rear.update();
      for(const [name,item] of Object.entries({tyre,body,cassette,rotor,axle,caliper})) check("exit:"+name+"/frame",frame,item,p);
      for(const c of chains) {
        c.update();
        check("exit:tyre/chain",c,tyre,p);
        if (release && p>=.27) {
          for(const [name,item] of [...drive,...extra,...Object.entries({body,axle,cassette,rear,rotor,caliper})])
            check("exit:"+name+"/chain",c,item,p);
        }
        check("exit:frame/chain",frame,c,p);
      }
      for(const [name,item] of extra) {
        check("exit:"+name+"/frame",frame,item,p);
        check("exit:"+name+"/rear",rear,item,p);
        check("exit:"+name+"/cassette",cassette,item,p);
      }
      check("exit:axle/rear",rear,axle,p);
      check("exit:frame/rear",frame,rear,p);
      check("exit:body/rear",body,rear,p);
      check("exit:cassette/rear",cassette,rear,p);
      check("exit:body/cassette",cassette,body,p);
      check("exit:axle/cassette",cassette,axle,p);
    }
    assert.equal(clock.brake.status.rear.wheelRad,0);
    const angle=()=>clock.brake.status.rear.wheelRad;
    for(let i=0;i<6;i++) show(0,.05,true);
    const pedaled=angle();
    assert.ok(pedaled<0,"pedal");
    show(0,.05,false,true);
    show(0,.05,false,true);
    const rolling=angle();
    assert.ok(rolling<pedaled,"coast");
    clock.setPressure("rear",1,0);
    for(let i=0;i<12;i++) show(0,.1,false,true);
    assert.equal(angle(),rolling);
    assert.equal(clock.brake.status.rear.actual,1);
    clock.setPressure("rear",0,0);
    for(let i=0;i<12;i++) show(0,.1,false,true);
    assert.equal(clock.brake.status.rear.actual,0);
    totals.cases++;
    console.log(selection["slot.wheelset"],detail,b.drivetrain.config,selection["slot.seatpost"],
      JSON.stringify({hits}));
    assert.deepEqual(hits,{});
  } finally { b.close(); h.release(); }
}
try {
  if(process.argv.includes("--barrel")){
    for(const s of [model,defaultSelection]) for(const wheel of variants)
      await sample({...s,"slot.wheelset":wheel},"low");
  } else if(process.argv.includes("--qr")){
    for(const s of [model,defaultSelection,{...defaultSelection,"slot.drivetrain_rear":"single_speed_kit"}])
      await sample({...s,"slot.wheelset":variants[1],"slot.rear_frame":model["slot.rear_frame"]},"low");
  } else if(single){
    for(const wheel of variants) for(const detail of ["low","high"])
      await sample({...defaultSelection,"slot.rear_frame":model["slot.rear_frame"],"slot.wheelset":wheel,
        "slot.drivetrain_rear":"single_speed_kit"},detail);
  } else if(process.argv.includes("--default")){
    await sample(defaultSelection,"low");
    await sample(defaultSelection,"high");
  } else if(process.argv.includes("--hard")){
    for(const s of [model,defaultSelection,{...defaultSelection,"slot.drivetrain_rear":"single_speed_kit"}])
      for(const post of [model["slot.seatpost"],defaultSelection["slot.seatpost"]])
        await sample({...s,"slot.wheelset":variants[1],"slot.seatpost":post,"slot.rear_frame":"hardtail_alloy_29"},"low");
  } else if(sweep){
    for(const wheel of variants) for(const post of [model["slot.seatpost"],defaultSelection["slot.seatpost"]])
      for(const detail of ["low","high"]) await sample({...model,"slot.wheelset":wheel,"slot.seatpost":post},detail);
  } else {
    const base={...defaultSelection,"slot.rear_frame":model["slot.rear_frame"]};
    for(const s of [model,base,{...base,"slot.drivetrain_rear":"single_speed_kit"}])
      for(const wheel of variants) await sample({...s,"slot.wheelset":wheel},"low");
  }
  if(sweep) assert.equal(totals.qrDegrees,1440);
  if(single) assert.equal(totals.singleDegrees,2160);
  console.log(totals);
} finally { await stage.close(); }
