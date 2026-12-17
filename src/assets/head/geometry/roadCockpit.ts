import * as T from "three";
import { roadTubeEnd } from "../../systems/frame/road";
import type { Vec3 } from "../../../data/schema";
import { BB, HEAD } from "../../../engine/frameDatums";
import { roadControls } from "./roadControls";

const axis=new T.Vector3(0,1,0);
const vector=(v:number[])=>new T.Vector3(...v);
const align=(g:T.BufferGeometry,p:T.Vector3,d:T.Vector3)=>
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,d)).translate(...p.toArray());

// Three independent runs disappear through the headset, then follow the
// frame centreline. Keep the rear loops clear of both front chainrings.
export function insideDownTube(z:number):Vec3[] {
  const end=roadTubeEnd();
  return [.985,.89,.62,.35,.18,.081].map(t=>vector(BB).lerp(end,t).setZ(z).toArray());
}
export function insideStay(sign:number):Vec3[] {
  return [[-.3,.727,sign*.017],[-.395,.7,sign*.021],[-.48,.679,sign*.024],
    [-.527,.664,sign*.033],[-.56,.667,sign*.055],[-.596,.682,sign*.078],
    [-.729,.726,sign*.093],[-.95,.786,sign*.133],[-1.135,.832,sign*.16]];
}

const tau=Math.PI*2;
// Cross sections follow the silhouette and width together. Shared vertices
// give the soft overmould and forged blade continuous lighting at grazing angles.
export function roadSurface(sections:number[][],high:boolean,point:(t:number,u:number,v:number)=>Vec3){
  const centre=new T.CatmullRomCurve3(sections.map(([x,a,b])=>new T.Vector3(x,a,b)),false,'catmullrom',.38)
  const radius=new T.CatmullRomCurve3(sections.map(([,,,r])=>new T.Vector3(r,0,0)),false,'catmullrom',.38)
  const power=(x:number)=>Math.sign(x)*Math.abs(x)**.72
  const at=(t:number,a:number)=>{
    const {x,y,z}=centre.getPoint(t)
    return point(x,(y+z)/2+(y-z)*power(Math.cos(a))/2,radius.getPoint(t).x*power(Math.sin(a)))
  }
  const count=(sections.length-1)*(high?7:4),radial=high?40:24
  const pos:number[]=[],uv:number[]=[],indices:number[]=[]
  for(let i=0;i<=count;i++)for(let j=0;j<radial;j++){
    pos.push(...at(i/count,j*tau/radial))
    uv.push(i/count,j/radial)
    if(i===0)continue
    const u=(i-1)*radial+j,v=(i-1)*radial+(j+1)%radial
    indices.push(u,v,u+radial,v,v+radial,u+radial)
  }
  const end=count*radial
  for(let j=1;j<radial-1;j++)indices.push(0,j+1,j,end,end+j,end+j+1)
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setIndex(indices);mesh.computeVertexNormals()
  return {mesh,at}
}

function pathFor(sign:number,barWidth:number) {
  const { band,offset }=roadControls(sign,barWidth);
  const p=(x:number,y:number,z:number)=>vector([x,HEAD[1]+y,sign*(z+offset)]);
  return new T.CatmullRomCurve3([
    vector([.89,HEAD[1]+.19,sign*.248]),p(.892,.19,.337),p(.905,.187,.409),
    p(.946,.178,.451),p(1.004,.171,.468),p(1.042,.154,.476),
    vector(band),p(1.068,.080,.482),p(1.070,.025,.487),
    p(1.047,-.024,.494),p(.991,-.072,.5),p(.912,-.097,.506),
    p(.829,-.108,.511),p(.750,-.116,.516)
  ]);
}

// Aero tops transition from the round clamp across a flattened shoulder.
function top(sign:number,z0:number,z1:number,sections:number[][]){
  const g=new T.CylinderGeometry(1,1,z1-z0,28,sections.length-1);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const [t,rx,ry]=sections[Math.round((.5-pos.getY(i)/(z1-z0))*(sections.length-1))];
    pos.setXYZ(i,rx*pos.getX(i),(.5-t)*(z1-z0),ry*pos.getZ(i));
  }
  g.computeVertexNormals();
  return align(g,new T.Vector3(.89,HEAD[1]+.19,sign*(z0+z1)/2),new T.Vector3(0,0,-sign));
}

export function drops(sign:number,low:boolean,barWidth:number){
  const path=pathFor(sign,barWidth);
  const sides=low?18:28;
  const core=new T.TubeGeometry(path,low?70:112,.034,sides);
  const end=path.getPoint(1),d=path.getTangent(1);
  const plug=(a:number,b:number,h:number,dist:number,n=sides)=>
    align(new T.CylinderGeometry(a,b,h,n),end.clone().addScaledVector(d,dist),d);
  // Follow the transported frame of the actual tube. Opposite wrap
  // directions mirror across the bike, without a seam at the elbows.
  const seams:T.Vector3[]=[];
  const wraps=24,count=low?wraps*16:wraps*24;
  const basis=path.computeFrenetFrames(count,false);
  for(let i=0;i<=count;i++){
    const t=i/count,a=sign*2*Math.PI*t*wraps;
    seams.push(path.getPointAt(t).addScaledVector(basis.normals[i],.0343*Math.cos(a))
      .addScaledVector(basis.binormals[i],.0343*Math.sin(a)));
  }
  return {
    clamp:top(sign,.072,.19,[[0,.037,.037],[.15,.037,.036],[.55,.045,.028],[1,.048,.024]]),
    shoulder:top(sign,.19,.252,[[0,.048,.024],[.6,.042,.027],[1,.034,.034]]),
    core,
    trim:align(new T.CylinderGeometry(.0348,.0348,.004,24),path.getPointAt(.022),path.getTangentAt(.022)),
    tape:new T.TubeGeometry(new T.CatmullRomCurve3(seams),count,.0017,low?5:6),
    collar:plug(.0355,.0355,.008,-.003),
    cap:plug(.031,.035,.009,.0055),
    bolt:plug(.007,.007,.002,.010,6)
  };
}

export function compactDrop(sign:number,barWidth:number) {
  return {
    top:align(new T.CylinderGeometry(.028,.036,.074,12),
      new T.Vector3(.89,HEAD[1]+.19,sign*.215),new T.Vector3(0,0,sign)),
    grip:new T.TubeGeometry(pathFor(sign,barWidth),28,.034,10)
  };
}
