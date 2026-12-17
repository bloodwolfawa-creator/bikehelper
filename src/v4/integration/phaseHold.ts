import { InstancedMesh } from "three";
import type { Body } from "./body";

// Internal comparison only. A held chain is still a single loop. The four
// live instance buffers remain in place while X2 moves their draw roots.
// The copies below are read-only witnesses, never a second publisher.
export function phaseHold(body:Body) {
  const {selection, drivetrain, drive}=body;
  if (!drive.supported || drivetrain?.config!=="front_2x_rear_12s" ||
      selection["slot.rear_frame"]!=="full_sus_horst_29" ||
      selection["slot.fork"]!=="coil_fork_100mm" ||
      selection["slot.brakes"]!=="mechanical_disc_single_piston" ||
      selection["slot.wheelset"]!=="wheelset_29_boost_ta_tubeless" ||
      selection["slot.seatpost"]!=="dropper_post_internal") return;
  const parts=body.items.filter(i=>i.unit.id==="chain_12s");
  const meshes=parts.map(i=>i.unit.mesh).filter((m):m is InstancedMesh=>m instanceof InstancedMesh);
  if (parts.length!==4 || meshes.length!==4 || meshes.some(m=>m.count!==132)) return;
  const slots=Object.entries(selection);
  const tables=meshes.map(mesh=>{
    const attr=mesh.instanceMatrix, array=attr.array;
    return {mesh,attr,array,geometry:mesh.geometry,copy:new Float32Array(array.length),version:-1};
  });
  let sample:typeof drive.sample;
  let expanded=false, lost=false;
  function valid(s:typeof drive.sample) {
    return s && "joints" in s && s.status==="ok" && s.chainStatus==="active" &&
      s.teeth===51 && !!s.chain && body.drivetrain===drivetrain && body.drive===drive &&
      slots.every(([slot,id])=>body.selection[slot]===id);
  }
  function observe(running:boolean) {
    sample=undefined;
    expanded=false;
    if (lost || running || !valid(drive.sample)) return;
    sample=drive.sample;
    for (const t of tables) {
      t.copy.set(t.array);
      t.version=t.attr.version;
    }
  }
  function retain(progress:number) {
    // A replaced or externally written table invalidates the entire set.
    // Yield all writes until the next load creates a new Motion and lease.
    if (lost) return true;
    if (!sample) return false;
    for (let i=0;i<tables.length;i++){
      const {mesh,geometry,attr,array,copy,version}=tables[i];
      if (parts[i].unit.mesh!==mesh || mesh.geometry!==geometry || mesh.count!==132 ||
          mesh.instanceMatrix!==attr || attr.array!==array || attr.version!==version ||
          array.length!==copy.length || !copy.every((v,j)=>v===array[j])) {
        lost=true;
        sample=undefined;
        expanded=false;
        return true;
      }
    }
    if (drive.sample!==sample || !valid(sample)) {
      sample=undefined;
      expanded=false;
      return false;
    }
    if (progress>0) expanded=true;
    return expanded;
  }
  return {observe,retain,get active(){return expanded},get lost(){return lost}};
}
