import type {Design} from "./geometry";
import type {AxleSpec} from "./standards";

// 14-gauge sample with a 56 TPI rolled thread. The slot bottom is the
// nominal end of a fully tensioned wire. Distances are in millimetres.
export const leadMM=25.4/56, engagedTurns=18;
export const spokeCircle=25,elbow=3.28,headRadius=1.95;
const tau=2*Math.PI;
type Pattern=Pick<Design,"spokes"|"cross"|"rim"|"depth"|"width">;
export function lacing(d:Pattern,spec:AxleSpec,i:number){
  const {spokes:n,cross}=d;
  const a=tau*(i+.5)/n,side=i%2?1:-1;
  // The valve sits in a wide opening even on a 28- or 36-hole rim.
  const hand=(i+n/4)%4<2?1:-1;
  const z=side>0?spec.rightFlange:spec.leftFlange;
  const step=2*tau/n,angle=step*cross,b=a+angle*hand;
  const seat=d.rim/2-d.depth+1.8;
  const plane=Math.hypot(seat-spokeCircle*Math.cos(angle),spokeCircle*Math.sin(angle));
  // In a cross pattern the neighbouring, same-flange spoke is two holes
  // away. Interleave only at the last crossing, outside the flange.
  const h=spokeCircle*Math.sin(angle-step/2);
  const weave=cross>0&&angle<=Math.PI/2+.001?h/(h+seat*Math.sin(step/2)):0;
  const start=z+hand*elbow;
  const contact=z*(1-weave)-hand*1.05;
  const inner=weave?Math.hypot(plane*weave,start-contact):0;
  const tail=weave?contact:start,outer=Math.hypot(plane*(1-weave),tail);
  const projection=(seat-spokeCircle*Math.cos(angle))*(1-weave)/outer;
  const bracing=tail/outer;
  const length=inner+outer-1;
  return {a,b,z,side,hand,start,seat,weave,contact,projection,bracing,length};
}

export function laceTable(d:Pattern,spec:AxleSpec){
  const cells=Array.from({length:4},(_,i)=>lacing(d,spec,i));
  // Resolve the dish by balancing lateral components, not equal tensions
  // on unequal flanges. Average over the two elbow directions on each side.
  const cos=[0,1].map(i=>Math.abs(cells[i].bracing+cells[i+2].bracing)/2);
  const high=spec.front?1050:1120;
  const reference=cos.map(v=>high*Math.min(...cos)/Math.max(.001,v));
  const lengths=cos.map((_,i)=>(cells[i].length+cells[i+2].length)/2);
  return {cells,reference,lengths};
}

export type Trueing={
  reference:number[];slack:number[];tension:number[];lateral:number[];radial:number[];wobble:number;hop:number;
};
// Cholesky for a positive definite energy Hessian. At most 96 unknowns,
// recomputed only when a nipple, flange or rim dimension changes.
function solve(a:Float64Array,b:Float64Array){
  const n=b.length;
  for(let i=0;i<n;i++){
    for(let j=0;j<=i;j++){
      let v=a[i*n+j];
      for(let k=0;k<j;k++)v-=a[i*n+k]*a[j*n+k];
      a[i*n+j]=i===j?Math.sqrt(v):v/a[j*n+j];
    }
    for(let j=0;j<i;j++)b[i]-=a[i*n+j]*b[j];
    b[i]/=a[i*n+i];
  }
  for(let i=n-1;i>=0;i--){
    for(let j=i+1;j<n;j++)b[i]-=a[j*n+i]*b[j];
    b[i]/=a[i*n+i];
  }
  return b;
}

const cache=new WeakMap<Pattern,Map<string,Trueing>>();
export function trueing(d:Pattern,spec:AxleSpec,turns:number[]){
  const key=[d.spokes,d.rim,d.depth,d.width,d.cross,spec.leftFlange,spec.rightFlange,spec.front,...turns].join("/");
  let recent=cache.get(d);
  if(!recent){recent=new Map();cache.set(d,recent)}
  const seen=recent.get(key);
  if(seen)return seen;
  const n=turns.length,m=n*2;
  const {cells,reference}=laceTable(d,spec);
  const lateral=turns.map(()=>0),radial=lateral.slice(),slack=lateral.slice();
  const tension=turns.map((_,i)=>reference[i%2]);
  if(turns.some(v=>v!==0)){
    // Small displacement ring. Each node has transverse and radial DOFs.
    // Flexure uses the second difference between neighbouring holes. Rim
    // section inertias and seat compliance are estimates for this sample.
    const step=tau*cells[0].seat/n,wide=Math.min(31,d.width*.96);
    const depth=Math.min(55,d.depth);
    const bend=70000*(.51*depth*wide**2)/step**3;
    const hop=70000*(.52*wide*depth**2)/step**3;
    const hoop=70000*(wide+depth)*2.2*step/cells[0].seat**2;
    const stiffness=cells.map(c=>1/(c.length/(196000*Math.PI)+1/2600));
    const open=turns.map(v=>v<=-engagedTurns);
    const table=new Float64Array(m*m),b=new Float64Array(m);
    const bendAt=(i:number,k:number,offset:number)=>{
      const row=[(i+n-1)%n+offset,i+offset,(i+1)%n+offset];
      for(let j=0;j<3;j++)for(let h=0;h<3;h++)
        table[row[j]*m+row[h]]+=k*(j===1?-2:1)*(h===1?-2:1);
    };
    for(let i=0;i<n;i++){
      bendAt(i,bend,0);bendAt(i,hop,n);
      // Geometric stiffness of a preloaded spoke, with the lateral DOF
      // stabilised even when the entire wheel has lost tension.
      table[i*m+i]+=reference[i%2]/cells[i%4].length;
      table[(n+i)*m+n+i]+=hoop;
    }
    for(let pass=0;pass<=n;pass++){
      const a=table.slice();
      b.fill(0);
      for(let i=0;i<n;i++){
        const {bracing:u,projection:v}=cells[i%4];
        const k=open[i]?0:stiffness[i%4];
        const f=open[i]?-reference[i%2]:k*turns[i]*leadMM;
        a[i*m+i]+=k*u*u;
        a[(i+n)*m+i+n]+=k*v*v;
        a[(i+n)*m+i]-=k*u*v;
        b[i]=u*f;b[i+n]=-v*f;
      }
      solve(a,b);
      let update=false;
      for(let i=0;i<n;i++){
        const {bracing:u,projection:v}=cells[i%4];
        lateral[i]=b[i];radial[i]=b[n+i];
        const f=reference[i%2]+stiffness[i%4]*(leadMM*turns[i]-u*b[i]+v*b[n+i]);
        const loose=turns[i]<=-engagedTurns||f<=0;
        tension[i]=loose?0:f;
        slack[i]=Math.max(0,-f/stiffness[i%4]);
        if(loose!==open[i]){open[i]=loose;update=true}
      }
      if(!update)break;
    }
  }
  const peak=(a:number[])=>Math.max(...a.map(Math.abs));
  const result={reference,tension,slack,lateral,radial,wobble:peak(lateral),hop:peak(radial)};
  if(recent.size>5)recent.delete(recent.keys().next().value!);
  recent.set(key,result);
  return result;
}
