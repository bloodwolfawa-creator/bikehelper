import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec3 } from "../data/schema";

import { MATERIALS, PART_MATERIAL_MAP } from "./materials";
export const palette = {
  alloy: "#9099a3",
  steel: "#c1cfce",
  rubber: "#242c32",
  graphite: "#495863",
  brass: "#a7aeb9",
  bright: "#b7c0cf",
};
export const v = (p: Vec3 | T.Vector3) =>
  p instanceof T.Vector3 ? p.clone() : new T.Vector3(...p);
export const radial = (
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
): Vec3 => [x + r * Math.cos(t), y + r * Math.sin(t), z];
export const tau = 2 * Math.PI;

/** A rounded rectangle centred on the origin. */
export function roundedRect(w: number, h: number, r: number) {
  const s = new T.Shape(),
    x = w / 2 - r,
    y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2, false);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI, false);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false);
  s.absarc(x, -y, r, Math.PI * 1.5, tau, false);
  return s;
}

/** A disc, or a ring when `inner` is given. */
export function discShape(outer: number, inner = 0) {
  const s = new T.Shape();
  s.absarc(0, 0, outer, 0, tau, false);
  if (inner > 0) {
    const hole = new T.Path();
    hole.absarc(0, 0, inner, 0, tau, true);
    s.holes.push(hole);
  }
  return s;
}

/** A clamp ring with an opening of `gap` radians centred on angle `at`. */
export function arcRing(outer: number, inner: number, gap: number, at = 0) {
  const s = new T.Shape(),
    a0 = at + gap / 2,
    a1 = at - gap / 2 + tau;
  s.absarc(0, 0, outer, a0, a1, false);
  s.absarc(0, 0, inner, a1, a0, true);
  return s;
}

/** A sprocket outline with narrow, pointed teeth and a centre bore. */
export function toothedShape(r: number, teeth: number, bore = 0, tip = 0.11) {
  const s = new T.Shape(),
    step = tau / teeth,
    ring: [number, number][] = [
      [-0.4, 0.84],
      [-tip, 1],
      [tip, 1],
      [0.4, 0.84],
    ];
  ring.forEach(([f, k], i) => {
    const x = r * k * Math.cos(f * step),
      y = r * k * Math.sin(f * step);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  });
  for (let i = 1; i < teeth; i++)
    for (const [f, k] of ring)
      s.lineTo(r * k * Math.cos((i + f) * step), r * k * Math.sin((i + f) * step));
  s.closePath();
  if (bore > 0) {
    const hole = new T.Path();
    hole.absarc(0, 0, r * bore, 0, tau, true);
    s.holes.push(hole);
  }
  return s;
}

/** One material shared by every mesh of a part, so the viewport drives emissive once. */
export function partMaterial(
  key: keyof typeof MATERIALS,
  overrides: Record<string, number | string | boolean> = {},
) {
  return new T.MeshPhysicalMaterial({
    ...MATERIALS[key].params,
    ...overrides,
    color: 0xffffff,
    side: T.FrontSide,
    vertexColors: true,
  });
}

// Bake all surfaces of a selectable unit into one vertex-coloured draw call.
export class Fabricator {
  private surfaces: T.BufferGeometry[] = [];
  add(
    raw: T.BufferGeometry,
    p: Vec3,
    color: string,
    q = new T.Quaternion(),
    scale: Vec3 = [1, 1, 1],
  ) {
    const geo = raw.index ? raw.toNonIndexed() : raw;
    if (geo !== raw) raw.dispose();
    geo.applyMatrix4(new T.Matrix4().compose(v(p), q, v(scale)));

    const rgb = new T.Color(color),
      values = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) rgb.toArray(values, i);
    geo.setAttribute("color", new T.BufferAttribute(values, 3));
    this.surfaces.push(geo);
  }
  rod(a: Vec3, b: Vec3, r: number, color: string, r2 = r, sides = 14) {
    const delta = v(b).sub(v(a));
    const orientation = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      delta.clone().normalize(),
    );
    this.add(
      new T.CylinderGeometry(r2, r, delta.length(), sides),
      v(a).lerp(v(b), 0.5).toArray(),
      color,
      orientation,
    );
  }
  box(p: Vec3, size: Vec3, color: string, angle = 0) {
    this.add(
      new T.BoxGeometry(...size),
      p,
      color,
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle),
    );
  }
  oval(p: Vec3, size: Vec3, color: string) {
    this.add(new T.SphereGeometry(1, 24, 12), p, color, undefined, size);
  }
  ring(p: Vec3, r: number, tube: number, color: string, segments = 72) {
    this.add(new T.TorusGeometry(r, tube, 8, segments), p, color);
  }
  cable(points: Vec3[], radius: number, color: string, segments = 36) {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map(v)),
        segments,
        radius,
        6,
        false,
      ),
      [0, 0, 0],
      color,
    );
  }
  /** A chamfered bar from a to b whose depth axis stays as close to +Z as possible. */
  bar(a: Vec3, b: Vec3, w: number, d: number, color: string) {
    const delta = v(b).sub(v(a)),
      y = delta.clone().normalize(),
      x = new T.Vector3().crossVectors(y, new T.Vector3(0, 0, 1));
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
    x.normalize();
    const z = new T.Vector3().crossVectors(x, y);
    this.add(
      new T.BoxGeometry(w, delta.length(), d),
      v(a).lerp(v(b), 0.5).toArray(),
      color,
      new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(x, y, z),
      ),
    );
  }
  /** A chamfered bar from a to b: `w` across, `d` deep, single flat bevel on every edge. */
  beam(
    a: Vec3,
    b: Vec3,
    w: number,
    d: number,
    color: string,
    bevel = 0.008,
  ) {
    const delta = v(b).sub(v(a)),
      y = delta.clone().normalize(),
      x = new T.Vector3().crossVectors(y, new T.Vector3(0, 0, 1));
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
    x.normalize();
    const z = new T.Vector3().crossVectors(x, y);
    const hw = w / 2 - bevel,
      hl = delta.length() / 2 - bevel,
      core = d - bevel * 2,
      shape = new T.Shape();
    shape.moveTo(-hw, -hl);
    shape.lineTo(hw, -hl);
    shape.lineTo(hw, hl);
    shape.lineTo(-hw, hl);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth: core,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -core / 2);
    this.add(
      geo,
      v(a).lerp(v(b), 0.5).toArray(),
      color,
      new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(x, y, z),
      ),
    );
  }
  gear(
    p: Vec3,
    r: number,
    teeth: number,
    color: string,
    depth = 0.009,
    bore = 0.62,
    spoke = 0.074,
    outline?: T.Shape,
  ) {
    const shape = outline ?? new T.Shape();
    if (!outline) for (let i = 0; i < teeth * 4; i++) {
      const angle = (i * tau) / (teeth * 4),
        radius = i % 4 === 1 || i % 4 === 2 ? r : r * 0.92;
      const x = radius * Math.cos(angle),
        y = radius * Math.sin(angle);
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const hole = new T.Path();
    hole.absarc(0, 0, r * bore, 0, tau, true);
    shape.holes.push(hole);
    this.add(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 18,
      }),
      p,
      color,
    );
    for (let i = 0; i < 5; i++)
      this.rod(p, radial(...p, r * 0.78, (i * tau) / 5), r * spoke, color);
  }
  /** Extrude an XY-plane outline, centred on `p`, optionally rotated about Z. */
  plate(
    shape: T.Shape,
    depth: number,
    p: Vec3,
    color: string,
    angle = 0,
    bevel = 0,
  ) {
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 20,
    });
    geo.translate(0, 0, -depth / 2);
    this.add(
      geo,
      p,
      color,
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle),
    );
  }
  /**
   * Extrude an XY outline into a bevelled prism and place it with a basis:
   * `axis` is the extrusion direction, `up` is where the outline's +Y points.
   * The bevel is cut into the outline, so the finished body matches the shape.
   */
  prism(
    shape: T.Shape,
    depth: number,
    origin: T.Vector3,
    axis: T.Vector3,
    up: T.Vector3,
    color: string,
    bevel = 0,
  ) {
    const z = axis.clone().normalize();
    const y = up.clone().addScaledVector(z, -up.dot(z));
    if (y.lengthSq() < 1e-10) y.set(0, 1, 0).addScaledVector(z, -z.y);
    y.normalize();
    const x = new T.Vector3().crossVectors(y, z);
    const core = Math.max(1e-4, depth - bevel * 2);
    const geo = new T.ExtrudeGeometry(shape, {
      depth: core,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      curveSegments: 20,
    });
    geo.translate(0, 0, -core / 2);
    this.add(
      geo,
      [origin.x, origin.y, origin.z],
      color,
      new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(x, y, z),
      ),
    );
  }
  /** A hex bolt head whose axis runs along Z. */
  bolt(p: Vec3, r: number, length: number, color: string) {
    this.add(
      new T.CylinderGeometry(r, r, length, 6),
      p,
      color,
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(1, 0, 0),
        Math.PI / 2,
      ),
    );
  }
  sleeve(p: Vec3, outer: number, inner: number, depth: number, color: string) {
    const shape = new T.Shape(),
      bore = new T.Path();
    shape.absarc(0, 0, outer, 0, tau, false);
    bore.absarc(0, 0, inner, 0, tau, true);
    shape.holes.push(bore);
    this.add(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 20,
      }),
      p,
      color,
    );
  }
  caliperShell(side: number) {
    const profile = new T.Shape();
    profile.moveTo(-0.32, 0.36);
    profile.quadraticCurveTo(-0.39, 0.49, -0.25, 0.55);
    profile.lineTo(-0.14, 0.65);
    profile.lineTo(0.18, 0.65);
    profile.quadraticCurveTo(0.28, 0.62, 0.33, 0.49);
    profile.quadraticCurveTo(0.38, 0.37, 0.23, 0.32);
    profile.lineTo(0.14, 0.28);
    profile.lineTo(-0.17, 0.28);
    profile.closePath();
    const bore = new T.Path();
    bore.absarc(0, 0.46, 0.147, 0, tau, true);
    profile.holes.push(bore);
    for (const x of [-0.265, 0.265]) {
      const hole = new T.Path();
      hole.absarc(x, 0.43, 0.032, 0, tau, true);
      profile.holes.push(hole);
    }
    const z = side === 1 ? 0.17 : -0.29;
    this.add(
      new T.ExtrudeGeometry(profile, {
        depth: 0.12,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 3,
      }),
      [0, 0, z],
      palette.alloy,
    );
    this.sleeve(
      [0, 0.46, side === 1 ? 0.29 : -0.31],
      0.164,
      0.141,
      0.02,
      palette.graphite,
    );
  }
  rotor(p: Vec3, r: number) {
    const shape = new T.Shape();
    shape.absarc(0, 0, r, 0, tau, false);
    const hole = (x: number, y: number, radius: number) => {
      const path = new T.Path();
      path.absarc(x, y, radius, 0, tau, true);
      shape.holes.push(path);
    };
    hole(0, 0, r * 0.72);
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36,
        rr = r * (i % 2 ? 0.82 : 0.89);
      hole(rr * Math.cos(a), rr * Math.sin(a), r * 0.042);
    }
    this.add(
      new T.ExtrudeGeometry(shape, {
        depth: r * 0.045,
        bevelEnabled: false,
        curveSegments: 20,
      }),
      p,
      palette.steel,
    );
    this.ring(p, r * 0.22, r * 0.05, palette.steel);
    for (let i = 0; i < 6; i++)
      this.rod(
        radial(...p, r * 0.21, (i * tau) / 6),
        radial(...p, r * 0.8, (i * tau) / 6 + 0.4),
        r * 0.045,
        palette.steel,
      );
  }
  finish(id: string, shared?: T.MeshPhysicalMaterial) {
    const geometry = mergeGeometries(this.surfaces)!;
    this.surfaces.forEach((g) => g.dispose());
    this.surfaces = [];
    const key =
      PART_MATERIAL_MAP[id] ??
      (id.includes("levers")
        ? "engineeringPolymer"
        : "anodizedAluminumGraphite");
    // Baked vertex colours already distinguish sub-surfaces within this draw call.
    const mesh = new T.Mesh(geometry, shared ?? partMaterial(key));
    mesh.name = id;
    geometry.computeBoundingBox();
    return mesh;
  }
}
