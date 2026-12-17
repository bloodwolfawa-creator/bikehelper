// G2 1.0 • non-scale teaching geometry. Scene units only.
// Inputs: G1 seat planes, split gaps and envelope. No inferred hardware standard.
// Adapted from BikeHelper fastener study (angular phase), MIT.
import * as T from 'three'
import {aim, Y, Z, steel, body} from './skeleton.js'

// Choose a visual envelope inside the existing clamp arcs. The far end
// stops within the second lug, with no speculative female thread or anchor.
export const fits = {
  face: {seat:.032, gap:.0026, width:.033, height:.033, round:.004,
    bore:.00445, major:.0040, length:.052, plain:.014, turns:11, head:.0118},
  rear: {seat:.038, gap:.003, width:.036, height:.038, round:.005,
    bore:.0058, major:.0052, length:.062, plain:.016, turns:11, head:.012},
  cap: {bore:.012, major:.0084, length:.056, plain:.014, turns:8, head:.014}
}

export function fitFor(id) {
  if (/^g1\.faceBolt[02][LR]$/.test(id)) return fits.face
  if (/^g1\.rearBolt[12]$/.test(id)) return fits.rear
  if (id==='g1.preload') return fits.cap
  throw Error('Unknown fastener '+id)
}

// Constant axial sections, phase advancing once per visual turn.
// The thread is cut directly into the closed radial profile. The tip and
// bearing face share their boundary circles with the side, without overlaid rings.
export function shaft(f,p,d,spec,low) {
  const {major:r,plain,length,turns}=spec
  const n=low?18:36, steps=turns*(low?6:16)
  const depth=r*.175, tip=depth*1.6
  const position=[],index=[]
  const saturate=t=>Math.max(0,Math.min(1,t))
  function ring(s,radius) {
    const offset=position.length/3
    for(let j=0;j<n;j++){
      const a=Math.PI/2+2*Math.PI*j/n, rho=radius(j/n)
      position.push(rho*Math.cos(a),-s,rho*Math.sin(a))
      if(offset) {
        const i=offset+j,k=offset+(j+1)%n
        index.push(i-n,k-n,i,k-n,k,i)
      }
    }
  }
  ring(0,()=>r)
  for(let i=0;i<=steps;i++) {
    const u=i/steps, cycles=turns*u
    const fade=saturate(Math.min(cycles,turns-cycles)*1.5)
    ring(plain+u*(length-plain-tip),angle=>{
      const phase=cycles-angle
      const flank=saturate((Math.abs(phase-Math.round(phase))-.075)/.32)
      return r-depth*fade*flank
    })
  }
  ring(length,()=>r-depth)
  const end=position.length/3
  position.push(0,-length,0)
  for(let j=0;j<n;j++) index.push(end,end-n+j,end-n+(j+1)%n)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  g.computeVertexNormals()
  g.name='G2.shaft'
  f.add(g,p,steel,aim(Y,d))
}

// Replace each solid G1 pad by an open rounded rectangle. X normal pads
// rotate local X onto -Z. Both pads share the same axis and bore.
export function lug(f,centre,d,spec,low) {
  const {seat,gap,width,height,round,bore}=spec
  const shape=new T.Shape(),x=height/2,y=width/2
  const mid=(seat+gap)/2, depth=seat-gap
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2
    shape.absarc((k===0||k===3?1:-1)*(x-round),(k<2?1:-1)*(y-round),round,a,a+Math.PI/2,false)
  }
  shape.closePath()
  // Negative offset keeps the outer section and minimum aperture fixed.
  const lip=.00065, hole=new T.Path()
  hole.absarc(0,0,bore,0,2*Math.PI,true)
  shape.holes.push(hole)
  const g=new T.ExtrudeGeometry(shape,{depth:depth-2*lip,curveSegments:low?8:16,
    bevelEnabled:true,bevelThickness:lip,bevelSize:lip,bevelOffset:-lip,bevelSegments:low?1:3})
  g.translate(0,0,-depth/2+lip)
  g.name='G2.lug'
  f.add(g,new T.Vector3(...centre).addScaledVector(d,mid).toArray(),body,aim(Z,d))
}

// Same G1 outer wall and length, with an open continuation of the cap
// clearance instead of a solid front face. Works in both fork unit systems.
export function openSteerer(mesh) {
  const {height,radiusTop:r,radialSegments}=mesh.geometry.parameters
  const b=r*(fits.cap.bore/.0335), h=height/2
  const path=[[b,-h],[r,-h],[r,h],[b,h],[b,-h]]
  mesh.geometry.dispose()
  mesh.geometry=new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),radialSegments)
  mesh.geometry.name='G2.steerer'
}
