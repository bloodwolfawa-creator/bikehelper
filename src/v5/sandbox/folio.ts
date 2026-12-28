import * as T from "three";

export type Surface={mesh:T.Mesh;skin:T.Material};
const box=new T.Box3(),matrix=new T.Matrix4(),view=new T.Matrix4(),q=new T.Quaternion(),pt=new T.Vector3();
const visibleAxis=new T.Vector3(.96,.245,.36).normalize();

// Position slim items across the long side of the cell. Preserve the
// component's scale in all directions and leave the physical mesh intact.
export function printPose(id:string,axis:T.Vector3,spans:T.Vector3[],threaded:boolean){
  if(spans.length){
    const dir=spans[spans.length-1].clone().sub(spans[0]).normalize();
    return new T.Quaternion().setFromUnitVectors(dir,visibleAxis);
  }
  if(/Nipple\d+$/.test(id)||threaded&&!/Cup|Pedal|lockring/.test(id))
    return new T.Quaternion().setFromUnitVectors(axis,new T.Vector3(.68,.25,.68).normalize());
  if(/Tape$/.test(id))return new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.66);
  return new T.Quaternion();
}

// Solve the perspective inequalities per surface. An item far from the
// principal point gets asymmetric foreshortening. A single bounding sphere
// shrank flat parts, and missed the corners of long off-centre fasteners.
export function printSize(surfaces:Surface[],node:T.Group,camera:T.Camera,distance:number,px:number,
  dx:number,dy:number,halfW:number,halfH:number){
  view.makeRotationFromQuaternion(q.copy(camera.quaternion).invert().multiply(node.quaternion));
  let limit=1e-7;
  for(const {mesh} of surfaces){
    matrix.multiplyMatrices(view,mesh.matrix);
    if(mesh instanceof T.InstancedMesh)box.copy(mesh.boundingBox!);
    else box.copy(mesh.geometry.boundingBox!);
    const {min,max}=box;
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      pt.set(x,y,z).applyMatrix4(matrix);
      const depth=pt.z/distance;
      limit=Math.max(limit,Math.max(Math.abs(pt.x/px+dx*depth)/halfW,Math.abs(pt.y/px+dy*depth)/halfH)+depth);
    }
  }
  return .945/limit;
}

export function printMaterial(skin:T.Material,stock:Map<T.Material,T.Material>){
  if(!(skin instanceof T.MeshStandardMaterial)||skin.transparent||skin.map)return skin;
  if(stock.has(skin))return stock.get(skin)!;
  const {r,g,b}=skin.color;
  if(g<.3||Math.max(r,g,b)-Math.min(r,g,b)>.255)return skin;
  // Avoid polished steel disappearing into the light paper background.
  const ink=skin.clone();
  ink.color.multiplyScalar(.37);ink.roughness=Math.max(.42,skin.roughness);
  ink.metalness=Math.min(.51,skin.metalness);ink.envMapIntensity*=.73;
  stock.set(skin,ink);
  return ink;
}

export function detailOf(o:T.Object3D){
  for(let x:T.Object3D|null=o;x;x=x.parent){
    if(x.userData.inspect)return String(x.userData.inspect);
    if(x.userData.part)break;
  }
  return "";
}

// Exact shaft centrelines remain legible below a device pixel without
// changing the actual wire diameter or enlarging the elbow in the assembly.
export function outline(node:T.Group,home:T.Vector3,span:T.Vector3[],tapeRadius?:number){
  const points:T.Vector3[]=[];
  if(span.length)for(const v of span)points.push(v.clone().sub(home));
  if(tapeRadius){
    for(let i=0;i<180;i++){
      for(const j of [i,i+1])points.push(new T.Vector3(Math.cos(j*Math.PI/90)*tapeRadius,Math.sin(j*Math.PI/90)*tapeRadius,0));
    }
  }
  if(points.length===0)return;
  const line=new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color:node.name.endsWith("Spoke0")?0xa54d1a:0x1b4952,toneMapped:false}));
  node.add(line);return line;
}
