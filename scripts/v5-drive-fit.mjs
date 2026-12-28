import {build} from "esbuild";
import {sim,assert,close} from "./sandbox-kit.mjs";
import {Vector3,Raycaster} from "three";

// Inspect the real retained scene of every build, including the interior
// of every recess. No snapshot or rendered colour can satisfy a ray test.
const {outputFiles}=await build({stdin:{contents:'export {Bicycle} from "./src/v5/design/bicycle"',resolveDir:process.cwd()},bundle:true,format:"esm",write:false});
const {Bicycle}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
let sockets=0,rays=0,poses=0;
const fail=[],types=new Set();
for(const family of sim.families){
  const plan=sim.factory(family),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700},config={s,plan,fit};
  const d=sim.starting({config}),w=sim.mountedWorld(plan,d,s);
  const m=new Bicycle({config,s,gear:{rings:w.rings},canvas:{clientWidth:1366,clientHeight:820},scene:{}},d);
  const item=id=>{const n=m.items.get(id);assert(n,"missing "+family+" "+id);return n};
  const seat=(o,x=0,y=0,z=0)=>o.localToWorld(new Vector3(x,y,z));
  const ray=new Raycaster();
  try{
    m.root.updateMatrixWorld(true);
    for(const [id,b] of [...w.bolts,...["B","H","L","fdLow","fdHigh"].filter(k=>w.parts.has(k)).map(k=>[k,{drive:"driver",size:2}])]){
      if(!["hex","star","driver"].includes(b.drive))continue;
      const o=item(id),head=o.children.find(n=>n.userData.socket),q=head?.userData.socket;
      if(q?.type!==b.drive||q?.size!==b.size){fail.push([family,id,"wrong key",b.size,q]);continue}
      types.add(q.type+q.size);
      const axial=seat(o,0,0,-1).sub(seat(o)).normalize(),profile=sim.keyProfile(q.type,q.size);
      const depth=(x,y)=>{
        const start=seat(o,x,y,q.top+1);
        ray.set(start,axial);
        const hit=ray.intersectObject(head,false)[0];rays++;
        return hit?o.worldToLocal(hit.point).z:-Infinity;
      };
      const name=family+" "+id;
      const n=q.type==="driver"?4:6;
      for(const [x,y] of profile){
        if(depth(x,y)>q.seat+.001){fail.push([name,"blocked",x,y]);break}
      }
      const [x,y]=profile[0],a=Math.PI/n;
      if(!Number.isFinite(depth(x*Math.cos(a)-y*Math.sin(a),y*Math.cos(a)+x*Math.sin(a))))
        fail.push([name,"drive not indexed"]);
      sockets++;
    }
    const mech=m.drive.mech,single=d.cogs.length===1,n=sim.pulleySize(d),[a,b]=sim.armLengths(d.cogs.at(-1));
    const mount=mech.base,elbow=mech.moving,pin=mech.clutch;
    for(let gear=0;gear<d.cogs.length-.9;gear+=.5){
      for(const tilt of [0,.094,-.13])for(const open of [false,true]){
        const q=gear*.29+.47;
        m.pose(0,d.suspension==="full"?70:0,q,gear,0,0,{tilt,error:14*tilt,offset:0,open,absent:false});
        m.root.updateMatrixWorld(true);
        const g=seat(mech.guide),j=seat(mech.tension),p=seat(pin);
        close(g.distanceTo(j),114);
        close(mech.guide.rotation.z+mech.cage.rotation.z,Math.PI*2*q*d.ring/n);
        close(mech.tension.rotation.z+mech.cage.rotation.z,-Math.PI*2*q*d.ring/n);
        if(!single){
          assert(seat(elbow).x<seat(mount).x&&seat(elbow).y<seat(mount).y,"elbow on chainstay side "+family);
          close(seat(mount).distanceTo(seat(elbow)),a);
          close(seat(elbow).distanceTo(p),b);
          close(seat(mech.cage,...sim.platePin,sim.plateDepth).distanceTo(p),0);
        }
        for(const [id,wheel] of [["upperBolt",mech.guide],["lowerBolt",mech.tension]]){
          const bolt=item(id);
          close(seat(bolt,0,0,-9.43).distanceTo(seat(wheel)),0);
          close(seat(bolt,0,0,2).distanceTo(seat(wheel,0,0,-11.43)),0);
        }
        poses++;
      }
    }
  }finally{m.dispose()}
}
console.log({sockets,types:[...types],rays,poses,errors:fail.length});
assert.deepEqual(fail.slice(0,12),[]);
