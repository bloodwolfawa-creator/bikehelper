import {carbon,dark,gold,grey,gun,polar,silver,tau,type Drawing,type Node} from "./art";
import {cassettePack,splines,toolSlots,toothedPlate,type Pack} from "./gearStack";
import {cogZ,gearR,type Design,type XY} from "./geometry";
import {freeBody} from "./floating";
import type {AxleSpec} from "./standards";
import {threadMesh,bearingUnit} from "../sandbox/fasteners";

const circle=(r:number,n=72)=>Array.from({length:n},(_,i)=>polar(i*tau/n,r).slice(0,2) as XY);
const at=(r:number,a:number):XY=>[r*Math.cos(a),r*Math.sin(a)];
const lockRadius=(f:Pack)=>f.core-.86;
const shoulderRadius=(n:number,f:Pack)=>Math.min(f.top+2.28,gearR(n)-4.05);
const dogPlane=(f:Pack)=>f.trail;
// Six tapered lands align between rings so that each rivet ends on metal.
export function blade(m:Drawing,parent:Node,c:string,n:number,f:Pack,cap=false){
  const r=gearR(n),windows:XY[][]=[cap?circle(lockRadius(f)+.17):splines(f,true)];
  const a=f.top+3.45,b=r-7.36;
  if(b-a>4){
    for(let k=0;k<6;k++){
      const u=tau*k/6,s=tau/6;
      const path:XY[]=[];
      for(let i=0;i<=10;i++){
        const t=4.6/a;
        path.push(at(a,u+t+(s-2*t)*i/10));
      }
      for(let i=10;i>=0;i--){
        const t=3.31/b;
        path.push(at(b,u+t+(s-2*t)*i/10));
      }
      windows.push(path);
    }
  }
  return m.shape(parent,c,[0,0,0],toothedPlate(n,r),f.width,0,[],windows);
}
function clusterArms(m:Drawing,parent:Node,f:Pack,cogs:number[],last:number){
  const outer=gearR(cogs[cogs.length-1])-8.6;
  if(outer<f.top+4)return;
  const start=f.top+1.35,reach=outer-start,length=reach+3;
  const arm=m.group(parent,0,0,last-f.width*.5-1.33);arm.userData.inspect="六臂托架";
  m.washer(arm,carbon,[0,0,0],start+2,f.top+.18,2.66,60);
  for(let i=0;i<6;i++){
    const b=m.group(arm);b.rotation.z=i*tau/6;
    const cut=Math.max(0,Math.floor((length-9)/10));
    const holes=Array.from({length:cut},(_,j)=>[start+5+(length-12)*(j+.5)/cut,0,2.46] as [number,number,number]);
    m.shape(b,carbon,[0,0,0],[[start-.42,-5],[start+3,-6.25],[outer+1.16,-3.42],[outer+3,-1.88],
      [outer+3,1.88],[outer+1.16,3.42],[start+3,6.25],[start-.42,5]],2.66,.15,holes);
    m.disk(b,grey,[outer,0,-1.49],2.36,.65,18);
    m.disk(b,gun,[outer,0,-1.84],1.28,.22,12);
  }
}

function driverBody(m:Drawing,driver:Node,f:Pack,spec:AxleSpec,boss:number,back:number,end:number){
  const cut=lockRadius(f),flange=Math.min(f.top+2.17,18.8);
  const rear=back-1.35;
  // Cartridge bearings support the rotating driver on the fixed axle.
  const out=end-5.45,inner=11.98;
  for(const z of [boss+2.54,out-2.5])bearingUnit(m,m.group(driver,0,0,z),inner,spec.core+.04,5);
  const barrel=Math.min(12.68,f.core-.5);
  m.washer(driver,gun,[0,0,(boss+out)/2],barrel,inner,out-boss,56);
  const lip=Math.max(barrel,cut+.065);
  if(rear>boss){
    const stem=Math.min(f.core+.08,lip+1.14);
    if(Math.min(out,rear)>boss)m.washer(driver,carbon,[0,0,(Math.min(out,rear)+boss)/2],stem,barrel,Math.min(out,rear)-boss);
    if(out<rear)m.washer(driver,grey,[0,0,(out+rear)/2],stem,cut+.065,rear-out);
    m.washer(driver,grey,[0,0,back-.675],flange,out<back?cut+.065:barrel,1.35,56);
  }
  const saddle=Math.max(back,out);
  if(back<out)m.shape(driver,grey,[0,0,(back+out)/2],splines(f,false),out-back,0,[[0,0,barrel]]);
  m.shape(driver,grey,[0,0,(end+saddle)/2],splines(f,false),end-saddle,0,[[0,0,cut+.065]]).userData.inspect="花键";
  m.ring(driver,gun,[0,0,end-.02],f.core-.55,.16,48);
  return freeBody(m,driver,boss);
}
function retainingRing(m:Drawing,cassette:Node,f:Pack,n:number,face:number,end:number){
  const lock=m.group(cassette,0,0,face+1.22,"lockring"),r=lockRadius(f);
  const grip=Math.min(gearR(n)-4.35,r+1.9);
  const depth=face-end+5.17;
  // A true female 12-spline drive, a captive face washer and a threaded
  // tail project through the small sprocket into the driver.
  m.washer(lock,silver,[0,0,-1.03],grip,r+.09,.38,68);
  m.shape(lock,dark,[0,0,.13],circle(grip-.1),1.94,0,[],[toolSlots(true)]).userData.inspect="十二槽";
  m.shape(lock,gun,[0,0,-.84-(depth+.38)*.5],circle(r-.42),depth+.38,0,[],[toolSlots(true)]);
  const thread=threadMesh(m,lock,r,5.16,1,1,64);thread.position.z=end-face-1.22;
  m.ring(lock,grey,[0,0,1.10],grip-.68,.21,60);
  for(let j=0;j<24;j++)m.box(lock,j===0?gold:gun,polar(tau*j/24,grip-1.31,1.114),[.7,.58,.12],0,tau*j/24);
  m.batch(lock);
}

// The smallest pair on the trail cassette bears on mating face dogs.
// The short front sprocket is supported by the next one, not by a second
// imaginary spline passing through the threaded recess.
function dogs(m:Drawing,p:Node,f:Pack,n:number,high:boolean){
  const a=lockRadius(f)+.24,b=shoulderRadius(n,f),h=f.step-f.width;
  const z=high?-(f.width+h)*.5:f.width*.5+h*.5;
  for(let j=0;j<12;j++){
    const t=tau*j/12,k=tau/12,half=j===0?.17:.25;
    const from=high?t-half*k:t+half*k+.002;
    const to=high?t+half*k:t+(1-(j===11?.17:.25))*k-.002;
    m.arc(p,high?grey:gun,[0,0,z],b,high?a:f.top+.16,h,from,to,4).userData.inspect="端面卡齿";
  }
}
export function cassetteParts(m:Drawing,d:Design,spec:AxleSpec){
  const cassette=m.group(m.root,0,0,0,"cassette"),driver=m.group(m.root,0,0,0,"driver");
  const f=cassettePack(d.cogs),{loose,width,span,step}=f,n=d.cogs.length;
  const plane=(i:number)=>cogZ(i,n,spec.offset);
  const boss=18+spec.offset,face=plane(0)+width*.5,back=plane(n-1)-width*.5;
  const pair=dogPlane(f),end=pair?plane(1)+width*.5:plane(0)+width*.22;
  const withArms=loose<n&&gearR(d.cogs[n-1])-8.6>=f.top+4;
  const pawls=driverBody(m,driver,f,spec,boss,back-(withArms?2.66:0),end);
  const carrier=loose<n?m.group(cassette,0,0,0,"carrier"):undefined;
  if(carrier)clusterArms(m,carrier,f,d.cogs,plane(n-1));
  for(let i=0;i<n;i++){
    const teeth=d.cogs[i],z=plane(i),single=i<loose;
    const ring=m.group(single?cassette:carrier!,0,0,z,single?"cog"+i:undefined);
    blade(m,ring,i===n-1&&teeth>38?gun:i%2?silver:grey,teeth,f,pair&&!i).userData.tooth=i;
    if(pair&&i<2)dogs(m,ring,f,d.cogs[0],!i);
    if(i===n-1)continue;
    const collar=single?span["cog"+i]-width:0,shim=span["spacer"+i]??0;
    if(collar>.001&&!(pair&&i===0))
      m.washer(ring,grey,[0,0,-(width+collar)*.5],shoulderRadius(teeth,f),f.top+.15,collar,60);
    if(shim){
      const spacer=m.group(cassette,0,0,z-width*.5-collar-shim*.5,"spacer"+i);
      m.washer(spacer,carbon,[0,0,0],f.top+2.06,f.top+.21,shim,64);
      m.ring(spacer,grey,[0,0,0],f.top+2.04,.095,56);
    }
    if(!single){
      const gap=step-width,r=gearR(teeth)-8.6;
      m.washer(ring,gun,[0,0,-step*.5],f.top+1.78,f.top+.16,gap,52);
      if(r>f.top+4.2)for(let j=0;j<6;j++){
        const a=j*tau/6;
        m.disk(ring,carbon,polar(a,r,-step*.5),2.42,gap,18);
        m.disk(ring,gun,polar(a,r,width*.5+.16),2.15,.34,16);
      }
    }
    m.batch(ring);
  }
  retainingRing(m,cassette,f,d.cogs[0],face,end);
  return {cassette,driver,plane,pawls};
}
