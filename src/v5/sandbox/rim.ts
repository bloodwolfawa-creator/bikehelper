import * as T from "three";
import {black,silver,grey,carbon,tau,type Drawing,type Node} from "../design/art";

// The seam is in an unperforated web. Unwrap just one small collar at a
// time, with a real bore and an inside skin. A flat triangulation spanning
// many holes on a circular band would cut straight through the wheel.
export function bridge(m:Drawing,rim:Node,ri:number,ro:number,half:number,n:number,
  hole:number,finish=carbon){
  const shape=m.geo("rim bed/"+[ri,ro,half,n,hole],()=>{
    const pts:number[]=[],ix:number[]=[];
    const add=(a:number,z:number,r:number)=>pts.push(Math.cos(a)*r,Math.sin(a)*r,z)/3-1;
    const quad=(a:number,b:number,c:number,d:number)=>ix.push(a,b,d,b,c,d);
    const positions=Array.from({length:hole?n:0},(_,i)=>({a:tau*(i+.5)/n,r:hole}));
    positions.splice(3*n/4,0,{a:tau*.75,r:3.36});
    const N=16;
    for(const [i,{a,r}] of positions.entries()){
      // Square outer boundary around the hole in developed coordinates.
      const da=(r+.19)/ro;
      const hub=(t:number):[number,number]=>{
        const u=Math.cos(t),v=Math.sin(t),k=Math.max(Math.abs(u),Math.abs(v));
        return [a+da*u/k,half*v/k];
      };
      const start=pts.length/3;
      for(let j=0;j<N;j++){
        const t=tau*j/N,[stop,z]=hub(t);
        const u=a+Math.cos(t)*r/ro,v=Math.sin(t)*r;
        // Separate inside and wall normals so the cut remains sharp.
        add(stop,z,ro);add(u,v,ro);add(u,v,ro);add(u,v,ri);add(u,v,ri);add(stop,z,ri);
      }
      for(let j=0;j<N;j++){
        const p=start+j*6,s=start+((j+1)%N)*6;
        for(let k=0;k<=4;k+=2)quad(p+k,s+k,s+k+1,p+k+1);
      }
      const next=positions[(i+1)%positions.length];
      const x=a+da,y=next.a+(i+1===positions.length?tau:0)-(next.r+.19)/ro;
      const div=Math.max(1,Math.ceil((y-x)*ro/11));
      for(let j=0;j<=div;j++){
        const u=x+(y-x)*j/div;
        const p=add(u,-half,ro);
        add(u,half,ro);add(u,-half,ri);add(u,half,ri);
        if(j){
          quad(p-4,p,p+1,p-3);
          quad(p-2,p-1,p+3,p+2);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(pts,3));g.setIndex(ix);g.computeVertexNormals();
    return g;
  });
  return m.mesh(rim,shape,finish,[0,0,0]);
}

// The Presta core and its cap are on the same line as the two valve
// bores. Leave a positive sealing contact at the strip on the tyre side.
export function presta(m:Drawing,valve:Node,depth:number){
  const ink=black;
  m.rod(valve,silver,[0,2.8-depth,0],[0,28,0],2.8);
  m.rod(valve,ink,[0,2.55-depth,0],[0,3.13-depth,0],4.95);
  for(const i of [0,1]){
    const nut=m.washer(valve,grey,[0,i?2.85:1.25,0],i?4.05:5,2.81,i?2.7:2.3,i?6:22);
    nut.rotation.x=Math.PI/2;
  }
  m.rod(valve,ink,[0,24,0],[0,35,0],3.7);
  for(let i=0;i<10;i++){
    const a=tau*i/10,u=3.7*Math.cos(a),v=3.7*Math.sin(a);
    m.rod(valve,grey,[u,26,v],[u,34,v],.28,5);
  }
}
