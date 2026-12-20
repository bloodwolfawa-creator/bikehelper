import {
  BufferGeometry,Float32BufferAttribute,Group,LineBasicMaterial,LineSegments,
  Matrix4 as M,Mesh,MeshBasicMaterial,MeshStandardMaterial,Scene,SphereGeometry,Vector3 as V,
} from "three";
import {roadBar,isRoad} from "../../data/road";
import {HEAD,SEAT,REAR_X,AXLE_Y,mm} from "../../engine/frameDatums";
import type {Body} from "../../v4/integration/body";
import {bb,grip,seatAxis,stemOffset,saddlePoint,skeleton,type RiderFit,type Skeleton} from "./fit";
import {kit,Painter} from "./kit";

const at=(m:M)=>new V().setFromMatrixPosition(m);
const translate=(p:V)=>new M().makeTranslation(p.x,p.y,p.z);
const bars=new V(.89,HEAD[1]+.19,0);
const sideAxis=new V(0,0,1);
function moveSpan(m:M,start:V,end:V,a:V,b:V) {
  // Affine extension parallel to a tube. Keep both ends seated and
  // transverse sections the same size when changing its length.
  const t=end.clone().sub(start),d=b.clone().sub(a).sub(t);
  t.divideScalar(t.lengthSq());
  const move=new M().set(
    1+d.x*t.x,d.x*t.y,d.x*t.z,0,
    d.y*t.x,1+d.y*t.y,d.y*t.z,0,
    d.z*t.x,d.z*t.y,1+d.z*t.z,0,0,0,0,1);
  move.setPosition(a.clone().sub(start.clone().applyMatrix4(move)));
  m.premultiply(move);
}
function orient(part:Mesh,start:V,end:V,w:number,torso=false,width=w){
  const up=end.clone().sub(start),len=up.length();
  up.normalize();
  const dir=new V(-up.y,up.x,0).normalize();
  if(torso)dir.negate();
  const right=new V().crossVectors(dir,up);
  part.quaternion.setFromRotationMatrix(new M().makeBasis(dir,up,right));
  part.position.copy(start);
  part.scale.set(w,len,width);
}
function place(part:Mesh,v:V,s:number,angle=0){
  part.position.copy(v);
  part.scale.setScalar(s);
  part.rotation.set(0,0,angle);
}

function buildPedals(group:Group,material:MeshStandardMaterial){
  return [1,-1].map(side=>{
    const p=new Painter();
    p.line("#7b878f",.018,[0,0,-.11*side],[0,0,0]);
    for(const j of [-1,1]){
      p.box("#25313d",[j*.079,0,0],[.025,.027,.174]);
      p.box("#3d4e5a",[0,0,j*.072],[.16,.029,.025]);
    }
    const plate=p.finish(material,"Pedal platform");
    p.line("#222b34",.027,[0,0,0],[0,1,0]);
    const tip=p.finish(material,"Crank end");
    group.add(plate,tip);
    return {plate,tip};
  });
}
function makeOverlay(parent:Group){
  const group=new Group();
  parent.add(group);
  const line=new LineSegments(new BufferGeometry(),new LineBasicMaterial({
    color:0xffda90,depthTest:false,depthWrite:false,transparent:true,opacity:.94}));
  const points=new Float32BufferAttribute(new Float32Array(6*6),3);
  line.geometry.setAttribute("position",points);
  line.renderOrder=200;line.frustumCulled=false;
  const dots=Array.from({length:8},(_,i)=>{
    const dot=new Mesh(new SphereGeometry(i===7?.049:.034,12,8),new MeshBasicMaterial({
      color:i===7?0xff5b21:0xfff7cf,depthTest:false,depthWrite:false,transparent:true}));
    dot.renderOrder=201;group.add(dot);return dot;
  });
  const gaps=new LineSegments(new BufferGeometry(),new LineBasicMaterial({
    color:0xf14a21,depthTest:false,depthWrite:false,transparent:true}));
  const spans=new Float32BufferAttribute(new Float32Array(2*3*2*3),3);
  gaps.geometry.setAttribute("position",spans);
  gaps.renderOrder=202;gaps.frustumCulled=false;
  group.add(line,gaps);
  return (s:Skeleton,show:boolean)=>{
    group.visible=show;
    if(!show)return;
    const {ankle,knee,hip,shoulder,elbow,hand,foot}=s.sides[0];
    const chain=[foot,ankle,knee,hip,shoulder,elbow,hand,s.metrics.centre];
    dots.forEach((dot,i)=>dot.position.copy(chain[i]));
    for(let i=0;i<6;i++){
      points.setXYZ(i*2,...chain[i].toArray());
      points.setXYZ(i*2+1,...chain[i+1].toArray());
    }
    points.needsUpdate=true;
    let count=0;
    for(const {foot,pedal} of s.sides)if(foot!==pedal&&foot.distanceTo(pedal)>mm(1)){
      spans.setXYZ(count++,foot.x,foot.y,foot.z);
      spans.setXYZ(count++,pedal.x,pedal.y,pedal.z);
      for(const p of [foot,pedal]){
        spans.setXYZ(count++,p.x-.05,p.y,p.z);
        spans.setXYZ(count++,p.x+.05,p.y,p.z);
      }
    }
    gaps.visible=count>0;gaps.geometry.setDrawRange(0,count);spans.needsUpdate=true;
  };
}

export class RiderRig {
  private readonly frame=new Group();
  private readonly figure=new Group();
  private readonly cloth=new MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.035});
  private readonly metal=new MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.28});
  private readonly parts=kit(this.figure,this.cloth);
  private readonly pedals=buildPedals(this.frame,this.metal);
  // First person keeps the forearms and bars visible. Hide the joint
  // guides with the helmet, so no projected markers obscure the road.
  readonly head=new Group();
  private readonly overlay=makeOverlay(this.head);
  private tube?:Mesh;
  private tubeSize=NaN;
  paint="#068b91";
  private tubePaint="";
  private body?:Body;
  private pedalId="";
  private pedalMesh?:Mesh;
  private controls:string[]=[];

  constructor(scene:Scene){
    this.frame.name="V5 / bicycle fit";this.figure.name="V5 / rider";
    this.head.add(this.parts.head);
    this.figure.add(this.head);
    this.frame.matrixAutoUpdate=false;
    this.frame.add(this.figure);
    scene.add(this.frame);
  }

  private mount(body:Body) {
    this.body=body;
    const pedals=body.items.find(item=>item.unit.id==="pedals");
    this.pedalId=pedals?.anchor.partId??"";
    this.pedalMesh=pedals?.unit.mesh instanceof Mesh?pedals.unit.mesh:undefined;
    const ids=new Set(["handlebar_grips","g1.face"]);
    const parents=new Map(body.anchors.map(a=>[a.partId,a.parentId]));
    for(const id of body.order)if(ids.has(parents.get(id)??""))ids.add(id);
    this.controls=Array.from(ids);
  }

  // The suspension needs a raised seat cluster and a split tube to leave
  // space for the rear tyre and for the moving shock behind the rocker.
  private softTube(top:V,size:number){
    if(this.tube&&this.tubeSize===size&&this.tubePaint===this.paint)return;
    this.tubePaint=this.paint;
    if(this.tube){this.tube.removeFromParent();this.tube.geometry.dispose()}
    const p=new Painter();
    for(const k of [-1,1]){
      p.line(this.paint,.034,[bb.x,bb.y,.025*k],[-.313,.942,.067*k],[-.30,1.20,.079*k],
        [-.351,1.255,.103*k],[-.441,1.335,.106*k],[-.463,1.542,.106*k],
        [-.49,1.737,.081*k],[top.x+.063,top.y-.084,.042*k],top.toArray());
    }
    p.egg(this.paint,top.toArray(),[.062,.064,.062]);
    p.line("#283440",.066,[top.x+.018,top.y-.059,0],[top.x+.005,top.y-.02,0]);
    p.line("#bdcdd3",.068,[top.x+.008,top.y-.025,0],[top.x+.006,top.y-.02,0]);
    p.line("#27323f",.019,[top.x-.054,top.y-.055,-.066],[top.x-.054,top.y-.055,.066]);
    for(const k of [-1,1])p.egg("#a9bdc3",[top.x-.054,top.y-.055,k*.068],[.017,.017,.006]);
    this.tube=p.finish(this.metal,"V5 / split seat tube");
    this.frame.add(this.tube);
    this.tubeSize=size;
  }

  private applyFit(world:Map<string,M>,body:Body,f:RiderFit,visible:Set<string>,road:boolean) {
    const matrix=this.frame.matrix;
    matrix.copy(world.get("frame.bottom_bracket_shell")!).multiply(translate(bb.clone().negate()));
    this.frame.matrixWorldNeedsUpdate=true;
    const inverse=matrix.clone().invert();
    const xyz=(p:V)=>p.clone().applyMatrix4(matrix);
    const delta=(v:V)=>xyz(v).sub(at(matrix));
    const adjust=(id:string,p:V)=>world.get(id)?.premultiply(translate(delta(p)));
    const span=(id:string,start:V,end:V,a:V,b:V)=>{
      const part=world.get(id);
      if(part)moveSpan(part,xyz(start),xyz(end),xyz(a),xyz(b));
    };

    const soft=body.selection["slot.rear_frame"]==="full_sus_horst_29";
    const seat=road?bb.clone().addScaledVector(seatAxis,1.425):new V(...SEAT);
    const raised=soft?new V(-.608,1.923,0):seat.clone();
    const cluster=raised.addScaledVector(seatAxis,mm(f.frame));
    const postTop=bb.clone().addScaledVector(seatAxis,road?1.89:
      seat.distanceTo(bb)+seat.distanceTo(new V(-.75,1.965,0)));
    const rear=at(world.get("saddle")!).applyMatrix4(inverse);
    const crown=rear.clone().add(new V(road?.092:.056,road?.049:.052,0));
    const shift=saddlePoint(f).sub(crown);
    const tip=postTop.clone().add(shift).sub(new V(mm(f.offset),0,0));
    for(const id of ["saddle","saddle.shell_rear","saddle.shell_nose","saddle.rail_right","saddle.rail_left"])
      adjust(id,shift);
    span("seatpost.post",seat,postTop,cluster,tip);
    adjust("seatpost.collar",cluster.clone().sub(seat));
    const head=new V(...HEAD);
    span("frame.top_tube",seat,head,cluster,head);
    if(soft){
      visible.delete("frame.seat_tube");
      this.softTube(cluster,f.frame);
    } else {
      span("frame.seat_tube",bb,seat,bb,cluster);
      if(!road){
        for(const side of ["left","right"]){
          const axle=new V(REAR_X,AXLE_Y,side==="left"?-.2:.2);
          span("frame.seatstay_"+side,seat,axle,cluster,axle);
        }
      }
    }
    if(this.tube)this.tube.visible=soft;

    // Extend only the stem beam. Its cap stays on the steering axis while
    // the clamp, levers, paddles and each of their hose outlets move together.
    const bar=world.get("handlebar_grips")!,pivot=world.get("stem")!;
    const move=stemOffset(f),start=at(bar),end=move.clone().applyMatrix4(bar);
    moveSpan(pivot,at(pivot),start,at(pivot),end);
    const offset=translate(end.sub(start));
    this.controls.forEach(id=>world.get(id)?.premultiply(offset));
    const handles=[1,-1].map(k=>grip(f,road,k,roadBar(body.selection)).sub(bars)
      .applyMatrix4(bar).applyMatrix4(inverse));
    visible.delete(this.pedalId);
    const pedal=inverse.multiply(world.get("pedals")!);
    const phase=Math.atan2(pedal.elements[1],pedal.elements[0])-Math.PI/4;
    return {phase,handles};
  }

  update(world:Map<string,M>,body:Body,f:RiderFit,visible:Set<string>,checkReach=false){
    this.frame.visible=true;
    if(body!==this.body)this.mount(body);
    const road=isRoad(body.selection);
    const {phase,handles}=this.applyFit(world,body,f,visible,road);
    // Preserve the left-arm fault from RollingTune. Its rigid V4 pedal
    // mesh no longer draws but still carries the live morph influence.
    const influence=this.pedalMesh?.morphTargetInfluences?.[0]??0;
    const drift=(radius:number,z:number)=>{
      const v=new V(-radius/Math.SQRT2,radius/Math.SQRT2,z+.15);
      const wobble=v.clone().applyAxisAngle(new V(1,0,0),-.09).sub(v);
      wobble.z-=mm(4);
      return wobble.applyAxisAngle(sideAxis,phase+Math.PI/4).multiplyScalar(influence);
    };
    const left=influence?drift(mm(f.crank),-.29):undefined;
    const s=skeleton(f,road,phase,handles,left,checkReach);
    const {parts}=this;
    this.head.visible=true;
    this.figure.visible=f.visible;
    const width=s.scale*Math.pow(f.mass/70,.18);
    place(parts.pelvis,s.hips,width);
    orient(parts.chest,s.hips,s.upper,width,true,f.shoulder/40);
    orient(parts.neck,s.upper,s.head,width);
    place(parts.head,s.head,s.scale,-.11);
    s.sides.forEach((v,i)=>{
      const limb=parts.limbs[i];
      orient(limb.arm,v.shoulder,v.elbow,width);
      orient(limb.forearm,v.elbow,v.hand,width);
      place(limb.hand,v.hand,s.scale);
      if(road)limb.hand.rotateY(-Math.PI/2);
      orient(limb.thigh,v.hip,v.knee,width);
      orient(limb.shin,v.knee,v.ankle,width);
      place(limb.shoe,v.foot,s.scale,v.shoe);
      const {plate,tip}=this.pedals[i];
      place(plate,v.pedal,1,v.shoe);
      const end=v.pedal.clone().setZ(v.side*.18);
      const old=bb.clone().add(new V(.23,-.23,0).applyAxisAngle(sideAxis,phase+Math.PI/4)
        .multiplyScalar(v.side)).setZ(end.z);
      if(left&&i===1){
        end.z+=left.z;
        old.add(drift(.23*Math.SQRT2,-.18));
      }
      orient(tip,old,end,1);
    });
    this.overlay(s,f.joints);
    const {metrics}=s;
    for(const point of [metrics.eye,metrics.lookAt,metrics.centre])point.applyMatrix4(this.frame.matrix);
    return metrics;
  }
  hide(){this.figure.visible=false}
  // The fit rig substitutes the seat tube and pedals as well as the rider.
  // Disassembly uses the authored pieces with their own extraction tracks.
  // Use the live fitted pedal including the crank length and any left-arm play.
  pedalPoint(out:V,left:boolean){
    return out.copy(this.pedals[left?1:0].plate.position).applyMatrix4(this.frame.matrix);
  }
  hideFit(){this.frame.visible=false}
  dispose(){
    this.frame.removeFromParent();
    this.frame.traverse(object=>{
      if(object instanceof Mesh||object instanceof LineSegments){
        object.geometry.dispose();
        if(object.material!==this.cloth&&object.material!==this.metal)object.material.dispose();
      }
    });
    this.cloth.dispose();this.metal.dispose();
  }
}
