import * as T from "three";
import { rearDerailleur, shifterCable } from "../bike";
import { Fabricator, discShape, palette, tau } from "../geometry";
import type { Vec3 } from "../../data/schema";
import { release, type Unit } from "../sceneTypes";
import type { DetailPart, L2SubsystemDefinition } from "./types";

const { alloy, brass, bright, graphite, steel } = palette;

const PREFIX = "l2.drivetrain.";
const RD = "rear_derailleur";
const SHIFTER = "shifter_cable";
const TWO_X = "crankset_2x_36_26t";
const SINGLE_SPEED = "single_speed_kit";

/** The shifter's barrel adjuster and the derailleur's housing stop, which the
 *  bench cable has to meet. Both are private to `bike.ts`. */
const BARREL_DIR = new T.Vector3(0.12, -0.095, -0.088).normalize();
const BARREL_LEN = 0.034;
const STOP_OFF = new T.Vector3(0.049, -0.016, -0.043);
const STOP_DIR = new T.Vector3(0.816, 0.574, -0.065).normalize();
const STOP_LEN = 0.038;
/** Bench spacing: the gap between the two assemblies, and where the 2x front
 *  derailleur's bottom-bracket datum sits. V1 hangs the two 2.2 m apart. */
const GAP = 0.2;
const FRONT_BB = new T.Vector3(0.15, -0.02, 0.03);
const FRONT_SEAT_AXIS = new T.Vector3(-0.32, 0.92, 0).normalize();
const FRONT_SEAT_LEN = 0.3;
const CHAIN_PITCH = 0.0266;
const LINK_OFF = 0.026;
const RING_36T = CHAIN_PITCH / (2 * Math.sin(Math.PI / 36));
/** The guide cage straddles the chain, so its inner edge clears the 36T ring's plates. */
const CAGE_IN = RING_36T + 0.01;
const CAGE_OUT = RING_36T + 0.032;
const CAGE_BOSS = CAGE_OUT + 0.006;

/** Link swing between the H and L limit screws, and the cable over-travel past them. */
const SWING = 0.5;
const OVER_TRAVEL = 0.05;
const LEVER_THROW = 0.3;
const CAGE_ON = 0.025;
const CAGE_OFF = 0.22;
const CAGE_HZ = 3.2;
/** V1 winds its own coil at 8.5 mm with a 1.9 mm wire, so this one has to sit
 *  inside it rather than share its axis. */
const SPRING_R = 0.0048;

/* Shifter mechanism, all measured along the bar axis from the body's outboard face. */
const FACE = 0.029;
const MECH_UP = -0.004;
const HUB_R = 0.003;
const BORE = HUB_R + 0.0004;
const SPOOL_R = 0.0172;
const SPOOL_LO = FACE + 0.001;
const SPOOL_HI = FACE + 0.008;
const CABLE_R = 0.0017;
const WIND_IN = 0.006;
const WIND_OUT = 0.0155;
const WIND_TURNS = 3.5;
const WIND_AT = SPOOL_HI + 0.0025;
const EXIT = 1.628;
const TOOTH_DEPTH = 0.0022;
const TAKEUP_R = 0.0125;
const TAKEUP_TEETH = 12;
const TAKEUP_AT = FACE + 0.0205;
const RELEASE_R = 0.0085;
const RELEASE_TEETH = 8;
const RELEASE_AT = FACE + 0.0245;
const COVER_IN = 0.0225;
const COVER_OUT = 0.0245;
const COVER_HI = FACE + 0.031;
const PAWL_LIFT = 0.003;
/** Pawl tips sit in a ratchet valley; both engage at these angles. */
const HOLD_TIP = 2.95;
const RELEASE_TIP = 2.55;
const PAWL_AXIS = (HOLD_TIP + RELEASE_TIP) / 2;

interface Layout {
  /** Bench placement of each V1 assembly; sub-group pivots are local to it. */
  rdOffset: T.Vector3;
  shOffset: T.Vector3;
  bb: T.Vector3;
  seat: T.Vector3;
  seatAxis: T.Vector3;
  fwd: T.Vector3;
  chainZ: number;
  /** B-end pivot centre of the parallelogram, its P end, and the link between them. */
  a0: T.Vector3;
  p: T.Vector3;
  link: T.Vector3;
  linkUp: T.Vector3;
  across: T.Vector3;
  pinAxis: T.Vector3;
  along: (t: number, s?: number) => T.Vector3;
  barDir: T.Vector3;
  barUp: T.Vector3;
  barFwd: T.Vector3;
  hub: T.Vector3;
  lever: T.Vector3;
  at: (fwd?: number, up?: number, along?: number) => T.Vector3;
}

let cached: Layout | undefined;

/** The assembly's box in its own frame, optionally leaving one group out. */
function boxOf(root: T.Object3D, skip?: string) {
  root.updateMatrixWorld(true);
  const inverse = new T.Matrix4().copy(root.matrixWorld).invert(),
    matrix = new T.Matrix4(),
    box = new T.Box3();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.parent?.name === skip) return;
    const bounds = o.geometry.boundingBox;
    if (bounds) box.union(bounds.clone().applyMatrix4(matrix.multiplyMatrices(inverse, o.matrixWorld)));
  });
  return box;
}

function buildGroups(): Unit[] {
  const [rd] = rearDerailleur(RD, [0, 0, 0], [0, 0, 0]);
  const [sh] = shifterCable(SHIFTER, [0, 0, 0], [0, 0, 0]);
  // The bench sets the two assemblies side by side instead of 2.2 m apart, so
  // the default camera can read the linkage, the spring and the shifter at once.
  const shBox = boxOf(sh.mesh, "shifter_barrel_cable_group");
  const rdSize = rd.box.getSize(new T.Vector3()),
    shSize = shBox.getSize(new T.Vector3());
  const width = rdSize.x + GAP + shSize.x;
  const rdOffset = new T.Vector3(-width / 2 + rdSize.x / 2, 0, 0).sub(
    rd.box.getCenter(new T.Vector3()),
  );
  const shOffset = new T.Vector3(width / 2 - shSize.x / 2, 0, 0).sub(
    shBox.getCenter(new T.Vector3()),
  );
  for (const [unit, offset] of [
    [rd, rdOffset],
    [sh, shOffset],
  ] as const) {
    unit.origin = offset.toArray();
    unit.major = [0, 0, 0];
    unit.minor = [0, 0, 0];
  }
  const pivot = (unit: Unit, offset: T.Vector3, id: string) => {
    const hit = unit.mesh.getObjectByName(id);
    if (!hit) throw new Error("drivetrainShift: V1 sub-group not found — " + id);
    return hit.position.clone().add(offset);
  };

  // V1's cable group runs the housing the length of the bike. Keep its barrel
  // adjuster and re-cut the run as one short arc into the derailleur's stop.
  const cableGroup = sh.mesh.getObjectByName("shifter_barrel_cable_group") as T.Group;
  const stale = cableGroup.children.find((c) => c instanceof T.Mesh) as T.Mesh;
  const barrelA = cableGroup.position.clone().add(shOffset),
    barrelB = barrelA.clone().addScaledVector(BARREL_DIR, BARREL_LEN);
  const stop = pivot(rd, rdOffset, "b_knuckle_group")
    .add(STOP_OFF)
    .addScaledVector(STOP_DIR, STOP_LEN);
  const span = stop.clone().sub(barrelB);
  /** A point along the run, dropped by `dy` so the cable hangs in a loop. */
  const run = (t: number, dy: number, dz = 0) =>
    barrelB.clone().addScaledVector(span, t).add(new T.Vector3(0, dy, dz));
  const f = new Fabricator();
  f.rod(barrelA.toArray(), barrelB.toArray(), 0.0085, brass, 0.0085, 12);
  for (let i = 0; i < 4; i++) {
    const c = barrelA.clone().addScaledVector(BARREL_DIR, 0.005 + i * 0.0072);
    f.rod(c.toArray(), c.clone().addScaledVector(BARREL_DIR, 0.0034).toArray(), 0.0106, brass, 0.0106, 12);
  }
  f.cable(
    [
      barrelB.toArray(),
      barrelB.clone().addScaledVector(BARREL_DIR, 0.035).toArray(),
      run(0.14, -0.15, -0.005).toArray(),
      run(0.54, -0.28, 0.01).toArray(),
      run(0.8, -0.22, 0.02).toArray(),
      run(0.8, -0.06, 0.025).toArray(),
      stop.clone().addScaledVector(STOP_DIR, 0.06).toArray(),
      stop.toArray(),
    ],
    0.007,
    graphite,
    96,
  );
  const cable = f.finish("shifter_barrel_cable_group", stale.material as T.MeshPhysicalMaterial);
  cable.geometry.translate(-barrelA.x, -barrelA.y, -barrelA.z);
  cable.castShadow = cable.receiveShadow = true;
  cableGroup.remove(stale);
  stale.geometry.dispose();
  cableGroup.add(cable);
  sh.box = boxOf(sh.mesh);

  const B = pivot(rd, rdOffset, "b_knuckle_group"),
    P = pivot(rd, rdOffset, "p_knuckle_clutch_group");
  const span2 = Math.hypot(P.x - B.x, P.y - B.y),
    ax = (P.x - B.x) / span2,
    ay = (P.y - B.y) / span2;
  const across = new T.Vector3(-ay, ax, 0);
  const armZ = (t: number) => B.z - 0.004 + t * (P.z + 0.006 - (B.z - 0.004));
  const along = (t: number, s = 0) =>
    new T.Vector3(
      B.x + ax * span2 * t + s * LINK_OFF * across.x,
      B.y + ay * span2 * t + s * LINK_OFF * across.y,
      armZ(t),
    );
  const a0 = along(0, 0),
    link = along(1, 0).sub(a0),
    linkUp = link.clone().normalize();

  const clamp = pivot(sh, shOffset, "shifter_clamp_group"),
    body = pivot(sh, shOffset, "shifter_body_group");
  const barDir = body.clone().sub(clamp).normalize();
  const barUp = new T.Vector3(0, 1, 0)
    .addScaledVector(barDir, -barDir.y)
    .normalize();
  const barFwd = new T.Vector3().crossVectors(barUp, barDir).normalize();
  const at = (fwd = 0, up = 0, al = 0) =>
    body
      .clone()
      .addScaledVector(barFwd, fwd)
      .addScaledVector(barUp, up)
      .addScaledVector(barDir, al);

  const bb = FRONT_BB.clone(),
    seat = bb.clone().addScaledVector(FRONT_SEAT_AXIS, FRONT_SEAT_LEN);

  cached = {
    rdOffset,
    shOffset,
    bb,
    seat,
    seatAxis: FRONT_SEAT_AXIS.clone(),
    fwd: new T.Vector3(FRONT_SEAT_AXIS.y, -FRONT_SEAT_AXIS.x, 0),
    chainZ: bb.z,
    a0,
    p: P,
    link,
    linkUp,
    across,
    pinAxis: new T.Vector3().crossVectors(linkUp, across).normalize(),
    along,
    barDir,
    barUp,
    barFwd,
    hub: at(0, MECH_UP, 0),
    lever: pivot(sh, shOffset, "shifter_thumb_lever_group"),
    at,
  };
  return [rd, sh];
}

function frame(): Layout {
  if (!cached) release(buildGroups());
  return cached!;
}

const mech = (L: Layout, fwd: number, up: number, along: number) =>
  L.at(fwd, MECH_UP + up, along);
const polar = (L: Layout, r: number, a: number, along: number) =>
  mech(L, r * Math.cos(a), r * Math.sin(a), along);
/** Lay a flat outline into the plane facing out along the bar axis. */
function layer(
  L: Layout,
  f: Fabricator,
  shape: T.Shape,
  depth: number,
  along: number,
  color: string,
  bevel = 0,
) {
  f.prism(shape, depth, mech(L, 0, 0, along), L.barDir, L.barUp, color, bevel);
}

/**
 * The app frames a standalone part from `box centre + mesh position`, so a part
 * that turns about a pivot a metre away would drag its own framing off with it.
 * Baking it around the pivot keeps the box local and the mesh position at the pivot.
 */
function localized(L: Layout, pivot: T.Vector3): Layout {
  const local = (v: T.Vector3) => v.clone().sub(pivot);
  return {
    ...L,
    a0: local(L.a0),
    p: local(L.p),
    bb: local(L.bb),
    seat: local(L.seat),
    hub: local(L.hub),
    lever: local(L.lever),
    chainZ: L.chainZ - pivot.z,
    at: (fwd = 0, up = 0, al = 0) => local(L.at(fwd, up, al)),
    along: (t, s = 0) => local(L.along(t, s)),
  };
}

/** A ratchet wheel whose valleys are centred on `phase`, where a pawl tip rests. */
function ratchetShape(
  r: number,
  teeth: number,
  bore: number,
  depth: number,
  phase: number,
) {
  const s = new T.Shape(),
    step = tau / teeth,
    root = r - depth;
  for (let i = 0; i < teeth; i++) {
    const a = phase + i * step;
    for (const [fraction, radius] of [
      [0.3, root],
      [0.45, r],
      [0.55, r],
      [0.7, root],
    ] as const) {
      const x = radius * Math.cos(a + fraction * step),
        y = radius * Math.sin(a + fraction * step);
      if (i === 0 && fraction === 0.3) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
  }
  s.closePath();
  const hole = new T.Path();
  hole.absarc(0, 0, bore, 0, tau, true);
  s.holes.push(hole);
  return s;
}

/** An annular sector, used for the plates that wrap the chainring. */
function sector(r0: number, r1: number, a0: number, a1: number) {
  const s = new T.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  s.closePath();
  return s;
}

const parts: DetailPart[] = [];
function bound(
  key: string,
  label: string,
  description: string,
  axis: (l: Layout) => Vec3,
) {
  parts.push({
    id: PREFIX + key,
    label,
    description,
    subPartId: key,
    get axis() {
      return axis(frame());
    },
  });
}
function loose(
  key: string,
  label: string,
  description: string,
  axis: (l: Layout) => Vec3,
  build: (f: Fabricator, l: Layout) => void,
  availableWhen?: (selection: Record<string, string>) => boolean,
  pivot?: (l: Layout) => T.Vector3,
) {
  parts.push({
    id: PREFIX + key,
    label,
    description,
    build: (f) => {
      const L = frame();
      build(f, pivot ? localized(L, pivot(L)) : L);
    },
    ...(availableWhen ? { availableWhen } : {}),
    get axis() {
      return axis(frame());
    },
  });
}

bound("hanger_group", "尾钩", "把后拨挂在车架尾钩上，承受换挡时的全部拉力。", () => [
  0, 0.16, 0,
]);
bound(
  "b_knuckle_group",
  "B 关节座",
  "后拨上关节：安装座、B 轴与 B 张力螺丝。",
  () => [0, 0.05, 0.07],
);
bound(
  "parallelogram_group",
  "平行四边形连杆",
  "两根连杆绕四根销轴摆动，把拉线行程换成导轮的横向位移；H/L 限位螺丝就装在这组连杆上。",
  () => [0, -0.03, 0.15],
);
bound(
  "p_knuckle_clutch_group",
  "P 关节与稳链器",
  "下关节：稳链器拨杆在 MARCHE / ARRÊT 两档间切换，摩擦片给张力臂加阻尼。",
  () => [0, -0.08, 0.06],
);
bound(
  "cage_and_pulleys_group",
  "导板与张力臂",
  "导板带着两个导轮绕 P 轴摆动，链条张力由张力臂上的弹簧吸收。",
  () => [0, -0.16, 0],
);
bound("guide_pulley_group", "导轮", "上导轮：把链条拨到目标齿位上。", () => [
  0, 0, 0.12,
]);
bound("tension_pulley_group", "张力轮", "下导轮：给链条回程张紧。", () => [
  0, 0, -0.12,
]);

bound(
  "shifter_clamp_group",
  "指拨抱箍",
  "把指拨固定在车把上。",
  (l) => l.barDir.clone().multiplyScalar(-0.12).toArray(),
);
bound(
  "shifter_body_group",
  "指拨机身",
  "指拨壳体：内部是卷线件、定位棘轮与两支爪。",
  () => [0, 0, 0],
);
bound(
  "shifter_thumb_lever_group",
  "推杆（拇指拨杆）",
  "按下推杆，卷线件收一格线，定位棘轮前进一齿。",
  (l) => l.barUp.clone().multiplyScalar(-0.11).toArray(),
);
bound(
  "shifter_release_lever_group",
  "释线拨杆",
  "按下释线拨杆，释线爪抬起，卷线件放一格线。",
  (l) =>
    l.barFwd
      .clone()
      .multiplyScalar(0.09)
      .addScaledVector(l.barUp, -0.06)
      .toArray(),
);
bound(
  "shifter_barrel_cable_group",
  "微调螺丝与线管",
  "微调螺丝用来微调线管长度；线管把拉线一路送到后拨的止线座。",
  () => [0.058, -0.046, -0.042],
);

loose(
  "linkage_return_spring",
  "平行四边形回位弹簧",
  "斜置在两根连杆之间的回位弹簧：拉线松开时把连杆推回 L 限位。V1 已有的外层线圈之内，这里补出内层线圈与两端挂钩、弹簧座。",
  () => [0, -0.02, 0.14],
  (f, L) => {
    const sA = L.along(0.1, 0),
      sB = L.along(0.9, 0);
    const axis = sB.clone().sub(sA),
      len = axis.length();
    axis.normalize();
    const up = new T.Vector3().crossVectors(axis, L.across).normalize();
    const coil: Vec3[] = [];
    for (let i = 0; i <= 108; i++) {
      const t = i / 108,
        a = t * tau * 9;
      coil.push(
        sA
          .clone()
          .addScaledVector(axis, len * t)
          .addScaledVector(L.across, SPRING_R * Math.cos(a))
          .addScaledVector(up, SPRING_R * Math.sin(a))
          .toArray(),
      );
    }
    f.cable(coil, 0.0011, steel, 168);
    // Hooks and the seats they latch onto, at both ends of the coil.
    for (const [end, sign] of [
      [sA, -1],
      [sB, 1],
    ] as const) {
      const seat = end.clone().addScaledVector(axis, sign * 0.005);
      f.bar(
        seat.clone().addScaledVector(L.across, -0.0075).toArray(),
        seat.clone().addScaledVector(L.across, 0.0075).toArray(),
        0.004,
        0.006,
        graphite,
      );
      f.rod(
        end.clone().addScaledVector(L.across, SPRING_R).toArray(),
        seat.toArray(),
        0.0011,
        bright,
        0.0011,
        8,
      );
    }
  },
  undefined,
  (l) => l.a0,
);

loose(
  "shifter_cover",
  "指拨外壳",
  "盖在棘轮与卷线件外面的壳体；打开「指拨剖视」后变为半透明，能看到双棘轮与卷线动作。",
  (l) => l.barDir.clone().multiplyScalar(0.1).toArray(),
  (f, L) => {
    layer(
      L,
      f,
      discShape(COVER_OUT, COVER_IN),
      COVER_HI - FACE,
      (FACE + COVER_HI) / 2,
      alloy,
    );
    layer(L, f, discShape(COVER_OUT), 0.002, COVER_HI + 0.001, alloy, 0.0006);
  },
);

loose(
  "cable_spool",
  "卷线件",
  "推杆每按一格，卷线件转过一齿并收进一段拉线；松开时靠释线爪放线。",
  (l) => l.barDir.clone().multiplyScalar(0.02).toArray(),
  (f, L) => {
    layer(
      L,
      f,
      discShape(SPOOL_R, BORE),
      SPOOL_HI - SPOOL_LO,
      (SPOOL_LO + SPOOL_HI) / 2,
      alloy,
      0.0008,
    );
    f.rod(
      mech(L, 0, 0, FACE - 0.006).toArray(),
      mech(L, 0, 0, COVER_HI - 0.002).toArray(),
      HUB_R,
      steel,
      HUB_R,
      12,
    );
    // Wound cable: a flat outer ring over a spiral that tightens toward the hub.
    const wound: Vec3[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = i / 120,
        back = WIND_TURNS * (1 - t),
        a = EXIT + back * tau,
        r =
          WIND_IN +
          (WIND_OUT - WIND_IN) *
            Math.min(1, (WIND_TURNS - back) / (WIND_TURNS - 1));
      wound.push(polar(L, r, a, WIND_AT).toArray());
    }
    f.cable(wound, CABLE_R, bright, 140);
    // Lead-out: the wire leaves the drum tangentially, then dives into the body.
    const ex = WIND_OUT * Math.cos(EXIT),
      ey = WIND_OUT * Math.sin(EXIT),
      tx = Math.sin(EXIT),
      ty = -Math.cos(EXIT);
    const run = (d: number, along: number) =>
      mech(L, ex + tx * d, ey + ty * d, along).toArray();
    f.cable(
      [
        run(0, WIND_AT),
        run(0.008, WIND_AT),
        run(0.0125, WIND_AT - 0.002),
        run(0.0125, FACE + 0.002),
        run(0.006, FACE - 0.003),
      ],
      CABLE_R,
      bright,
      24,
    );
  },
  undefined,
  (l) => l.hub,
);

loose(
  "takeup_ratchet",
  "定位棘轮",
  "与卷线件同轴的 12 齿定位棘轮：保持爪卡住齿根，卷线件才不会回转。",
  (l) => l.barDir.clone().multiplyScalar(0.035).toArray(),
  (f, L) => {
    layer(
      L,
      f,
      ratchetShape(TAKEUP_R, TAKEUP_TEETH, BORE, TOOTH_DEPTH, HOLD_TIP),
      0.003,
      TAKEUP_AT,
      steel,
      0.0004,
    );
  },
  undefined,
  (l) => l.hub,
);

loose(
  "release_ratchet",
  "释线棘轮",
  "内圈的小棘轮：释线爪抬起时放它一格，卷线件随即退线。",
  (l) => l.barDir.clone().multiplyScalar(0.045).toArray(),
  (f, L) => {
    layer(
      L,
      f,
      ratchetShape(RELEASE_R, RELEASE_TEETH, BORE, TOOTH_DEPTH, RELEASE_TIP),
      0.0025,
      RELEASE_AT,
      bright,
      0.0003,
    );
  },
  undefined,
  (l) => l.hub,
);

loose(
  "release_pawl",
  "释线爪与保持爪",
  "两支爪各自卡在一圈棘轮的齿根里：保持爪锁住卷线件，释线爪被按下时放线。爪弹簧把两支爪压回齿根。",
  (l) => l.barDir.clone().multiplyScalar(0.055).toArray(),
  (f, L) => {
    const arm = (
      r0: number,
      a0: number,
      r1: number,
      a1: number,
      along: number,
      color: string,
    ) =>
      f.bar(
        polar(L, r0, a0, along).toArray(),
        polar(L, r1, a1, along).toArray(),
        0.0026,
        0.002,
        color,
      );
    const pin = (r: number, a: number, top: number) =>
      f.rod(
        mech(L, 0, 0, FACE - 0.001).toArray(),
        polar(L, r, a, top).toArray(),
        0.0016,
        bright,
        0.0016,
        10,
      );
    // Holding pawl on the takeup ratchet.
    arm(0.0195, 2.6, 0.0135, HOLD_TIP, TAKEUP_AT, steel);
    arm(0.0135, HOLD_TIP, TAKEUP_R - TOOTH_DEPTH + 0.0002, HOLD_TIP, TAKEUP_AT, bright);
    pin(0.0195, 2.6, TAKEUP_AT + 0.002);
    // Release pawl on the inner ratchet.
    arm(0.019, 2.2, 0.0095, RELEASE_TIP, RELEASE_AT, steel);
    arm(0.0095, RELEASE_TIP, RELEASE_R - TOOTH_DEPTH + 0.0003, RELEASE_TIP, RELEASE_AT, bright);
    pin(0.019, 2.2, RELEASE_AT + 0.002);
    // Pawl springs: short coils that press each pawl back into its valley.
    for (const [r, from, to] of [
      [0.019, 2.2, 1.35],
      [0.0195, 2.6, 3.45],
    ] as const) {
      const coil: Vec3[] = [];
      for (let i = 0; i <= 36; i++) {
        const t = i / 36,
          a = t * tau * 3.5;
        coil.push(
          mech(
            L,
            r * Math.cos(from + (to - from) * t) + 0.0016 * Math.cos(a),
            r * Math.sin(from + (to - from) * t) + 0.0016 * Math.sin(a),
            TAKEUP_AT + 0.0015,
          ).toArray(),
        );
      }
      f.cable(coil, 0.0005, steel, 40);
    }
  },
);

const twoX = (selection: Record<string, string>) =>
  selection["slot.drivetrain_front"] === TWO_X;

loose(
  "front_guide_cage",
  "前拨链条导向笼",
  "内外两片导板夹着链条，把链条推上 36T 或 26T 盘。",
  () => [0, -0.09, 0.11],
  (f, L) => {
    const r0 = CAGE_IN,
      r1 = CAGE_OUT;
    f.plate(
      sector(r0, r1, 0.86, 2.07),
      0.004,
      [L.bb.x, L.bb.y, L.chainZ + 0.013],
      steel,
      0,
      0.001,
    );
    f.plate(
      sector(r0 + 0.003, r1 - 0.003, 1.06, 1.94),
      0.004,
      [L.bb.x, L.bb.y, L.chainZ - 0.013],
      steel,
      0,
      0.001,
    );
    for (const a of [0.9, 2.03]) {
      const r = (r0 + r1) / 2,
        x = L.bb.x + r * Math.cos(a),
        y = L.bb.y + r * Math.sin(a);
      f.bar(
        [x, y, L.chainZ - 0.013],
        [x, y, L.chainZ + 0.013],
        0.02,
        0.008,
        steel,
      );
    }
    const bx = L.bb.x + CAGE_BOSS * Math.cos(1.52),
      by = L.bb.y + CAGE_BOSS * Math.sin(1.52);
    f.rod(
      [bx, by, L.chainZ - 0.012],
      [bx, by, L.chainZ + 0.012],
      0.008,
      alloy,
      0.008,
      12,
    );
  },
  twoX,
);

loose(
  "front_cable_linkage",
  "前拨抱箍与拉线连杆",
  "抱箍把前拨锁在座管上；连杆把左手变的拉线行程变成导板笼的上下摆动。",
  () => [0, 0.09, -0.02],
  (f, L) => {
    const clampC = L.bb.clone().addScaledVector(L.seatAxis, 0.235);
    f.prism(
      sector(0.0605, 0.0685, -Math.PI / 2 + 0.275, -Math.PI / 2 + tau - 0.275),
      0.022,
      clampC,
      L.seatAxis,
      L.fwd,
      alloy,
      0.002,
    );
    // Pinch ears and bolt closing the band behind the seat tube.
    const back = clampC.clone().addScaledVector(L.fwd, -0.066);
    f.beam(
      back.clone().addScaledVector(L.seatAxis, -0.011).toArray(),
      back.clone().addScaledVector(L.seatAxis, 0.011).toArray(),
      0.02,
      0.03,
      alloy,
      0.002,
    );
    f.rod(
      back.clone().setZ(back.z - 0.017).toArray(),
      back.clone().setZ(back.z + 0.017).toArray(),
      0.0045,
      bright,
      0.0045,
      8,
    );
    // Link arm from the band down to the cage boss.
    const front = clampC.clone().addScaledVector(L.fwd, 0.066);
    const boss = new T.Vector3(
      L.bb.x + CAGE_BOSS * Math.cos(1.52),
      L.bb.y + CAGE_BOSS * Math.sin(1.52),
      L.chainZ,
    );
    f.beam(front.toArray(), boss.toArray(), 0.012, 0.006, steel, 0.0015);
    // Barrel adjuster and the cable running up the seat tube to the seat cluster.
    const anchor = front.clone().addScaledVector(L.seatAxis, 0.01);
    f.rod(
      anchor.toArray(),
      anchor.clone().addScaledVector(L.seatAxis, 0.022).toArray(),
      0.006,
      bright,
      0.006,
      10,
    );
    f.cable(
      [
        anchor.toArray(),
        anchor.clone().addScaledVector(L.seatAxis, 0.07).toArray(),
        clampC
          .clone()
          .addScaledVector(L.seatAxis, 0.16)
          .addScaledVector(L.fwd, 0.014)
          .toArray(),
        L.seat.clone().addScaledVector(L.fwd, 0.014).toArray(),
      ],
      0.0035,
      graphite,
      40,
    );
  },
  twoX,
);

const FRONT = new Set([
  PREFIX + "front_guide_cage",
  PREFIX + "front_cable_linkage",
]);
const SHIFTER_SIDE = new Set([
  PREFIX + "shifter_clamp_group",
  PREFIX + "shifter_body_group",
  PREFIX + "shifter_thumb_lever_group",
  PREFIX + "shifter_release_lever_group",
  PREFIX + "shifter_barrel_cable_group",
  PREFIX + "shifter_cover",
  PREFIX + "takeup_ratchet",
  PREFIX + "release_ratchet",
  PREFIX + "cable_spool",
  PREFIX + "release_pawl",
]);

const clock = { t: 0 };
const Z = new T.Vector3(0, 0, 1);
const swingQ = new T.Quaternion();
const cageQ = new T.Quaternion();
const travel = new T.Vector3();
const scratch = new T.Vector3();
const localPivot = new T.Vector3();

/** Sub-groups are positioned in their assembly's frame, so a bench-space pivot
 *  has to be pulled back into that frame before it can turn one. */
const toLocal = (L: Layout, unit: Unit, world: T.Vector3) =>
  localPivot.copy(world).sub(unit.id === SHIFTER ? L.shOffset : L.rdOffset);

function rotateAbout(
  object: T.Object3D,
  pivot: T.Vector3,
  rotation: T.Quaternion,
) {
  object.position.sub(pivot).applyQuaternion(rotation).add(pivot);
  object.quaternion.copy(rotation);
}

function animate(unit: Unit, params: Record<string, number>, dt: number) {
  const L = frame();
  if (unit.id === RD) clock.t += Math.min(dt, 0.1);
  const shift = T.MathUtils.clamp(params.shift_cable ?? 0, 0, 1);
  const clutch = (params.clutch_on ?? 1) > 0.5;
  // The cable keeps paying out past the limit screws, so the stop is a real clamp.
  const pull = (shift - OVER_TRAVEL) * (1 + OVER_TRAVEL * 2);
  const phi = T.MathUtils.clamp(-pull * SWING, -SWING, 0);
  const swing = swingQ.setFromAxisAngle(L.across, phi);
  travel.copy(L.link).applyQuaternion(swing).sub(L.link);

  if (unit.id === RD) {
    const part = (key: string) =>
      unit.subParts?.find((p) => p.id === PREFIX + key);
    const links = part("parallelogram_group");
    if (links) rotateAbout(links.object, toLocal(L, unit, L.a0), swing);
    const knuckle = part("p_knuckle_clutch_group");
    if (knuckle) {
      knuckle.object.quaternion.setFromAxisAngle(
        Z,
        clutch ? 0 : LEVER_THROW,
      );
      knuckle.object.position.add(travel);
    }
    const cage = part("cage_and_pulleys_group");
    if (cage) {
      const amplitude = clutch ? CAGE_ON : CAGE_OFF;
      rotateAbout(
        cage.object,
        toLocal(L, unit, L.p),
        cageQ.setFromAxisAngle(Z, amplitude * Math.sin(clock.t * CAGE_HZ)),
      );
      cage.object.position.add(travel);
    }
    return;
  }

  if (unit.id === PREFIX + "linkage_return_spring") {
    unit.mesh.position.add(L.a0);
    unit.mesh.quaternion.copy(swing);
    return;
  }

  if (unit.id === PREFIX + "shifter_cover") {
    const cut = (params.shifter_cutaway ?? 1) > 0.5;
    for (const material of unit.materials) {
      material.transparent = cut;
      material.opacity = cut ? 0.2 : 1;
      material.depthWrite = !cut;
    }
    return;
  }

  if (
    unit.id === PREFIX + "cable_spool" ||
    unit.id === PREFIX + "takeup_ratchet" ||
    unit.id === PREFIX + "release_ratchet"
  ) {
    unit.mesh.position.add(L.hub);
    unit.mesh.quaternion.copy(
      swingQ.setFromAxisAngle(L.barDir, shift * tau),
    );
    return;
  }
  if (unit.id === PREFIX + "release_pawl") {
    const step = tau / TAKEUP_TEETH;
    const phase = T.MathUtils.euclideanModulo((shift * tau) / step, 1);
    const lift = PAWL_LIFT * Math.max(0, 1 - Math.abs(phase - 0.5) / 0.25);
    unit.mesh.position.addScaledVector(
      scratch
        .copy(L.barFwd)
        .multiplyScalar(Math.cos(PAWL_AXIS))
        .addScaledVector(L.barUp, Math.sin(PAWL_AXIS)),
      lift,
    );
    return;
  }
  if (unit.id === SHIFTER) {
    const lever = unit.subParts?.find(
      (p) => p.id === PREFIX + "shifter_thumb_lever_group",
    );
    if (lever)
      rotateAbout(
        lever.object,
        toLocal(L, unit, L.lever),
        swingQ.setFromAxisAngle(L.barDir, -shift * 0.3),
      );
  }
}

export const drivetrainBench: L2SubsystemDefinition = {
  id: "drivetrain_shift",
  title: "后拨与变速",
  subtitle: "拉线换挡 · 稳链器阻尼 · 指拨内部棘轮",
  availableWhen: (selection) =>
    selection["slot.drivetrain_rear"] !== SINGLE_SPEED,
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base = FRONT.has(id)
      ? "front_derailleur"
      : SHIFTER_SIDE.has(id)
        ? SHIFTER
        : RD;
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0, 0.02, 0],
    direction: [0.2, 0.16, 1],
    width: 1.2,
    height: 0.74,
  },
  parents: [RD, SHIFTER, "front_derailleur"],
  parts,
  controls: [
    { key: "shift_cable", kind: "slider", label: "拉线换挡", initial: 0 },
    { key: "clutch_on", kind: "toggle", label: "稳链器开", initial: 1 },
    { key: "shifter_cutaway", kind: "toggle", label: "指拨剖视", initial: 1 },
  ],
  buildGroups: () => buildGroups(),
  animate,
};
