// BH-P0-01.3: the measured Horst assemblies only.
// The X2 release clock, axial tracks and end pose remain authoritative.
import {Matrix3,Matrix4,Vector3} from "three";
import {AXLE_Y,REAR_X} from "../../../engine/frameDatums";
import type {planRide} from "../../../engine/explode/whole";
import type {Body} from "../body";
import {measuredHorst} from "../rearNotice";

// Same centres used to generate both lower shanks in batch1/horst.ts.
// Holding at least the assembled centre distance preserves the existing
// shank + barrel clearance, including when the two centres are level.
const forward=-1.32-REAR_X;
const below=AXLE_Y-.84;
function departureX(rearward:number,descent:number){
  const drop=Math.min(descent,below);
  // Stable form of sqrt(forward^2 + below^2 - (below-drop)^2) - forward.
  // After level, keep the peak bound until X2 has caught up.
  const lost=drop*(2*below-drop);
  const bound=lost/(Math.sqrt(forward*forward+lost)+forward);
  if(rearward>=2*bound)return rearward;
  // Tangent to the bound at x=0 and to X2 at x=2*bound. Both partial
  // derivatives are nonnegative. No retreat, jump, or second translation.
  return bound+rearward*rearward/(4*bound);
}

export function applyDeparture(plan:ReturnType<typeof planRide>,body:Body){
  if(!measuredHorst(body))return;
  const mount=body.wheels.anchors.find(w=>w.wheel==="rear"&&w.role==="mount");
  const draw=body.items.find(i=>i.unit.id==="cassette_12s");
  if(!mount||!draw)return;
  // On the through-axle build the cassette draw root follows its independent
  // drive pivot. The QR legacy unit owns its own translation instead.
  const cog=body.drivetrain?"cassette_12s":draw.anchor.partId;
  const {offsets,frame}=plan;
  function translation(id:string){
    const a=frame.anchors.find(p=>p.partId===id),m=offsets.get(id);
    if(!a || !m)return;
    const v=new Vector3().setFromMatrixPosition(m);
    if(!m.equals(new Matrix4().makeTranslation(v)))return;
    const basis=new Matrix3().setFromMatrix4(new Matrix4().fromArray(a.world));
    return {id,basis,v:v.applyMatrix3(basis)};
  }
  const wheel=translation(mount.partId),cassette=translation(cog);
  if(!wheel||!cassette || wheel.v.distanceTo(cassette.v)>1e-9)return;
  const {x,y,z}=wheel.v;
  if(x>0 || y>=0 || z!==0)return;
  const back=departureX(-x,-y);
  if(back===-x)return;
  for(const root of [wheel,cassette]){
    const local=new Vector3(-back,y,z).applyMatrix3(root.basis.invert());
    offsets.set(root.id,new Matrix4().makeTranslation(local));
  }
}
