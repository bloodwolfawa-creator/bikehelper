import * as T from 'three'
import { CROWN, U, Z, v, axis, at, clamp, adapter, support } from './skeleton'
import { stem, bars, headset } from './parts'
import { openSteerer } from './fasteners.js'
import { makeFork } from './fork'
import { FRONT_AXLE, forkLeg } from '../../../engine/frameDatums'

// One educational part can own several render surfaces. Keep provenance separate
// from ownership: a crown race follows the fork but remains a schematic ring.
// Only the portion of the old crown under the stack is relevant. Clip
// triangles laterally: B0's crossbar can span the whole width without
// a single vertex in the central strip. Outboard knobs must not lift it.
function crownHeight(geometry) {
  const p=geometry.attributes.position, ix=geometry.index
  const base=v(CROWN), width=.084
  const vertex=i=>new T.Vector3().fromBufferAttribute(p,ix?ix.getX(i):i).sub(base)
  let top=-Infinity
  for(let i=0;i<(ix?.count??p.count);i+=3){
    const tri=[vertex(i),vertex(i+1),vertex(i+2)]
    for(let j=0;j<3;j++){
      const a=tri[j], b=tri[(j+1)%3]
      if(Math.abs(a.z)<=width) top=Math.max(top,a.dot(U))
      for(const edge of [-width,width]){
        if((a.z-edge)*(b.z-edge)<0){
          const t=(edge-a.z)/(b.z-a.z)
          top=Math.max(top,a.clone().lerp(b,t).dot(U))
        }
      }
    }
  }
  if(!Number.isFinite(top))throw Error('No B0 crown in seat region')
  return top
}

export function sculpt(low, legacy) {
  const pieces = new Map()
  const put = (id, mesh, pivot, axis = U) => {
    if (!pieces.has(id)) pieces.set(id, { meshes: [], pivot, axis: axis.toArray() })
    pieces.get(id).meshes.push(mesh)
  }
  const fixed = {
    stem: axis(.133), back: axis(.133), face: clamp, cap: axis(.186),
    preload: axis(.198), bar: clamp, upper: axis(-.003)
  }
  let key, anchor, direction
  function tag(id, point = fixed[id], normal = id === 'bar' || id === 'face' ? Z : U) {
    key = id; anchor = point; direction = normal
  }
  const sink = { add: mesh => put(key, mesh, anchor, direction) }
  const layer = adapter(sink, low)
  stem(layer, tag, low)
  tag('bar')
  bars(layer)
  tag('cap')
  support(sink)

  let seat = .0546
  if (legacy) {
    // Retain both B0 alternatives byte-for-byte. Use their actual support
    // envelope instead of sinking a Judy-specific ring into the old crown.
    seat = crownHeight(legacy.geometry)
    put('fork', legacy, CROWN)
    // Keep the steerer separate from the old solid crown.
    tag('steerer',at(CROWN,U,seat))
    layer('body').rod(anchor,axis(.186),.0335,'#344151',undefined,48)
  } else {
    const root = makeFork(low)
    root.updateMatrixWorld(true)
    const meshes = []
    root.traverse(m => { if(m.isMesh) meshes.push(m) })
    const legAxis = v(CROWN).sub(v(FRONT_AXLE)).normalize()
    const legParts = {
      stanchion:['upperTube',.072], lower:['leg',.283], wiper:['wiper',.283],
      garter:['wiper',.283], seat:['seat',-.020],
      adjuster:['dial',-.025], 'blue inlay':['dial',-.025], centre:['dial',-.025],
      retainer:['retainer',-.040], 'air cover':['air',-.025], 'air cover grip':['air',-.025]
    }
    for(const mesh of meshes){
      const sign = Math.sign(mesh.parent.position.z)
      const spec = legParts[mesh.name]
      mesh.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale)
      mesh.removeFromParent()
      if(spec) {
        const [name, distance] = spec
        put(name+(sign>0?'R':'L'),mesh,forkLeg(sign,distance),legAxis)
      } else if(mesh.name==='arch') put('arch',mesh,forkLeg(0,.292),legAxis)
      else if(mesh.name==='steerer') put('steerer',mesh,at(CROWN,U,seat))
      else if(mesh.name==='crown') put('fork',mesh,CROWN)
      else throw Error('Unknown fork surface '+mesh.name)
    }
  }
  openSteerer(pieces.get("steerer").meshes[0])
  headset(layer, tag, seat)
  return {pieces,seat}
}
