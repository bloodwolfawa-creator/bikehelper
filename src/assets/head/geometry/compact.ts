import { CylinderGeometry, LatheGeometry, Mesh, MeshStandardMaterial,
  TubeGeometry, CatmullRomCurve3, Vector2, Vector3 } from "three";
import { CROWN, FRONT_AXLE, HEAD, forkLeg } from "../../../engine/frameDatums";
import { compactDrop } from "./roadCockpit";
import type { Vec3 } from "../../../data/schema";

// Independent emergency geometry. Requires neither the implicit surface
// generator nor any fine-detail fastener, cockpit or fork mesh.
export function compactCockpit(fork:string,road=false,barWidth=400) {
  const v=(p:Vec3)=>new Vector3(...p);
  const y=new Vector3(0,1,0), z=new Vector3(0,0,1), x=new Vector3(1,0,0);
  const axis=v(HEAD).sub(v(CROWN)).normalize();
  const at=(d:number):Vec3=>v(HEAD).addScaledVector(axis,d).toArray();
  const seat=.0546, tall=v(HEAD).distanceTo(v(CROWN));
  const mid:Vec3=[.89,HEAD[1]+.19,0];
  const pieces=new Map<string,{meshes:Mesh[],pivot:Vec3,axis:Vec3}>();
  const paint=new MeshStandardMaterial({color:0x334250,roughness:.38,metalness:.65});
  const silver=new MeshStandardMaterial({color:0xafbdc9,roughness:.28,metalness:.88});
  const rubber=new MeshStandardMaterial({color:0x20262a,roughness:.75});
  const put=(key:string,pivot:Vec3,mesh:Mesh,normal=axis)=>{
    const item=pieces.get(key)??{meshes:[],pivot,axis:normal.toArray()};
    item.meshes.push(mesh);
    pieces.set(key,item);
  };
  function rod(key:string,p:Vec3,a:Vec3,b:Vec3,r:number,material=paint,normal=axis,r2=r) {
    const d=v(b).sub(v(a));
    const mesh=new Mesh(new CylinderGeometry(r2,r,d.length(),12),material);
    mesh.position.copy(v(a).lerp(v(b),.5));
    mesh.quaternion.setFromUnitVectors(y,d.normalize());
    put(key,p,mesh,normal);
  }
  function collar(key:string,from:number,to:number,r:number,material=paint,bore=.034,pivot=from){
    const path=[[bore,0],[r,0],[r,to-from],[bore,to-from],[bore,0]];
    const mesh=new Mesh(new LatheGeometry(path.map(([r,h])=>new Vector2(r,h)),18),material);
    mesh.position.copy(v(at(from)));
    mesh.quaternion.setFromUnitVectors(y,axis);
    put(key,at(pivot),mesh);
  }
  const race=seat-tall;
  collar("tube",race+.0284,-.003,.076,paint,.034,0);
  collar("race",race,race+.0064,.0755,silver);
  collar("lower",race+.0064,race+.0284,.084);
  collar("upper",-.003,.033,.072);
  collar("bottom",.033,.044,.052,silver);
  collar("middle",.044,.066,.052);
  collar("top",.066,.08,.052,silver);
  collar("back",.08,.186,.052,paint,.034,.133);
  collar("steerer",race,.186,.0335,silver,.012);
  collar("cap",.186,.198,.051,paint,.012);
  rod("preload",at(.198),at(.198),at(.21),.012,silver);
  const cross=(p:Vec3,d:number):Vec3=>[p[0],p[1],d];
  rod("stem",at(.133),at(.133),mid,.036);
  rod("face",mid,cross(mid,-.052),cross(mid,.052),.051,paint,z);
  rod("bar",mid,cross(mid,-.18),cross(mid,.18),.036,paint,z);
  for(const sign of [-1,1]){
    if(road){
      const {top,grip}=compactDrop(sign,barWidth);
      put("bar",mid,new Mesh(top,paint),z);
      put("bar",mid,new Mesh(grip,rubber),z);
    }else{
      const tip:Vec3=[.84,HEAD[1]+.238,sign*.45];
      rod("bar",mid,cross(mid,.18*sign),tip,.024,paint,z);
      rod("bar",mid,tip,[.78,HEAD[1]+.24,sign*.64],.036,rubber,z);
    }
    for(const side of [-1,1]){
      const p:Vec3=[mid[0]+.032,mid[1]+sign*.0555,side*.034];
      rod("faceBolt"+(sign<0?"0":"2")+(side<0?"L":"R"),p,p,v(p).addScaledVector(x,.014).toArray(),.011,silver,x);
    }
    const q=at(sign<0?.111:.155);
    q[0]-=.054;q[1]-=.022;q[2]=.038;
    rod(sign<0?"rearBolt1":"rearBolt2",q,q,v(q).addScaledVector(z,.014).toArray(),.011,silver,z);
  }
  rod("fork",CROWN,cross(CROWN,-.14),cross(CROWN,.14),.047);
  const rigid=fork==="rigid_carbon_fork",leg=v(CROWN).sub(v(FRONT_AXLE)).normalize();
  for(const sign of [-1,1]){
    const id=sign<0?"legL":"legR",lower=forkLeg(sign,.283);
    if(rigid)rod(id,lower,cross(CROWN,.14*sign),cross(FRONT_AXLE,.14*sign),.041,paint,leg,.021);
    else{
      rod(id,lower,cross(CROWN,.14*sign),lower,.034,silver,leg);
      rod(id,lower,lower,cross(FRONT_AXLE,.14*sign),.048,paint,leg,.031);
      const plug=cross(CROWN,.14*sign);
      rod("fork",CROWN,v(plug).addScaledVector(leg,.04).toArray(),v(plug).addScaledVector(leg,.061).toArray(),
        .029,sign<0&&fork==="coil_fork_100mm"?silver:rubber);
    }
  }
  if(!rigid){
    const path=[[-1,.30],[-.8,.232],[0,.205],[.8,.232],[1,.30]].map(([s,d])=>v(forkLeg(s,d)).addScaledVector(x,.052));
    put("arch",forkLeg(0,.292),new Mesh(new TubeGeometry(new CatmullRomCurve3(path),18,.017,8,false),paint),leg);
  }
  return {pieces,seat};
}
