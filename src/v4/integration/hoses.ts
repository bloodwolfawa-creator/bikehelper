import { CatmullRomCurve3, Matrix4, Mesh, MeshStandardMaterial, Scene, TubeGeometry, Vector3 } from "three";
import type { Body } from "./body";

// Interpolate the displacement of the two live port frames along the
// original guide spline. Only show the diagram on the assembled bicycle.
export class Hoses {
  private tubes=new Map<string,Mesh<TubeGeometry,MeshStandardMaterial>>();
  private poses=new Map<string,number[]>();
  private rubber=new MeshStandardMaterial({color:0x212935,roughness:.52,metalness:.1});
  shown=true;
  update(scene:Scene,body:Body,world:Map<string,Matrix4>,whole:boolean){
    for(const e of body.brake.brakes.endpoints){
      const a=world.get(e.from),b=world.get(e.to);
      const old=this.tubes.get(e.side);
      if(old)old.visible=false;
      if(!whole || !this.shown || !a || !b)continue;
      const pose=[...a.elements,...b.elements];
      if(old && this.poses.get(e.side)?.every((n,i)=>Math.abs(n-pose[i])<1e-8)){old.visible=true;continue}
      const from=a.clone().multiply(new Matrix4().makeTranslation(-e.start[0],-e.start[1],-e.start[2]));
      const to=b.clone().multiply(new Matrix4().makeTranslation(-e.end[0],-e.end[1],-e.end[2]));
      const points=e.points.map((point,i)=>{
        const v=new Vector3(...point);
        const w=Math.max(0,Math.min(1,(i-1)/(e.points.length-3)));
        const near=v.clone().applyMatrix4(from);
        const far=v.clone().applyMatrix4(to);
        return near.lerp(far,w*w*(3-2*w));
      });
      const shape=new TubeGeometry(new CatmullRomCurve3(points),48,.0069,6,false);
      if(old){old.geometry.dispose();old.geometry=shape;old.visible=true}
      else{
        const mesh=new Mesh(shape,this.rubber);
        mesh.name="brake-hose-"+e.side;
        scene.add(mesh);
        this.tubes.set(e.side,mesh);
      }
      this.poses.set(e.side,pose);
    }
  }
  release(){
    for(const m of this.tubes.values()){m.removeFromParent();m.geometry.dispose()}
    this.tubes.clear();this.poses.clear();
    this.rubber.dispose();
  }
}
