import { InstancedMesh, Matrix4 } from "three";
import { prepareChainRelease } from "../../motion/drive/release";
import fixtures from "./release-cases.json";
import type { Body } from "./body";

// E1 1.1.2 is retained only for the previously measured hardtail controls.
// The old Horst row remains a test fixture, never an authorization.
export function chainTrial(body:Body, detail:"low"|"high"){
  const selection=body.selection;
  if(selection["slot.rear_frame"]!=="hardtail_alloy_29")return;
  const fixture=fixtures.find(row=>row.detail===detail &&
    Object.entries(row.selection).every(([slot,id])=>selection[slot]===id));
  if(!fixture)return;
  const {heldSteps}=fixture;
  const roots=body.items.filter(i=>["chain_1x","chain_12s"].includes(i.unit.id));
  const meshes=roots.map(i=>i.unit.mesh).filter((m):m is InstancedMesh=>m instanceof InstancedMesh);
  if(roots.length!==4 || meshes.length!==4)return;
  const culling=meshes.map(m=>m.frustumCulled);
  let snapshot:ReturnType<typeof prepareChainRelease>=null;
  let rejected=false;

  function capture(){
    if(snapshot)return true;
    if(rejected)return false;
    rejected=true;
    const sample=body.drive.sample;
    const crankRad=sample?.phase.crankRad??0;
    if(sample && (sample.status!=="ok" || sample.chainStatus!=="active" ||
      !heldSteps || Math.abs(crankRad+heldSteps*Math.PI/10)>1e-8))return false;
    const tables=meshes.map(mesh=>Array.from({length:mesh.count},(_,i)=>{
      const m=new Matrix4();
      mesh.getMatrixAt(i,m);
      return m;
    }));
    snapshot=prepareChainRelease({tables,crankRad,
      rear:"hardtail",
      single:selection["slot.drivetrain_rear"]==="single_speed_kit",
      double:selection["slot.drivetrain_front"]==="crankset_2x_36_26t"});
    if(!snapshot)return false;
    for(const mesh of meshes)mesh.frustumCulled=false;
    return true;
  }
  function write(progress:number,dz:number){
    snapshot!.sample(progress,dz,(k,i,m)=>meshes[k].setMatrixAt(i,m));
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  }
  function reset(restore=true){
    rejected=false;
    if(!snapshot)return;
    if(restore)write(0,0);
    meshes.forEach((m,i)=>m.frustumCulled=culling[i]);
    snapshot=null;
  }
  // Body.display has already assigned the unparented draw roots their
  // composed world transforms. Never add X2 displacement a second time.
  function display(progress:number){
    if(!snapshot)return;
    // X2 adds a common vertical translation later in the whole-bike path.
    // Only the initial release interval requires pure axial travel.
    const first=meshes[0].matrix.elements;
    const [x0,y0,z0]=roots[0].unit.origin;
    const dx=progress<.14?0:first[12]-x0;
    const dy=progress<.14?0:first[13]-y0;
    const dz=first[14]-z0;
    const valid=Number.isFinite(dz)&&meshes.every((mesh,i)=>{
      const [x,y,z]=roots[i].unit.origin;
      const expected=new Matrix4().makeTranslation(x+dx,y+dy,z+dz);
      return mesh.visible && mesh.matrix.elements.every((v,j)=>Math.abs(v-expected.elements[j])<1e-6);
    });
    if(!valid){
      reset();
      rejected=true;
      return;
    }
    write(progress,dz);
  }
  return {capture,display,reset,get active(){return !!snapshot}};
}
