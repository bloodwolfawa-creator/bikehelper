import { BB, SEAT, HEAD, CHAIN_Z, pitchRadius } from "../frameDatums";
import * as T from "three";
import {
  Fabricator,
  arcRing,
  palette,
  partMaterial,
  radial,
  roundedRect,
  tau,
  v,
} from "../geometry";
import { slotPath, stadiumShape } from "../chain";
import { seatedShape, toothSeats, toothWidth } from "../sprockets";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import { ROAD_CLAMP_RISE, roadRings, type RoadKit } from "./drivetrainRoad";

const { alloy, steel, graphite, rubber, brass, bright } = palette;


const BIG_RING = 36;
const SMALL_RING = 26;
export const RING_SPACING = .008;
const BASE_RING = 32;

/** Teeth of the chainring the chain actually runs on for this assembly. */
export function chainringTeeth(assembly: readonly AssemblyPart[]) {
  return assembly.some((p) => p.partId === "crankset_2x")
    ? BIG_RING
    : BASE_RING;
}

const TRAVEL: Record<string, [Vec3, Vec3]> = {
  crankset_2x: [
    [0, 0, 0.27],
    [0, 0, 0],
  ],
  front_derailleur: [
    [0, 0, 0.27],
    [0, 0, 0],
  ],
  shifter_left_cable: [
    [0, 0, 0],
    [0, 0.18, 0.54],
  ],
};

function bake(
  id: string,
  f: Fabricator,
  material: Parameters<Fabricator["finish"]>[1],
): Unit {
  const mesh = f.finish(id, material);
  return {
    mesh,
    materials: [mesh.material],
    box: mesh.geometry.boundingBox!,
    id,
    major: TRAVEL[id][0],
    minor: TRAVEL[id][1],
    origin: [0, 0, 0],
  };
}

/* --- 36/26T double crankset ------------------------------------------------- */
function crankset2x(id: string,road?:RoadKit): Unit {
  const f = new Fabricator();
  const ringZ = CHAIN_Z, smallZ = ringZ - RING_SPACING, boltR = .079;
  if(road)roadRings(f,RING_SPACING,road);
  else mountainRings(f,ringZ,smallZ,boltR);
  // Spindle boss that carries the drive-side crank arm out to its own plane.
  f.rod([BB[0], BB[1], smallZ - 0.006], [BB[0], BB[1], 0.15], 0.032, graphite);
  for (const s of [-1, 1])
    f.rod(
      [BB[0], BB[1], s * 0.15],
      [BB[0] + s * 0.23, BB[1] - s * 0.23, s * 0.18],
      0.04,
      graphite,
      0.026,
    );
  return bake(id, f, partMaterial("anodizedAluminumGraphite"));
}
function mountainRings(f:Fabricator,ringZ:number,smallZ:number,boltR:number){
  f.gear(
    [BB[0], BB[1], CHAIN_Z - toothWidth / 2],
    pitchRadius(BIG_RING) * 1.05,
    BIG_RING,
    steel,
    toothWidth,
    0.62,
    0.0115, // keep the spider clear of the inner ring's chain
    seatedShape(BIG_RING, pitchRadius(BIG_RING)*1.05, toothSeats(BIG_RING)[1]),
  );
  // The small ring clears the bottom-bracket shell, so its bore is wider.
  f.gear(
    [BB[0], BB[1], smallZ - toothWidth/2],
    pitchRadius(SMALL_RING) * 1.05,
    SMALL_RING,
    alloy,
    toothWidth,
    0.70,
    0.03,
    seatedShape(SMALL_RING,pitchRadius(SMALL_RING)*1.05,0),
  );
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    f.rod(
      radial(BB[0], BB[1], smallZ - 0.005, boltR, a),
      radial(BB[0], BB[1], ringZ + 0.006, boltR, a),
      0.0078,
      bright,
      0.0078,
      6,
    );
  }
}
/* --- Clamp-band front derailleur -------------------------------------------- */
const seatAxis = v(SEAT).sub(v(BB)).normalize();
/** Perpendicular to the seat tube, pointing forward. */
const seatFwd = new T.Vector3(seatAxis.y, -seatAxis.x, 0);

const FD_CLAMP = v(BB).addScaledVector(seatAxis, 0.254);
/** The chain lands on the big ring at 78°, so the cage sits a little forward. */
const FD_CAGE_ANGLE = (68 * Math.PI) / 180;
const FD_CAGE = new T.Vector3(
  BB[0] + 0.17 * Math.cos(FD_CAGE_ANGLE),
  BB[1] + 0.17 * Math.sin(FD_CAGE_ANGLE),
  0,
);
/** Along the chain, and radially outward from the bottom bracket. */
const FD_CAGE_U = new T.Vector3(
  Math.sin(FD_CAGE_ANGLE),
  -Math.cos(FD_CAGE_ANGLE),
  0,
);
const FD_CAGE_V = new T.Vector3(
  Math.cos(FD_CAGE_ANGLE),
  Math.sin(FD_CAGE_ANGLE),
  0,
);
// Parallel plates follow the active chainline. The band stays on the seat tube.
const FD_Z_IN = CHAIN_Z - 0.011;
const FD_Z_OUT = CHAIN_Z + 0.011;
const FD_Z_MID = (FD_Z_IN + FD_Z_OUT) / 2;
const FD_TAIL = FD_CAGE.clone().addScaledVector(FD_CAGE_U, -0.05).addScaledVector(FD_CAGE_V,.035);
const FD_BODY_A = FD_CLAMP.clone().addScaledVector(seatFwd, 0.055).setZ(0.072);
const FD_BODY_DIR = new T.Vector3(
  FD_TAIL.x - FD_BODY_A.x,
  FD_TAIL.y - FD_BODY_A.y,
  0,
).normalize();
const FD_BODY_B = FD_BODY_A.clone().addScaledVector(FD_BODY_DIR, 0.05);
const FD_STOP = FD_BODY_B.clone().addScaledVector(seatFwd, 0.03);
/** Where the shift cable's housing ends, shared with the left shifter. */
export const FD_CABLE_END = FD_STOP.clone()
  .addScaledVector(seatFwd, 0.042)
  .setZ(0.072);

// The 50T drive run would foul the lower edge of the stock clamp band.
const roadRaise=seatAxis.clone().multiplyScalar(ROAD_CLAMP_RISE);
export const ROAD_FD_CABLE_END=FD_CABLE_END.clone().add(roadRaise);

const midPlane=CHAIN_Z - RING_SPACING/2;
function frontGeometry(road:boolean){
  // The compact double has a longer radial sweep than the 36/26. Raise
  // both bridges over the 50T teeth while keeping the same cable stop.
  const center=FD_CAGE.clone().addScaledVector(FD_CAGE_V,road?.032:0);
  const tail=FD_TAIL.clone().addScaledVector(FD_CAGE_V,road?.063:0);
  const mount=road?FD_BODY_B.clone().add(roadRaise):FD_BODY_B;
  const linkXY=tail.clone().setZ(0).sub(mount.clone().setZ(0));
  const hingeAxis=new T.Vector3(linkXY.y,-linkXY.x,0).normalize();
  const linkLength=Math.hypot(linkXY.length(),RING_SPACING/2);
  const atOuter=Math.asin(RING_SPACING/(2*linkLength));
  return {center,tail,mount,linkXY,hingeAxis,linkLength,atOuter,height:road?.140:.074};
}
const compact=frontGeometry(true),mountain=frontGeometry(false);

/** A four-bar, evaluated absolutely so reversing the animation cannot drift. */
export function poseFrontDerailleur(root:T.Object3D, travel:number){
  const cage=root.getObjectByName("drive.front.cage");
  if(!cage)return;
  const {linkXY,linkLength,atOuter,hingeAxis}=root.userData.compact?compact:mountain;
  const z=RING_SPACING*(.5-Math.max(0,Math.min(1,travel)));
  const angle=Math.asin(z/linkLength);
  cage.position.copy(linkXY).multiplyScalar(Math.cos(angle)/Math.cos(atOuter)-1);
  cage.position.z=z-RING_SPACING/2;
  for(const link of root.children)if(link.name.startsWith("drive.front.link"))
    link.quaternion.setFromAxisAngle(hingeAxis,angle-atOuter);
}

function frontDerailleur(id: string,road:boolean): Unit {
  const {center,tail,height,hingeAxis,mount}=road?compact:mountain;
  const f = new Fabricator();
  const point = (p: T.Vector3): Vec3 => [p.x, p.y, p.z];
  // Band clamp, split at the back of the seat tube.
  f.prism(
    arcRing(0.074, 0.06, 0.62, 0),
    0.024,
    FD_CLAMP,
    seatAxis,
    new T.Vector3(0, 0, 1),
    alloy,
    0.003,
  );
  const back = seatFwd.clone().negate(),
    boltAt = FD_CLAMP.clone().addScaledVector(back, 0.068),
    tubeAngle = Math.atan2(seatAxis.y, seatAxis.x);
  for (const s of [-1, 1])
    f.box([boltAt.x, boltAt.y, s * 0.017], [0.028, 0.016, 0.008], alloy, tubeAngle);
  f.rod(
    [boltAt.x, boltAt.y, -0.025],
    [boltAt.x, boltAt.y, 0.025],
    0.0055,
    bright,
    0.0055,
    6,
  );
  f.rod(
    [boltAt.x, boltAt.y, 0.025],
    [boltAt.x, boltAt.y, 0.031],
    0.009,
    bright,
    0.009,
    6,
  );

  // Mount body and the two parallelogram links down to the cage tail.
  f.beam(point(FD_BODY_A), point(FD_BODY_B), 0.036, 0.022, alloy, 0.004);
  const moving:T.Mesh[]=[];
  const jaw=new Fabricator();
  const across = new T.Vector3(-FD_BODY_DIR.y, FD_BODY_DIR.x, 0);
  for(const s of [-1,1]){
    const a=mount.clone().addScaledVector(across,s*.012).setZ(midPlane);
    const b=tail.clone().addScaledVector(across,s*.012).setZ(FD_Z_MID);
    const link=new Fabricator();
    link.bar([0,0,0],point(b.clone().sub(a)),.010,.007,steel);
    const mesh=link.finish("drive.front.link"+s,partMaterial("derailleurBody"));
    mesh.position.copy(a);
    moving.push(mesh);
    const fixedPivot=road?a.clone().sub(roadRaise):a;
    for(const [unit,pivot] of [[f,fixedPivot],[jaw,b]] as const)
      unit.rod(point(pivot.clone().addScaledVector(hingeAxis,-.007)),
        point(pivot.clone().addScaledVector(hingeAxis,.007)),.0045,bright,.0045,12);
  }

  // Cage: a skeletonised outer plate, a plain inner plate and the tail bridge.
  const cageAngle = FD_CAGE_ANGLE - Math.PI / 2,
    outer = roundedRect(0.1, height, 0.014);
  outer.holes.push(slotPath(0.052, 0.009));
  jaw.plate(outer, 0.003, [center.x, center.y, FD_Z_OUT], bright, cageAngle, 0.001);
  jaw.plate(
    roundedRect(0.1, height, 0.014),
    0.003,
    [center.x, center.y, FD_Z_IN],
    alloy,
    cageAngle,
    0.001,
  );
  jaw.bar(
    [tail.x, tail.y, FD_Z_IN],
    [tail.x, tail.y, FD_Z_OUT],
    0.026,
    0.012,
    alloy,
  );
  // Chain guide tab on the cage's leading edge.
  const tab = center.clone().addScaledVector(FD_CAGE_U, 0.05).addScaledVector(FD_CAGE_V,road?.068:.022);
  jaw.bar(
    [tab.x, tab.y, FD_Z_IN],
    [tab.x, tab.y, FD_Z_OUT],
    0.016,
    0.01,
    alloy,
  );

  // Cable stop and its knurled barrel adjuster, facing the down tube.
  f.rod(
    point(FD_STOP.clone().addScaledVector(seatFwd, -0.014)),
    point(FD_STOP.clone().addScaledVector(seatFwd, 0.012)),
    0.011,
    alloy,
    0.011,
    14,
  );
  f.rod(
    point(FD_STOP.clone().addScaledVector(seatFwd, 0.012)),
    point(FD_CABLE_END),
    0.0085,
    brass,
    0.0085,
    12,
  );
  for (let i = 0; i < 3; i++) {
    const c = FD_STOP.clone().addScaledVector(seatFwd, 0.017 + i * 0.0075);
    f.rod(
      point(c),
      point(c.clone().addScaledVector(seatFwd, 0.0034)),
      0.0102,
      brass,
      0.0102,
      12,
    );
  }
  // Cable anchor bolt on the body's inner face.
  const anchor = FD_BODY_B.clone().addScaledVector(seatFwd, -0.02).setZ(0.058);
  f.rod(
    point(anchor.clone().setZ(0.05)),
    point(anchor.clone().setZ(0.062)),
    0.006,
    bright,
    0.006,
    6,
  );
  const fixed=bake(id,f,partMaterial("derailleurBody"));
  if(road && fixed.mesh instanceof T.Mesh){
    fixed.mesh.userData.compact=true;
    fixed.mesh.geometry.translate(roadRaise.x,roadRaise.y,roadRaise.z);
  }
  moving.push(jaw.finish("drive.front.cage",partMaterial("derailleurBody")));
  for(const piece of moving){
    fixed.mesh.add(piece);
    fixed.materials.push(piece.material as T.MeshStandardMaterial);
  }
  fixed.box=new T.Box3().setFromObject(fixed.mesh);
  return fixed;
}

/* --- Left MONO shifter and its cable ---------------------------------------- */
/** Handlebar centre-line between the stem and the left grip. */
const barLeft = (t: number): Vec3 => [
  0.9 - 0.05 * t,
  HEAD[1] + 0.195 + 0.04 * t,
  -(0.18 + 0.26 * t),
];
const barDirLeft = v(barLeft(1)).sub(v(barLeft(0))).normalize();
const barUpLeft = new T.Vector3(0, 1, 0)
  .addScaledVector(barDirLeft, -barDirLeft.y)
  .normalize();
/**
 * Flipping the extrusion axis keeps the outline's +X pointing forward on the
 * non-drive side, so every shape below mirrors the right shifter exactly.
 */
const barAxisLeft = barDirLeft.clone().negate();
const barFwdLeft = new T.Vector3()
  .crossVectors(barUpLeft, barAxisLeft)
  .normalize();
const atLeft = (t: number, fwd = 0, up = 0, along = 0) =>
  v(barLeft(t))
    .addScaledVector(barFwdLeft, fwd)
    .addScaledVector(barUpLeft, up)
    .addScaledVector(barDirLeft, along);
const pointOf = (p: T.Vector3): Vec3 => [p.x, p.y, p.z];

/** Down-tube axis, and the perpendicular that points up and back. */
const downAxis = v(HEAD).sub(v(BB)).normalize();
const downUp = new T.Vector3(-downAxis.y, downAxis.x, 0);
/**
 * The front cable runs along the down tube's upper drive quadrant, 40° round
 * from the rear derailleur's own run so the two housings never touch.
 */
function downTubeStop(t: number): Vec3 {
  const radius = 0.088 - 0.023 * t,
    distance = radius + 0.01,
    p = distance * Math.sin(0.6981),
    z = distance * Math.cos(0.6981);
  return [
    BB[0] + v(HEAD).distanceTo(v(BB)) * t * downAxis.x + p * downUp.x,
    BB[1] + v(HEAD).distanceTo(v(BB)) * t * downAxis.y + p * downUp.y,
    z,
  ];
}

const LEFT_CABLE_PATH: Vec3[] = [
  [1.02, HEAD[1] + 0.05, -0.22],
  [0.985, HEAD[1] - 0.04, -0.12],
  // In front of the head tube, where the cable crosses to the drive side.
  [0.955, HEAD[1] - 0.07, 0],
  [0.89, HEAD[1] - 0.115, 0.055],
  downTubeStop(0.86),
  downTubeStop(0.66),
  downTubeStop(0.48),
  downTubeStop(0.3),
];

function shifterLeft(id: string): Unit {
  const f = new Fabricator();
  const clampT = 0.4,
    bodyT = 0.58;
  f.prism(
    arcRing(0.0335, 0.0245, 0.95, 0),
    0.022,
    atLeft(clampT),
    barAxisLeft,
    barUpLeft,
    alloy,
    0.002,
  );
  for (const s of [-1, 1])
    f.prism(
      roundedRect(0.02, 0.014, 0.003),
      0.022,
      atLeft(clampT, 0.031, s * 0.022),
      barAxisLeft,
      barUpLeft,
      alloy,
      0.002,
    );
  f.rod(
    pointOf(atLeft(clampT, 0.031, -0.032)),
    pointOf(atLeft(clampT, 0.031, 0.03)),
    0.0046,
    bright,
    0.0046,
    6,
  );
  f.rod(
    pointOf(atLeft(clampT, 0.031, 0.028)),
    pointOf(atLeft(clampT, 0.031, 0.035)),
    0.0078,
    bright,
    0.0078,
    6,
  );

  f.prism(
    stadiumShape([0, 0], 0.031, [0.016, -0.05], 0.022),
    0.058,
    atLeft(bodyT),
    barAxisLeft,
    barUpLeft,
    graphite,
    0.005,
  );
  f.prism(
    roundedRect(0.024, 0.024, 0.005),
    0.022,
    atLeft(bodyT, 0.02, -0.03, -0.032),
    barAxisLeft,
    barUpLeft,
    graphite,
    0.003,
  );
  // Two-position indicator window on the MONO body.
  const wN = barFwdLeft
    .clone()
    .multiplyScalar(-0.667)
    .addScaledVector(barUpLeft, 0.741)
    .normalize();
  const wC = atLeft(bodyT).addScaledVector(wN, 0.0305);
  f.prism(roundedRect(0.017, 0.026, 0.004), 0.005, wC, wN, barDirLeft, graphite, 0.0012);
  f.prism(roundedRect(0.011, 0.02, 0.0025), 0.0055, wC, wN, barDirLeft, bright, 0.0008);
  f.prism(
    roundedRect(0.0092, 0.0034, 0.001),
    0.0018,
    wC.clone().addScaledVector(wN, 0.0033),
    wN,
    barDirLeft,
    rubber,
  );

  // The single MONO lever: it both pulls and releases.
  const thumb = [
    atLeft(bodyT, -0.016, -0.05),
    atLeft(bodyT, -0.05, -0.078, 0.004),
    atLeft(bodyT, -0.078, -0.07, 0.012),
  ];
  f.cable(thumb.map(pointOf), 0.0078, alloy, 28);
  f.prism(
    roundedRect(0.024, 0.021, 0.005),
    0.011,
    thumb[2],
    barAxisLeft,
    barUpLeft,
    alloy,
    0.003,
  );
  for (let i = -1; i <= 1; i++)
    f.prism(
      roundedRect(0.018, 0.0026, 0.001),
      0.0125,
      thumb[2].clone().addScaledVector(barUpLeft, i * 0.0055),
      barAxisLeft,
      barUpLeft,
      rubber,
      0.0005,
    );

  const cableDir = new T.Vector3(0.12, -0.095, 0.088).normalize(),
    barrelA = atLeft(bodyT, 0.024, -0.03, -0.03),
    barrelB = barrelA.clone().addScaledVector(cableDir, 0.034);
  f.rod(pointOf(barrelA), pointOf(barrelB), 0.0085, brass, 0.0085, 12);
  for (let i = 0; i < 4; i++) {
    const c = barrelA.clone().addScaledVector(cableDir, 0.005 + i * 0.0072);
    f.rod(
      pointOf(c),
      pointOf(c.clone().addScaledVector(cableDir, 0.0034)),
      0.0106,
      brass,
      0.0106,
      12,
    );
  }
  f.cable(
    [pointOf(barrelB), ...LEFT_CABLE_PATH, pointOf(FD_CABLE_END)],
    0.007,
    graphite,
    120,
  );
  return bake(id, f, partMaterial("derailleurBody"));
}

export function crankset2xBuilder(part:AssemblyPart,_assembly:readonly AssemblyPart[],road?:RoadKit){
  if (part.partId === "crankset_2x") return [crankset2x(part.partId,road)];
  if (part.partId === "front_derailleur") return [frontDerailleur(part.partId,!!road)];
  if (part.partId === "shifter_left_cable") return [shifterLeft(part.partId)];
  // The bottom bracket and the pedals come from the base recipe unchanged.
  return undefined;
};
