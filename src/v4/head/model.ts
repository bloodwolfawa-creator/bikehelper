import { MeshStandardMaterial, type Mesh } from "three";
import variants from "virtual:h1-assets";
import { createHead, type Detail } from "../../assets/head/geometry";
import { createHeadSlot } from "../../engine/assets/head";
import { defaultSelection, SwappableSlotRegistry, AssemblyResolver, type AssemblyPart } from "../../data/assembly";
import { recordMaterials, selectFinish } from "../../look/palette/head";
import { fixture } from "../foundation/fixture";
import type { Rect } from "../foundation/contracts";

export const forks = SwappableSlotRegistry.find(s => s.slotId === "slot.fork")!.variants;
export const initial = defaultSelection["slot.fork"];
export function openSlot(fork:string, area:Rect, fail="") {
  const input = variants[fork], selection = { ...defaultSelection, "slot.fork":fork };
  const entry = (d:Detail) => ({
    asset:input[d], build:async () => {
      if(fail===d || fail==="both") throw Error("H1 offline fallback probe");
      return createHead(d,selection,area);
    },
  });
  return createHeadSlot({
    high:entry("high"), low:entry("low"),
    builtin:{asset:input.builtin,build:()=>fixture("bike",area,selection)}
  });
}
export type Slot = ReturnType<typeof openSlot>;
export type Choice = Awaited<ReturnType<Slot["select"]>>;
export type Model = Choice["model"];

export function catalog(model:Model, fork:string) {
  const base=AssemblyResolver({...defaultSelection,"slot.fork":fork});
  const labels="labels" in model ? model.labels : Object.fromEntries(base.map(p=>[p.partId,p.nameZh]));
  const parts:AssemblyPart[]=model.frame.anchors.filter(p=>p.assembly!=="braking").map(p=>{
    const host=base.find(x=>x.partId===p.partId) ?? base.find(x=>x.slotId===p.slotId && x.systemId===p.assembly)!;
    return {...host,partId:p.partId,systemId:p.assembly,nameZh:labels[p.partId], nameEn:host.nameEn+" "+p.partId};
  });
  return {parts,labels};
}

// Borrow surfaces only. Restore the exact references before the owning slot
// retires a level. Never release textures or mutate a shared source material.
export function surfaces(model:Model) {
  const bySlot=new Map<string,MeshStandardMaterial>();
  const nodeByPath=new Map(model.asset.nodes.map(n=>[n.path,n]));
  const saved=model.nodes.map(({mesh,path,partId})=>{
    const original=mesh.material;
    const slots=nodeByPath.get(path)!.slots;
    const materials=[original].flat().map((m,i)=>{
      const slot=slots[i];
      if(!(m instanceof MeshStandardMaterial) || !slot || (bySlot.has(slot)&&bySlot.get(slot)!==m))
        throw Error("Invalid material binding "+path);
      bySlot.set(slot,m);
      return m;
    });
    return {mesh,original,materials,partId};
  });
  const records=recordMaterials(bySlot);
  const preview: (()=>void)[]=[];
  const changed=new Map<Mesh,Mesh["material"]>();
  function restore() {
    changed.forEach((material,mesh)=>mesh.material=material);
    changed.clear();
    preview.splice(0).forEach(fn=>fn());
  }
  let last="";
  function update(selected:string|null, muted:Set<string>) {
    const key=JSON.stringify([selected,...muted]);
    if(key===last) return;
    restore();
    last=key;
    for(const {partId,mesh,materials,original} of saved) {
      if(partId!==selected && !muted.has(partId)) continue;
      changed.set(mesh,original);
      const copies=materials.map(m=>{
        const copy=m.clone();
        preview.push(()=>copy.dispose());
        if(partId===selected) copy.emissive.setHex(0x087896);
        else {copy.transparent=true;copy.opacity=.2;copy.depthWrite=false}
        return copy;
      });
      mesh.material=Array.isArray(original)?copies:copies[0];
    }
  }
  function check() {
    const trial=selectFinish(records[0].original,model.asset,"adapt","aluminium");
    const trialIndependent=trial.material!==records[0].original;
    trial.release();
    return {trialIndependent,slots:records.length,nodes:saved.length, maps:records.flatMap(x=>x.record.maps).length,
      paint:records.filter(x=>x.record.clearcoat).length, vertex:records.filter(x=>x.record.vertexColors).length,
      originals:saved.every(n=>n.mesh.material===n.original),
      sourceIntact:JSON.stringify(records.map(x=>x.record))===JSON.stringify(recordMaterials(bySlot).map(x=>x.record))};
  }
  return {update,restore,check};
}
