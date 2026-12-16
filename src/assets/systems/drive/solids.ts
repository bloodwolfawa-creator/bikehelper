import * as T from "three";
import { discShape } from "../../../engine/geometry";

export const tau = Math.PI * 2, zAxis = new T.Vector3(0, 0, 1);
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export type Detail = "high" | "low";

// T1 steel and alloy are appearance samples. No measured finish is implied.
const finishes = {
  steel: [0xb9c0c7, 1, .22], body: [0x323d4a, .85, .38],
  satin: [0x8996a4, .89, .32], nickel: [0xd2d6dc, .86, .31],
  seal: [0x1e2329, .12, .58], oxide: [0x495463, .77, .35],
} as const;
type Finish = keyof typeof finishes;

export function joint(parent: T.Object3D, name: string, p: T.Vector3, axis = zAxis) {
  const g = new T.Group();
  g.name = g.userData.subPartId = name;
  g.position.copy(p);
  g.userData.axis = axis.toArray();
  parent.add(g);
  return g;
}

export function hole(s: T.Shape, r: number, x = 0, y = 0) {
  const h = new T.Path();
  h.absarc(x, y, r, 0, tau, true);
  s.holes.push(h);
}

// Each build owns its materials. Extrusion always stays inside the stated slab.
export class Solids {
  readonly fine: boolean;
  private slots = new Map<Finish,T.MeshStandardMaterial>();
  constructor(detail: Detail) { this.fine = detail === "high"; }
  mesh(parent: T.Object3D, name: string, geometry: T.BufferGeometry, key: Finish, at = v()) {
    let m = this.slots.get(key);
    if (!m) {
      const [color, metalness, roughness] = finishes[key];
      m = new T.MeshStandardMaterial({color, metalness, roughness});
      m.name = "drive." + key;
      this.slots.set(key, m);
    }
    const o = new T.Mesh(geometry, m);
    o.name = name;
    o.position.copy(at);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  plate(parent: T.Object3D, name: string, shape: T.Shape, depth: number,
        key: Finish, at = v(), edge = .00045) {
    const b = this.fine ? Math.min(edge, depth * .24) : 0;
    const geo = new T.ExtrudeGeometry(shape, {
      depth: depth - 2*b, bevelEnabled: !!b, bevelThickness: b, bevelSize: b,
      bevelSegments: 2, curveSegments: this.fine ? 20 : 8,
    });
    geo.translate(0, 0, b-depth/2);
    return this.mesh(parent,name,geo,key,at);
  }
  ring(parent: T.Object3D, name: string, r: number, bore: number, a: number, b: number,
       key: Finish, edge = .00022) {
    return this.plate(parent,name,discShape(r,bore),b-a,key,v(0,0,(a+b)/2),edge);
  }
  // A continuous helical ridge with a trapezoidal section, wrapped around a
  // separate cylindrical core. Turns are illustrative, not a fastener standard.
  ridge(parent: T.Object3D, core: number, rise: number, a: number, b: number, turns: number) {
    const pos: number[] = [], index: number[] = [];
    const steps = turns*(this.fine ? 32 : 12);
    const pitch = (b-a)/(turns+1);
    for (let i=0;i<=steps;i++) {
      const angle = tau*turns*i/steps;
      const h = a+pitch*(.5+turns*i/steps);
      for (const [dz,dr] of [[-.46,0],[-.09,1],[.09,1],[.46,0]]) {
        const r = core+rise*dr;
        pos.push(r*Math.cos(angle),r*Math.sin(angle),h+pitch*dz);
      }
      if (i<steps) for (let j=0;j<3;j++) {
        const k = i*4+j;
        index.push(k,k+4,k+1,k+1,k+4,k+5);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const ridge = this.mesh(parent,"thread",geo,"nickel");
    ridge.userData.turns = turns;
  }
  screw(parent: T.Object3D, name: string, seat: T.Vector3, length: number,
        axis = zAxis, radius = .0052, headHeight = radius * 1.42) {
    const group = joint(parent,name,seat,axis);
    group.quaternion.setFromUnitVectors(zAxis,axis);
    const head = discShape(radius*1.92);
    const socket = new T.Path();
    for(let i=0;i<=6;i++) {
      const a = i*tau/6, r = radius*.95;
      if (!i) socket.moveTo(r,0);
      else socket.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    head.holes.push(socket);
    const h = headHeight;
    this.ring(group,"head-base",radius*1.92,0,0,h*.45,"satin");
    this.plate(group,"socket",head,h*.55,"steel",v(0,0,h*.725),.00026);
    this.ring(group,"recess",radius,0,h*.45,h*.46,"seal",0);
    this.ring(group,"shank",radius,0,-length,0,"satin",.00012);
    this.ridge(group,radius,.00085,-length,-length*.38,7);
    group.userData.length = length;
    return group;
  }
}
