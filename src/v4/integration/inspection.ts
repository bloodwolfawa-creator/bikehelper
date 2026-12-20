import { Box3, DoubleSide, Material, Matrix4, Mesh, Plane, Vector3, type Object3D } from "three";
import type { Bike } from "./Bike";
import type { Body } from "./body";
import { bolts } from "./plan";

type Mode = "hidden" | "glass" | "section" | "apart";
type Change = { [K in Mode]?: number };
type State = Map<string, Change>;
export type InspectSnapshot={labelled:boolean;data:State;stack:State[]};
type Target = { anchor:string; root:Object3D };
const bolt = (id:string) => bolts.has(id) || id.includes("/bolt-");
const plane = new Plane(new Vector3(0,0,-1),0);

// A per-scene layer. Never edit geometry buffers or borrowed materials.
// Changes are absolute, so scrubbing and undo cannot accumulate transforms.
export class Inspection {
  private stack:State[]=[];
  private data:State=new Map();
  private roots=new Map<string,Target[]>();
  private copies=new Map<string,Material>();
  private byId=new Map<string,string>();
  private paths=new Map<string,Vector3>();
  private parents=new Map<string,string>();
  private mates=new Map<string,string[]>();
  private labels?:HTMLDivElement;
  private partNames=new Map<string,string>();
  private targets:string[]=[];
  labelled=false;
  snapshot():InspectSnapshot{
    return {labelled:this.labelled,data:new Map(this.data),stack:this.stack.slice()};
  }
  restore(saved:InspectSnapshot){
    const filter=(state:State)=>new Map([...state].filter(([id])=>this.canEdit(id)));
    this.labelled=saved.labelled;
    this.data=filter(saved.data);
    this.stack=saved.stack.map(filter);
  }
  get changed(){return this.data.size>0}
  get canUndo(){return !!this.stack.length}
  get detached(){return [...this.data.values()].some(v=>v.apart)}
  get ids(){return [...this.data.keys()]}
  get(id:string){return this.data.get(id)??{}}
  of(id:string){return this.byId.get(id)??id}
  name(id:string){return this.partNames.get(this.of(id))??"关联件"}
  linked(id:string) {
    const anchor=this.roots.get(id)?.[0]?.anchor;
    const parent=anchor && this.parents.get(anchor);
    return parent && this.of(parent)!==id ? this.partNames.get(this.of(parent)) : undefined;
  }
  connection(part:string){
    const id=this.of(part);
    const names=[...new Set((this.mates.get(id)??[]).map(m=>this.of(m)).filter(m=>m!==id)
      .map(m=>this.partNames.get(m)).filter(Boolean))].slice(0,4);
    return names.length?"相邻配合件 · "+names.join("、"):"";
  }
  mount(b:Bike,body:Body){
    this.dispose();
    this.reset();
    this.partNames=new Map(b.parts.map(p=>[p.partId,p.nameZh]));
    const register=(id:string,anchor:string,root:Object3D)=>{
      const list=this.roots.get(id)??[];
      list.push({anchor,root});
      this.roots.set(id,list);
      this.byId.set(anchor,id);
    };
    for(const u of b.model.units)if(!u.id.startsWith("brake_levers"))register(u.id,u.id,u.mesh);
    for(const {unit,anchor,part} of body.items)register(part.partId,anchor.partId,unit.mesh);
    // Selection uses both catalogue IDs and the per-wheel/side instance IDs.
    // Resolve a catalogue alias to its visible geometry, never the invisible mount.
    for(const p of b.parts){
      const wheel=body.findWheel(p.partId);
      if(wheel&&wheel.partId!==p.partId)this.byId.set(p.partId,wheel.partId);
    }
    if(body.frameId!=="frame_main")this.byId.set("frame_main",body.frameId);
    for(const a of body.anchors) {
      if(a.parentId)this.parents.set(a.partId,a.parentId);
      const id=this.of(a.partId);
      this.mates.set(id,[...this.mates.get(id)??[],...a.mates]);
      const track=body.brake.brakes.travel.find(t=>t.id===a.partId)??
        body.wheels.travel.find(t=>t.id===a.partId&&t.level!=="assembly");
      const screw=bolts.get(id);
      const axis=new Vector3(...a.axisLocal).transformDirection(new Matrix4().fromArray(a.world));
      const vector=screw?new Vector3(...screw.axis as [number,number,number]).multiplyScalar(screw.preview):
        track?new Vector3(...track.delta):
        a.partId.includes("/bolt-")?new Vector3(0,0,-.066):axis.multiplyScalar(.14);
      if(!this.paths.has(id) && a.partId!==body.rearHost && id!==body.frameId && id!=="frame_main" &&
        !id.startsWith("chain_") && !id.endsWith("/mount"))this.paths.set(id,vector);
    }
    const candidates=["saddle","handlebar_grips","rear_derailleur","crankset_1x","crankset_2x","suspension_fork","brake_rotor_front","cassette","cassette_12s"];
    this.targets=candidates.filter(id=>this.roots.has(id));
    for(const w of body.wheels.anchors){
      if(w.role==="body")this.targets.push(w.partId);
      if(w.role==="mount")this.paths.delete(w.partId);
    }
    const layer=document.createElement("div");
    layer.className="iv-labels";
    layer.setAttribute("role","group");
    layer.setAttribute("aria-label","分件标注");
    b.canvas.parentElement?.appendChild(layer);
    this.labels=layer;
  }
  private releaseCopies(){
    this.copies.forEach(c=>c.dispose());
    this.copies.clear();
  }
  dispose(){
    this.releaseCopies();
    this.roots.clear();this.byId.clear();this.parents.clear();this.paths.clear();this.mates.clear();
    this.labels?.remove();this.labels=undefined;
  }
  reset(){this.stack=[];this.data.clear();this.labelled=false;this.releaseCopies()}
  undo(){this.data=this.stack.pop()??this.data;this.releaseCopies()}
  canEdit(id:string){return this.roots.has(id)}
  reason(id:string){
    if(!this.paths.has(id))return "该件保留为基准，或缺少独立退出轴。";
    for(const [child,parent] of this.parents){
      // Internal anchors of one selectable part move back as a unit.
      if(this.of(child)===this.of(parent))continue;
      if(this.of(parent)===id && bolt(child) && !this.get(this.of(child)).apart)
        return "先移出"+this.name(child)+"，再观察母件。";
      if(this.of(child)===id && this.get(this.of(parent)).apart && this.get(id).apart)
        return "请先回装"+this.name(parent)+"。";
    }
    return "";
  }
  set(id:string,mode:Mode,n:number,record=true){
    if(!this.canEdit(id) || (mode==="apart" && this.reason(id)))return;
    if(record){this.stack.push(this.data);if(this.stack.length>40)this.stack.shift()}
    const next={...this.get(id),[mode]:n};
    this.data=new Map(this.data);
    if(Object.values(next).some(Boolean))this.data.set(id,next);
    else this.data.delete(id);
    this.releaseCopies();
  }
  // Move rigid children with their parent, stopping at separately extracted parts.
  shift(world:ReadonlyMap<string,Matrix4>){
    if(!this.detached)return;
    for(const [key,m] of world){
      let anchor:string|undefined=key;
      while(anchor){
        const id=this.of(anchor),amount=this.get(id).apart,axis=this.paths.get(id);
        if(amount && axis){
          const d=axis.clone().multiplyScalar(amount);
          m.elements[12]+=d.x;m.elements[13]+=d.y;m.elements[14]+=d.z;
          break;
        }
        anchor=this.parents.get(anchor);
      }
    }
  }
  private annotate(b:Bike){
    const layer=this.labels;
    if(!layer)return;
    const ids=this.labelled ? [...new Set([this.of(b.selected),...this.targets])].filter(Boolean):[];
    const {width,height}=b.layout.canvas;
    const occupied:{x:number;y:number}[]=[];
    let n=0;
    for(const id of ids){
      const root=this.roots.get(id)?.find(t=>t.root.visible)?.root;
      if(!root || !this.partNames.has(id) || n>=(width<550?3:6))continue;
      const v=new Box3().setFromObject(root).getCenter(new Vector3()).project(b.camera);
      if(Math.abs(v.x)>1||Math.abs(v.y)>1||Math.abs(v.z)>1)continue;
      const x=(v.x+1)*width/2,y=(1-v.y)*height/2;
      const left=Math.min(width-136,Math.max(6,x+(v.x>0?-126:10)));
      const top=[y-56,y+20,y-92,y+56,y+96,y-132].find(t=>t>(width<=610&&height>400?92:height<400?52:72)&&t<height-(height<400?80:102)&&
        !occupied.some(o=>Math.abs(o.x-left)<135&&Math.abs(o.y-t)<33));
      if(top===undefined)continue;
      occupied.push({x:left,y:top});
      let tag=layer.children[n++] as HTMLElement;
      if(!tag){
        tag=document.createElement("span");
        const label=document.createElement("button");
        label.onclick=()=>b.select(label.dataset.part);
        tag.append(document.createElement("i"),label);layer.append(tag);
      }
      const label=tag.lastElementChild as HTMLButtonElement;
      if(label.dataset.part!==id){
        label.dataset.part=id;
        label.textContent=this.name(id);
        label.setAttribute("aria-label","定位"+label.textContent);
      }
      tag.style.transform="translate("+left+"px,"+top+"px)";
      const dx=x-left-55,dy=y-top-14;
      const line=tag.firstElementChild as HTMLElement;
      line.style.width=Math.hypot(dx,dy)+"px";
      line.style.transform="rotate("+Math.atan2(dy,dx)+"rad)";
    }
    while(layer.children.length>n)layer.lastElementChild!.remove();
  }
  draw(b:Bike,render:()=>void){
    const restore:(()=>void)[]=[];
    const prior=b.renderer.localClippingEnabled;
    try{
      for(const [id,change] of this.data){
        for(const {root} of this.roots.get(id)??[]){
          if(!root.visible)continue;
          if(change.hidden){root.visible=false;restore.push(()=>{root.visible=true});continue}
          if(!change.glass&&!change.section)continue;
          const box=change.section?new Box3().setFromObject(root):undefined;
          const cut=box?plane.clone():undefined;
          if(cut&&box){
            b.renderer.localClippingEnabled=true;
            cut.constant=box.min.z+(box.max.z-box.min.z)*change.section!/100;
          }
          root.traverse(o=>{
            if(!(o instanceof Mesh))return;
            const source=o.material;
            function adapt(this:Inspection,m:Material){
              const key=id+"/"+m.uuid;
              let c=this.copies.get(key);
              if(!c){
                c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;
                this.copies.set(key,c);
              }
              if(change.glass){c.transparent=true;c.depthWrite=false;c.opacity=.23}
              if(cut){c.clippingPlanes=[cut];c.side=DoubleSide}
              return c;
            }
            o.material=Array.isArray(source)?source.map(m=>adapt.call(this,m)):adapt.call(this,source);
            restore.push(()=>{o.material=source});
          });
        }
      }
      render();
      this.annotate(b);
    } finally {
      for(const fn of restore)fn();
      b.renderer.localClippingEnabled=prior;
    }
  }
}
