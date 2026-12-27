// Measure the actual Three.js transforms before, during and after a drag.
// No browser, fixture screenshots or WebGL context needed to test the linkage.
import assert from "node:assert/strict";
import {build} from "esbuild";
import {Raycaster,Vector3} from "three";
const entry=`
export {expose} from "./src/v5/garage/board";
export {cassette} from "./src/v5/garage/cassette";
export {Rig} from "./src/v5/garage/rig";
export {axleModel,cassetteModel,stackModel} from "./src/v5/garage/cassetteModel";
export {discModel} from "./src/v5/garage/disc";
export {pressureModel,hydraulicModel} from "./src/v5/garage/checks";
export {suspensionModel} from "./src/v5/garage/suspension";
export {linkModel,baggageModel} from "./src/v5/garage/safety";
export {hubModel,truingModel} from "./src/v5/garage/rolling";
export {tubeModel} from "./src/v5/garage/tyre";
export {bearingModel} from "./src/v5/garage/bearings";
export {shiftingModel} from "./src/v5/garage/derailleur";
`;
const {outputFiles}=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:"ts"},bundle:true,format:"esm",write:false});
const parts=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
const failures=[];
let checks=0,frames=0;
const near=(a,b,t=.0001)=>Math.abs(a-b)<=t;
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const position=(node,x=0,y=0,z=0)=>node.position.clone().set(x,y,z).applyMatrix4(node.matrixWorld).toArray();
function test(name,model,step,options,fn){
 const {station=model,scene,qr=false,tool="hand",portrait=false,live=false,teeth=[11,13,15,17,21,24,28,32,37,42,51],...values}=options;
 const r=new parts.Rig({canvas:{clientWidth:portrait?390:1210,clientHeight:portrait?610:565},scene:{},renderer:{render(s,camera){s.updateMatrixWorld(true);camera.updateMatrixWorld(true)}}});
 const w={job:{station},done:!!values.completed,history:[],v:{step,seat:1,offset:0,index:0,gap:0,keeper:1,air:0,slow:0,loose:0,preload:0,runout:0,...values},bike:{qr,teeth,at:Math.floor(teeth.length/2)},tool,live};
 const item=id=>{const node=r.items.get(id)??r.root.getObjectByName(id);assert(node,"missing "+id);return node};
 const hoses=[];
 const attach=r.hose.bind(r);
 r.hose=(parent,c,radius,from,a,out,to,b,into)=>{
   const tube=attach(parent,c,radius,from,a,out,to,b,into);
   hoses.push([tube,r.pin(tube,from,a),r.pin(tube,to,b)]);
   return tube;
 };
 function verify(){
   r.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),"invalid pose "+o.name));
   for(const [tube,a,b] of hoses){
     const {position:p}=tube.geometry.attributes;
     for(const [index,pin] of [[0,a],[p.count-10,b]]){
       const values=["getX","getY","getZ"].map(get=>Array.from({length:9},(_,j)=>p[get](index+j)).reduce((a,b)=>a+b,0)/9);
       assert(distance(values,pin().toArray())<.001,"hose off fitting");
     }
   }
 }
 const drag=(id,gesture,q)=>{r.drag(id,gesture,q);r.paint();verify();frames++};
 try{
  if(scene)parts.expose(r,w,{scene});else parts[model+"Model"](r,w);
  r.lay(.23,.11);r.paint();verify();
  fn({r,w,drag,item});checks++;
 }catch(e){failures.push(name+" — "+e.message)}
 finally{r.dispose()}
}
test("derailleur hanger stays bolted","axle",3,{},({drag,item})=>{
 const a=item("cage"),p=position(a);
 drag("cage","left",-1);
 assert(distance(position(a),p)<.01,"fixed end moved "+distance(position(a),p).toFixed(1));
});
test("rotor spins without its axle","disc",0,{qr:true},({drag,item})=>{
 const bolt=item("axle"),p=position(bolt,40);
 drag("disk","spin",.27);
 assert(distance(position(bolt,40),p)<.01,"quick release rotated with rim");
});
test("brake pivot body fixed to bar","hydraulic",0,{},({drag,item})=>{
 const p=position(item("lever"),51,35);
 drag("lever","press",1);
 assert(distance(position(item("lever"),51,35),p)<.01,"master cylinder moved off bar");
});
test("disc lever body does not rotate","disc",3,{offset:1},({drag,item})=>{
 const p=position(item("brake"),51,35);
 drag("brake","down",1);
 assert(distance(position(item("brake"),51,35),p)<.01,"brake mount rotated");
});
test("spoke stays anchored","truing",1,{},({drag,item})=>{
 const spoke=item("spoke"),p=position(spoke);
 drag("spoke","rock",1.4);
 assert(distance(position(spoke),p)<.01,"spoke endpoints moved with the finger");
});
test("frame stays put during bearing play","bearing",0,{station:"crank",loose:2},({drag,item})=>{
 const frame=item("arm"),p=position(frame);
 drag("arm","rock",1);
 assert(distance(position(frame),p)<.01,"entire frame lifted with crank");
});
test("right-side pump cannot pull apart","suspension",4,{station:"fork",pump:1},({drag,item})=>{
 const x=item("pump").position.x;drag("pump","plunge",2);
 assert(item("pump").position.x-x<=46,"shaft came out of cylinder");
});
test("fixed cassette lock during wrong-way travel","cassette",9,{held:1,socket:1,angle:0,tool:"wrench"},({drag,item})=>{
 drag("ring","ccw",1.2);
 assert(Math.abs(item("ring").rotation.z)<.08,"locked joint turned the wrong way");
});
const points=m=>Array.from({length:m.count},(_,i)=>Array.from(m.instanceMatrix.array.slice(i*16+12,i*16+15)));
function connected(item,open=false){
  const pins=points(item("chain.pins")),plates=points(item("chain.plates"));
  assert.equal(plates.length,2*(pins.length-Number(open)),"lost plate");
  let missing=0;
  for(let i=0;i<pins.length;i++){
    const p=pins[i],q=pins[(i+1)%pins.length],j=2*(i-missing);
    const aligned=j<plates.length&&p.every((a,k)=>near(a+q[k],plates[j][k]+plates[j+1][k]));
    if(!aligned)missing++;
    assert(missing<=Number(open),"gap before pin "+(i+1));
  }
  return pins;
}
for(const family of [0,1,2])for(const [step,id,gesture,sign] of [[0,"shifter","down",1],[3,"cage","left",-1],[4,"wheel","down",1],[17,"wheel","up",-1],[21,"wheel","spin",-1]]){
  test("closed chain during "+id+" "+gesture+" type "+family,"axle",step,{family,qr:family===1},({item,drag})=>{
    let last,displacement=0,movement=0;
    const lens=[];
    for(let i=0;i<=100;i++){
      drag(id,gesture,i*.01*sign);
      const pins=connected(item);
      lens.push(pins.length);
      if(last&&last.length===pins.length)displacement=Math.max(displacement,...pins.map((p,j)=>distance(p,last[j])));
      last=pins;
      for(let j=0;j<pins.length;j++)movement=Math.max(movement,distance(pins[j],pins[(j+1)%pins.length]));
    }
    if(process.argv.includes("--trace"))console.log(id,step,family,Math.min(...lens),Math.max(...lens),"max travel",displacement.toFixed(3),"max pitch",movement.toFixed(3));
    assert.deepEqual([...new Set(lens)],[106],"link count changed");
    assert(displacement<(step===17?14:5),"pin teleported "+displacement);
    assert(movement<11.5,"overstretched link");
  });
}
for(const portrait of [false,true]){
  test("no detached rivet in active chain","link",0,{scene:"chain",portrait,stiff:1},({item,drag})=>{
    for(let i=-25;i<32;i++){drag("pulley","spin",i*.13);connected(item)}
  });
  test("master link only separates after removal","link",4,{scene:"chain",portrait,orient:0},({item,drag})=>{
    connected(item,true);
    const spare=item("spare");
    drag("link","down",2);
    assert(spare.position.z>15,"flipped master link inserted");
  });
  for(const [step,gesture,dir] of [[1,"rock",1],[2,"left",-1],[5,"right",1],[6,"rock",-1]]){
    test("captive master link studs "+step,"link",step,{scene:"chain",portrait,tool:"link",stiff:step<5},({item,drag})=>{
      const start=position(item("stud.right"));
      for(let i=0;i<=30;i++){
        drag("link",gesture,i*dir/18);
        for(const side of ["left","right"])assert(distance(position(item("link."+side)),position(item("stud."+side)))<.001);
      }
      assert(distance(start,position(item("stud.right")))>1,"joint was frozen");
    });
  }
  test("rack retains both clips on the rail","baggage",0,{portrait,scene:"rack",strap:1},({item,drag})=>{
    const anchor=item("bag"),end=item("end"),before=position(end,0,-100);
    const mounts=[-71,71].map(x=>position(anchor,x));
    for(let i=-10;i<=10;i++){
      drag("bag","rock",i*.17);
      assert(distance(mounts[0],position(anchor,-71))<.0001);
      assert(distance(mounts[1],position(anchor,71))<.0001);
    }
    assert(distance(before,position(end,0,-100))>10);
  });
  for(const [id,g,step,opts] of [["paddle","down",2,{}],["paddle","up",5,{pos:10}],["barrel","turn",2,{index:2}],["cable","right",3,{cable:1}],["upOne","tap",2,{teeth:[13]}]]){
    test("shifter housing and links "+id,"shifting",step,{portrait,scene:"shift",live:true,...opts},({item,drag})=>{
      const mount=item("shift.mount"),elbow=item("shift.elbow"),clutch=item("clutch"),guide=item("upperPulley"),jockey=item("lowerPulley"),initial=position(mount);
      const scale=distance(initial,position(mount,1));
      for(let i=-15;i<=15;i++){
        drag(id,g,i/10);
        assert(distance(initial,position(mount))<.01);
        assert(near(distance(position(mount),position(elbow)),70*scale),"B knuckle pivot distance");
        assert(near(distance(position(elbow),position(clutch)),104*scale),"parallel link");
        assert(near(distance(position(item("parallelEar")),position(item("parallelEnd"))),104*scale),"second parallel link");
        assert(near(distance(position(guide),position(jockey)),114*scale),"fixed cage length");
        assert(near(distance(position(clutch),position(guide)),Math.hypot(17,10,18)*scale),"pulley attached to clutch");
      }
    });
  }
}
for(const portrait of [false,true]){
  for(const offset of [-3,-1,0,1,3]){
    for(const [step,id,gesture] of [[3,"caliper","slide"],[3,"brake","down"],[0,"disk","spin"]]){
      test("pads cannot cross rotor "+offset+" "+id,"disc",step,{scene:"disc",portrait,offset,bent:id==="disk"&&!offset?1:0},({item,drag})=>{
        for(let i=-17;i<=17;i++){
          drag(id,gesture,i*.08);
          const centre=item("disc.edge").position.x,cal=item("caliper").position.x;
          const left=cal+item("pad.left").position.x-24,right=cal+item("pad.right").position.x+24;
          assert(left<=centre-7+1e-6&&right>=centre+7-1e-6,"pad intersected blade");
          if(id==="brake"&&i*.08>=1)assert(near(left,centre-7)&&near(right,centre+7));
        }
      });
    }
  }
  for(const [step,part,gesture] of [[2,"end","right"],[3,"hub","right"],[6,"hub","left"],[6,"end","left"]]){
    test("spindle clearance "+part+" "+gesture,"hub",step,{portrait,scene:"hub",in:Number(step===6&&part==="end")},({item,drag})=>{
      const moving=item(part);
      const away=position(moving),tray=item("hub.tray");
      const seat=part==="hub"?position(tray):position(tray,155,155,19);
      if(gesture==="left")assert(distance(away,seat)<.0001,"not starting on tray");
      for(let i=0;i<=45;i++){
        drag(part,gesture,(gesture==="left"?-1:1)*i/40);
        const {x,y,z}=moving.position;
        const d=Math.hypot(x,y);
        if(d>.01&&d<(part==="hub"?157:91))assert(z>100,"sideways movement before clearing axle "+z);
      }
      assert(distance(position(moving),away)>210,"insufficient clearance");
      if(gesture==="right")assert(distance(position(moving),seat)<.0001,"not ending on tray");
      if(gesture==="left")assert(near(moving.position.x,0)&&near(moving.position.y,0));
    });
  }
  test("ratchet free only in reverse","hub",7,{portrait,scene:"hub"},({item,drag})=>{
    drag("hub","cw",1.05);assert(near(item("hub.shell").rotation.z,-1.05));
    drag("hub","ccw",-.78);assert(near(item("hub.shell").rotation.z,0)&&near(item("hub").rotation.z,.78));
  });
  test("pawl stays on pivot","hub",4,{portrait,scene:"hub",slip:1},({item,drag})=>{
    const pawl=item("pawl"),point=position(pawl),tip=position(pawl,50);
    drag("pawl","press",1);assert(distance(point,position(pawl))<.0001);
    assert(distance(position(pawl,50),tip)>5);
  });
  test("only spoke centre deflects","truing",1,{portrait,scene:"rim"},({item,drag})=>{
    const s=item("spoke"),mid=item("spoke.contact");
    const [top,bottom]=s.children.filter(c=>c.isMesh),seat=position(top,0,-.5),foot=position(bottom,0,.5),p=position(mid);
    for(let i=-15;i<15;i++){
      drag("spoke","rock",i*.09);
      assert(distance(position(top,0,-.5),seat)<.0001&&distance(position(bottom,0,.5),foot)<.0001);
      assert(distance(position(top,0,.5),position(mid))<.0001&&distance(position(bottom,0,-.5),position(mid))<.0001);
    }
    assert(distance(p,position(mid))>1);
    const bolt=position(item("rim.axle"),12,0);
    drag("rim","spin",.43);assert(distance(position(item("rim.axle"),12,0),bolt)<.0001);
  });
}
for(const portrait of [false,true]){
  const from=(node,other)=>node.worldToLocal(other.getWorldPosition(other.position.clone()));
  for(const [step,gesture,sign] of [[2,"right",1],[18,"left",-1]]){
    test("through axle clears both eyes "+step,"axle",step,{portrait},({item,drag})=>{
      const axle=item("axle"),tray=item("axle.tray");
      for(let i=0;i<=62;i++){
        drag("axle",gesture,sign*i/100);
        const t=sign>0?i:62-i;
        if(t===0)assert(near(axle.position.z,126)&&near(axle.position.x,0)&&near(axle.position.y,0));
        if(t===62)assert(near(from(tray,axle).x,99)&&near(from(tray,axle).y,0));
        if(Math.abs(axle.position.x)>.001&&axle.position.y>tray.position.y+.01){
          assert(axle.position.z-210*Math.cos(axle.rotation.y)>122,"axle turned inside dropout");
        }
      }
    });
  }
  for(const qr of [true,false]){
    test("drop before transfer "+qr,"axle",4,{portrait,qr},({item,drag})=>{
      const hub=item("wheel"),frame=item("frame.end"),brake=item("caliper"),contact=from(frame,brake);
      for(let i=0;i<=86;i++){
        drag("wheel","down",i/100);
        assert(from(frame,brake).distanceTo(contact)<1e-6,"caliper followed wheel");
        if(hub.position.y>-310&&hub.position.x<180)assert(near(hub.position.z,-14)&&near(hub.position.x,0));
        if(qr)assert(near(from(item("wheel.skewer"),item("lever")).z,147));
        else if(hub.position.z<145)assert(item("axle.tray").position.x-hub.position.x>198+116,"tire intersects tray");
      }
      assert(hub.position.x>200);
    });
  }
  for(const loose of [0,3]){
    test("crank spindle retained "+loose,"bearing",0,{station:"crank",scene:"crank",portrait,loose},({item,drag})=>{
      const bearing=item("crank.cup"),shaft=item("crank.spindle"),pedal=item("pedal.platform"),pin=item("pedal.spindle");
      const axis=position(bearing),foot=position(pedal,55),centre=position(pedal);
      for(let i=-25;i<=25;i++){
        drag("arm","rock",i/16);
        const p=from(bearing,shaft);
        assert(near(p.x,0)&&near(p.y,0)&&Math.abs(p.z)+11.5<36,"bearing lost engagement");
        drag("motion","spin",i*.07);
        assert(distance(position(bearing),axis)<.001);
        assert(near(distance(position(pedal),position(pin)),9));
        assert(distance(position(pedal,55).map((x,i)=>x-position(pedal)[i]),foot.map((x,i)=>x-centre[i]))<.001);
      }
    });
  }
  for(const station of ["fork","shock"]){
    const readings=[];
    for(const [air,lock] of [[-2,0],[0,0],[3,0],[0,1]]){
      test(station+" load "+air+"/"+lock,"suspension",1,{station,air,lock,portrait},({r,item,drag})=>{
        const seal=item("seal"),crown=item("crown"),y=seal.position.y;
        const axle=station==="fork"?item("fork.wheel"):item("air"),a=position(axle);
        drag("crown","down",-.8);assert(near(crown.position.y,0));
        for(let j=0;j<=31;j++){
          drag("crown","down",j*.02);
          assert(near(seal.position.y,y)&&crown.position.y<=0&&crown.position.y>=-72);
          assert(distance(position(axle),a)<1e-5,"lower moved under compression");
        }
        const travel=-crown.position.y;readings.push(travel);
        drag("crown","down",1);assert(near(crown.position.y,-travel));
        const t=performance.now();
        r.spring.load(0,t);
        r.spring.advance(t+r.spring.duration*.1);
        assert(-crown.position.y<travel&&crown.position.y<0,"lost rebound stroke");
        r.spring.advance(t+r.spring.duration*2);
        assert(near(crown.position.y,0)&&near(seal.position.y-y,travel));
        if(lock)assert(readings[0]>readings[1]&&readings[1]>readings[2]&&readings[3]<readings[1],"air/lock has no effect "+readings);
      });
    }
    test(station+" high pressure hose","suspension",4,{station,pump:1,portrait},({item,drag})=>{
      const p=position(item("air")),tip=item("air.chuck");
      for(let j=-35;j<=35;j++){
        drag("pump","plunge",j/23);
        assert(item("pump").position.x>=62&&item("pump").position.x<=102);
        drag("air","ccw",j/27);
        assert(distance(position(item("air")),p)<1e-6);
        if(j===0)assert(near(tip.position.y,10));
      }
    });
  }
  test("tire pressure valve and piston","pressure",1,{portrait,regulate:1,scene:"tube",level:0},({item,drag})=>{
    const valve=item("valve.stem"),origin=position(valve);
    for(let j=-28;j<=28;j++){
      drag("pump","pump",j/21);
      assert(item("pump").position.y>=142&&item("pump").position.y<=199);
      drag("valve","right",j/29);
      assert(distance(position(valve),origin)<.001,"valve extracted with chuck");
      if(j===0)assert(near(item("valve.chuck").position.x,0));
    }
  });
  for(const [step,sign] of [[3,1],[8,-1]]){
    test("inner tube moves with one stem "+step,"tube",step,{scene:"tube",portrait,injury:0,sealed:1},({item,drag,r})=>{
      let count=0;r.root.traverse(o=>{if(o.name==="valve.stem")count++});assert.equal(count,1);
      const tube=item("tube"),stem=item("valve"),wheel=item("tread");
      const dock=()=>assert(distance(position(item("tube.tray")),position(tube))<.001);
      const installed=()=>assert(distance(position(wheel,0,0,14),position(tube))<.001);
      if(sign===1)installed();else dock();
      for(let i=0;i<=62;i++){
        drag("tube",sign===1?"right":"left",sign*i/100);
        assert(near(from(tube,stem).y,-136));
      }
      if(sign===1)dock();else installed();
    });
  }
  for(const step of [4,10])test("pump on tube "+step,"tube",step,{scene:"tube",portrait,tool:"pump",injury:0},({item,drag})=>{
    const stem=position(item("valve"));
    for(let i=-18;i<=22;i++){
      drag("valve","pump",i/17);
      assert(distance(position(item("valve")),stem)<.001);
      assert(item("pump.grip").position.y>=69&&item("pump.grip").position.y<=114);
    }
  });
}
for(const portrait of [false,true]){
  for(const family of [0,1,2]){
    const seats=family===1?[94]:[120.6,106.4,86.4,76.2,12,...(family===2?[4.3]:[])];
    for(const [i,z] of seats.entries()){
      if(i!==5)test("stack withdrawal "+family+"/"+i,"stack",10,{portrait,family,out:i},({item,drag})=>{
        const p=item("outer"),slot=item("slot."+i);
        assert(near(p.position.z,z));
        for(let j=0;j<=62;j++){
          drag("outer","right",j/100);
          if(j<30)assert(near(p.position.x,0)&&near(p.position.y,0)&&near(p.rotation.y,0));
          if(j>=30&&j<=45)assert(p.position.z>=233,"rotated before clearing freehub");
          for(let k=i+1;k<Math.min(seats.length,5);k++){
            const inner=item("stack.part."+k);
            assert(near(inner.position.z,seats[k])&&near(inner.position.x,0));
          }
        }
        assert(distance(position(p),position(slot,0,8,9))<1e-4,"not at tray");
      });
      test("stack installation "+family+"/"+i,"stack",11,{portrait,family,out:i+1,selected:i+1,key:0},({item,drag})=>{
        const p=item("loose"),hub=item("stack.freehub"),thread=family===1||!i,dir=thread?1:-1;
        for(let j=0;j<=62;j++){
          drag("loose",thread?"cw":"left",j/100*dir);
          if(j>=24){
            const local=hub.worldToLocal(p.getWorldPosition(p.position.clone()));
            assert(Math.hypot(local.x,local.y)<1e-6&&local.z>=z-.0001,"part off shaft");
            assert(near(p.rotation.y,hub.rotation.y));
          }
        }
        assert(distance(position(p),position(hub,0,0,z))<.0001,"part not seated");
      });
    }
  }
  for(const [step,gesture,bead,sign,start,end] of [[2,"down",0,1,0,-12],[2,"up",1,-1,-12,32],[9,"down",1,1,32,0]]){
    test("bead remains joined "+step+gesture,"tube",step,{portrait,scene:"tube",injury:0,bead,tool:sign<0?"lever":"hand"},({item,drag})=>{
      const p=item("bead"),rim=item("tread"),centre=position(rim);
      assert(near(p.position.y,start));
      for(let i=0;i<=31;i++){
        drag("bead",gesture,sign*i/50);
        assert(distance(centre,position(rim))<.001);
      }
      assert(near(p.position.y,end));
    });
  }
  test("patch pressed on hole","tube",7,{portrait,scene:"tube",injury:0,tool:"patch"},({item,drag})=>{
    const hole=position(item("hole"));
    for(let j=0;j<=25;j++){
      drag("hole","press",j/20);
      assert(distance(hole,position(item("hole")))<.0001);
      assert(item("tube.patch").position.z>=3);
    }
    assert(near(item("tube.patch").position.z,3));
  });
  test("remove object not entire tire","tube",6,{portrait,scene:"tube",injury:0,found:1,tool:"tweezer"},({item,drag})=>{
    const base=position(item("sector1")),a=position(item("injury"));
    for(let j=0;j<=31;j++){
      drag("injury","right",j/50);
      assert(distance(base,position(item("sector1")))<.0001);
    }
    assert(distance(a,position(item("injury")))>78);
  });
}
// A layout effect rebuilds the model after each successful step. Compare
// actual pre-release and rebuilt matrices, not just the saved values.
for(const direction of [-1,1])for(const family of [0,1]){
  let state={family},previous;
  const record=item=>[..."wheel.rim wheel.drive drive.chainring".split(" ").map(id=>item(id).rotation.z),...points(item("chain.pins")).flat()];
  for(const [n,id,g,q] of [[0,"shifter","down",.65],[1],[21,"wheel","spin",direction*1.13],[22],[23,"shifter","up",-.82],[23]]){
    test("rebuild "+family+"/"+n+"/"+id+"/"+direction,"axle",n,{...state,station:"cassette"},({w,item,drag})=>{
      if(!id){
        const after=record(item);
        assert.equal(previous.length,after.length);
        assert(Math.max(...after.map((v,i)=>Math.abs(v-previous[i])))<1e-4,"phase reset at handoff");
        return;
      }
      const before=record(item);
      drag(id,g,q);
      previous=record(item);
      assert(!near(previous[0],before[0]),"rim did not turn");
      if(n===21&&q>0)assert(near(previous[1],before[1])&&near(previous[2],before[2]),"coasting moved cranks");
      else assert(!near(previous[1],before[1])&&!near(previous[2],before[2]),"drive path open");
      parts.cassette(w).ops.find(o=>o.id===id).perform(q);
      state={...w.v};delete state.step;
      if(w.done)state.completed=1;
    });
  }
}
for(const qr of [false,true]){
  test("unobstructed "+(qr?"quick-release slot":"axle bore"),"axle",4,{qr},({item,r})=>{
    const hub=item("wheel"),seat=item("frame.end");
    const check=(x,y,roots)=>{
      const from=new Vector3(...position(hub,x,y,180)),into=new Vector3(...position(hub,x,y,-150));
      const ray=new Raycaster(from,into.clone().sub(from).normalize(),0,from.distanceTo(into));
      const hit=ray.intersectObjects(roots,true)[0];
      assert(!hit,"blocked by "+(hit?.object.name||hit?.object.parent.name)+" at "+[x,y]+" z="+(hit?hub.worldToLocal(hit.point).z:""));
    };
    if(qr){
      for(let y=0;y>=-176;y-=2)for(const x of [-5.5,0,5.5])check(x,y,[seat,item("frame.hanger")]);
    }else{
      check(0,0,[r.root]);
      for(let k=0;k<24;k++){
        const a=k*Math.PI/12;
        check(9.98*Math.cos(a),9.98*Math.sin(a),[r.root]);
      }
    }
  });
}
test("a hidden tool cannot intercept a pick","bearing",1,{},({r})=>{
  const post=r.group(r.root,769,265,221,"visible"),rack=r.group(r.root,769,265,260);
  const tool=r.group(rack,0,0,0,"unavailable");
  for(const g of [post,tool])r.disk(g,"#36485a",[0,0,0],32,19);
  r.at("visible",post);
  r.lay();r.paint();
  const {x,y}=r.screen("visible");
  assert.equal(r.hit(x,y),"unavailable");
  rack.visible=false;
  assert.equal(r.hit(x,y),"visible");
});
if(failures.length)console.error(failures.join("\n"));
console.log(checks+" passed, "+failures.length+" failed, "+frames+" poses");
if(failures.length)process.exitCode=1;
