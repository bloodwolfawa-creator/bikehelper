import * as T from 'three'
import { CROWN, U, Z, v, axis, at, clamp, adapter, support } from './skeleton'
import { stem, bars, headset } from './parts'
import { openSteerer } from './fasteners.js'
import { makeFork } from './fork'
import { FRONT_AXLE, forkLeg } from '../../../engine/frameDatums'

// One educational part can own several render surfaces. Keep provenance separate
// from ownership: a crown race follows the fork but remains a schematic ring.
export function sculpt(low, variant, road=false, barWidth=400) {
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
  bars(layer,road,low,barWidth)
  tag('cap')
  support(sink)

  const seat = .0546
  {
    const root = makeFork(low,variant,road)
    root.updateMatrixWorld(true)
    const meshes = []
    root.traverse(m => { if(m.isMesh) meshes.push(m) })
    const legAxis = v(CROWN).sub(v(FRONT_AXLE)).normalize()
    const legParts = {
      'axle end':['leg',.283], blade:['leg',.283],
      'preload dial':['preload',-.025], 'dial lobe':['preload',-.025],
      'dial register':['preload',-.025], 'dial pointer':['preload',-.025],
      'cap plug':['plug',-.025], 'cap hex':['plug',-.025],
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
