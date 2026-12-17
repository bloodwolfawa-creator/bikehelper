import { BufferGeometry, Matrix4, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Unit } from "../../engine/sceneTypes";

type Leaf = { mesh:Mesh; original:BufferGeometry };
type Group = { leaves:Leaf[]; geometry:BufferGeometry; stable:()=>boolean; used:boolean };

// Several visual details of one rigid part use the same material. Submit
// them together, preserving authored triangle positions, normals and UVs.
// No merged mesh is ever registered for picking, motion or disassembly.
export class FinishBatches {
  private groups:Group[]=[];
  add(unit:Unit, coating:(m:Mesh)=>string) {
    const root=unit.mesh;
    const sets=new Map<string,Mesh[]>();
    root.traverseVisible(m=>{
      if(!(m instanceof Mesh) || m.type!=="Mesh" || !m.parent || m===root ||
        m.children.length || !(m.material instanceof MeshStandardMaterial) ||
        m.material.transparent || m.morphTargetInfluences || m.geometry.drawRange.count!==Infinity)return;
      const key=[m.material.id,coating(m),m.castShadow,m.receiveShadow,m.renderOrder,
        m.layers.mask,!!m.geometry.index,Object.keys(m.geometry.attributes).sort().join()].join("/");
      const list=sets.get(key);
      if(list)list.push(m);
      else sets.set(key,[m]);
    });
    for(const meshes of sets.values()){
      if(meshes.length<2)continue;
      const local=new Map<Object3D, Matrix4>();
      const relative=(node:Object3D)=>{
        const transform=new Matrix4();
        for(let p=node;p!==root;p=p.parent!){
          if(p.matrixAutoUpdate)p.updateMatrix();
          local.set(p,p.matrix.clone());
          transform.premultiply(p.matrix);
        }
        return transform;
      };
      const offsets=meshes.map(relative);
      if(offsets.some(matrix=>matrix.determinant()<=0))continue;
      const inverse=offsets[0].clone().invert();
      const parts=meshes.map((mesh,i)=>i?mesh.geometry.clone().applyMatrix4(offsets[i].premultiply(inverse)):mesh.geometry);
      const geometry=mergeGeometries(parts);
      if(!geometry)continue;
      const leaves=meshes.map(mesh=>({mesh,original:mesh.geometry}));
      // When a linkage moves independently, a single part is highlighted,
      // or a calibration changes, fall back to the original live meshes.
      const current=new Matrix4();
      const material=meshes[0].material as MeshStandardMaterial;
      const stable=()=>{
        if(!root.visible || material.transparent)return false;
        for(const {mesh,original} of leaves)
          if(mesh.geometry!==original || mesh.material!==material)return false;
        for(const [p,rest] of local){
          if(!p.visible)return false;
          const matrix=p.matrixAutoUpdate?current.compose(p.position,p.quaternion,p.scale):p.matrix;
          if(!matrix.equals(rest))return false;
        }
        return true;
      };
      this.groups.push({leaves,geometry,stable,used:false});
    }
  }
  begin(){
    for(const batch of this.groups){
      if(!batch.stable())continue;
      const {leaves}=batch;
      batch.used=true;
      leaves[0].mesh.geometry=batch.geometry;
      for(let i=1;i<leaves.length;i++)leaves[i].mesh.visible=false;
    }
  }
  end(){
    for(const batch of this.groups){
      if(!batch.used)continue;
      const {leaves}=batch;
      leaves[0].mesh.geometry=leaves[0].original;
      for(let i=1;i<leaves.length;i++)leaves[i].mesh.visible=true;
      batch.used=false;
    }
  }
  dispose(){
    for(const batch of this.groups)batch.geometry.dispose();
    this.groups.length=0;
  }
}
