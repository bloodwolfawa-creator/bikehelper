// BH-P0-03 / r11.1. Opt-in trial on a privately owned, prepared r6 frame.
// All coordinates are model units. No change to anchors or to the motion graph.
import { BufferAttribute, BufferGeometry, Box3, Mesh, Object3D, Vector3 } from "three";

type Unit = { id: string; mesh: Object3D; box: Box3 };
const x = -0.74, y = 1.16, end = 0.13, plate = 0.085, r = 0.011;
const sides = 12;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// Upper bounds of the measured r6 tread. The two flanks run on the
// rocker plate centrelines. Lean toward the head only within seat-tube clearance.
export function profile(outer = 0.89023, half = 0.065) {
  if (!(outer > 0 && outer <= 0.89023 && half >= 0 && half <= 0.065))
    throw Error("BH03: outside measured envelope");
  const direction = new Vector3(0.18, 1, 0).normalize();
  const offset = new Vector3(x - (-1.35), y - 0.87, 0);
  const d = offset.dot(direction);
  const target = outer + r + 0.020;
  const reach = Math.sqrt(d * d + target * target - offset.lengthSq()) - d;
  const bend = 0.028;
  if (reach <= 2 * bend || plate - half <= r) throw Error("BH03: no channel");
  return { direction, reach, bend, target, plate, r, x, y, end };
}

// s along the in-plane direction, z across the frame. (a,b) transports
// the radial vector along the sweep. The 45-degree mitre is inside each
// plate, so both original axial stubs meet the flanks at the pin axes.
function path() {
  const { reach, bend } = profile();
  const half = [{ s: 0, z: -end, a: 1, b: 0 }, { s: 0, z: -plate, a: 1, b: -1 }];
  for (let i = 1; i < 8; i++) half.push({ s: (reach - bend) * i / 8, z: -plate, a: 0, b: -1 });
  for (let i = 0; i <= 8; i++) {
    const t = i * Math.PI / 16;
    half.push({ s: reach - bend + bend * Math.sin(t), z: -plate + bend * (1 - Math.cos(t)),
                a: Math.sin(t), b: -Math.cos(t) });
  }
  return [...half, ...half.slice().reverse().map(p => ({ ...p, z: -p.z, b: -p.b }))];
}

// Find only the unindexed original 12-sided steel cylinder, after A1
// has done its vertex-count checks. Unknown topology never triggers a splice.
function locate(g: BufferGeometry) {
  if (g.index || g.groups.length || g.drawRange.start || g.drawRange.count !== Infinity ||
      Object.keys(g.attributes).sort().join() !== "color,normal,position,uv")
    throw Error("BH03: unsupported layout");
  const p = g.getAttribute("position");
  const ring = new Map<string,Vector3>();
  const faces: number[] = [], caps: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    if (!near(Math.abs(p.getZ(i)), end)) continue;
    const tri = [0,1,2].map(j => new Vector3().fromBufferAttribute(p,i+j));
    if (!tri.every(v => near(Math.abs(v.z),end) &&
      (near(Math.hypot(v.x-x,v.y-y), r) || near(Math.hypot(v.x-x,v.y-y),0)))) continue;
    faces.push(i);
    if (tri.every(v => v.z === tri[0].z)) caps.push(i,i+1,i+2);
    for (const v of tri) if (near(Math.hypot(v.x-x,v.y-y),r)) ring.set([v.x,v.y].join(),v);
  }
  if (faces.length !== 4*sides || caps.length !== 6*sides || ring.size !== sides ||
      !faces.every((v,i) => v === faces[0]+3*i))
    throw Error("BH03: expected one original bridge");
  const angle = (v: Vector3) => Math.atan2(v.y-y,v.x-x);
  const circle = Array.from(ring.values()).sort((a,b) => angle(a)-angle(b));
  return { start:faces[0], oldCount:faces.length*3, circle, caps };
}

export function buildBridgeFrame(g: BufferGeometry) {
  const {start,oldCount,circle,caps} = locate(g);
  const {direction:u} = profile();
  const v = new Vector3(-u.y,u.x,0);
  const points=path();
  const rings = points.map(({s,z,a,b}) => circle.map(q => {
    const radial = new Vector3(q.x-x,q.y-y,0);
    const along = radial.dot(u), across = radial.dot(v);
    return new Vector3(x,y,z+b*along).addScaledVector(u,s+a*along).addScaledVector(v,across);
  }));
  const body = (rings.length-1)*sides*6;
  const count = body+caps.length;
  const next = new BufferGeometry();
  for (const [key,attr] of Object.entries(g.attributes)) {
    if (!(attr instanceof BufferAttribute) || !(attr.array instanceof Float32Array))
      throw Error("BH03: expected float attributes");
    const n = attr.itemSize;
    const a = new Float32Array((attr.count+count-oldCount)*n);
    a.set(attr.array.subarray(0,start*n));
    a.set(attr.array.subarray((start+oldCount)*n),(start+count)*n);
    caps.forEach((j,k) => a.set(attr.array.subarray(j*n,(j+1)*n),(start+body+k)*n));
    next.setAttribute(key,new BufferAttribute(a,n,attr.normalized));
  }
  const pos=next.getAttribute("position"), normal=next.getAttribute("normal");
  const uv=next.getAttribute("uv"), color=next.getAttribute("color");
  const rgb=new Vector3().fromBufferAttribute(g.getAttribute("color"),start);
  let index=start;
  for (let j=0; j<rings.length-1; j++) {
    const tangent = new Vector3();
    for (let k=0; k<sides; k++) tangent.add(rings[j+1][k]).sub(rings[j][k]);
    tangent.normalize();
    const emit = (row:number, col:number) => {
      const k=col%sides, q=rings[row][k];
      const radial = new Vector3(circle[k].x-x,circle[k].y-y,0);
      const {a,b}=points[row];
      const axis = Math.abs(a*b)===1 ? new Vector3().crossVectors(v,tangent) : new Vector3().copy(u).multiplyScalar(a).setZ(b);
      const n = axis.multiplyScalar(radial.dot(u))
        .addScaledVector(v,radial.dot(v)).normalize();
      pos.setXYZ(index,q.x,q.y,q.z);
      normal.setXYZ(index,n.x,n.y,n.z);
      uv.setXY(index,col/sides,row/(rings.length-1));
      color.setXYZ(index,rgb.x,rgb.y,rgb.z);
      index++;
    };
    for (let k=0; k<sides; k++) {
      emit(j,k); emit(j,k+1); emit(j+1,k);
      emit(j+1,k); emit(j,k+1); emit(j+1,k+1);
    }
  }
  next.computeBoundingBox();
  next.computeBoundingSphere();
  return {geometry:next,start,count,oldCount};
}

// The caller must opt in on the isolated frame before borrowing it.
// Restore before releasing the owner's frame. No shared materials are touched.
export function trialBridge(unit: Unit) {
  if (unit.id !== "frame_full_sus" || !(unit.mesh instanceof Mesh)) throw Error("BH03: Horst only");
  const mesh=unit.mesh, original=mesh.geometry, box=unit.box;
  const patch=buildBridgeFrame(original);
  mesh.geometry=patch.geometry;
  unit.box=patch.geometry.boundingBox!;
  let active=true;
  function restore() {
    if (!active) return;
    if (mesh.geometry !== patch.geometry) throw Error("BH03: frame changed during trial");
    mesh.geometry=original;
    unit.box=box;
    patch.geometry.dispose();
    active=false;
  }
  return { ...patch, restore };
}
