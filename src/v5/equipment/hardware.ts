import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mm} from "../../engine/frameDatums";
import {Painter} from "../rider/kit";
import {aeroPad} from "../rider/fit";

export type XYZ=[number,number,number];
export const ink="#15242e",rubber="#27333a",gun="#435360",alloy="#afc0c7",tape="#e6eadc",light="#f9e789",orange="#ff5333";
export const sides=[-1,1] as const;
export class Detail extends Painter{
  round(c:string,at:XYZ,size:XYZ,r=.028,angle=0){
    this.add(new RoundedBoxGeometry(...size,1,r).rotateZ(angle).translate(...at),c);
  }
  pin(c:string,r:number,a:XYZ,b:XYZ,n=10){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);
    this.add(new T.CylinderGeometry(r,r,v.length(),n).applyQuaternion(new T.Quaternion()
      .setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())).translate(...p.lerp(q,.5).toArray()),c);
  }
  lug(at:XYZ,side:number){
    const [x,y,z]=at;
    this.pin(ink,.028,at,[x,y,z+side*.028]);
    this.pin(alloy,.016,[x,y,z+side*.025],[x,y,z+side*.035],6);
    this.pin(gun,.007,[x,y,z+side*.035],[x,y,z+side*.037],6);
  }
  ring(c:string,at:XYZ,r=.045,tube=.008,axis:"x"|"y"|"z"="z"){
    const g=new T.TorusGeometry(r,tube,6,18);
    if(axis==="x")g.rotateY(Math.PI/2);
    if(axis==="y")g.rotateX(Math.PI/2);
    this.add(g.translate(...at),c);
  }
  strap(at:XYZ,side:number){
    const [x,y,z]=at;
    this.round(ink,at,[.078,.062,.027],.008);
    this.box(gun,[x,y,z+side*.017],[.051,.029,.01]);
    this.box(rubber,[x,y,z+side*.023],[.034,.009,.004]);
  }
  panel(c:string,points:[number,number][],width:number){
    const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
    const g=new T.ExtrudeGeometry(shape,{depth:width-.028,bevelSegments:2,bevelSize:.018,bevelThickness:.014});
    this.add(g.translate(0,0,-width/2+.014),c);
  }
}
export function guard(p:Detail,front:boolean,short:boolean,r:number,wide:boolean){
  const a=short?(front?.81:1.06):front?.56:.327,b=short?(front?2.4:2.67):front?3.52:3.42;
  const half=wide?.091:.064;
  const point=(t:number,k:number):XYZ=>[(r+.038-.018*k*k)*Math.cos(t),
    (r+.038-.018*k*k)*Math.sin(t),half*k];
  p.surface(gun,32,6,(s,t)=>point(a+(b-a)*s,t*2-1));
  for(const k of sides){
    const pts=Array.from({length:12},(_,i)=>point(a+(b-a)*i/11,k));
    p.line(ink,.008,...pts);
    const z=(wide?.175:.158)*k;
    const stay=point(short?1.6:2.78,k);
    p.pin(gun,.009,[0,0,z],stay);
    if(!short)p.pin(gun,.006,[0,0,z],point(2.15,k));
    p.lug([0,0,z],k);
    p.lug(stay,k);
  }
  const end=point(b,0);
  p.round(rubber,end,[.095,.035,half*2+.01],.015,b-1.57);
}

export function bottle(p:Detail,long:boolean,cage:boolean,color:string,water:number){
  const h=long?.526:.405;
  const centre=.085;
  // The bottle axis is local Y. A coloured strip shows remaining liquid.
  if(cage){
    p.round(gun,[centre,.164,0],[.034,.375,.055],.012);
    for(const side of sides){
      p.line(ink,.012,[centre,.02,0],[.028,0,side*.064],[-.061,.042,side*.064],
        [-.084,.089,side*.033],[-.041,.149,side*.079],[.034,.246,side*.09],[centre,.342,0]);
      p.pin(alloy,.015,[.074,.12+side*.081,0],[.125,.12+side*.081,0],8);
    }
  }
  p.loft(tape,[0,.068,.068],[.014,.08,.08],[h*.61,.081,.081],[h*.68,.063,.063],
    [h*.74,.064,.064],[h*.81,.08,.08],[h*.916,.073,.073]);
  p.pin(color,.082,[0,h*.23,0],[0,h*.58,0],24);
  p.pin(ink,.08,[0,h*.88,0],[0,h*.968,0],22);
  p.pin(color,.036,[0,h*.94,0],[0,h*1.012,0],14);
  p.pin(rubber,.022,[0,h*1.012,0],[0,h*1.064,0]);
  for(const k of sides){
    p.box(ink,[0,h*.38,.082*k],[.032,h*.365,.005]);
    if(water>0)p.box("#54dce0",[0,h*(.20+.18*water),.085*k],[.021,h*.36*water,.006]);
  }
}

export function bars(p:Detail,aero:boolean,roadWidth=0){
  for(const k of sides){
    if(!aero&&roadWidth){
      const z=.356+mm((roadWidth-400)/2);
      p.ring(gun,[0,0,z*k],.04,.012);
      p.line(gun,.026,[0,.022,z*k],[.035,.096,z*k],[.213,.174,z*k]);
      p.pin(rubber,.034,[.04,.098,z*k],[.211,.172,z*k]);
      p.egg(ink,[.211,.172,z*k],[.035,.035,.035]);
      p.lug([0,.031,z*k],k);
      continue;
    }
    if(!aero){
      p.line(gun,.028,[-.101,.048,.605*k],[-.114,.048,.713*k],[-.057,.086,.722*k],[.128,.176,.72*k]);
      p.pin(rubber,.035,[-.048,.09,.72*k],[.124,.176,.72*k]);
      p.lug([-.103,.047,.651*k],k);
      p.egg(ink,[.124,.176,.72*k],[.036,.036,.036]);
      p.pin(alloy,.036,[.097,.163,.72*k],[.107,.168,.72*k]);
      continue;
    }
    p.ring(gun,[0,0,k*.15],.044,.011);
    p.round(ink,[0,.066,k*.15],[.097,.096,.064],.015);
    p.lug([0,.06,k*.168],k);
    p.pin(gun,.022,[0,.078,k*.15],[-.1,.11,k*.247]);
    p.round(gun,[-.117,.117,.246*k],[.219,.054,.22],.025);
    p.round(rubber,[aeroPad.x,aeroPad.y,aeroPad.z*k],[.215,aeroPad.depth,.205],.025);
    p.round(rubber,[-.117,.171,.343*k],[.209,.072,.035],.015);
    p.line(gun,.027,[-.087,.084,.15*k],[.155,.082,.157*k],[.457,.106,.156*k],[.538,.15,.156*k],[.644,.33,.156*k]);
    p.pin(ink,.034,[.537,.153,.156*k],[.647,.335,.156*k]);
    p.pin(alloy,.035,[.627,.301,.156*k],[.633,.313,.156*k]);
    p.egg(ink,[.648,.335,.156*k],[.033,.028,.032]);
  }
}

export function lamp(p:Detail,front:boolean,big:boolean){
  if(front){
    p.ring(ink,[0,0,0]);
    p.round(gun,[.038,.046,0],[.054,.082,.063],.016);
    p.round(ink,[.093,.09,0],[.192,.089,big?.138:.083],.029);
    for(const i of big?[-1,1]:[0]){
      const z=i*.03;
      p.pin(alloy,.033,[.178,.09,z],[.194,.09,z],18);
      p.pin(light,.027,[.194,.09,z],[.198,.09,z],18);
      p.egg("#fff9da",[.197,.09,z],[.011,.023,.024]);
    }
    p.round("#57d9be",[.059,.135,0],[.04,.007,.03],.004);
  }else{
    p.round(ink,[-.022,0,0],[.068,.083,big?.207:.087],.021);
    p.round("#b12623",[-.058,0,0],[.04,.076,big?.206:.084],.015);
    const n=big?3:1;
    for(let i=-n;i<=n;i++)p.round(orange,[-.08,0,i*.025],[.015,.054,.016],.007);
  }
}
