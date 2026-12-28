import * as T from "three";
import {black,carbon,dark,grey,gun,rubber,silver,type Drawing,type Node,type XYZ} from "./art";
import {railDia,railWidth,seatFrame} from "./seat";
import type {Datums} from "./geometry";

// Two original shell sections based on the proportions of a medium
// trail saddle and a short-nose open-channel saddle. X is forwards.
export function cushion(m:Drawing,saddle:Node,g:Datums,road:boolean){
  const path=new T.CatmullRomCurve3((road?[
    [-116,1,6],[-114,31,8],[-107,47,8.8],[-91,62,7.8],[-65,72.5,5],[-46,71,2],
    [-14,57,0],[18,38,-1],[45,27,-3],[87,21,-4],[114,18,-5],[125,12,-7],[129,.7,-10],
  ]:[
    [-115,1,8],[-112,31,9],[-101,53,9],[-82,66,7],[-58,71,4],[-37,68,1],
    [-8,55,0],[31,32,-1],[68,23,0],[114,20,1],[135,18,0],[147,10,-3],[150,.7,-6],
  ]).map(a=>new T.Vector3(...a)));
  const n=112,w=14,skin="#263540",side="#122431",edge="#41535d",dot="#0c1a25";
  m.metal(skin,.065,.77);m.metal(side,.1,.69);m.metal(edge,.16,.67);m.metal(dot,.05,.86);
  const row=(i:number)=>{
    const {x,y:half,z:y}=path.getPointAt(i/n);
    const t=(x+48)/132;
    const hole=road&&t>0&&t<1?(16-9*t)*Math.sqrt(1-(t*2-1)**2):0;
    const flair=(1-half/74)*2;
    const at=(u:number,zSign=1):XYZ=>{
      const z=hole+(half-hole)*u;
      const d=Math.max(0,Math.min(1,(x+110)/56,(126-x)/54));
      const relief=road?3.4:6.6;
      const trough=d*relief*Math.exp(-((z-hole)**2)/(road?98:169));
      const height=y-2.5*u*u-6*u**5-trough;
      const taper=Math.min(1,.4+half/22);
      const lip=half>.1?z/half:0;
      const rear=Math.max(0,Math.min(1,(-x-98)/18));
      return [x+rear*6*(1-lip),height*taper-flair*.25,zSign*z];
    };
    return {hole,half,x,at};
  };
  for(const sign of [1,-1]){
    const vertices:number[]=[],skinIndices:number[]=[],baseIndices:number[]=[],trimIndices:number[]=[];
    const dots:number[]=[],di:number[]=[];
    for(let i=0;i<=n;i++){
      const {half,hole,x,at}=row(i);
      const p:XYZ[]=Array.from({length:w+1},(_,j)=>at(j/w,sign));
      const [tip,base,z]=p[w],h=at(0,sign);
      const reduce=Math.min(1,half/13);
      const thickness=road?19.5:21.7;
      p.push([tip,base-3.6*reduce,z+.28*sign*reduce],[tip,base-6*reduce,z-.8*sign*reduce],
        [tip,base-7.65*reduce,z-2.5*sign*reduce]);
      for(const u of [.87,.73,.51,.26,.09,0]){
        const q=at(u,sign);
        p.push([q[0],base-(thickness-9-4*(1-u)**2)*reduce,q[2]]);
      }
      p.push([h[0],h[1]-5.6*reduce,h[2]],[h[0],h[1]-1.7*reduce,h[2]]);
      const stride=p.length;
      for(const [j,a] of p.entries()){
        vertices.push(...a);
        if(!i||j>=stride-3&&!hole&&!row(i-1).hole)continue;
        const b=i*stride+j,c=i*stride+(j+1)%stride;
        const dest=j===w+1?trimIndices:j>w+1&&j<stride-2?baseIndices:skinIndices;
        const v=[b-stride,c-stride,b,b,c-stride,c];
        dest.push(...(sign>0?v:v.reverse()));
      }
      if(i===0||i===n){
        for(let j=1;j<stride-1;j++){
          const k=i*stride;const v=[k,k+j,k+j+1];
          baseIndices.push(...(sign===(i===0?1:-1)?v:v.reverse()));
        }
      }
      // Tiny vent dimples follow the camber, in a single indexed mesh.
      if(i%2===1&&x>-99&&x<94){
        for(let u=.27+(i%4===1?.036:0);u<.81;u+=4.25/half){
          if(u<.35&&x>12||u>.71&&x<-62)continue;
          const a=at(u,sign),k=dots.length/3;
          const z=sign*.59,dy=(at(u+.004,sign)[1]-a[1])*.59/(.004*(half-hole));
          dots.push(a[0]-.66,a[1]+.19,a[2],a[0],a[1]+.19+dy,a[2]+z,
            a[0]+.66,a[1]+.19,a[2],a[0],a[1]+.19-dy,a[2]-z);
          const v=[k,k+1,k+2,k,k+2,k+3];
          di.push(...(sign>0?v:v.reverse()));
        }
      }
    }
    const surface=(name:string,finish:string,index:number[],points=vertices)=>{
      const geo=m.geo("seat"+[road,sign,name],()=>{
        const body=new T.BufferGeometry();body.setIndex(index);
        body.setAttribute("position",new T.Float32BufferAttribute(points,3));body.computeVertexNormals();
        return body;
      });
      m.mesh(saddle,geo,finish,[0,0,0]).name="saddle."+name;
    };
    surface("cover",skin,skinIndices);surface("shell",side,baseIndices);surface("welt",edge,trimIndices);
    surface("vents",dot,di,dots);
  }
  const {rail}=seatFrame(g),x=rail[0]-g.saddle[0],y=rail[1]-g.saddle[1],z=railWidth/2;
  const nose=road?103:115;
  for(const side of [-1,1]){
    const a=side*z;
    const leg=m.path(saddle,grey,railDia/2,[-91,-16,side*42],[-84,-27,side*41],
      [-63,y+3,side*30],[x-51,y,a],[x-42,y,a],[x-20,y,a],[x+20,y,a],[x+42,y,a],[x+51,y,a],
      [nose-21,y+3,side*17],[nose-6,-23,side*11.5],[nose,-18,side*9]);
    leg.name="rail";
    m.box(saddle,black,[-88,-16,side*42],[22,14,14],5,-.28);
    m.box(saddle,carbon,[nose-1,-18,side*9],[21,11,13],4,.1);
    m.path(saddle,dark,2.8,[-85,-18,side*42],[-46,-16.7,side*31],[16,-18.1,side*23],[nose-4,-18,side*10]);
    for(const i of [-3,-2,-1,0,1,2,3]){
      m.box(saddle,i===-3||i===3?rubber:silver,[x+i*9,y,a+side*3.54],[.72,i%3===0?3.46:2,.25]);
    }
  }
  m.rod(saddle,gun,[nose,-18,-9],[nose,-18,9],3.5);
}
