import * as T from 'three'
import type { Part, Asset, Source } from '../../../v4/foundation/contracts'
import type { Unit } from '../../../engine/sceneTypes'
import { localBox, release } from '../../../engine/sceneTypes'
import { MATERIALS } from '../../../engine/materials'
import { palette } from '../../../engine/geometry'
import { FRONT_AXLE, REAR_X, AXLE_Y, CROWN, HEAD } from '../../../engine/frameDatums'
import { geometry } from './geometry'
import { roadRim, roadWidth } from '../../../data/road'

export const variants=['wheelset_29_boost_ta_tube','wheelset_275_qr_tube','wheelset_29_boost_ta_tubeless'] as const
export type Variant=typeof variants[number]
type Side='front'|'rear'
type Vec=[number,number,number]
export const instanceKey=(variant:Variant,id:string,wheel:Side)=>[variant,id,wheel].join('/')
const source:Source={
  ref:'BikeHelper wheels / bike.ts, variants/wheelset.ts, wheelTruingBench.ts',
  accuracy:'fixture',license:'MIT-Original + project internal A1',
  rights:{view:'yes',adapt:'yes',redistribute:'no'},
  difference:'Original diagram. 32H lacing and valve interface are local examples only. Tyre, axle and hub remain schematic.'
}
const zero:Vec=[0,0,0]
const translation=(v:Vec)=>new T.Matrix4().makeTranslation(...v).toArray()
function materials(road:boolean){
  const mat=(key:'blackOxideSteel'|'matteCarbonRubber'|'anodizedAluminumGraphite'|'anodizedAluminumRaw',color?:string)=>new T.MeshPhysicalMaterial({
    ...MATERIALS[key].params,...(color?{color}:{}),vertexColors:false
  })
  const m:Record<string,T.MeshPhysicalMaterial>={
    dark:mat('anodizedAluminumGraphite',palette.graphite), oxide:mat('blackOxideSteel'),
    alloy:mat('anodizedAluminumRaw',palette.alloy),wire:mat('anodizedAluminumRaw',palette.steel),spoke:mat('blackOxideSteel',palette.alloy),
    rubber:mat('matteCarbonRubber',palette.rubber),knob:mat('matteCarbonRubber',palette.graphite)
  }
  if(road){
    m.rubber.color.set('#bd8756')
    m.spoke.color.set('#39454e')
    m.rimAccent=mat('anodizedAluminumRaw','#ffffff')
    m.rimAccent.vertexColors=true
    m.rimAccent.metalness=.37
  }
  for(const [k,v] of Object.entries(m)) v.name=k
  return m
}
export interface Binding extends Part {
  existingPartId:string
  wheel:Side
  role:string
  instanceId:string
}
export interface Travel {
  level:'assembly'|'local'|'part'
  id:string
  delta:Vec
  phase:[number,number]
  focus:'pair'|'hub'|'valve'
}

// Return an isolated, fully owned wheel pair. I can reparent each mount to its
// active fork or frame using the inverse parent world matrix; never spin the mount.
export function createWheels(variantId:Variant, quality:'low'|'high'='high', road=false,
  selection:Readonly<Record<string,string>>={}){
  if(!variants.includes(variantId)||!['high','low'].includes(quality)) throw Error('Unknown wheel configuration')
  const qr=variantId===variants[1], sealed=variantId===variants[2]
  const slots=materials(road), units:Unit[]=[], anchors:Binding[]=[], travel:Travel[]=[]
  const nodes:Asset['nodes']=[]
  const hosts=[], dimensions=[]
  const spec=road?{rim:roadRim(selection),width:roadWidth(selection)}:undefined
  const prefix=(spec?'A1/road/'+spec.rim+'-'+spec.width+'/':'A1/')+variantId+'/'
  const assetId=prefix+quality
  const root=new T.Group()
  for(const wheel of ['front','rear'] as const){
    const front=wheel==='front'
    const origin:Vec=front?[...FRONT_AXLE]:[REAR_X,AXLE_Y,0]
    const axlePosition=new T.Vector3(...origin)
    const hub='wheel_'+wheel+(qr?'_275_qr':'_rim_hub')
    const tyre=sealed?'tires_tubeless':'tires_tubes'
    const key=instanceKey(variantId,hub,wheel)
    const id=(role:string)=>role==='body'?key:role==='tyre'?instanceKey(variantId,tyre,wheel):key+'/'+role
    const groups=new Map<string,T.Group>()
    // Mount is the fixed pivot (no fake visible geometry needed on 29).
    groups.set('mount',new T.Group())
    const dims=geometry(front,qr,sealed,quality==='high',(role,name,slot,geo)=>{
      if(!groups.has(role)) groups.set(role,new T.Group())
      const mesh=new T.Mesh(geo,slots[slot])
      mesh.name=name
      mesh.userData={anchorId:id(role),existingPartId:role==='tyre'||role==='cap'?tyre:hub,wheel,variantId}
      if(road && name==='casing')mesh.userData.roadTyre=true
      groups.get(role)!.add(mesh)
      nodes.push({partId:id(role),path:id(role)+'/'+name,slots:[slot]})
    },spec)
    dimensions.push({wheel,...dims})
    hosts.push({mount:id('mount'),parent:front?'active fork':'active frame',datum:front?'CROWN':'HEAD',
      restAtDatum:translation(axlePosition.clone().sub(new T.Vector3(...(front?CROWN:HEAD))).toArray())})
    for(const [role,mesh] of groups){
      const partId=id(role), existingPartId=role==='tyre'||role==='cap'?tyre:hub
      const parentId=role==='mount'?null:id(role==='tyre'||role==='cap'?'body':'mount')
      mesh.name=partId
      mesh.position.copy(axlePosition)
      const box=mesh.children.length?localBox(mesh):new T.Box3(new T.Vector3(),new T.Vector3())
      const rest=translation(parentId?zero:origin)
      const anchor:Binding={partId,existingPartId,role,wheel,variantId,instanceId:instanceKey(variantId,existingPartId,wheel),
        assembly:'wheelset',slotId:'slot.wheelset',space:'bike',source,parentId,local:[...rest],rest,world:translation(origin),
        pivotLocal:[0,0,0],axisLocal:role==='cap'?[0,-1,0]:[0,0,1],mates:[],dependsOn:parentId?[parentId]:[],
        visibleBox:{min:box.min.clone().add(axlePosition).toArray(),max:box.max.clone().add(axlePosition).toArray()}}
      anchors.push(anchor)
      mesh.userData={anchorId:partId,existingPartId,wheel,variantId,role}
      root.add(mesh)
      units.push({mesh,origin:[...origin],box,id:existingPartId,spin:false,major:[0,0,0],minor:[0,0,0],
        materials:[...new Set(mesh.children.map(m=>(m as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>).material))]})
    }
    const mate=(a:string,b:string)=>{
      const get=(s:string)=>anchors.find(x=>x.partId===id(s))!
      get(a).mates.push(id(b));get(b).mates.push(id(a))
    }
    mate('body','tyre');mate('body','axle')
    if(sealed)mate('cap','body')
    if(qr)for(const k of ['springL','springR','nut'])mate('axle',k)
    // Nominal local vectors only. No progress solver, camera policy or X2 factor.
    function path(role:string,level:Travel['level'],delta:Vec,focus:Travel['focus'],a=0,b=1){
      travel.push({id:id(role),level,delta,phase:[a,b],focus})
    }
    path('mount','assembly',front?[.65,-.32,0]:[-.64,-.3,0],'pair')
    path('tyre','local',[0,0,.76],'pair')
    if(sealed)path('cap','part',[0,-.042,0],'valve')
    // The cap view still isolates the valve. In the whole-bike path a
    // sealed wheel also needs a through-axle extraction track.
    if(qr){
      path('nut','part',[0,0,.125],'hub',0,.35)
      path('springR','part',[0,0,.06],'hub',.23,.52)
      path('springL','part',[0,0,-.06],'hub',.68,1)
    }
    path('axle','part',[0,0,-(2*dims.half+.13)],'hub',qr? .35:0,1)
  }
  const asset:Asset={assetId,lod:'builtin',payload:null,nodes,source,
    surfaces:Object.entries(slots).map(([slot,m])=>({slot,colorLinear:m.color.toArray() as Vec,metalness:m.metalness,roughness:m.roughness,maps:[]})),
    fallbackId:quality==='high'?prefix+'low':'B0/bike'}
  let live=true
  return {asset,root,quality,anchors,travel,hosts,dimensions,units,
    release(){
      if(!live)return
      live=false
      root.removeFromParent()
      release(units)
    }}
}
