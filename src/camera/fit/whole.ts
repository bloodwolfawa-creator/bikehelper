import { type Box3, InstancedMesh, Vector3, type Matrix4, type Object3D, type Raycaster } from "three";
import type { Vec3 } from "../../data/schema";
import type { Adapters, Interaction } from "../../v4/foundation/contracts";
import { phase, type planRide } from "../../engine/explode/whole";
import { createFit, NoFitSpace, type Lens } from "./index";

// B0 uses a chain-wide geometry box for framing. Three checks this box
// again in *link-local* space, rejecting real hits before triangle tests.
// Supply a read-only raycast view, never mutate the shared L1 geometry.
export function intersectRide(ray: Raycaster, roots: Object3D[]) {
  const originals = new Map<Object3D,Object3D>();
  const targets = roots.map(root=>{
    if (!(root instanceof InstancedMesh) || !root.geometry.boundingBox) return root;
    const view:InstancedMesh = Object.create(root);
    view.geometry = Object.create(root.geometry);
    view.geometry.boundingBox=null;
    originals.set(view,root);
    return view;
  });
  const hits=ray.intersectObjects(targets,true);
  for (const hit of hits) hit.object=originals.get(hit.object) ?? hit.object;
  return hits;
}

type Plan = ReturnType<typeof planRide>;
type Pose = ReturnType<NonNullable<Adapters["fit"]>>;

// A dedicated user preset always wins. During assembly the camera starts
// exactly side-on, then arcs with the parts using the same reversible clock.
export function rideDirection(f: Interaction, plan: Plan, selected: string): Vec3 {
  if (f.level==="assembly") {
    const t = phase(f.progress);
    const yaw = -.55*t, pitch = .27*t;
    return [Math.sin(yaw),Math.tan(pitch),Math.cos(yaw)];
  }
  const {topic,bolt} = plan;
  if (bolt) return bolt.parentId==="g1.back" ? [-1,.2,.52] :
    bolt.parentId==="g1.face" ? [.46,.14,selected.endsWith("L")?-1:1] : [.36,.4,1];
  if (topic==="seat") return selected.includes("rail_") ? [-.16,-.24,selected.endsWith("_left")?-1:1] : [-.27,.22,1];
  if (topic==="brake") return [.95,.38,-.84];
  if (topic==="drive") return [-1.2,.47,1];
  if (topic==="rear" || topic==="front") return plan.valve ? [.48,-.25,1] :
    plan.hub ? [1,.23,-.45] : [1,.24,.54];
  return f.level==="part" ? [.5,.29,1] : [-.23,-.06,1];
}

type RidePose = Pose & {viewport?:string; hold?:boolean};

export function createRideFit(lens: Lens, plan: Plan, selected = "", chain?:Box3) {
  const input={...lens, direction:lens.direction ?? rideDirection(plan.frame,plan,selected)};
  const options={focus:plan.focus, fixedDirection:true,context:chain?[chain]:undefined};
  const fit=createFit(input,options);
  return (frame:Interaction, world:ReadonlyMap<string,Matrix4>):RidePose=>{
    const viewport=JSON.stringify([lens.width,lens.height,frame.safeArea,frame.occlusions]);
    try {
      return {...fit(frame,world),viewport};
    } catch (error) {
      if (!(error instanceof NoFitSpace)) throw error;
      // F1 requires a finite pose. Supply the unoccluded reference, but
      // keep the current displayed pose until a usable report arrives.
      const full={x:0,y:0,width:lens.width,height:lens.height};
      const reference=createFit({...input,margin:0,far:Infinity},options);
      return {...reference({...frame,safeArea:full,occlusions:[]},world),hold:true};
    }
  };
}

/** Short auto-to-auto transition only when changing inspection scope.
 * The continuous scrub path itself never depends on time or previous poses.
 * A gesture or a new progress value cancels any pending transition. */
export class ScopeFlight {
  private tag = "";
  private viewport?: string;
  private origin?: {time:number; pose:Pose; progress:number};
  private last?: Pose;
  private ticket = 0;
  cancel() {
    cancelAnimationFrame(this.ticket);
    this.ticket = 0;
    this.origin = this.last = undefined;
    this.tag = "";
    this.viewport=undefined;
  }
  sample(plan:Plan, pose:RidePose | undefined, repaint:()=>void) {
    const {frame:f,topic,bolt,hub,valve} = plan;
    if (!pose || pose.hold || f.camera!=="auto") { this.cancel(); return; }
    if (this.viewport!==pose.viewport) this.cancel();
    this.viewport=pose.viewport;
    const tag = f.level==="assembly" ? f.level : [f.level,topic,bolt?.partId,hub,valve].join("/");
    const now = performance.now();
    if (this.last && this.tag!==tag) this.origin={time:now,pose:this.last,progress:f.progress};
    this.tag=tag;
    const start=this.origin;
    const u=start ? (now-start.time)/320 : 1;
    if (!start || u>=1 || start.progress!==f.progress) {
      this.origin=undefined;
      return this.last=pose;
    }
    if (!this.ticket) this.ticket=requestAnimationFrame(()=>{this.ticket=0;repaint()});
    const t=u*u*(3-2*u);
    const from = new Vector3(...start.pose.position).sub(new Vector3(...start.pose.target));
    const to = new Vector3(...pose.position).sub(new Vector3(...pose.target));
    const distance = from.length()**(1-t) * to.length()**t;
    const target = new Vector3(...start.pose.target).lerp(new Vector3(...pose.target),t);
    const eye = from.normalize().lerp(to.normalize(),t).normalize().multiplyScalar(distance).add(target);
    return this.last={position:eye.toArray(),target:target.toArray()};
  }
}
