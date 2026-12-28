import * as T from "three";
import type {Drawing,Node,XYZ} from "./art";

import {contour,type Station} from "./members";
export type {Station} from "./members";

export function formed(m:Drawing,parent:Node,c:string,a:XYZ,b:XYZ,points:Station[],power=1,from=0,to=1,trim=0){
  const key="formed/"+JSON.stringify([a,b,points,power,from,to,trim]);
  const g=m.geo(key,()=>{
    const along=new T.Vector3(...b).sub(new T.Vector3(...a));
    const normal=new T.Vector3(-along.y,along.x,0);
    if(normal.lengthSq()<1e-6)normal.set(1,0,0);else normal.normalize();
    const transverse=new T.Vector3().crossVectors(along,normal).normalize();
    const wrap=(x:number)=>Math.sign(x)*Math.abs(x)**power;
    const values=[from,...points.map(q=>q[0]).filter(t=>t>from&&t<to),to],sides=32,sections:number[]=[];
    for(let i=1;i<values.length;i++){
      const n=Math.max(2,Math.min(7,Math.ceil(along.length()*(values[i]-values[i-1])/24)+2));
      for(let j=0;j<n;j++)sections.push(values[i-1]+(values[i]-values[i-1])*j/n);
    }
    sections.push(to);
    const xyz:number[]=[],tri:number[]=[];
    for(const [i,t] of sections.entries()){
      const [h,w,dy,dz]=contour(points,t);
      const center=new T.Vector3(...a).addScaledVector(along,t).addScaledVector(normal,dy).addScaledVector(transverse,dz);
      for(let j=0;j<sides;j++){
        const phi=j*Math.PI*2/sides;
        xyz.push(...center.clone().addScaledVector(normal,(h+trim)*wrap(Math.cos(phi)))
          .addScaledVector(transverse,(w+trim)*wrap(Math.sin(phi))).toArray());
        const v=i*sides+j,u=i*sides+(j+1)%sides;
        if(i)tri.push(v-sides,u-sides,u,v-sides,u,v);
      }
    }
    if(!trim){
      const last=(sections.length-1)*sides;
      for(let j=1;j<sides-1;j++)tri.push(0,j+1,j,last,last+j,last+j+1);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geo.setIndex(tri);
    geo.computeVertexNormals();return geo;
  });
  return m.mesh(parent,g,c,[0,0,0]);
}
