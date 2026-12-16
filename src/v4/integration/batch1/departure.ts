// QR hardware follows the extracted carrier. The Horst-specific
// barrel relief below still applies only to the measured assemblies.
import {Matrix3,Matrix4,Vector3} from "three";
import {AXLE_Y,REAR_X} from "../../../engine/frameDatums";
import {phase, type planRide} from "../../../engine/explode/whole";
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
  if(body.drivetrain?.quick){
    // Keep the released spring and nut outside the travelling hanger
    // eye. Their original cone/skewer travel is relative to this face.
    const {frame,offsets}=plan, p=frame.progress;
    const single=body.drivetrain.config==="single_speed";
    const id=single?"chain_tensioner":"rear_derailleur";
    const arm=offsets.get(id);
    if(arm){
      const a=frame.anchors.find(k=>k.partId===id)!;
      const basis=new Matrix3().setFromMatrix4(new Matrix4().fromArray(a.world));
      const v=new Vector3().setFromMatrixPosition(arm).applyMatrix3(basis);
      if(single && p>.32){
        // Give the tensioner axial lead before the hub descends.
        v.z+=.13*phase(p,.32,.37)*(1-phase(p,.32,.76));
        offsets.set(id,new Matrix4().makeTranslation(v.clone().applyMatrix3(basis.invert())));
      }
      // Clear the outboard B-knuckle before the hub starts to drop.
      // The single-speed carrier has no protruding four-bar.
      const out=v.z+(single?0:.13*phase(p,.24,.32));
      for(const w of body.wheels.anchors)if(w.wheel==="rear" && (w.role==="nut" || w.role==="springR")){
        const offset=offsets.get(w.partId);
        if(offset)offsets.set(w.partId,offset.clone().multiply(new Matrix4().makeTranslation(0,0,out)));
      }
    }
  }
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
