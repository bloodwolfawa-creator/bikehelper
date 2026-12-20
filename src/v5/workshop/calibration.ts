import { InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from "three";
import { mm } from "../../engine/frameDatums";
import type { Body } from "../../v4/integration/body";

type Row={key:string;id:string;root:Object3D;rest:Matrix4};
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));

// Each adjustment is a displacement from the installed pose. Keep leases
// untouched: only the workshop owns these short-lived vertex buffers.
export function calibrationPreview(body:Body,rows:Row[]){
  const undo:(()=>void)[]=[];
  let current="",value=NaN;
  let update:((v:number)=>void)[]=[];
  const clear=()=>{
    for(const restore of undo)restore();
    undo.length=0;update=[];current="";value=NaN;
  };
  function local(o:Object3D,pose:(m:Matrix4,v:number)=>void){
    const auto=o.matrixAutoUpdate;
    if(auto)o.updateMatrix();
    const rest=o.matrix.clone();
    o.matrixAutoUpdate=false;
    update.push(v=>{pose(o.matrix.copy(rest),v);o.matrixWorldNeedsUpdate=true});
    undo.push(()=>{o.matrix.copy(rest);o.matrixAutoUpdate=auto;o.matrixWorldNeedsUpdate=true});
  }
  function flex(o:Object3D,rim:boolean){
    o.traverse(mesh=>{
      if(!(mesh instanceof Mesh)||mesh instanceof InstancedMesh)return;
      const source=mesh.geometry,original=source.attributes.position;
      const affected:number[]=[],weights:number[]=[];
      for(let j=0;j<original.count;j++){
        // Rim, tyre, valve and spoke ends move together. No displacement
        // at the flanges. The left arm and its pedal share a rigid offset.
        const t=rim?clamp((original.getY(j)-.11)/.56,0,1):Number(original.getZ(j)<-.09);
        if(!t)continue;
        affected.push(j);weights.push(t*t*(3-2*t));
      }
      if(!affected.length)return;
      const copy=source.clone(),p=copy.attributes.position;
      mesh.geometry=copy;
      update.push(v=>{
        const d=mm(rim?2:1.25)*v;
        for(let k=0;k<affected.length;k++){
          const j=affected[k];
          p.setZ(j,original.getZ(j)+d*weights[k]);
        }
        p.needsUpdate=true;
      });
      undo.push(()=>{mesh.geometry=source;copy.dispose()});
    });
  }
  function enter(id:string){
    current=id;
    for(const {key,root} of rows){
      if(id==="crank"&&(key==="crank"||key==="pedals"))flex(root,false);
      if(id==="rearRim"&&(key==="rearRim"||key==="rearTyre"))flex(root,true);
      if(id==="rd"&&key==="rd"){
        const barrel=root.getObjectByName("drive.adjuster");
        if(barrel)local(barrel,(m,v)=>{
          m.multiply(new Matrix4().makeRotationZ(-4*Math.PI*v));
          m.multiply(new Matrix4().makeTranslation(0,0,mm(v)));
        });
      }
      if(id==="rearBrake"&&key==="rearBrake"){
        const bracket=root.getObjectByName("lab.mount.rear");
        if(bracket)local(bracket,(m,v)=>{m.elements[14]-=slide(v)});
      }
    }
  }
  // Stop when either friction face reaches the rotor.
  const slide=(v:number)=>clamp(mm(.6)*v,-.0012,.0023);
  const rear=rows.find(row=>row.id===body.ground.rear.id);
  const rearMount=body.wheels.anchors.find(a=>a.wheel==="rear"&&a.role==="mount")?.partId;
  function apply(id:string,error:number){
    if(current!==id){clear();if(id)enter(id)}
    if(!id)return;
    const v=clamp(error,-2,2);
    if(v!==value){for(const change of update)change(v);value=v}
    // Mount.render restores these roots before each paint, including
    // camera-only repaints. Never integrate offsets from a prior frame.
    for(const row of rows){
      const {key,root}=row;
      if(key==="preload"&&id===key){
        const axis=new Vector3(-.04,.08,0).normalize();
        root.matrix.multiply(new Matrix4().makeRotationAxis(axis,-v*2*Math.PI));
        root.matrix.multiply(new Matrix4().makeTranslation(...axis.multiplyScalar(-mm(.6)*v).toArray()));
      }
      if(id==="rearBrake"&&key===id)root.matrix.elements[14]+=slide(v);
      if(id==="brakeLevers"&&key===id&&row.id.endsWith("/blade")){
        const blade=body.brake.anchors.find(a=>a.partId===row.id);
        if(blade)root.matrix.multiply(new Matrix4().makeRotationAxis(new Vector3(...blade.axisLocal).normalize(),v*.19));
      }
      // Freehub take-up is angular play of the wheel relative to a
      // chain-held cassette. Neither the axle nor the cassette slides.
      if(id==="cassette"&&rear&&row.id!==rearMount&&(key==="rearRim"||key==="rearTyre"||key==="rearDisc")){
        const p=new Vector3().setFromMatrixPosition(rear.rest);
        const r=new Matrix4().makeRotationZ(v*.16);
        r.setPosition(p.clone().sub(p.applyMatrix4(r)));
        root.matrix.premultiply(r);
      }
    }
  }
  return {apply,clear};
}
