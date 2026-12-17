import { CatmullRomCurve3, Matrix4, Mesh, MeshStandardMaterial, Scene, TubeGeometry, Vector3 } from "three";
import type { Body } from "./body";
import { controlLines } from "./controlLines";

type Port = Body["brake"]["brakes"]["endpoints"][number] | ReturnType<typeof controlLines>[number];
const sides=6;
const ring=Array.from({length:sides+1}, (_,j)=>[-Math.cos(j*Math.PI*2/sides),Math.sin(j*Math.PI*2/sides)]);
const unchanged=(a:Matrix4,b:Matrix4)=>a.elements.every((v,j)=>Math.abs(v-b.elements[j])<1e-8);

// Keep the same WebGL buffers while steering. Transport each circular section
// along the new centreline so neither thickness nor endpoint attachment drifts.
function reshape(tube:TubeGeometry) {
  const {path,radius,tubularSegments:segments}=tube.parameters;
  path.updateArcLengths();
  const {position,normal}=tube.attributes;
  const center=new Vector3(), radial=new Vector3();
  for(let i=0;i<=segments;i++){
    const tangent=path.getTangentAt(i/segments,tube.tangents[i]);
    const up=tube.normals[i],side=tube.binormals[i];
    if(i)up.copy(tube.normals[i-1]);
    if(Math.abs(up.dot(tangent))>.99)up.set(0,Math.abs(tangent.y)<.9?1:0,Math.abs(tangent.y)<.9?0:1);
    side.crossVectors(tangent,up).normalize();
    up.crossVectors(side,tangent);
    path.getPointAt(i/segments,center);
    for(let j=0;j<=sides;j++){
      const k=i*(sides+1)+j, [u,v]=ring[j];
      radial.copy(up).multiplyScalar(u).addScaledVector(side,v);
      normal.setXYZ(k,radial.x,radial.y,radial.z);
      radial.multiplyScalar(radius).add(center);
      position.setXYZ(k,radial.x,radial.y,radial.z);
    }
  }
  position.needsUpdate=normal.needsUpdate=true;
  tube.computeBoundingSphere();
  if(tube.boundingBox)tube.computeBoundingBox();
}

function route(e:Port,rubber:MeshStandardMaterial,road:boolean){
  const a=new Matrix4(),b=new Matrix4(),far=new Vector3();
  const from=new Matrix4().makeTranslation(-e.start[0],-e.start[1],-e.start[2]);
  const to=new Matrix4().makeTranslation(-e.end[0],-e.end[1],-e.end[2]);
  const brake=e.side==="front" || e.side==="rear";
  const curve=new CatmullRomCurve3(e.points.map(point=>new Vector3(...point)));
  // Give the tight turns beneath a drop bar enough samples without changing
  // the existing frame budget on the flat-bar models.
  const count=road?Math.max(88,Math.round(curve.getLength()*42)):48;
  const width=road ? (brake ? .005 : .004) : (brake ? .0069 : .0055);
  const blendSteps=brake && !(road && e.side==="rear") ? e.points.length-3 : 3;
  const mesh=new Mesh(new TubeGeometry(curve,count,width,sides,false),rubber);
  mesh.name=(brake?"brake-hose-":"control-line-")+e.side;
  const seed=mesh.geometry.normals[0].clone();
  let initialized=false;
  return {mesh,update(world:ReadonlyMap<string,Matrix4>,shown:boolean){
    const start=world.get(e.from),end=world.get(e.to);
    mesh.visible=shown && !!start && !!end;
    if(!mesh.visible || !start || !end || initialized && unchanged(a,start) && unchanged(b,end))return;
    a.copy(start);b.copy(end);
    const left=a.clone().multiply(from),right=b.clone().multiply(to);
    if(initialized || !unchanged(left,identity) || !unchanged(right,identity)){
      for(let i=0;i<e.points.length;i++){
        // Controls enter the frame at the head tube. From there their
        // housing follows the frame, even at maximum steering angle.
        const w=Math.max(0,Math.min(1,(i-1)/blendSteps));
        far.fromArray(e.points[i]).applyMatrix4(right);
        curve.points[i].fromArray(e.points[i]).applyMatrix4(left).lerp(far,w*w*(3-2*w));
      }
      // Always start from the authored orientation, independent of the
      // previous turn or the number of intermediate slider positions.
      mesh.geometry.normals[0].copy(seed);
      reshape(mesh.geometry);
    }
    initialized=true;
  }};
}
const identity=new Matrix4();

export class Hoses {
  private body?:Body;
  private routes:ReturnType<typeof route>[]=[];
  private rubber=new MeshStandardMaterial({color:0x212935,roughness:.52,metalness:.1});
  shown=true;
  update(scene:Scene,body:Body,world:Map<string,Matrix4>,whole:boolean){
    if(this.body!==body){
      this.clear();
      this.body=body;
      for(const port of [...body.brake.brakes.endpoints,...controlLines(body)]){
        const line=route(port,this.rubber,body.selection["bike.type"]==="road");
        this.routes.push(line);
        scene.add(line.mesh);
      }
    }
    for(const line of this.routes)line.update(world,whole && this.shown);
  }
  private clear(){
    for(const {mesh} of this.routes){mesh.removeFromParent();mesh.geometry.dispose()}
    this.routes.length=0;
    this.body=undefined;
  }
  release(){
    this.clear();
    this.rubber.dispose();
  }
}
