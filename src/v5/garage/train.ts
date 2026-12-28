import type {linkSize} from "./chainShape";
import {Color,Matrix4} from "three";
import {amber,gun,grey,silver,bright,type XYZ,type Node,type Rig} from "./rig";

// The route is directed. Positive pitch radii wrap counterclockwise and
// negative radii reverse the wrap for a guide pulley. The first and last
// contacts are fixed points on the rest of the transmission.
export type Wheel=[number,number,number,number];
const tau=2*Math.PI;
export function route(way:Wheel[]){
  const path:XYZ[]=[];
  let entry=0;
  for(let j=0;j<way.length;j++){
    const [x,y,z,r]=way[j];
    if(!j||j===way.length-1){path.push([x,y,z]);if(j)break}
    const [u,v,,s]=way[j+1],dx=u-x,dy=v-y;
    const a=Math.atan2(dy,dx)+Math.asin(Math.min(1,Math.max(-1,(r-s)/Math.max(.01,Math.hypot(dx,dy)))));
    if(j){
      const side=Math.sign(r),exit=a-side*Math.PI/2;
      const sweep=side*((side*(exit-entry)+2*tau)%tau);
      const count=Math.max(1,Math.ceil(Math.abs(sweep)/.13));
      for(let k=0;k<=count;k++){
        const theta=entry+sweep*k/count;
        path.push([x+Math.abs(r)*Math.cos(theta),y+Math.abs(r)*Math.sin(theta),z]);
      }
    }
    entry=a-Math.sign(s)*Math.PI/2;
  }
  return path;
}

// Analytic pitch length of a closed route. At a common tangent, the
// signed difference of radii is the normal leg of a right triangle.
export function pitchLength(way:Wheel[]){
  const exit=way.map(([x,y,,r],i)=>{
    const [u,v,,s]=way[(i+1)%way.length];
    return Math.atan2(v-y,u-x)+Math.asin(Math.max(-1,Math.min(1,(r-s)/Math.hypot(u-x,v-y))));
  });
  let length=0;
  for(let i=0;i<way.length;i++){
    const [x,y,z,r]=way[i],[u,v,w,s]=way[(i+1)%way.length];
    const wrap=(Math.sign(r)*(exit[i]-exit[(i+way.length-1)%way.length])+2*tau)%tau;
    length+=Math.abs(r)*wrap+Math.sqrt(Math.max(0,(u-x)**2+(v-y)**2+(w-z)**2-(r-s)**2));
  }
  return length;
}

// Close at a tangent of the first sprocket, not at its centre.
export function closedRoute(way:Wheel[]){
  const path=route([way[way.length-1],...way,way[0]]);
  path.shift();path.pop();path.push(path[0]);
  return path;
}

export function runningChain(m:Rig,root:Node,pitch:number,width:number,fixedLinks?:number,size?:ReturnType<typeof linkSize>){
  const group=m.group(root);group.name="chain.run";
  const capacity=Math.max(144,(fixedLinks??0)+2);
  const plates=m.instances(group,bright,size?"link":"plate",capacity*2);
  const rollers=m.instances(group,gun,"roller",capacity);
  const rivets=m.instances(group,gun,"roller",capacity);
  plates.name="chain.plates";rollers.name="chain.rollers";rivets.name="chain.pins";
  const colors=[new Color(grey),new Color(silver),new Color(amber)];
  const pose=new Matrix4(),lengths=new Float64Array(256);
  const pins=Array.from({length:capacity},():XYZ=>[0,0,0]);
  // Re-sample by length. Adjacent plates share the exact same pin, even
  // at a pulley tangent, on a tilted chain line, or at a stiff link.
  return (path:XYZ[],phase=0,mark=-1,stiff=false,open=false,split=-1,tray=false,shorten=0)=>{
    let total=0;
    for(let i=1;i<path.length;i++){
      const [x,y,z]=path[i],p=path[i-1];
      total+=Math.hypot(x-p[0],y-p[1],z-p[2]);
      lengths[i]=total;
    }
    const closed=path[0]===path[path.length-1];
    const links=closed?Math.min(capacity-2,Math.max(4,fixedLinks??2*Math.round(total/(pitch*2)))):Math.min(capacity-1,Math.max(1,fixedLinks?fixedLinks-1:Math.round(total/pitch)));
    const stride=(total+shorten)/links;
    // End links run through the edge of the cutaway rather than stretching.
    const whole=Math.floor(phase),shift=phase-whole;
    let index=1;
    for(let i=0;i<=links;i++){
      if(closed&&i===links){for(let j=0;j<3;j++)pins[i][j]=pins[0][j];break}
      const dist=(i+shift)*stride-(i>mark?shorten:0);
      while(index<path.length-1&&dist>lengths[index])index++;
      const a=path[index-1],b=path[index],k=(dist-lengths[index-1])/Math.max(.00001,lengths[index]-lengths[index-1]);
      // Retain pin identity across the seam. Fractional travel alone
      // would teleport the master link back by a pitch every revolution.
      const id=closed?((i-whole)%links+links)%links:i,p=pins[id];
      for(let j=0;j<3;j++)p[j]=a[j]+(b[j]-a[j])*k;
      if(stiff&&mark>=0&&(id===mark||id===(mark+1)%links)){
        // Lift both pins over the tooth. Neighbouring plates hinge to meet them.
        const dx=b[0]-a[0],dy=b[1]-a[1],h=width*1.16/Math.max(.01,Math.hypot(dx,dy));
        p[0]+=dy*h;p[1]-=dx*h;
      }
    }
    // The two separated connectors can coexist (pliers and a chain
    // tool). The short loose tail is no longer supported by its neighbour.
    if(!closed&&split>0){
      const [x,y,z]=pins[0];
      for(let i=0;i<=split;i++){
        pins[i][0]=tray?x+29:x-i*pitch;
        pins[i][1]=tray?y+(i-split*.5)*pitch:4.4;pins[i][2]=tray?z:z+19;
      }
    }
    let count=0,heads=0;
    for(let i=0;i<=links;i++){
      const [x,y,z]=pins[i];
      const end=i===links;
      const p=pins[end?i-1:i+1],dir=end?-1:1;
      const dx=dir*(p[0]-x),dy=dir*(p[1]-y),dz=dir*(p[2]-z);
      const planar=Math.max(.001,Math.hypot(dx,dy)),d=Math.hypot(planar,dz);
      const cx=dx/planar,cy=dy/planar;
      const ux=dx/d,uy=dy/d,uz=dz/d,nx=-cx*uz,ny=-cy*uz,nz=planar/d;
      const pin=(r:number,h:number)=>{
        pose.set(ux*r,-cy*r,nx*h,x, uy*r,cx*r,ny*h,y, uz*r,0,nz*h,z, 0,0,0,1);
      };
      if(!end||!closed){
        pin(size?3.76:width*.79,size?size.roller:width*1.75);rollers.setMatrixAt(i,pose);
        // Master-link studs belong to the two slotted plates. They
        // leave the rollers together with the connector halves.
        const atStud=size&&open&&(i===mark||i===mark+1);
        if(!atStud&&(closed||!size||i!==0&&!end&&i!==split&&i!==split+1)){
          pin(size?1.86:width*.43,size?size.pin:width*2.62);rivets.setMatrixAt(heads++,pose);
        }
      }
      if(end||i===split||(open&&i===mark))continue;
      const odd=(closed?i:i-whole)&1;
      const span=d+(size?8.04:width*.63),h=size?8.04:width*1.5,depth=size?size.wall:width*.39;
      for(const side of [-1,1]){
        const off=side*(size?(odd?size.outer:size.inner):width*(odd?1.02:.69));
        pose.set(ux*span,-cy*h,nx*depth,x+dx*.5+nx*off,
          uy*span,cx*h,ny*depth,y+dy*.5+ny*off,
          uz*span,0,nz*depth,z+dz*.5+nz*off, 0,0,0,1);
        plates.setMatrixAt(count,pose);
        plates.setColorAt(count++,colors[i===mark?2:odd]);
      }
    }
    plates.count=count;rollers.count=closed?links:links+1;rivets.count=heads;
    plates.instanceColor!.needsUpdate=true;
    for(const mesh of [plates,rollers,rivets]){
      mesh.instanceMatrix.needsUpdate=true;
      // Do not cache a previous pose's bounds for picking or culling.
      mesh.boundingSphere=null;mesh.boundingBox=null;
    }
    return pins;
  };
}
