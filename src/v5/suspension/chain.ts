import { InstancedMesh, Matrix4 } from "three";
import type { Body } from "../../v4/integration/body";
import { BB, CHAIN_PITCH } from "../../engine/frameDatums";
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
    const cyclic=(i:number)=>(i+n)%n;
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
  return {route,restore};
}
