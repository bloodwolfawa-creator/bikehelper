import * as T from "three";
import {black,carbon,dark,grey,gun,ink,rubber,silver,tau,type Drawing,type Node,type XYZ} from "./art";
import {formed,type Station} from "./tubes";
import {aim,screw} from "../sandbox/fasteners";

// Sample rolled-edge PU tape. Dimensions and the manoeuvre past the
// bracket are documented in MECHANICS. The adhesive face is toward the bar.
const pitch=18.8,thickness=2.5,core=11.6;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const heading=(t:T.Vector3)=>t.toArray() as XYZ;

function curveFor(z:number){
  const nodes=[[ -20,-131,z],[39,-124,z],[74,-97,z],[86,-57,z],[69,-12,z],
    [37,-2,z*.986],[9,0,z*.89],[0,0,z*.604],[0,0,0]];
  const c=new T.CatmullRomCurve3(nodes.map(p=>v(...p)));
  c.arcLengthDivisions=480;
  return c;
}

export function drop(m:Drawing,handle:Node,grip:Node,z:number){
  const side=Math.sign(z),hand=side<0?"left":"right";
  const id=hand+"Grip";
  const curve=curveFor(z);
  const length=curve.getLength(),station=curve.getLengths()[240];
  const end=length-Math.max(85,Math.abs(z)-188);
  const at=(s:number)=>curve.getPointAt(Math.min(1,Math.max(0,s/length)));
  const tangent=(s:number)=>curve.getTangentAt(Math.min(1,Math.max(0,s/length)));
  for(const radius of [11.9,10.1]){
    const g=m.geo("drop/"+[radius,z],()=>new T.TubeGeometry(curve,90,radius,28,false));
    m.mesh(handle,g,radius>11?carbon:ink,[0,0,0]);
  }
  const seat=at(0),out=tangent(0).negate();
  const lip=aim(m.group(handle,...heading(seat)),heading(out));
  m.washer(lip,carbon,[0,0,0],11.93,10.05,1.25,32).userData.inspect=side===1?"右把端":"左把端";
  const plug=aim(m.group(handle,...heading(seat),hand+"Plug"),heading(out));
  m.washer(plug,gun,[0,0,1.75],14.7,2.14,3.5,36);
  m.washer(plug,ink,[0,0,4.14],13.8,4.68,1.34,40);
  m.ring(plug,silver,[0,0,4.64],12.94,.27,36);
  for(let j=0;j<4;j++)m.arc(plug,gun,[0,0,-7.3],9.77,6.28,14.6,j*tau/4+.064,(j+1)*tau/4-.064,9);
  const cone=m.group(plug,0,0,-16);
  m.washer(cone,silver,[0,0,0],8.9,1.9,3.1,18);
  m.washer(cone,gun,[0,0,2.8],6.36,1.9,3.3,18);
  screw(m,plug,hand+"PlugBolt",[0,0,3.5],4,22);
  // Transport a section normal in both directions from the lever clamp.
  // A widened turn passes behind the bracket, closing again at the hood.
  const axis=tangent(station);
  const rear=v(-axis.y,axis.x,0).normalize();
  const normal=new T.Quaternion();
  const radius=(s:number)=>s>station+21?14.36:13.43;
  const frame=(s:number)=>{
    const t=tangent(s);
    const n=rear.clone().applyQuaternion(normal.setFromUnitVectors(axis,t));
    const k=v().crossVectors(t,n);
    const x=s-station;
    const a=side*tau*(x-Math.max(-16,Math.min(16,x))*.72)/pitch;
    const r=n.clone().multiplyScalar(Math.cos(a)).addScaledVector(k,Math.sin(a));
    return {t,r};
  };
  const steps=Math.max(202,Math.ceil((end-23)/pitch*28));
  const rows=Array.from({length:steps+1},(_,i)=>{
    const s=i*end/steps,{t,r}=frame(s);
    const p=at(s).addScaledVector(r,radius(s));
    return {p,t,r,s,l:0};
  });
  for(let i=1;i<=steps;i++)rows[i].l=rows[i-1].l+rows[i].p.distanceTo(rows[i-1].p);
  const total=rows[steps].l;
  // Slightly feather the edges. The overlap has a raised outer lip at
  // the lower edge and a thinner bevel on the edge covered by the next turn.
  const outline=[[-15,-.36,.62],[-14.2,.97,.98],[-12,1.22,1],[-8,1.04,.83],
    [0,.82,.87],[11,.03,.84],[15,-.46,.71],[15,-1,.41],[-15,-1,.44]];
  const count=outline.length;
  const g=m.geo("wrap/"+z,()=>{
    const geometry=new T.BufferGeometry();
    const index:number[]=[],tint:number[]=[];
    for(let i=0;i<=steps;i++)for(let j=0;j<count;j++){
      const k=i*count+j,other=i*count+(j+1)%count;
      if(i<steps)index.push(k,other,k+count,other,other+count,k+count);
      const a=outline[j][2]*(i%28===2&&j===4?.79:1);
      tint.push(a,a,a);
    }
    geometry.setAttribute("position",new T.BufferAttribute(new Float32Array(tint.length),3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute("color",new T.Float32BufferAttribute(tint,3));
    geometry.setIndex(index);return geometry;
  });
  const skin="#2a404d";
  m.metal(skin,.08,.72);
  const strip=m.mesh(grip,g,skin,[0,0,0]);
  (strip.material as T.MeshStandardMaterial).vertexColors=true;
  strip.userData.moving=true;
  const finish=aim(m.group(grip,...heading(at(end))),heading(tangent(end)));
  finish.userData.trim=true;
  m.washer(finish,ink,[0,0,1],16.25,12,13,30);
  m.ring(finish,silver,[0,0,6],16.23,.47);
  const position=g.attributes.position;
  const tip=v(),focus=v(),temp=v(),pt=v(),n=v();
  const slope=thickness/tau;
  let last=-1;
  const centreline=rows.map(r=>r.p.clone());
  function set(value:number){
    const index=Math.round(steps*Math.min(1,Math.max(0,value)));
    if(index===last)return;
    last=index;
    const joint=rows[index],rest=total-joint.l;
    const R=Math.sqrt(core**2+rest*thickness/Math.PI);
    const dir=v().crossVectors(joint.t,joint.r).multiplyScalar(side);
    finish.visible=index===steps;
    tip.copy(joint.p);focus.copy(tip).addScaledVector(joint.r,R);
    for(let i=0;i<=steps;i++){
      const row=rows[i],wound=i<=index;
      if(wound){
        pt.copy(row.p);n.copy(row.r);
      }else{
        // Invert the arc length of a thin Archimedean roll. The turn
        // radius decreases by one tape thickness per complete revolution.
        const r=Math.sqrt(core**2+(total-row.l)*thickness/Math.PI);
        const a=(R-r)/slope;
        n.copy(joint.r).multiplyScalar(Math.cos(a)).addScaledVector(dir,-Math.sin(a));
        pt.copy(focus).addScaledVector(n,-r);
      }
      centreline[i].copy(pt);
      for(let j=0;j<count;j++){
        const [across,height]=outline[j];
        const trimmed=wound&&index?Math.min(end-row.s+5,Math.max(-row.s-.5,across)):across;
        temp.copy(pt).addScaledVector(wound?row.t:joint.t,trimmed).addScaledVector(n,height);
        position.setXYZ(i*count+j,temp.x,temp.y,temp.z);
      }
    }
    position.needsUpdate=true;
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  }
  set(1);
  return {id,set,strip,finish,focus,tip,plug,cone,total,station,end,axis,at,tangent,centreline};
}
export type Tape=ReturnType<typeof drop>;
export function bracket(m:Drawing,handle:Node,tape:Tape,z:number,key:string){
  const {axis,station,at}=tape;
  const centre=at(station);
  const band=aim(m.group(handle,...heading(centre),key+"Band"),heading(axis));
  m.washer(band,grey,[0,0,0],13.24,11.94,11,40);
  const stud=m.group(band);
  stud.quaternion.copy(band.quaternion).invert();
  m.rod(stud,grey,[8,9,0],[14,5,0],3.26);
  m.rod(stud,grey,[14,5,0],[17,3,0],3.8);
  m.disk(stud,silver,[17,3,0],4.76,14);
  const lever=m.group(handle,73,-10,z,key+"Lever");
  const profile:Station[]=[[0,13,14,2],[.09,15,15.7,1],[.28,14.4,15,1.5],[.46,15.8,14.8,2.6],
    [.62,15.2,14.8,3.8],[.77,17.6,14.7,10.8],[.85,16.1,14.5,13.2],[.94,11.2,13.2,14.7],[1,6.7,8,12]];
  const start:XYZ=[-27,0,0],end:XYZ=[53,0,0];
  // The expanding band sits on bare aluminium. The lever body, fixing
  // nut and folding rubber cover are distinct, with the same bolt axis.
  formed(m,lever,dark,[3,0,0],end,[[0,12,13],[.4,12,13,4],[.61,16,12.8,10],[.8,14,12,14],[1,5.3,6.5,12]],.72);
  m.box(lever,gun,[15,-6,0],[21,24,26],4.3);
  m.disk(lever,grey,[26,12,0],5.7,31,22);
  m.disk(lever,black,[26,12,0],3.7,31.8,12);
  m.washer(lever,black,[0,0,0],7.2,3.8,2,18).position.set(26,12,15);
  screw(m,lever,key+"LeverBolt",[13,15.5,0],5,22,[0,1,0]);
  const hood=m.group(lever,0,0,0,key+"Hood");
  const sleeve=m.group(hood,53,0,0);
  const shifted:XYZ=[start[0]-53,0,0],tip:XYZ=[0,0,0];
  formed(m,sleeve,rubber,shifted,tip,profile,.79,0,1,2.68);
  formed(m,sleeve,black,shifted,tip,profile,.79,0,1,.52);
  for(const t of [0,.985])formed(m,sleeve,ink,shifted,tip,profile,.79,t,t+.015,2.9);
  // Narrow transverse ribs remain attached when the back lip rolls up.
  for(let i=0;i<13;i++){
    const x=-19+i*2.56,h=17.76+.013*(x+11)**2*.4;
    m.path(sleeve,dark,.51,[x-53,h-2.7,-10],[x-51,h,0],[x-53,h-2.7,10]);
  }
  m.rod(lever,carbon,[21,0,-9],[21,0,9],9);
  const fold=(open:boolean)=>{
    sleeve.scale.x=open?.46:1;sleeve.rotation.z=open?-.23:0;
  };
  return {lever,fold};
}

export function lockGrip(m:Drawing,handle:Node,grip:Node,side:number,inner:number,w:number){
  const a=v(-16,23,side*inner),b=v(-42,23,side*w);
  const dir=heading(b.clone().sub(a)),length=a.distanceTo(b);
  const tube=aim(m.group(handle,...heading(a)),dir);
  m.washer(tube,carbon,[0,0,length/2],11.1,9.42,length,30);
  const outer=aim(m.group(grip,...heading(a)),dir);
  const band=aim(m.group(grip,...heading(a)),dir);
  m.arc(band,gun,[0,0,7.5],16.64,11.15,15,.065,tau-.065,36);
  m.washer(outer,rubber,[0,0,(length+15)/2],15.9,11.14,length-15,30);
  for(let i=0;i<24;i++)m.washer(outer,dark,[0,0,17+i*(length-19)/24],16.38,15.85,(length-19)/42,22);
  m.disk(outer,ink,[0,0,length+2],16.53,4.25,34);
  m.disk(outer,dark,[0,0,length+4.52],12.8,1.1,24);
  m.ring(outer,grey,[0,0,length+5.16],8.24,.33,26);
  m.box(grip,gun,[-32,20,side*(inner+6)],[8,13.6,11],1.4);
  screw(m,grip,(side>0?"right":"left")+"GripBolt",[-32,13,side*(inner+6)],4,10,[0,-1,0]);
  m.batch(outer);
}
