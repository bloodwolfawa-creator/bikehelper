import {Box3,Matrix4 as M,Mesh,MeshStandardMaterial,Scene,Vector3 as V} from "three";
import {AXLE_Y,BB,HEAD,REAR_X,SEAT,mm} from "../../engine/frameDatums";
import type {Bike} from "../../v4/integration/Bike";
import type {Frame} from "../physics";
import {bb,seatAxis,type RiderFit} from "../rider/fit";
import {isRoad,roadBar} from "../../data/road";
import {Detail,type XYZ,bars,bottle,guard,lamp,ink,gun,tape,rubber,alloy} from "./hardware";
import {carrier,handleBag,pannier,seatBag,trunk,tubeBag} from "./baggage";
import {forkPack,frontBasket,rearPouch} from "./carriers";
import {catalogue,mounted,option,swatches,offset,rackGeometry,type Loadout,type Mount} from "./catalog";
import {quick,soft,type Plan} from "./plans";

const position=(x:number,y:number,z=0,a=0)=>new M().makeRotationZ(a).setPosition(x,y,z);
const seatAngle=Math.atan2(seatAxis.y,seatAxis.x)-Math.PI/2;
const down=new V(...HEAD).sub(bb).normalize();
const topAngle=Math.atan2(down.y,down.x);
const baseOffset=position(-BB[0],-BB[1]);
export const extraId=(k:Mount)=>"gear."+k;
export function extraKey(id:string){
  const key=id.slice(5);
  return id.startsWith("gear.")&&Object.hasOwn(catalogue,key)?key as Mount:undefined;
}
type Mounting="frame"|"saddle"|"post"|"bar"|"rear"|"front"|"top"|"swing";
type Part={k:Mount;mesh:Mesh;box:Box3;local:M;anchor:Mounting};
function build(k:Mount,plan:Plan,material:MeshStandardMaterial,r:number,shop:boolean){
  const {kit,slots}=plan;
  const c=swatches[kit.colors?.[k]??kit.color][1],id=kit.parts[k]!,p=new Detail();
  const road=isRoad(slots),suspended=slots["slot.rear_frame"]===soft;
  const full=(kit.cargo[k]??0)/(option(k,id)?.capacity||1);
  const beam=kit.parts.rack==="beam",rearMount=suspended&&!beam;
  const {lift,aft}=rackGeometry(suspended,beam);
  const height=r+lift+mm(offset(kit,"rack"));
  const deck=height+AXLE_Y;
  const postY=beam?road?2.066:suspended&&!shop?2.052:1.797:road?1.95:1.638;
  const post:XYZ=[bb.x+(postY-bb.y)*seatAxis.x/seatAxis.y-REAR_X+aft,postY-deck,0];
  const delta=mm(offset(kit,k));
  const rackOrigin=(x=0,y=0)=>position((rearMount?0:REAR_X)-aft+x,(rearMount?height:deck)+y);
  const rackAnchor=rearMount?"swing":"frame";
  let anchor:Mounting="frame",local=new M();
  switch(k){
    case "rack":case "deck":case "left":case "right":
      anchor=rackAnchor;
      local=rackOrigin(k==="rack"?0:delta);
      if(k==="rack")carrier(p,beam,height,post,slots["slot.wheelset"]===quick,rearMount?aft:0);
      else if(k==="deck")trunk(p,id==="basket",c,full);
      else pannier(p,k==="right"?1:-1,id==="large",c,full);
      break;
    case "saddle":
      if(kit.parts.rack){
        anchor=rackAnchor;local=rackOrigin(-.484,-.039);
        rearPouch(p,id==="roll",c,full);
      }else{
        anchor="saddle";local=position(-.035,.022);
        seatBag(p,id==="roll",c,full,suspended);
      }
      break;
    case "tail":{
      const bag=kit.parts.saddle;
      if(kit.parts.rack){
        anchor=rackAnchor;
        local=rackOrigin(bag==="roll"?-.794:bag?-.69:-.48,bag?-.115:-.056);
      }else if(bag){
        anchor="saddle";
        const w=bag==="roll"?.573+.105*(kit.cargo.saddle??0)/2.5:.312;
        local=suspended?position(bag==="roll"?-.577:-.342,-.049):position(-w-.103,bag==="roll"?-.119:-.08);
      }else{
        const drop=suspended?.109:.187;
        const x=(road?.092:.056)-(drop+(road?.049:.052))*seatAxis.x/seatAxis.y;
        anchor="post";local=position(x-.043,-drop);
        p.ring(ink,[.043,0,0],.057,.013,"y");
      }
      lamp(p,false,id==="wide");break;
    }
    case "forkLeft":case "forkRight":{
      const theta=road?.294:.352;
      anchor="front";local=position(0,0,(road?.281:.32)*(k==="forkLeft"?-1:1),theta).multiply(position(0,.228+delta));
      forkPack(p,k==="forkLeft"?-1:1,id,c,full,road);
      break;
    }
    case "bottle":case "reserve":{
      const lower=k==="bottle",axis=lower?down:seatAxis;
      const tight=kit.parts.triangle==="half";
      const d=lower?.464:.264,side=lower?.176:-.172;
      const v=bb.clone().addScaledVector(axis,d).add(new V(-axis.y,axis.x,0).multiplyScalar(side));
      const z=lower?tight&&id==="large"?.147:0:suspended||tight?-.155:0;
      local=position(v.x,v.y,z,lower?topAngle-Math.PI/2:seatAngle);
      if(!lower)local.multiply(new M().makeRotationY(Math.PI));
      if(z){
        const shift=lower?-z:z;
        for(const y of [.058,.227]){
          const foot=suspended&&!lower?y*.35:y;
          p.pin(gun,.016,[suspended&&!lower?.078:.114,foot,shift],[.083,y,0]);
        }
      }
      bottle(p,id==="large",!!z||!lower||!road,c,full);break;
    }
    case "top":case "triangle":{
      anchor="top";
      const onTop=k==="top";
      local=position(onTop?-.203+delta:-.345,onTop?-.033:-.133);
      tubeBag(p,onTop,id==="long"||id==="half",c,full);
      if(!onTop&&suspended)local.scale(new V(id==="half"?.93:1,.76,1));
      break;
    }
    case "frontGuard":case "rearGuard":
      anchor=k==="frontGuard"?"front":suspended?"swing":"rear";
      guard(p,k==="frontGuard",id==="short",r,!road);break;
    case "stand":
      if(suspended){
        anchor="swing";local=position(-REAR_X,-AXLE_Y+.21,-.062,.02);
        p.line(ink,.021,[-.784,.775,-.185],[-.82,.825,-.161],[-.88,.913,-.116]);
        p.lug([-.88,.913,-.116],-1);
      }
      p.round(ink,[-.784,.775,-.181],[.178,.067,.078],.015,-.15);
      p.lug([-.754,.773,-.22],-1);
      p.pin(gun,.021,[-.78,.751,-.21],[-1.118,.697,-.228]);
      p.pin(alloy,.014,[-1.08,.702,-.23],[-1.37,.663,-.235]);
      p.round(rubber,[-1.395,.66,-.233],[.085,.053,.066],.012,-.145);
      break;
    case "extension":anchor="bar";bars(p,id==="aero",road?roadBar(slots):0);break;
    case "front":{
      const out=kit.parts.extension==="aero";
      anchor="bar";
      if(id==="basket")frontBasket(p,c,full,out,!road);
      else{
        local=position(0,out?-.047:0);
        handleBag(p,id==="roll",c,full,!road,out);
      }
      break;
    }
    case "head":
      anchor="bar";local=position(-.011,.016,.244+delta);
      lamp(p,true,id==="twin");break;
    case "bell":
      anchor="bar";local=position(-.015,.012,-.244+delta);
      p.ring(ink,[0,0,0]);p.pin(gun,.018,[0,.012,0],[0,.058,0]);
      p.egg(id==="brass"?"#e7ae43":gun,[0,.069,0],[.058,.038,.058]);
      p.egg(ink,[0,.102,0],[.012,.009,.012]);
      p.pin(ink,.009,[-.016,.04,0],[-.086,.048,0]);p.egg(rubber,[-.086,.051,0],[.022,.015,.027]);
      break;
    case "mirror":{
      anchor="bar";const sign=id==="left"?-1:1,z=road?.502+mm((roadBar(slots)-400)/2):.638;
      const horn=kit.parts.extension==="horn"&&!road;
      const from:XYZ=road?[-.05,-.272,z*sign]:[-.109,.05,(horn?.448:z)*sign];
      const end:XYZ=[horn?-.243:-.114,.194,(z+.188)*sign];
      if(horn)p.ring(gun,from,.041);
      p.line(gun,.014,from,[horn?-.253:-.136,road?-.19:.083,(z+.128)*sign],end);
      p.egg(ink,end,[.035,.094,.104]);
      p.egg("#a3c7db",[end[0]-.015,end[1],end[2]],[.025,.084,.094]);
      p.pin(tape,.007,[-.151,.173,end[2]],[-.151,.226,end[2]+.047]);
      break;
    }
  }
  const mesh=p.finish(material,extraId(k));
  mesh.matrixAutoUpdate=false;
  mesh.geometry.computeBoundingBox();
  return {k,mesh,local,anchor,box:mesh.geometry.boundingBox!};
}

// Bind to the solved pose, never to the spinning wheel axes. The same mesh
// and bounds are used for the ride, point selection and assembly exercises.
export class Equipment {
  private material=new MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.15});
  private parts:Part[]=[];
  readonly previewParts=new Map<Mount,Part>();
  private ghost=new MeshStandardMaterial({color:0x19eed2,transparent:true,opacity:.44,depthWrite:false,roughness:.7});
  preview(options:{k:Mount;plan:Plan}[]=[]){
    for(const {mesh} of this.previewParts.values()){
      mesh.removeFromParent();mesh.geometry.dispose();
    }
    this.previewParts.clear();
    for(const {k,plan} of options){
      const part=build(k,plan,this.ghost,this.bike.body!.ground.rear.radius,false);
      part.mesh.name="preview."+k;
      part.mesh.raycast=()=>{};
      this.scene.add(part.mesh);this.previewParts.set(k,part);
    }
  }
  private roots={frame:new M(),bar:new M(),saddle:new M(),post:new M(),rear:new M(),swing:new M(),front:new M(),top:new M()};
  private v=new V();
  private kit?:Loadout;
  private seat?:V;
  private body?:Bike["body"];
  private cache=new Map<Mount,{token:string;row:Part}>();
  constructor(private scene:Scene,private bike:Bike,private shop:boolean){}
  sync(plan?:Plan){
    const b=this.bike.body!;
    if(plan?.kit===this.kit&&this.body===b)return;
    if(!plan||this.body!==b)this.clear();
    this.body=b;this.kit=plan?.kit;
    if(!plan)return;
    const {slots:s,kit}=plan;
    const parts:Part[]=[];
    // Dragging a weight slider only rebuilds the bag that changes shape.
    // Preserve the other vertex buffers and any shared materials.
    const previous=this.cache;
    this.cache=new Map();
    this.seat=s["slot.rear_frame"]===soft&&!this.shop?new V(-.608,1.923,0):
      isRoad(s)?bb.clone().addScaledVector(seatAxis,1.425):new V(...SEAT);
    for(const k of mounted(kit)){
      const token=[kit.parts[k],kit.cargo[k],kit.colors?.[k]??kit.color,kit.parts.rack,offset(kit,k),offset(kit,"rack"),
        k==="tail"?kit.parts.saddle:"",k==="tail"?kit.cargo.saddle:0,
        k==="front"||k==="mirror"?kit.parts.extension:"",
        k==="bottle"||k==="reserve"?kit.parts.triangle:""].join("/");
      const old=previous.get(k);
      let row:Part;
      if(old?.token===token){
        row=old.row;
        previous.delete(k);
      }else{
        row=build(k,plan,this.material,b.ground.rear.radius,this.shop);
        row.mesh.castShadow=true;row.mesh.receiveShadow=true;
        this.scene.add(row.mesh);
      }
      parts.push(row);this.cache.set(k,{token,row});
      this.bike.additional.set(extraId(k),{mesh:row.mesh,box:row.box,variant:kit.parts[k]!});
    }
    previous.forEach(({row:{mesh}},k)=>{
      if(!this.cache.has(k))this.bike.additional.delete(mesh.name);
      mesh.removeFromParent();mesh.geometry.dispose();
    });
    this.parts=parts;
  }
  place(world:Map<string,M>,fit:RiderFit,f?:Frame){
    if(!this.parts.length&&!this.previewParts.size)return;
    const b=this.bike.body!,x=this.roots;
    x.frame.copy(world.get("frame.bottom_bracket_shell")!).multiply(baseOffset);
    x.saddle.copy(world.get("saddle")!);x.bar.copy(world.get("handlebar_grips")!);
    // Fore/aft adjustment moves the saddle rails, not the post clamp.
    x.post.makeTranslation(this.shop?0:-mm(fit.offset),0,0).premultiply(x.saddle);
    for(const key of ["front","rear"] as const){
      this.v.setFromMatrixPosition(world.get(b.ground[key].id)!);
      // The front guard belongs to the steerer. Borrow the bar rotation
      // and the solved axle centre, never the rotating tyre's spin.
      x[key].copy(key==="front"?x.bar:x.frame).setPosition(this.v);
    }
    const dropout=world.get("frame.dropout_right");
    if(dropout)x.swing.extractRotation(dropout).copyPosition(x.rear);
    else x.swing.copy(x.rear);
    const seat=this.v.copy(this.seat!).addScaledVector(seatAxis,this.shop?0:mm(fit.frame));
    const angle=Math.atan2(HEAD[1]-seat.y,HEAD[0]-seat.x);
    x.top.makeRotationZ(angle).setPosition(...HEAD).premultiply(x.frame);
    for(const {mesh,local,anchor} of this.previewParts.values()){
      mesh.matrix.multiplyMatrices(x[anchor],local);
      mesh.matrixWorldNeedsUpdate=true;
    }
    for(const {mesh,local,anchor,k} of this.parts){
      mesh.matrix.multiplyMatrices(x[anchor],local);
      if(f&&(k==="left"||k==="right"||k==="front")){
        const load=this.kit!.cargo[k]??0;
        const speed=k==="front"?f.u:f.w;
        const shake=Math.min(.038,Math.max(-.038,(speed*.012+f.a*.002)*(1+load*.12)));
        mesh.matrix.multiply(this.swing.makeRotationZ(shake));
      }
      mesh.matrixWorldNeedsUpdate=true;
    }
  }
  private swing=new M();
  private clear(){
    for(const {mesh} of this.parts){this.bike.additional.delete(mesh.name);mesh.removeFromParent();mesh.geometry.dispose()}
    this.parts=[];this.cache.clear();
  }
  dispose(){this.preview();this.clear();this.material.dispose();this.ghost.dispose()}
}
