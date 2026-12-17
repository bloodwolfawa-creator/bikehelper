import { Box3, Group, Matrix4, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { roadBar } from '../../../data/road'
import { AssemblyResolver, defaultSelection } from '../../../data/assembly'
import { HEAD, CROWN, FRONT_AXLE } from '../../../engine/frameDatums'
import { release, type Unit } from '../../../engine/sceneTypes'
import { sculpt } from './sculpt.js'
import { compactCockpit } from './compact'
import { builtIn } from '../../../v4/foundation/bridge'
import { orderParts } from '../../../v4/foundation/frame'
import { steeringAxis, type NodeBinding } from '../../../v4/foundation/head'
import type { Asset, Interaction, Part, Rect, Source } from '../../../v4/foundation/contracts'

export type Detail = 'high' | 'low'
const names: Record<string,string> = {
  tube:'头管参照', upper:'上碗组', lower:'下轴承与外圈', race:'底档', cap:'顶盖', preload:'预压螺栓',
  bottom:'下垫圈', middle:'中垫圈', top:'上垫圈', stem:'把立连接梁', back:'把立后夹', face:'面盖',
  rearBolt1:'后夹下螺栓', rearBolt2:'后夹上螺栓', faceBolt0L:'面盖左下螺栓', faceBolt0R:'面盖右下螺栓',
  faceBolt2L:'面盖左上螺栓', faceBolt2R:'面盖右上螺栓', bar:'车把与握把', preloadL:'弹簧预载旋钮', plugR:'右肩检修盖',
  fork:'叉肩', steerer:'舵管', arch:'叉桥', upperTubeL:'左上管', upperTubeR:'右上管',
  legL:'左底筒', legR:'右底筒', wiperL:'左防尘唇与外簧', wiperR:'右防尘唇与外簧',
  seatL:'左肩座', seatR:'右肩座', airL:'气盖', dialR:'肩控拨片', retainerR:'拨片固定件'
}
// Mechanical grouping, never a disassembly instruction. The fixed tube is
// the root. Brakes and cable controls attach to the installed bar later.
const parents: Record<string,string|null> = {
  tube:null, upper:'tube', lower:'tube', fork:'tube', race:'fork', steerer:'fork',
  arch:'fork', legL:'fork', legR:'fork', wiperL:'legL', wiperR:'legR',
  upperTubeL:'fork', upperTubeR:'fork', seatL:'fork', seatR:'fork', airL:'seatL', dialR:'seatR', retainerR:'dialR',
  bottom:'upper', middle:'bottom', top:'middle', stem:'top', cap:'stem', preload:'cap',
  back:'stem', face:'stem', bar:'stem', preloadL:'seatL', plugR:'seatR',
  rearBolt1:'back', rearBolt2:'back', faceBolt0L:'face', faceBolt0R:'face', faceBolt2L:'face', faceBolt2R:'face'
}
const hosts:Record<string,string> = {
  tube:'frame_main',upper:'headset_assembly',stem:'stem',bar:'handlebar_grips',
  fork:'suspension_fork'
}
const headset = new Set(['upper','lower','bottom','middle','top','cap','preload','race'])
const forkKeys = new Set(['fork','steerer','arch','upperTubeL','upperTubeR','legL','legR','wiperL','wiperR','seatL','seatR','airL','dialR','retainerR','preloadL','plugR'])
const source: Source = {
  ref:'BikeHelper V4 / modular cockpit and fork / G2 v1.0 fasteners',
  license:'MIT-Original',rights:{view:'yes',adapt:'yes',redistribute:'yes'},
  accuracy:'fixture',difference:'Procedural cockpit and fork. Schematic interfaces without dimensional calibration.'
}

export async function createHead(detail:Detail|'builtin'='high', selection=defaultSelection,
  safeArea:Rect={x:0,y:0,width:1280,height:800}) {
  const compact=detail==='builtin'
  if(!compact && detail!=='low' && detail!=='high') throw Error('Invalid G1 detail')
  const provenance:Source=compact ? {...source,ref:'BikeHelper V4 / independent compact cockpit',
    difference:'Emergency primitive geometry. Steering and stroke are unavailable.'} : source
  const assembly = AssemblyResolver(selection)
  const resolve = (base:string) => {
    const part = assembly.find(p=>p.baseId===base)
    if(!part) throw Error('G1 missing host '+base)
    return part
  }
  const fork = resolve(hosts.fork)
  const road=selection["bike.type"]==="road"
  const barWidth=roadBar(selection)
  const {pieces,seat} = compact ? compactCockpit(fork.variantId!,road,barWidth) : sculpt(detail==='low',fork.variantId,road,barWidth)
  const rigid = fork.variantId==='rigid_carbon_fork'
  const id = (key:string) => hosts[key]?resolve(hosts[key]).partId:'g1.'+key
  const nodes:NodeBinding[] = [], units:Unit[] = [], anchors:Part[] = []
  const labels:Record<string,string> = {}, keys:Record<string,string> = {}
  const owner = new WeakMap<Object3D,string>()
  for(const [key,{meshes,pivot,axis}] of pieces){
    const partId=id(key), parent=parents[key]
    if(parent===undefined || !pivot || !names[key]) throw Error('Unknown G1 piece '+key)
    const isFork=forkKeys.has(key)
    const host=resolve(hosts[key] ?? (isFork?hosts.fork:headset.has(key)?hosts.upper:hosts.stem))
    const group = new Group(), materials = new Set<MeshStandardMaterial>()
    group.name=partId
    group.position.set(...pivot)
    const box = new Box3()
    for(const [i,mesh] of meshes.entries()){
      mesh.position.sub(group.position)
      group.add(mesh)
      mesh.updateMatrix()
      const path=partId+'/'+i
      mesh.userData.partId=partId
      mesh.userData.g1Key=key
      mesh.name ||= path
      nodes.push({path,partId,mesh})
      owner.set(mesh,partId)
      for(const m of [mesh.material].flat()) {
        if(!(m instanceof MeshStandardMaterial)) throw Error("Unsupported material "+path)
        materials.add(m)
      }
    }
    // Mesh positions above are relative to the pivot. Update the full chain
    // before measuring the exact world AABB, including the oblique fork.
    group.updateMatrixWorld(true)
    box.setFromObject(group,true)
    units.push({id:partId,mesh:group,materials:[...materials],origin:[...pivot],
      box:box.clone().translate(group.position.clone().negate()),major:[0,0,0],minor:[0,0,0]})
    const world=new Matrix4().makeTranslation(...pivot)
    const local=parent ? new Matrix4().makeTranslation(...pieces.get(parent)!.pivot).invert().multiply(world) : world
    const parentId=parent?id(parent):null
    const family=!compact && isFork && fork.variantId===defaultSelection['slot.fork'] && key!=='steerer'
    const difference=/^(preload|rearBolt[12]|faceBolt[02][LR]|face|back|cap|steerer|stem)$/.test(key)?
      '非比例配合示意 · 杆长与牙距未标定，未建内锚固':family?'Judy 同族外形 · 非型号复刻':
      headset.has(key)||key==='tube'?'非比例同轴示意':isFork?'前叉结构示意，未标定实车':'车把夹持和握持位置示意'
    labels[partId]=road && key==='bar'?'公路弯把与把带':key==='fork'?fork.nameZh:rigid && key.startsWith('leg')?(key==='legL'?'左叉腿':'右叉腿'):names[key]
    keys[key]=partId
    anchors.push({partId,parentId,assembly:host.systemId,slotId:host.slotId,variantId:host.variantId??null,
      ...(road && key==='bar' && {barWidth}),
      space:'bike',local:local.toArray(),rest:local.toArray(),world:world.toArray(),pivotLocal:[0,0,0],
      axisLocal:axis,mates:[],dependsOn:parentId?[parentId]:[],
      visibleBox:{min:box.min.toArray(),max:box.max.toArray()},
      source:{...provenance,difference:compact?provenance.difference:difference,accuracy:family?'A':'fixture'}})
  }
  const byId=new Map(anchors.map(a=>[a.partId,a]))
  function mate(a:string,b:string){
    if(!pieces.has(a)||!pieces.has(b)) return
    byId.get(id(a))!.mates.push(id(b))
    byId.get(id(b))!.mates.push(id(a))
  }
  for(const [k,p] of Object.entries(parents))
    if(p && !['fork','arch','legL','legR'].includes(k)) mate(k,p)
  mate('race','lower'); mate('back','steerer'); mate('face','bar'); mate('race','steerer')
  for(const side of ['L','R']){
    if(rigid)mate('fork','leg'+side)
    mate('arch','leg'+side);mate('upperTube'+side,'wiper'+side);mate('leg'+side,'upperTube'+side)
  }
  const frame:Interaction={safeArea,occlusions:[],selectedId:null,level:'assembly',progress:0,
    anchors,order:orderParts(anchors),camera:'auto'}
  const key='V4/cockpit/'+fork.partId+'/'
  const asset:Asset={...builtIn('bike',nodes),assetId:key+detail,fallbackId:key+'builtin',source:provenance}
  let live=true
  return {detail,asset,frame,nodes,units,labels,keys,
    datums:{head:[...HEAD],crown:[...CROWN],axle:[...FRONT_AXLE],axis:[...steeringAxis],seat},
    pick:(obj:Object3D)=>owner.get(obj),
    release(){if(live){live=false;release(units)}}}
}
