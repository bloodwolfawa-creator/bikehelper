import { Matrix4, Vector3 } from "three";
import type { Vec3 } from "../../data/schema";
import type { Interaction, Part } from "../../v4/foundation/contracts";
import { orderParts } from "../../v4/foundation/frame";
import { steeringAxis } from "../../v4/foundation/head";
import { BB, SEAT } from "../frameDatums";
import { planHead } from "./index";

type Side = "front" | "rear";
type Group = "frame" | "seat" | "head" | Side | "drive" | "brake";
type Stage = Interaction["level"];
type Track = { id: string; level: Stage; delta: Vec3; phase: [number,number] };
type Wheel = { partId: string; role: string; wheel: Side; existingPartId: string };
interface Item {
  anchor: Part;
  part: { partId: string; baseId: string };
  unit: { major: Vec3; minor: Vec3; origin: Vec3 };
}

/** The host owns registration. Supply flat render roots and, for A1,
 * the complete combined anchor list (including non-rendering parents). */
export interface RideBody {
  items: readonly Item[];
  x2?: {
    anchors: readonly Part[];
    wheels?: { anchors: readonly Wheel[]; travel: readonly Track[] };
    tracks?: readonly { id: string; level: string; distance: number }[];
  };
}
export const playbackMs = { assembly: 14000, local: 3500, part: 2800 };
export function advance(progress: number, elapsed: number, backwards: boolean, level: Stage) {
  const dt = Math.max(0, Math.min(level==="assembly"?240:100, elapsed)) / playbackMs[level];
  return Math.max(0, Math.min(1, progress + (backwards ? -dt : dt)));
}

// Absolute progress, including during reversal. Immediate response for independent
// assemblies, zero initial velocity for a stage gated by another constraint.
export function phase(p: number, begin = 0, end = 1) {
  const u = Math.min(1, Math.max(0, (p - begin) / (end - begin)));
  return begin === 0 ? u * (2 - u) : u * u * (3 - 2 * u);
}
function groupOf({part,anchor,unit}: Item, wheel?: Wheel): Group {
  if (wheel) return wheel.wheel;
  const id = part.baseId;
  if (anchor.slotId === "slot.seatpost" || id === "saddle") return "seat";
  if (anchor.assembly === "wheelset")
    return /rear/.test(id) || unit.origin[0] < 0 ? "rear" : "front";
  if (anchor.assembly === "braking") return "brake";
  if (anchor.assembly === "drivetrain") return "drive";
  return "frame";
}

const vec = (v: Vec3) => new Vector3(...v);
const seatAxis = vec(SEAT).sub(vec(BB)).normalize();
const axis = new Vector3(0,0,1);
const bolts = /^g1\.(faceBolt[02][LR]|rearBolt[12]|preload)$/;
const tyres = /^tires_/;

/** IF03. All resulting offsets are parent-relative, composed once by F1.
 * Unknown roots stay still. B0 drive and brake roots are display groups,
 * not instructions for disconnecting links, hoses or fasteners. */
export function planRide(head: Interaction, body: RideBody, selected = "") {
  const { level, progress: p } = head;
  const whole = level === "assembly";
  const anchors = body.x2?.anchors ?? [...head.anchors, ...body.items.map(i=>i.anchor)];
  const frame = { ...head, anchors, order: orderParts(anchors) };
  const byId = new Map(anchors.map(a=>[a.partId,a]));
  const wheels = body.x2?.wheels;
  const bindings = new Map(wheels?.anchors.map(w=>[w.partId,w]));
  const items = body.items.map(item=> {
    const key = item.anchor.partId, wheel = bindings.get(key);
    return { ...item, key, wheel, group: groupOf(item,wheel) };
  });
  const current = items.find(i=>i.key===selected) ?? items.find(i=>i.part.partId===selected);
  const topic: Group = current?.group ?? "head";
  const closeHead = !whole && topic==="head";
  const plan = planHead({...head, progress: whole || closeHead ? p : 0});
  const {offsets, muted} = plan;
  const visible = new Set<string>(), focus = new Set<string>();
  const show = (id:string, fit = true) => {
    visible.add(id);
    if (fit) focus.add(id);
  };
  const move = (id:string, delta:Vector3) => {
    if (!p || !delta.lengthSq()) return;
    const a = byId.get(id);
    if (!a) throw Error("Unknown motion root " + id);
    // Convert world vectors, not points. The source origin never moves twice.
    const inv = new Matrix4().fromArray(a.world).invert();
    delta.applyMatrix4(inv).sub(new Vector3().setFromMatrixPosition(inv));
    offsets.set(id, new Matrix4().makeTranslation(...delta.toArray()));
  };

  // Exactly one tube in the whole bike; the A1 head_tube is an alias.
  const oldFrame = items.some(i=>i.group==="frame" && i.part.baseId==="frame_main" && i.key.startsWith("body/"));
  const bolt = closeHead && level==="part" && bolts.test(selected) ? byId.get(selected) : undefined;
  for (const id of head.order) {
    if (id.startsWith("brake_levers")) continue;
    if (bolt) {
      if (id===selected || id===bolt.parentId) { show(id); muted.delete(id); }
    } else if (whole) {
      if (!oldFrame || id!=="frame_main") show(id);
    } else if (closeHead) {
      if (plan.focus.has(id) || id===selected) show(id);
    } else if (topic==="frame" && id==="frame_main" && !oldFrame) show(id);
  }

  // Lift the intact upper stack far enough to expose the steerer. Replace
  // the small H1 bottom gap instead of stacking a second transform on it.
  const bottom = byId.get("g1.bottom"), cap = byId.get("g1.cap");
  if (whole && bottom && cap && !plan.locked) {
    const u = vec(steeringAxis);
    const span = new Vector3().fromArray(cap.world,12)
      .sub(new Vector3().fromArray(bottom.world,12)).dot(u);
    if (span > 0) move(bottom.partId,u.multiplyScalar(span * 3.5 * phase(p)));
  }

  // Seat follows the actual A1 seat tube. The saddle and collar are
  // different children; neither inherits a second copy of the post lift.
  if (whole || topic==="seat") for (const t of body.x2?.tracks ?? []) {
    const a = byId.get(t.id);
    if (!a) continue;
    const primary = t.level==="assembly";
    if (!primary && (whole || level!==t.level)) continue;
    const distance = primary ? t.distance*1.5*phase(p,0,whole?1:.55)
      : t.distance*1.3*phase(p,.55);
    move(t.id,vec(a.axisLocal).transformDirection(new Matrix4().fromArray(a.world)).multiplyScalar(distance));
  }

  const qr = wheels?.anchors.some(w=>w.role==="nut");
  const releaseEnd = qr ? .32 : .16;
  const hub = level==="part" && (topic==="front" || topic==="rear");
  const valve = hub && current?.wheel && ["tyre","cap"].includes(current.wheel.role) &&
    wheels?.anchors.some(w=>w.role==="cap" && w.wheel===topic);
  const path = (t: Track, time: number) => vec(t.delta).multiplyScalar(phase(time,...t.phase));
  function fan(major:Vec3, start:number) {
    // First lower out of the dropouts, then fan out to opposite sides.
    const drop = phase(p,start,.51), spread = phase(p,start+.04,.92);
    return new Vector3(major[0]*(major[0]>0 ? 1.94 : 1.82)*spread,major[1]*(.72*drop+1.14*spread),0);
  }
  let rearShift:Vector3 | undefined;
  if (wheels) for (const t of wheels.travel) {
    const w = bindings.get(t.id);
    if (!w || !byId.has(t.id) || (!whole && topic!==w.wheel)) continue;
    if (whole) {
      if (t.level==="assembly") {
        const shift=fan(t.delta,releaseEnd);
        if (w.wheel==="rear" && w.role==="mount") rearShift=shift.clone();
        move(t.id,shift);
      }
      if (t.level==="part" && w.role!=="cap") move(t.id,path(t,Math.min(1,p/releaseEnd)));
    } else if (t.level===level && (level==="local" || (w.role==="cap")===!!valve)) {
      move(t.id,path(t,p).multiplyScalar(level==="local"?1.45:1));
    }
  }

  const end = current?.part.baseId.endsWith("_rear") ? "rear" : "front";
  for (const {key,group,part,unit,wheel,anchor} of items) {
    if (!whole && group!==topic) continue;
    const id = part.baseId;
    if (!whole && group==="brake" && !id.endsWith("_"+end)) continue;
    if (hub && wheel && (valve ? !["body","cap"].includes(wheel.role) : ["tyre","cap"].includes(wheel.role))) continue;
    if (!whole && group==="drive" && level==="part") {
      const rear = /cassette|derailleur|chain/.test(current!.part.baseId);
      if (rear !== /cassette|derailleur|chain/.test(id)) continue;
    }
    show(key, !(hub && wheel?.role==="body"));
    if (wheel) continue;
    // Legacy roots below must not also drive A1 children.
    if (group==="seat" && !body.x2?.tracks) {
      // A1 1.1 aligns the legacy dropper and leaves its port on the frame.
      // Keep both travel lengths and the shared lift before saddle release.
      const travel = (delta:Vec3) => anchor.variantId==="dropper_post_internal"
        ? seatAxis.clone().multiplyScalar(Math.hypot(...delta)) : vec(delta);
      const v = travel(unit.major).multiplyScalar(1.45*phase(p,0,whole?1:.55));
      if (!whole && id==="saddle") v.addScaledVector(travel(unit.minor),1.3*phase(p,.55));
      move(key,v);
    }
    if (group==="front" || group==="rear") {
      if (whole) move(key,fan(unit.major,.14));
      else if (tyres.test(id)) move(key,vec(unit.minor).multiplyScalar(1.45*phase(p)));
    }
    if (group==="brake") {
      // Release the caliper radially before the rotor leaves its axial seat.
      const v = vec(unit.minor);
      if (id.startsWith("brake_caliper_")) {
        const rise = v.y * phase(p,0,.24);
        const out = whole ? phase(p,.42) : 0;
        const front = id.endsWith("_front");
        move(key,new Vector3(-.72*rise+(front ? 1.25 : 0)*out,
          rise+.15*out,v.z*1.55*phase(p,.18,.73)));
      } else if (id.startsWith("brake_rotor_")) {
        v.multiplyScalar(1.42*phase(p,.24,.78));
        if (whole && id.endsWith("_rear")) v.y+=.28*phase(p,.46);
        move(key,v);
      }
    }
    if (group==="drive") {
      if (id==="bottom_bracket") {
        if (!whole) move(key,vec(unit.minor).multiplyScalar(phase(p,.32)));
        continue;
      }
      const chain = id==="chain_1x", cog = id==="cassette";
      const mech = id==="rear_derailleur";
      if (!(chain || cog || mech || ["crankset_1x","pedals","front_derailleur"].includes(id))) continue;
      // Keep a QR or single-speed cog seated like the 29" cassette.
      // The mount vector is world-space until move converts it in place.
      if (whole && cog && rearShift) { move(key,rearShift.clone()); continue; }
      // Clear the seat tube before the lateral reveal. The arms share
      // one root, so keep the pedals on the same illustrative path.
      if (whole && (id==="crankset_1x" || id==="pedals")) {
        move(key,new Vector3(0,-.32*phase(p,.04,.39),unit.major[2]*2.15*phase(p,.46,.9)));
        continue;
      }
      // Keep the B0 chain instances together. A complete crank and its
      // two pedals are a rigid illustration, not three independent slides.
      const side = cog ? unit.minor[2] : unit.major[2];
      const z = side * (chain ? 2.65 : cog ? 1.32 : mech ? 2.45 : 2.15);
      const begin = whole && qr && part.partId==="chain_tensioner" ? releaseEnd : .055;
      const v = axis.clone().multiplyScalar(z*phase(p,chain?0:begin,.76));
      if (whole) {
        v.y -= (chain ? .74 : mech ? .6 : cog ? .21 : .32)*phase(p,.36);
        if (mech) v.x += unit.major[0]*phase(p,.36);
      }
      else if (mech) v.addScaledVector(new Vector3(unit.major[0],unit.major[1],0),phase(p,.35));
      move(key,v);
    }
  }
  // A1 valve view: the rim is context. If the variant has no cap path,
  // use the axle view or keep the complete remaining wheel as reference.
  if (!focus.size) for (const id of visible) focus.add(id);
  return {frame,visible,focus,offsets,muted,topic,bolt,hub,valve:!!valve,fault:plan.fault};
}
