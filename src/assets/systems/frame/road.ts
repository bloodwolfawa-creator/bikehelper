import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute,
  Quaternion, TubeGeometry, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BB, CROWN, HEAD } from "../../../engine/frameDatums";
import { palette, tau, v } from "../../../engine/geometry";
import type { Vec3 } from "../../../data/schema";
import { seatAxis, landmarks, type FrameShape } from "./shapes";
import { dropout } from "./fitP0";

const seatAt=(distance:number)=>v(BB).addScaledVector(seatAxis,distance).toArray();
const seatHeight=1.425;
const crown=v(CROWN), steering=v(HEAD).sub(crown).normalize();
const normal=(axis:Vector3)=>new Vector3(-axis.y,axis.x,0);
const z:Vec3=[0,0,1], up=new Vector3(0,1,0);
type Datums=ReturnType<typeof landmarks>;

// Keep the bracket, both hubs, steering seats and seatpost extraction axis
// shared. The upper seat cluster and rails are specific to the road frame.
export function roadLandmarks(half:number):Datums {
  const post=seatAt(1.89), [x,y]=post;
  return {...landmarks(half),SEAT:seatAt(seatHeight),COLLAR_TOP:seatAt(seatHeight+.029),
    SEATPOST_TOP:post,SADDLE_REAR:[x-.092,y+.059,0],SADDLE_NOSE:[x+.206,y+.054,0]};
}

function group(parts:BufferGeometry[]){
  const list=parts.map(g=>g.index?g.toNonIndexed():g);
  const result=mergeGeometries(list);
  for(const g of new Set([...parts,...list]))g.dispose();
  return result;
}
function pin(a:Vector3,b:Vector3,r:number,n:number) {
  const dir=b.clone().sub(a);
  return new CylinderGeometry(r,r,dir.length(),n)
    .applyQuaternion(new Quaternion().setFromUnitVectors(up,dir.normalize()))
    .translate(...a.clone().lerp(b,.5).toArray());
}
function wire(points:Vector3[],r:number,low:boolean){
  return new TubeGeometry(new CatmullRomCurve3(points),low?22:48,r,low?7:12);
}

// Each ring has a long axis in the side elevation and its own transverse
// width. The rounded corners deliberately flatten the cheeks of the tubes.
type Ring=(a:number)=>Vector3;
const rounded=(n:number)=>Math.sign(n)*Math.pow(Math.abs(n),.79);
function section(p:Vec3,axis:Vector3,depth:number,width:number):Ring {
  const y=normal(axis);
  return a=>v(p).addScaledVector(y,depth*rounded(Math.cos(a))).setZ(p[2]+width*rounded(Math.sin(a)));
}
function loft(rings:Ring[],n:number,capStart=true,capEnd=true) {
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[];
  for(const [j,ring] of rings.entries())for(let i=0;i<n;i++){
    xyz.push(...ring(tau*i/n).toArray());
    uv.push(i/n,j/(rings.length-1));
    if(j===0)continue;
    const k=(j-1)*n+i,l=(j-1)*n+(i+1)%n;
    indices.push(k,l,k+n,k+n,l,l+n);
  }
  const last=(rings.length-1)*n;
  for(let i=1;i<n-1;i++){
    if(capStart)indices.push(0,i+1,i);
    if(capEnd)indices.push(last,last+i,last+i+1);
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(xyz,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Match the outside of the shared .076 head tube without covering the bore.
// The upper and lower junctions occupy separate parts of the available seat.
function headJoin(upper:boolean,headSeat:number):Ring {
  const lo=headSeat+.0298,hi=v(HEAD).distanceTo(crown)-.0044;
  const mid=lo+.57*(hi-lo);
  const a=upper?mid:lo,b=upper?hi:mid;
  return t=>{
    const side=(upper?.047:.059)*rounded(Math.sin(t));
    return crown.clone().addScaledVector(steering,(a+b+(b-a)*rounded(Math.cos(t)))/2)
      .addScaledVector(normal(steering),Math.sqrt(.076**2-side**2)).setZ(side);
  };
}
export function roadTubeEnd(headSeat=.0546){
  const end=headJoin(false,headSeat);
  return end(0).lerp(end(Math.PI),.5);
}

function triangle(low:boolean,headSeat:number){
  const n=low?16:40;
  const join=(upper:boolean,start:Vec3,stations:number[][])=>{
    const end=headJoin(upper,headSeat);
    const mid=upper?end(0).lerp(end(Math.PI),.5):roadTubeEnd(headSeat);
    const axis=mid.clone().sub(v(start)).normalize();
    const sections=stations.map(([t,depth,width,offset=0])=>{
      const point=v(start).lerp(mid,t).addScaledVector(normal(axis),offset);
      return section(point.toArray(),axis,depth,width);
    });
    return loft([...sections,end],n,true,false);
  };
  // Keep the lower drive face inside the small chainring and spindle.
  const down=join(false,BB,[[0,.072,.031],[.052,.09,.034],[.15,.089,.042],[.2,.086,.057],
    [.4,.082,.064],[.75,.077,.058],[.88,.078,.058],[.955,.074,.058]]);
  const top=join(true,seatAt(seatHeight-.05),[[0,.043,.039],[.066,.032,.035],[.26,.03,.035,-.005],
    [.66,.033,.037,-.004],[.87,.039,.044],[.956,.042,.047]]);
  const seat=loft([[0,.077,.031],[.11,.075,.034],[.18,.07,.041],[.254,.061,.044],[.32,.07,.048],
    [.49,.079,.048],[.72,.064,.04],[.97,.057,.038],[1.094,.064,.041],[1.25,.058,.036],
    [1.365,.065,.042],[seatHeight,.059,.039]].map(([t,h,w])=>section(seatAt(t),seatAxis,h,w)),n);
  const bb=pin(v(BB).setZ(-.065),v(BB).setZ(.035),.088,n);
  return {down,top,seat,bb};
}

// Dropped seatstays open out before meeting the tyre. Stay ends flatten
// against the bored through-axle web shared with the release animation.
function stays(low:boolean,sign:number,end:Vec3){
  const n=low?12:28, h=Math.abs(end[2])-.021;
  const socket=(dx:number,dy:number):Vec3=>[end[0]+dx,end[1]+dy,sign*(h+.009)];
  const start=seatAt(1.092);
  const run=(a:Vec3,b:Vec3,sections:number[][])=>{
    const axis=v(b).sub(v(a)).setZ(0).normalize();
    return loft(sections.map(([t,side,depth,width,offset=0])=>{
      const p=v(a).lerp(v(b),t).addScaledVector(normal(axis),offset);
      return section(p.setZ(sign*side).toArray(),axis,depth,width);
    }),n);
  };
  const upper=run(start,socket(.031,.031),[
    [0,.017,.032,.018],[.092,.055,.022,.015],[.17,.086,.02,.013],
    [.29,.108,.018,.012],[.62,.143,.017,.012],[.87,h+.008,.017,.004],[1,h+.009,.014,.003]
  ]);
  const lower=run(BB,socket(.044,-.006),[
    [0,.017,.052,.013],[.095,.021,.049,.013,.026],[.178,.024,.042,.015,.058],
    [.221,.033,.037,.014,.08],[.248,.052,.034,.012,.083],[.28,.074,.032,.014,.075],
    [.42,.093,.033,.014,.047],[.64,.133,.03,.017,.023],[.86,h+.007,.027,.004],
    [1,h+.009,.018,.003]
  ]);
  const web=dropout(sign,h,false,true);
  web.deleteAttribute("color");
  return {upper,lower:group([lower,web]),start};
}

function seatGroup(low:boolean,d:Datums){
  const n=low?16:36,[x,y]=d.SEATPOST_TOP;
  const sectionAt=(t:number,h=.048,w=.028)=>section(seatAt(t),seatAxis,h,w);
  const shaft=loft([sectionAt(seatHeight),sectionAt(1.79),sectionAt(1.866,.044,.028),sectionAt(1.89,.046,.03)],n);
  const bolt=pin(new Vector3(x,y,-.064),new Vector3(x,y,.064),.019,12);
  const lug=pin(new Vector3(x,y,-.046),new Vector3(x,y,.046),.034,n);
  const collar=loft([sectionAt(seatHeight,.061,.04),sectionAt(seatHeight+.022,.061,.04),
    sectionAt(seatHeight+.029,.056,.035),sectionAt(seatHeight+.029,.048,.028),
    sectionAt(seatHeight,.048,.028),sectionAt(seatHeight,.061,.04)],n,false,false);
  const rail=(side:number)=>wire([[-.22,.058,.093],[-.169,.011,.052],[-.087,.004,.048],
    [.084,.004,.048],[.166,.01,.037],[.262,.049,.019]]
    .map(([dx,dy,w])=>new Vector3(x+dx,y+dy,w*side)),.0085,low);
  // Two continuous bolsters bound an open pressure-relief channel. Keep
  // the shell halves on the same seam for selection and disassembly.
  const shell=(nose:boolean)=>{
    const seam=[.069,.067,.067,.026,.024];
    const stations=nose?[seam,[.145,.064,.057,.019,.023],[.202,.063,.051,.004,.022],
      [.287,.06,.052,0,.023],[.325,.056,.038,0,.022],[.338,.051,.012,0,.01]]:
      [[-.253,.092,.05,0,.014],[-.233,.091,.109,0,.024],[-.18,.086,.154,0,.032],
        [-.104,.077,.16,.023,.035],[-.05,.071,.131,.028,.03],[.018,.067,.087,.027,.026],seam];
    return group([-1,1].map(side=>loft(stations.map(([dx,dy,outer,inner,thickness])=>{
      const p:Vec3=[x+dx,y+dy,side*(outer+inner)*.5];
      return section(p,new Vector3(1,0,0),thickness,(outer-inner)*.5);
    }),n)));
  };
  return {post:group([shaft,lug,bolt]),collar,rail,shell};
}

function cage(low:boolean){
  const axis=v(HEAD).sub(v(BB)).normalize(),across=normal(axis);
  const at=(length:number,height:number,side:number)=>v(BB).addScaledVector(axis,length)
    .addScaledVector(across,height).setZ(side);
  const lower=at(.46,.098,0),upper=at(.86,.098,0);
  const parts:BufferGeometry[]=[pin(lower,upper,.015,10)];
  for(const s of [-1,1]){
    const points=[[.47,.098,.005],[.43,.14,.035],[.433,.221,.041],[.471,.247,.032],
      [.508,.218,.064],[.59,.172,.089],[.676,.167,.09],[.798,.149,.085],
      [.828,.108,.053],[.84,.097,.009]];
    parts.push(wire(points.map(([l,h,w])=>at(l,h,s*w)),.011,low));
  }
  for(const t of [.57,.73])parts.push(pin(at(t,.071,0),at(t,.124,0),.021,8));
  return group(parts);
}

export function roadShapes(low:boolean,d:Datums,headSeat?:number) {
  const parts:FrameShape[]=[];
  const add=(id:string,label:string,geometry:BufferGeometry|null,pivot:Vec3,axis:Vec3,
    color=palette.alloy,finish:FrameShape["finish"]="frameSatinTitanium")=>
    parts.push({id,label,geometry,pivot,axis,finish,color});
  const {down,top,seat,bb}=triangle(low,headSeat??.0546);
  const {post,collar,rail,shell}=seatGroup(low,d);
  const direction=(a:Vec3,b:Vec3)=>v(b).sub(v(a)).normalize().toArray();
  const axis=seatAxis.toArray(),black="#222a32";
  add("frame.down_tube","气动下管",down,BB,direction(BB,roadTubeEnd(headSeat).toArray()));
  add("frame.top_tube","公路上管",top,d.SEAT,direction(d.SEAT,HEAD));
  add("frame.seat_tube","气动座管",seat,BB,axis);
  add("frame.head_tube","头管",headSeat===undefined?pin(crown,v(HEAD),.076,low?16:40):null,CROWN,steering.toArray());
  add("frame.bottom_bracket_shell","五通壳",bb,BB,z);
  add("road.bottle_cage","水壶架",cage(low),v(BB).lerp(v(HEAD),.35).toArray(),z,black,"anodizedAluminumGraphite");
  add("seatpost.post","气动座杆",post,d.SEAT,axis,black,"anodizedAluminumGraphite");
  for(const sign of [-1,1]){
    const left=sign<0,side=left?"left":"right",name=left?"左":"右";
    const point=left?d.DROPOUT_L:d.DROPOUT_R;
    const {upper,lower,start}=stays(low,sign,point);
    add("frame.chainstay_"+side,name+"后下叉",lower,BB,direction(BB,point));
    add("frame.seatstay_"+side,name+"下沉后上叉",upper,start,direction(start,point));
    add("saddle.rail_"+side,name+"座弓",rail(sign),d.SADDLE_REAR,[1,0,0],palette.steel,"chainPlateBright");
  }
  add("seatpost.collar","座杆锁环",collar,d.SEAT,axis,palette.graphite,"anodizedAluminumGraphite");
  add("saddle.shell_rear","开槽座垫",shell(false),d.SADDLE_REAR,z,black,"engineeringPolymer");
  add("saddle.shell_nose","短鼻前端",shell(true),d.SADDLE_NOSE,z,black,"engineeringPolymer");
  return parts;
}
