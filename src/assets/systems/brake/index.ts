import * as T from 'three'
import type { Part, Asset, Source } from '../../../v4/foundation/contracts'
import type { Vec3 } from '../../../data/schema'
import {localBox,release,type Unit} from '../../../engine/sceneTypes'
import {build,v,type Side} from './geometry'

export const variants=['hydraulic_disc_2piston_pm','mechanical_disc_single_piston'] as const
export type Variant=typeof variants[number]
export interface Binding extends Part {existingPartId:string,role:string,side:Side,integrated?:true}
const source:Source={
  ref:'BikeHelper brakes / bike.ts / discBrakeTuner / head and wheel geometry',
  accuracy:'fixture',license:'Original procedure, internal project use',
  rights:{view:'yes',adapt:'yes',redistribute:'no'},
  difference:'Single arm from A05/06. Other shapes and threads schematic. No measured mounts, sealed internals, vehicle routing or travel.'
}
const palette:Record<string,[string,number,number]>={
  enamel:['#36495b',.52,.32],graphite:['#222e3b',.57,.33],oxide:['#151b23',.42,.46],
  steel:['#c6d2dc',.82,.31],alloy:['#8493a5',.71,.32],titanium:['#d2dbe4',.82,.22],
  copper:['#b27543',.56,.42],friction:['#554943',.18,.74],rubber:['#222932',.04,.66]
}
const matrix=(p:Vec3)=>new T.Matrix4().makeTranslation(...p).toArray()
export function createBrakes(variantId:Variant=variants[0],quality:'high'|'low'='high',road=false,barWidth=400){
  if(!variants.includes(variantId)||!['high','low'].includes(quality))throw Error('Unknown brake configuration')
  const root=new T.Group(),anchors:Binding[]=[],units:Unit[]=[],nodes:Asset['nodes']=[]
  const hosts:{id:string,host:string,role:string}[]=[]
  const travel:{id:string,level:'assembly'|'local'|'part',delta:Vec3,phase:[number,number]}[]=[]
  const materials=new Map<string,T.MeshStandardMaterial>()
  const byId=new Map<string,T.Group>()
  const endpoints=(['front','rear'] as const).map(side=>{
    const ids=new Map<string,string>()
    const set=build(side,variantId===variants[1],quality==='high',(partId,parentId,origin,axisLocal,role)=>{
      const mesh=new T.Group()
      const existingPartId=partId.split('/')[0]
      mesh.name=partId
      mesh.position.copy(v(origin))
      mesh.userData={anchorId:partId,existingPartId,side,role,variantId}
      if(role==='guide')mesh.visible=false
      byId.set(partId,mesh)
      ids.set(role,partId)
      root.add(mesh)
      const rest=matrix(parentId?v(origin).sub(byId.get(parentId)!.position).toArray():origin)
      anchors.push({partId,parentId,role,side,existingPartId,axisLocal,space:'bike',slotId:'slot.brakes',
        ...(road&&variantId===variants[0]&&role==='lever'&&{integrated:true}),
        assembly:'braking',variantId,source,local:[...rest],world:matrix(origin),rest,pivotLocal:[0,0,0],
        mates:[],dependsOn:parentId?[parentId]:[],visibleBox:{min:[0,0,0],max:[0,0,0]}})
      if(!parentId&&role!=='guide')hosts.push({id:partId,role,host:role==='rotor'?'wheel_'+side+'_rim_hub':
        role==='lever'?'handlebar_grips':side==='front'?'suspension_fork':'frame_main'})
      return (name,slot,geo)=>{
        if(!materials.has(slot)){
          const [color,metalness,roughness]=palette[slot]
          materials.set(slot,new T.MeshStandardMaterial({name:slot,color,metalness,roughness}))
        }
        const m=new T.Mesh(geo,materials.get(slot)!)
        m.userData={...mesh.userData,slot}
        m.name=name
        mesh.add(m)
        nodes.push({path:partId+'/'+name,partId,slots:[slot]})
      }
    },road,barWidth)
    const mate=(a:string,b:string)=>{
      anchors.find(x=>x.partId===a)!.mates.push(b)
      anchors.find(x=>x.partId===b)!.mates.push(a)
    }
    for(const p of anchors.filter(p=>p.side===side&&p.parentId))mate(p.partId,p.parentId!)
    for(const role of ['inner','outer'])mate(ids.get(role)!,set.rotor)
    // Nominal inspection vectors only. X2 owns spacing. Move the jaws clear
    // radially before exposing the pad stack. A fixed rotor is the reference.
    travel.push({id:set.cal,level:'assembly',delta:v(set.radial).multiplyScalar(.15).toArray(),phase:[0,1]})
    for(const role of ['inner','outer']){
      const d=v(set.radial).multiplyScalar(-.073)
      travel.push({id:ids.get(role)!,level:'local',delta:d.toArray(),phase:[0,.56]})
      travel.push({id:ids.get(role)!,level:'local',delta:[0,0,role==='inner'?-.033:-.099],phase:[.56,1]})
    }
    travel.push({id:set.rotor+'/bolt-0',level:'part',delta:[0,0,-.066],phase:[0,1]})
    return set
  })
  for(const p of anchors){
    const mesh=byId.get(p.partId)!
    const box=localBox(mesh)
    const world=box.clone().translate(mesh.position)
    p.visibleBox={min:world.min.toArray(),max:world.max.toArray()}
    units.push({mesh,box,id:p.existingPartId,origin:mesh.position.toArray(),major:[0,0,0],minor:[0,0,0],
      materials:[...new Set(mesh.children.map(m=>(m as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material))]})
  }
  const asset:Asset={assetId:'A1/'+variantId+'/'+quality,lod:'builtin',payload:null,nodes,source,
    surfaces:[...materials].map(([slot,m])=>({slot,colorLinear:m.color.toArray() as Vec3,metalness:m.metalness,roughness:m.roughness,maps:[]})),
    fallbackId:quality==='high'?'A1/'+variantId+'/low':'B0/bike'}
  let live=true
  return {root,anchors,units,asset,hosts,travel,endpoints,quality,
    // Call after compose. The ports always belong to their own rigid hosts.
    // Guides are opt-in and fail closed if any relevant world transform changed.
    syncGuides(world:ReadonlyMap<string,T.Matrix4>,request=false){
      for(const e of endpoints){
        byId.get(e.guide)!.visible=request&&[e.from,e.to,e.lever,e.cal,e.rotor].every(id=>{
          const pose=world.get(id),ref=anchors.find(p=>p.partId===id)!.world
          return pose?.elements.every((x,i)=>Math.abs(x-ref[i])<1e-8)
        })
      }
    },
    release(){if(live){live=false;root.removeFromParent();release(units)}}
  }
}
