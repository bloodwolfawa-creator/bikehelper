import { InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { Body } from "../../v4/integration/body";
import { BB, CHAIN_PITCH, pitchRadius } from "../../engine/frameDatums";
import { axle, type RearPose } from "./kinematics";

const [x0,y0]=BB, rx=axle.x,ry=axle.y;
const direction=Math.atan2(ry-y0,rx-x0);

// The V4 shift solver already lays out individual plates, rollers, tilted
// axes and even a lifted chain in a missed shift. Preserve its phase and
// lateral motion. Only reroute the XY loop for the displaced rear axle.
export function movableDrive(body:Body){
  const tables=body.items.flatMap(({unit})=>unit.mesh instanceof InstancedMesh &&
    /^chain_(1x|12s)$/.test(unit.id)?[{mesh:unit.mesh,base:unit.mesh.instanceMatrix.array.slice(),version:-1}]:[]);
  const n=tables[3]?.mesh.count??0;
  const arr=()=>new Float64Array(n);
  const x=arr(),y=arr(),w=arr(),u=arr(),v=arr(),px=arr(),py=arr(),lengths=new Float64Array(n+1);
  const cyclic=(i:number)=>(i+n)%n;
  const runs:{from:number;to:number}[]=[];
  // The installed chain can be at any phase, including a join in the
  // middle of a run. Detect straight sections in the source only and
  // preserve intentional bends (wrapped pins, a lifted or skipped link).
  function findRuns(){
    runs.length=0;
    const straight=(i:number)=>{
      const a=cyclic(i-1),b=next(i);
      return Math.abs((x[i]-x[a])*(y[b]-y[i])-(y[i]-y[a])*(x[b]-x[i]))<CHAIN_PITCH**2*.015;
    };
    let corner=0;
    while(corner<n&&straight(corner))corner++;
    if(corner===n)return;
    let from=corner;
    for(let k=corner+1;k<=corner+n;k++){
      if(straight(k%n))continue;
      if(k-from>=10)runs.push({from,to:k});
      from=k;
    }
  }
  const angle=new Matrix4(),cassette=new Matrix4(),hanger=new Matrix4();
  const next=(i:number)=>i+1===n?0:i+1;
  const align=(out:Matrix4,a:number,p:RearPose)=>{
    out.makeRotationZ(a);
    return out.setPosition(p.x-rx*Math.cos(a)+ry*Math.sin(a),p.y-rx*Math.sin(a)-ry*Math.cos(a),0);
  };
  function restore(){
    for(const t of tables)if(t.version===t.mesh.instanceMatrix.version){
      t.mesh.instanceMatrix.array.set(t.base);
      t.mesh.instanceMatrix.needsUpdate=true;
      t.version=-1;
    }
  }
  function route(p:RearPose){
    const a=Math.atan2(p.y-y0,p.x-x0)-direction;
    align(cassette,a,p);
    align(hanger,a,p);
    if(!n||Math.abs(a)<1e-10){restore();return {cassette,hanger}}
    // The drive may pause between two suspension samples. Keep the last
    // authored tables, never transform our own edited matrices again.
    for(const t of tables)if(t.version!==t.mesh.instanceMatrix.version)t.base.set(t.mesh.instanceMatrix.array);
    const pins=tables[3].base;
    let front=0,rear=0;
    for(let i=0;i<n;i++){
      x[i]=pins[16*i+12]; y[i]=pins[16*i+13];
      if(x[i]>x[front])front=i;
      if(x[i]<x[rear])rear=i;
      w[i]=Math.max(0,Math.min(1,(-x[i]-.37)/.74));
    }
    findRuns();
    let length=0;
    for(let i=0;i<n;i++)length+=Math.hypot(x[next(i)]-x[i],y[next(i)]-y[i]);
    const c=Math.cos(a),s=Math.sin(a);
    function warp(takeup:number) {
      const cr=Math.cos(a+takeup),sr=Math.sin(a+takeup);
      for(let i=0;i<n;i++){
        const fx=x0+c*(x[i]-x0)-s*(y[i]-y0),fy=y0+s*(x[i]-x0)+c*(y[i]-y0);
        const hx=p.x+cr*(x[i]-rx)-sr*(y[i]-ry),hy=p.y+sr*(x[i]-rx)+cr*(y[i]-ry);
        u[i]=fx+w[i]*(hx-fx); v[i]=fy+w[i]*(hy-fy);
      }
      // A varying rotation applied to every individual pin would bow a
      // tensioned run. Use a single chord between its moving contacts.
      for(const {from,to} of runs){
        const l=from%n,r=to%n;
        for(let k=from+1;k<to;k++){
          const t=(k-from)/(to-from);
          u[k%n]=u[l]+(u[r]-u[l])*t;
          v[k%n]=v[l]+(v[r]-v[l])*t;
        }
      }
      for(let i=0;i<n;i++)lengths[i+1]=lengths[i]+Math.hypot(u[next(i)]-u[i],v[next(i)]-v[i]);
      return lengths[n]-length;
    }
    // Approximate a spring tensioner as an additional rotation of the rear
    // carrier at the hanger. Match the installed perimeter before sampling.
    let turn=0,err=warp(0);
    for(let k=0;k<3 && Math.abs(err)>1e-6;k++){
      const slope=(warp(turn+.001)-err)*1000;
      // Stay on the tensioned branch at both ends of the cassette.
      // Where travel runs out, share the residual over the full loop.
      if(slope>-.04){warp(turn);break}
      turn=Math.max(0,Math.min(.20,turn-err/slope));
      err=warp(turn);
      if(turn===.20)break;
    }
    align(hanger,a+turn,p);
    // Rotate around the fixed chainring without changing the crank clock.
    // Restore uniform pitch and a closed loop, including fractional shifts.
    const pitch=lengths[n]/n;
    const ring=body.drive.gearing?.ring??32;
    const phase=lengths[front]-pitch*front+a*ring*CHAIN_PITCH/(2*Math.PI);
    const interp=(z:Float64Array,i:number,t:number)=>{
      const a=z[cyclic(i-1)],b=z[i],c=z[next(i)],d=z[cyclic(i+2)];
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    };
    let k=0;
    for(let i=0;i<n;i++){
      const target=(i*pitch+phase+lengths[n])%lengths[n];
      if(lengths[k]>target)k=0;
      while(k+1<n && lengths[k+1]<target)k++;
      const t=(target-lengths[k])/(lengths[k+1]-lengths[k]);
      px[i]=interp(u,k,t); py[i]=interp(v,k,t);
    }
    align(cassette,Math.atan2(py[rear]-p.y,px[rear]-p.x)-Math.atan2(y[rear]-ry,x[rear]-rx),p);
    for(let i=0;i<n;i++){
      const j=next(i),k=16*i,slot=i%2===0?1:0;
      const delta=Math.atan2(py[j]-py[i],px[j]-px[i])-Math.atan2(y[j]-y[i],x[j]-x[i]);
      const cs=Math.cos(delta),sn=Math.sin(delta);
      const xmid=(x[i]+x[j])*.5,ymid=(y[i]+y[j])*.5;
      const tx=(px[i]+px[j])*.5-xmid*cs+ymid*sn,ty=(py[i]+py[j])*.5-xmid*sn-ymid*cs;
      const {base,mesh}=tables[slot];
      for(const side of [0,1]){
        const index=i-i%2+side;
        angle.fromArray(base,index*16);
        const m=angle.elements;
        for(let col=0;col<16;col+=4){
          const xx=m[col],yy=m[col+1];
          m[col]=xx*cs-yy*sn; m[col+1]=xx*sn+yy*cs;
        }
        m[12]+=tx;m[13]+=ty;
        mesh.setMatrixAt(index,angle);
      }
      for(let t=2;t<4;t++){
        const out=tables[t].mesh.instanceMatrix.array;
        out[k+12]=px[i];out[k+13]=py[i];
      }
    }
    for(const t of tables){t.mesh.instanceMatrix.needsUpdate=true;t.version=t.mesh.instanceMatrix.version}
    return {cassette,hanger};
  }
  const lateral=arr(),before=new Vector3(),after=new Vector3(),tilt=new Quaternion(),turn=new Matrix4();
  // A loose stack carries the engaged links with it. Fade the deflection
  // along the runs to their next fixed contact (cage or front chainring).
  // This uses the last composed XY loop so it also works at full travel.
  function deflect(p:{x:number;y:number},play:number){
    if(!n||!play)return;
    const pins=tables[3].mesh.instanceMatrix.array;
    const radius=pitchRadius(body.drive.gearing?.teeth??18);
    for(let i=0;i<n;i++){
      const k=16*i,dx=pins[k+12]-p.x,dy=pins[k+13]-p.y;
      const distance=Math.max(0,Math.hypot(dx,dy)-radius-.009);
      const t=Math.min(1,distance/(dy<0?.095:.58));
      lateral[i]=play*(1-t*t*(3-2*t));
    }
    for(let i=0;i<n;i++){
      const j=next(i),a=16*i,b=16*j;
      before.set(pins[b+12]-pins[a+12],pins[b+13]-pins[a+13],pins[b+14]-pins[a+14]);
      after.copy(before);after.z+=lateral[j]-lateral[i];
      tilt.setFromUnitVectors(before.normalize(),after.normalize());
      turn.makeRotationFromQuaternion(tilt);
      const centre=before.set((pins[a+12]+pins[b+12])*.5,(pins[a+13]+pins[b+13])*.5,(pins[a+14]+pins[b+14])*.5);
      const offset=after.copy(centre).applyQuaternion(tilt).negate().add(centre);
      offset.z+=(lateral[i]+lateral[j])*.5;
      turn.setPosition(offset);
      const plate=tables[i%2?0:1].mesh;
      for(let side=0;side<2;side++){
        const index=i-i%2+side;
        plate.getMatrixAt(index,angle);
        plate.setMatrixAt(index,angle.premultiply(turn));
      }
    }
    for(let i=0;i<n;i++)for(let j=2;j<4;j++)tables[j].mesh.instanceMatrix.array[16*i+14]+=lateral[i];
    for(const t of tables){t.mesh.instanceMatrix.needsUpdate=true;t.version=t.mesh.instanceMatrix.version}
  }
  let displaced=false;
  function apply(p:RearPose,play=0){
    if(displaced)restore();
    const result=route(p);
    displaced=!!play;
    if(play){
      for(const t of tables)if(t.version!==t.mesh.instanceMatrix.version)t.base.set(t.mesh.instanceMatrix.array);
      deflect(p,play);
      result.cassette.elements[14]+=play;
    }
    return result;
  }
  return {route:apply,restore};
}
