import {Box3,Matrix4 as M,Mesh,MeshStandardMaterial,Scene,Vector3 as V} from "three";
import {AXLE_Y,BB,HEAD,REAR_X,SEAT,mm} from "../../engine/frameDatums";
import type {Bike} from "../../v4/integration/Bike";
import type {Frame} from "../physics";
import {bb,seatAxis,type RiderFit} from "../rider/fit";
import {isRoad,roadBar} from "../../data/road";
import {Detail,type XYZ,bars,bottle,guard,lamp,ink,gun,tape,rubber,alloy} from "./hardware";
import {carrier,handleBag,pannier,seatBag,trunk,tubeBag} from "./baggage";
import {catalogue,mounted,option,swatches,type Loadout,type Mount} from "./catalog";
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
type Mounting="frame"|"saddle"|"post"|"bar"|"rear"|"front"|"top";
type Part={k:Mount;mesh:Mesh;box:Box3;local:M;anchor:Mounting};
function build(k:Mount,plan:Plan,material:MeshStandardMaterial,r:number,shop:boolean){
  const {kit,slots}=plan;
  const c=swatches[kit.color][1],id=kit.parts[k]!,p=new Detail();
  const road=isRoad(slots),suspended=slots["slot.rear_frame"]===soft;
  const full=(kit.cargo[k]??0)/(option(k,id)?.capacity||1);
  const beam=kit.parts.rack==="beam";
  const height=beam&&suspended&&!shop?r+.434:r+.092;
  const deck=height+AXLE_Y;
  const postY=beam?deck+.035:road?1.95:1.638;
  const post:XYZ=[bb.x+(postY-bb.y)*seatAxis.x/seatAxis.y-REAR_X,postY-deck,0];
  let anchor:Mounting="frame",local=new M();
  switch(k){
    case "rack":case "deck":case "left":case "right":
      local=position(REAR_X,deck);
      if(k==="rack")carrier(p,beam,height,post,slots["slot.wheelset"]===quick);
      else if(k==="deck")trunk(p,id==="basket",c,full);
      else pannier(p,k==="right"?1:-1,id==="large",c,full);
      break;
    case "saddle":
      anchor="saddle";local=position(-.035,.022);
      seatBag(p,id==="roll",c,full,suspended);break;
    case "tail":{
      const bag=kit.parts.saddle;
      if(kit.parts.rack)local=position(REAR_X-.48,deck-.056);
      else if(bag){
        anchor="saddle";
        const w=bag==="roll"?.573+.105*(kit.cargo.saddle??0)/2.5:.312;
        local=suspended?position(-.342,-.048):position(-w-.103,bag==="roll"?-.119:-.08);
      }else{
        // Clear the moving rear mudguard while following the sloped post.
        const drop=suspended?.109:.187;
        const x=(road?.092:.056)-(drop+(road?.049:.052))*seatAxis.x/seatAxis.y;
        anchor="post";local=position(x-.043,-drop);
        p.ring(ink,[.043,0,0],.057,.013,"y");
      }
      lamp(p,false,id==="wide");break;
    }
    case "bottle":case "reserve":{
      const lower=k==="bottle";
      const axis=lower?down:seatAxis;
      const d=lower?.464:.264,offset=lower?.176:-.172;
      const v=bb.clone().addScaledVector(axis,d).add(new V(-axis.y,axis.x,0).multiplyScalar(offset));
      local=position(v.x,v.y,0,lower?topAngle-Math.PI/2:seatAngle);
      if(!lower)local.multiply(new M().makeRotationY(Math.PI));
      bottle(p,id==="large",!lower||!road,c,full);break;
    }
    case "top":case "triangle":{
      anchor="top";
      const onTop=k==="top";
      local=position(onTop?-.203:-.345,onTop?-.033:-.133);
      tubeBag(p,onTop,id==="long"||id==="half",c,full);break;
    }
    case "frontGuard":case "rearGuard":
      anchor=k==="frontGuard"?"front":"rear";
      guard(p,k==="frontGuard",id==="short",r,!road);break;
    case "stand":
      p.round(ink,[-.784,.775,-.181],[.178,.067,.078],.015,-.15);
      p.lug([-.754,.773,-.22],-1);
      p.pin(gun,.021,[-.78,.751,-.21],[-1.118,.697,-.228]);
      p.pin(alloy,.014,[-1.08,.702,-.23],[-1.37,.663,-.235]);
      p.round(rubber,[-1.395,.66,-.233],[.085,.053,.066],.012,-.145);
      break;
    case "extension":anchor="bar";bars(p,id==="aero");break;
    case "front":anchor="bar";handleBag(p,id==="roll",c,full,!road);break;
    case "head":
      anchor="bar";local=position(-.011,.016,.229);
      lamp(p,true,id==="twin");break;
    case "bell":
      anchor="bar";local=position(-.015,.012,-.226);
      p.ring(ink,[0,0,0]);p.pin(gun,.018,[0,.012,0],[0,.058,0]);
      p.egg(id==="brass"?"#e7ae43":gun,[0,.069,0],[.058,.038,.058]);
      p.egg(ink,[0,.102,0],[.012,.009,.012]);
      p.pin(ink,.009,[-.016,.04,0],[-.086,.048,0]);p.egg(rubber,[-.086,.051,0],[.022,.015,.027]);
      break;
    case "mirror":{
      anchor="bar";const sign=id==="left"?-1:1,z=road?.502+mm((roadBar(slots)-400)/2):.638;
      const from:XYZ=road?[-.05,-.272,z*sign]:[-.109,.05,z*sign];
      const end:XYZ=[-.114,.194,(z+.188)*sign];
      p.line(gun,.014,from,[-.136,road?-.19:.083,(z+.128)*sign],end);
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
  private roots={frame:new M(),bar:new M(),saddle:new M(),post:new M(),rear:new M(),front:new M(),top:new M()};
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
      const token=[kit.parts[k],kit.cargo[k],kit.color,kit.parts.rack,
        k==="tail"?kit.parts.saddle:"",k==="tail"?kit.cargo.saddle:0].join("/");
      const old=previous.get(k);
      let row:Part;
      if(old?.token===token){
        row=old.row;
        previous.delete(k);
      }else{
        row=build(k,plan,this.material,b.ground.rear.radius,this.shop);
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
    if(!this.parts.length)return;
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
    const seat=this.v.copy(this.seat!).addScaledVector(seatAxis,this.shop?0:mm(fit.frame));
    const angle=Math.atan2(HEAD[1]-seat.y,HEAD[0]-seat.x);
    x.top.makeRotationZ(angle).setPosition(...HEAD).premultiply(x.frame);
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
  dispose(){this.clear();this.material.dispose()}
}
