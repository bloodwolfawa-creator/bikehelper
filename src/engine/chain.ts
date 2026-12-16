import * as T from "three";
import { MATERIALS } from "./materials";

const TAU = Math.PI * 2;

/** A sprocket the chain wraps. `dir` is +1 for counter-clockwise travel, -1 for clockwise. */
export interface Sprocket {
  c: [number, number];
  r: number;
  dir: 1 | -1;
  lift?: (fraction:number)=>number;
}

type Piece =
  | {
      line: true;
      a: [number, number];
      b: [number, number];
      l0: number;
      l1: number;
    }
  | {
      line: false;
      c: [number, number];
      r: number;
      end?: number;
      a0: number;
      sweep: number;
      l0: number;
      l1: number;
    };

/**
 * Solve the closed loop as alternating wrap arcs and straight runs. Each run is
 * the common tangent of its two sprockets: external when both turn the same
 * way, crossing when they turn opposite ways — that crossing is exactly what
 * produces the derailleur's S-path through the cage.
 */
function solveLoop(circles: Sprocket[], pitch: number, arcs?: [number,number][]) {
  const n = circles.length;
  const runs = circles.map((A, i) => {
    const B = circles[(i + 1) % n];
    const from=A.lift?.(1)??A.r, to=B.lift?.(0)??B.r;
    const dx = B.c[0] - A.c[0],
      dy = B.c[1] - A.c[1],
      L = Math.hypot(dx, dy),
      k = A.dir * from - B.dir * to,
      t = Math.sqrt(Math.max(1e-9, L * L - k * k)),
      a = Math.atan2(dy, dx) + Math.atan2(k, t),
      nx = -Math.sin(a),
      ny = Math.cos(a);
    return {
      length: t,
      from: [A.c[0] - A.dir * from * nx, A.c[1] - A.dir * from * ny] as [
        number,
        number,
      ],
      to: [B.c[0] - B.dir * to * nx, B.c[1] - B.dir * to * ny] as [
        number,
        number,
      ],
    };
  });
  const pieces: Piece[] = [];
  let links = 0;
  for (let i = 0; i < n; i++) {
    const begin=links;
    const S = circles[i],
      arrive = runs[(i + n - 1) % n].to,
      leave = runs[i].from;
    const a0 = Math.atan2(arrive[1] - S.c[1], arrive[0] - S.c[0]),
      a1 = Math.atan2(leave[1] - S.c[1], leave[0] - S.c[0]),
      raw = S.dir === 1 ? a1 - a0 : a0 - a1,
      sweep = ((raw % TAU) + TAU) % TAU,
      teeth = Math.PI / Math.asin(Math.min(1, pitch / (2 * S.r))),
      arcLinks = (sweep * teeth) / TAU;
    if(S.lift) {
      // Integrate the guided strand in pitches, retaining the polygon
      // correction of the normal wrap. The two tangent radii can differ.
      const parts=64;
      let prior=S.lift(0);
      for(let j=1;j<=parts;j++){
        const next=S.lift(j/parts), theta=sweep/parts;
        const da=theta/(2*Math.asin(pitch/(prior+next)));
        const count=Math.hypot(da,(next-prior)/pitch);
        pieces.push({line:false,c:S.c,r:prior,end:next,
          a0:a0+S.dir*theta*(j-1),sweep:S.dir*theta,l0:links,l1:links+count});
        links+=count;
        prior=next;
      }
    } else {
      pieces.push({
        line: false,
        c: S.c,
        r: S.r,
        a0,
        sweep: S.dir * sweep,
        l0: links,
        l1: links + arcLinks,
      });
      links += arcLinks;
    }
    arcs?.push([begin,links]);
    const R = runs[i];
    pieces.push({
      line: true,
      a: R.from,
      b: R.to,
      l0: links,
      l1: links + R.length / pitch,
    });
    links += R.length / pitch;
  }
  return { pieces, links };
}

export function nominalLinks(circles: Sprocket[], pitch: number) {
  return solveLoop(circles, pitch).links;
}

/** Pin centres for one full loop, rescaled so the chain closes on an even link count. */
export function pinPositions(
  circles: Sprocket[],
  pitch: number,
  arcs?: [number,number][],
): [number, number][] {
  const { pieces, links } = solveLoop(circles, pitch, arcs);
  const count = 2 * Math.round(links / 2),
    scale = count / links;
  if (arcs) for(const span of arcs){span[0]*=scale;span[1]*=scale}
  const pins: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const target = i / scale;
    let p = pieces[pieces.length - 1];
    for (const q of pieces)
      if (target <= q.l1) {
        p = q;
        break;
      }
    const f = p.l1 === p.l0 ? 0 : (target - p.l0) / (p.l1 - p.l0);
    pins.push(
      p.line
        ? [p.a[0] + (p.b[0] - p.a[0]) * f, p.a[1] + (p.b[1] - p.a[1]) * f]
        : [
            p.c[0] + (p.r+((p.end??p.r)-p.r)*f) * Math.cos(p.a0 + p.sweep * f),
            p.c[1] + (p.r+((p.end??p.r)-p.r)*f) * Math.sin(p.a0 + p.sweep * f),
          ],
    );
  }
  return pins;
}

/**
 * The figure-8 / peanut outline of a real chain plate: two end lobes joined by
 * concave waists, tangent-continuous at every joint.
 */
export function boneShape(len: number, end: number, waist: number): T.Shape {
  const R = end,
    w = waist,
    rc = (len * len * 0.25 + w * w - R * R) / (2 * (R - w)),
    h = w + rc,
    t = Math.atan2(h, len / 2);
  const s = new T.Shape();
  s.absarc(-len / 2, 0, R, t, -t, false);
  s.absarc(0, -h, rc, Math.PI - t, t, true);
  s.absarc(len / 2, 0, R, -t, t, false);
  s.absarc(0, h, rc, -t, -(Math.PI - t), true);
  return s;
}

/** A rounded slot used to skeletonise the outer cage plate. */
export function slotPath(len: number, r: number): T.Path {
  const p = new T.Path();
  p.absarc(len / 2, 0, r, -Math.PI / 2, Math.PI / 2, false);
  p.absarc(-len / 2, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return p;
}

/** The convex hull of two circles, in world XY. */
export function stadiumShape(
  a: [number, number],
  ra: number,
  b: [number, number],
  rb: number,
): T.Shape {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    base = Math.atan2(dy, dx),
    off = Math.acos(Math.min(1, (ra - rb) / Math.hypot(dx, dy)));
  const s = new T.Shape();
  s.absarc(a[0], a[1], ra, base + off, base - off + TAU, false);
  s.absarc(b[0], b[1], rb, base - off, base + off, false);
  return s;
}

const PLATE_T = 0.037; // plate thickness, in pitches
const ROLLER_W = 0.135; // inner width between the inner plates, in pitches
// The pin passes through the two inner and two outer plates. All dimensions
// are fractions of the pitch, including the axial running clearance.
const PLAY = 0.010;
const Z_INNER = ROLLER_W / 2 + PLAY + PLATE_T / 2;
const Z_OUTER = Z_INNER + PLATE_T + PLAY;
const PIN_LEN = 2 * (Z_OUTER + PLATE_T / 2 + 0.006);

function bore(shape: T.Shape, radius: number, x = 0) {
  const hole = new T.Path();
  hole.absarc(x, 0, radius, 0, TAU, true);
  shape.holes.push(hole);
}

function plateShape(p: number, end: number, waist: number) {
  const plate = boneShape(p, end * p, waist * p);
  // Accommodate the slight chord error from closing to an even pin count.
  for (const side of [-1, 1]) bore(plate, 0.17 * p, side * p / 2);
  return plate;
}

function extruded(shape: T.Shape, depth: number) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function cylZ(radius: number, length: number, sides: number) {
  const geo = new T.CylinderGeometry(radius, radius, length, sides);
  geo.rotateX(Math.PI / 2);
  return geo;
}

type ChainMaterial =
  | "chainPlateBright"
  | "chainPlateDark"
  | "chainRoller"
  | "chainPin";

export interface ChainSpec {
  id: string;
  z: number;
  pitch: number;
  circles: Sprocket[];
}

/**
 * Build the chain as four InstancedMeshes — outer plates, inner plates,
 * rollers and pins — so the whole drivetrain costs four draw calls.
 */
export function buildChain(
  spec: ChainSpec,
): T.InstancedMesh<T.BufferGeometry, T.MeshPhysicalMaterial>[] {
  const { pitch: p, z, circles, id } = spec;
  const pins = pinPositions(circles, p),
    n = pins.length;
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    pos = new T.Vector3(),
    one = new T.Vector3(1, 1, 1),
    zAxis = new T.Vector3(0, 0, 1);

  const make = (geo: T.BufferGeometry, key: ChainMaterial, count: number) => {
    const mesh = new T.InstancedMesh<T.BufferGeometry, T.MeshPhysicalMaterial>(
      geo,
      new T.MeshPhysicalMaterial({ ...MATERIALS[key].params }),
      count,
    );
    mesh.name = id;
    return mesh;
  };
  // Each plate mesh takes one link in two, two plates per link, so n is exactly
  // the instance count each of them needs.
  const outer = make(
    extruded(plateShape(p, 0.335, 0.228), PLATE_T * p),
    "chainPlateBright",
    n,
  );
  const inner = make(
    extruded(plateShape(p, 0.315, 0.205), PLATE_T * p),
    "chainPlateDark",
    n,
  );
  const roller = new T.Shape();
  roller.absarc(0, 0, 0.3 * p, 0, TAU, false);
  bore(roller, 0.154 * p);
  const rollers = make(extruded(roller, ROLLER_W * p), "chainRoller", n);
  const pinMesh = make(cylZ(0.145 * p, PIN_LEN * p, 10), "chainPin", n);

  let o = 0,
    k = 0,
    r = 0;
  for (let i = 0; i < n; i++) {
    const A = pins[i],
      B = pins[(i + 1) % n],
      angle = Math.atan2(B[1] - A[1], B[0] - A[0]);
    // Even links are inner, odd links are outer — that is what makes the
    // alternating inner/outer plate pattern of a real roller chain. Each plate
    // mesh keeps its own slot counter, because the two plates of a link are
    // written side by side into the same mesh.
    const target = i % 2 ? outer : inner,
      slot = i % 2 ? o : k;
    if (i % 2) o += 2;
    else k += 2;
    q.setFromAxisAngle(zAxis, angle);
    const offset = (i % 2 ? Z_OUTER : Z_INNER) * p;
    pos.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, z + offset);
    m.compose(pos, q, one);
    target.setMatrixAt(slot, m);
    pos.z = z - offset;
    m.compose(pos, q, one);
    target.setMatrixAt(slot + 1, m);
    pos.set(A[0], A[1], z);
    q.identity();
    m.compose(pos, q, one);
    rollers.setMatrixAt(r, m);
    pinMesh.setMatrixAt(r++, m);
  }
  const meshes = [outer, inner, rollers, pinMesh];

  // InstancedMesh culling and raycasting use the instance matrices, but the
  // camera-focus code in the viewport reads geometry.boundingBox directly.
  const box = new T.Box3();
  for (const [x, y] of pins) box.expandByPoint(pos.set(x, y, z));
  box.expandByScalar(0.34 * p);
  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.geometry.boundingBox = box.clone();
    // The plates are two thousandths of a unit thick — far below the shadow
    // map's texel size, so receiving shadows only produces acne.
    mesh.receiveShadow = false;
  }
  return meshes;
}
