import type { Mesh } from 'three'
import type { Vec3 } from '../../../data/schema'
export function sculpt(low:boolean, variant?:string, road?:boolean, barWidth?:number): {
  pieces: Map<string, { meshes:Mesh[], pivot:Vec3, axis:Vec3 }>
  seat:number
}
