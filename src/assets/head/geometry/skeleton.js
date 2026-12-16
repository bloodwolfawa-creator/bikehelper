// Adapted from BikeHelper head and fork studies, MIT. See LICENSE.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
export const v=p=>new T.Vector3(...p)
import {HEAD,CROWN,FORK_LENGTH} from '../../../engine/frameDatums'
export {HEAD,CROWN,FORK_LENGTH}
export const cy=CROWN[1]
export const H=HEAD[1], U=v(HEAD).sub(v(CROWN)).normalize(), X=v([1,0,0]), Y=v([0,1,0]), Z=v([0,0,1])
export const clamp=[.89,H+.19,0], body='#657688', chamfer='#99abba', steel='#bac9d3', dark='#344151', recess='#141d26'
export const at=(p,d,t)=>v(p).addScaledVector(d,t).toArray(),axis=t=>at(HEAD,U,t)
export const aim=(from,to)=>new T.Quaternion().setFromUnitVectors(from,to)
const coats={body:[.68,.33],steel:[.84,.235],rubber:[.035,.73],blue:[.62,.29]}
export function adapter(group,low=false){
  // Reconstruct L1 drawing API locally, preserve its coordinates and profiles.
  return key=>{
    const add=(g,p,c,q)=>{
      const [metalness,roughness]=coats[key]??[]
      const mesh=new T.Mesh(g,key==="tube"?new T.MeshStandardMaterial({color:c,metalness:.55,roughness:.34}):new T.MeshPhysicalMaterial({color:c,metalness,roughness,clearcoat:key==='rubber'?0:.12,envMapIntensity:1.33}))
      mesh.position.copy(v(p)); if(q)mesh.quaternion.copy(q)
      group.add(mesh)
    }
    const place=(g,a,b)=>add.bind(null,g,v(a).lerp(v(b),.5).toArray())
    const dir=(a,b)=>v(b).sub(v(a))
    return {add,
      rod(a,b,r,c,r2=r,n=24){const d=dir(a,b);place(new T.CylinderGeometry(r2,r,d.length(),n),a,b)(c,aim(Y,d.normalize()))},
      beam(a,b,w,h,c,r){const d=dir(a,b);place(new RoundedBoxGeometry(d.length(),w,h,low?1:3,r),a,b)(c,aim(X,d.normalize()))},
      cable(points,r,c,n=32){add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)),low?14:n,r,low?10:18),[0,0,0],c)}
    }
  }
}
export function support(group){
  // Plain non-scale envelope for the L1 head tube and the turned cap fixture.
  const path=[[.012,0],[.05,0],[.051,.003],[.049,.006],[.038,.010],[.026,.012],[.015,.012],[.012,.009],[.012,0]]
  const cap=new T.Mesh(new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),36),new T.MeshStandardMaterial({color:new T.Color(.19,.255,.32),metalness:.88,roughness:.23}))
  cap.position.copy(v(axis(.186)));cap.quaternion.copy(aim(Y,U));group.add(cap)
}
