import * as T from "three";
import {black,grey,gun,silver,tau,type Node} from "../design/art";
import {insert} from "../design/lines";
import type {Bicycle} from "../design/bicycle";
import type {Lead,RouteChoice} from "./routing";

// Approximate the loose centre line by a constant-pitch service loop.
// Use millimetres of arc length as the parameter on all three pieces.
// Straight tails are tangent to the helix; the tube cannot intersect
// its neighbour. The origin of the press stays at the end face.
class Loop extends T.Curve<T.Vector3>{
  readonly radius=91;
  readonly climb=9/tau;
  readonly unit=Math.hypot(this.radius,this.climb);
  readonly tail=58;
  constructor(readonly mm:number){super()}
  getPoint(t:number,p=new T.Vector3()){
    const s=(t-1)*this.mm+this.tail;
    const a=Math.max(this.tail*2-this.mm,Math.min(0,s))/this.unit;
    const cos=Math.cos(a),sin=Math.sin(a),u=this.radius*(s/this.unit-a);
    return p.set(this.radius*sin+u*cos,this.radius*cos-u*sin,s*this.climb/this.unit);
  }
  getUtoTmapping(u:number){return u}
}

type LooseKey=Lead|"dropWire";
export function leadLengths(m:Bicycle){
  const stock=new Map<LooseKey,number>();
  const keys:LooseKey[]=[...m.loom.tips.keys()];
  if(m.items.has("dropWire"))keys.push("dropWire");
  for(const id of keys){
    const body=m.items.get(id)!;
    let length=0;
    body.traverse(o=>{
      if(o instanceof T.Mesh&&o.name==="hose"){
        const path=o.userData.centreline as T.Curve<T.Vector3>;
        path.updateArcLengths();length+=path.getLength();
      }
    });
    if(m.d.bars==="drop")length+=Math.hypot(m.d.bar/2-95,62);
    stock.set(id,Math.round(length));
  }
  return stock;
}
const z=new T.Vector3(0,0,1);
export class LooseLead{
  readonly root:Node;
  readonly end:Node;
  readonly start:Node;
  private insert:Node;
  private strand:Node;
  private sleeve:T.Mesh;
  private key="";
  private stock:Map<LooseKey,number>;
  constructor(private m:Bicycle){
    this.stock=leadLengths(m);
    const root=this.root=m.group(m.root,m.g.bb[0],343,72);
    root.visible=false;
    this.end=m.group(root);this.start=m.group(root);
    this.insert=insert(m,this.end);
    this.strand=m.group(this.end);
    m.rod(this.strand,silver,[0,0,-4],[0,0,54],.88,10);
    m.disk(this.strand,grey,[0,0,50],1.55,8,12);
    m.washer(this.start,gun,[0,0,3],3.21,1.46,10,20);
    this.sleeve=m.mesh(root,new T.BufferGeometry(),black,[0,0,0]);
  }
  set(id:LooseKey,choice:Pick<RouteChoice,"trim"|"fitted">){
    const fluid=id.endsWith("Hose")&&!this.m.frontWheel.cable;
    const length=(this.stock.get(id)??0)-choice.trim;
    this.root.visible=true;this.root.userData.part=id;
    this.insert.visible=fluid&&choice.fitted;this.strand.visible=!fluid;
    if(this.key===id+"/"+length)return;
    this.key=id+"/"+length;
    const path=new Loop(length);
    this.sleeve.geometry.dispose();
    this.sleeve.geometry=new T.TubeGeometry(path,Math.ceil(length/5),id.endsWith("Hose")?2.55:2.05,12);
    for(const [i,end] of [this.start,this.end].entries()){
      path.getPoint(i,end.position);
      end.quaternion.setFromUnitVectors(z,path.getTangent(i));
    }
  }
  dispose(){this.sleeve.geometry.dispose();this.root.removeFromParent()}
}
