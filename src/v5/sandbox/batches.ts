import * as T from "three";

// Keep one scene object and owner per physical part. The GPU can still draw
// identical pieces together. The raycast maps instanceId back to the
// original mesh, so a spoke, nipple or bolt can be operated individually.
type Pack={source:T.Mesh[];batch:T.InstancedMesh;hits:T.Mesh[]};
export class Batches{
  private bundles:Pack[]=[];
  private unit=new T.Matrix4();
  private matrix=new T.Matrix4();
  constructor(private parent:T.Group){
    const groups=new Map<string,T.Mesh[]>();
    parent.traverse(o=>{
      if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||Array.isArray(o.material)||o.material.transparent||
        o.material.map||o.userData.accessory)return;
      const key=o.geometry.id+"/"+o.material.id;
      const list=groups.get(key);
      if(list)list.push(o);
      else groups.set(key,[o]);
    });
    for(const source of groups.values()){
      if(source.length<3)continue;
      const first=source[0];
      const batch=new T.InstancedMesh(first.geometry,first.material,source.length);
      const hits:T.Mesh[]=[];
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
      batch.count=0;batch.name="parts.batch";batch.userData.proxy=true;
      const intersect=batch.raycast;
      batch.raycast=(ray,output)=>{
        if(!batch.visible||!batch.count)return;
        const start=output.length;
        intersect.call(batch,ray,output);
        for(let j=start;j<output.length;j++){
          const hit=output[j],mesh=hits[hit.instanceId!];
          hit.object=mesh;
          // Only the render proxy is visible. Preserve the actual groups
          // for clipping, owner lookup and selection highlights.
          hit.instanceId=-1;
        }
      };
      this.bundles.push({source,batch,hits});parent.add(batch);
    }
  }
  reset(){for(const p of this.bundles){p.batch.visible=false;p.batch.count=0}}
  sync(){
    const inv=this.unit.copy(this.parent.matrixWorld).invert();
    for(const {source,batch,hits} of this.bundles){
      let i=0;
      for(const mesh of source){
        if(!mesh.visible||mesh.material!==batch.material||mesh.geometry!==batch.geometry)continue;
        let root=mesh.parent;
        while(root&&root!==this.parent&&root.visible)root=root.parent;
        if(root!==this.parent)continue;
        const m=this.matrix.multiplyMatrices(inv,mesh.matrixWorld);
        if(m.determinant()<=0)continue;
        batch.setMatrixAt(i,m);mesh.visible=false;
        hits[i++]=mesh;
      }
      batch.count=i;batch.visible=i>0;
      if(i){
        batch.instanceMatrix.needsUpdate=true;
        batch.computeBoundingSphere();
      }
    }
  }
  dispose(){
    for(const {batch} of this.bundles){batch.removeFromParent();batch.dispose()}
    this.bundles.length=0;
  }
}
