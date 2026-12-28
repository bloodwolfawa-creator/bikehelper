import type * as T from "three";
import {binary} from "./binary";

type Kernel={
  memory:WebAssembly.Memory;
  track:(out:number,kind:number,land:number,wet:number,mark:number,tint:number)=>void;
  draw:(view:number,list:number,count:number)=>void;
  sequence:(destination:number,indices:number)=>void;
  ranges:(shape:number,output:number)=>number;
  __heap_base:WebAssembly.Global;
  workSize:(vertices:number,triangles:number)=>number;
  reduce:(position:number,normal:number,vertices:number,index:number,faces:number,
          x:number,y:number,z:number,error:number,minimum:number,result:number,scratch:number)=>number;
};
let instance:Kernel|undefined;
export let compiled:WebAssembly.Module|undefined;
let blocked=false;
export function kernel(privateHeap=false){
  if(!instance&&!blocked)try{
    const data=Uint8Array.from(atob(binary),c=>c.charCodeAt(0));
    compiled=new WebAssembly.Module(data);
    const core=new WebAssembly.Instance(compiled);
    instance=core.exports as unknown as Kernel;
  }catch{blocked=true}
  return privateHeap&&compiled?new WebAssembly.Instance(compiled).exports as unknown as Kernel:instance;
}
export function reserve(memory:WebAssembly.Memory,end:number){
  const extra=end-memory.buffer.byteLength;
  if(extra>0)memory.grow(Math.ceil(extra/65536));
}

// Concentric layers are only fractions of a millimetre apart. Sample
// them at matching angles so the tyre cannot poke through its sidewall.
function wheel(g:T.BufferGeometry){
  const {points,segments}=(g as T.LatheGeometry).parameters;
  if(segments!==132||points[0].x<100)return;
  const cols=points.length,profile:number[]=[];
  // Preserve the two beads and rim hooks. Thin only the smooth casing.
  for(let i=0;i<cols;i++){
    if(cols===72&&((i>2&&i<34&&(i-2)%3)||(i>38&&i<67&&(i-38)%4)))continue;
    if(cols===11&&i%2)continue;
    profile.push(i);
  }
  const indices=new Uint32Array(segments/2*(profile.length-1)*6);
  let at=0;
  for(let i=0;i<segments;i+=2){
    const base=i*cols;
    for(let j=1;j<profile.length;j++){
      const a=base+profile[j-1],b=a+2*cols,d=base+profile[j],c=d+2*cols;
      indices[at++]=a;indices[at++]=b;indices[at++]=d;
      indices[at++]=c;indices[at++]=d;indices[at++]=b;
    }
  }
  return indices;
}

// The simplifier owns a short-lived private workspace. The caller retains
// only the resulting element array. Materials, normals and vertex positions
// stay in the source buffers, shared with the full resolution mesh.
type Cached={position:number;normal:number;index:number;variants:Map<string,Uint32Array|undefined>};
const outlines=new WeakMap<T.BufferGeometry,Cached>();
export function outline(geo:T.BufferGeometry,sx:number,sy:number,sz:number,error:number){
  const {position:pos,normal:norm}=geo.attributes;
  const position=(pos as T.BufferAttribute).version,normal=(norm as T.BufferAttribute).version,index=geo.index?.version??-1;
  let record=outlines.get(geo);
  if(!record||record.position!==position||record.normal!==normal||record.index!==index){
    record={position,normal,index,variants:new Map()};
    outlines.set(geo,record);
  }
  // Camera framing can move a fraction of a pixel after a component or
  // window change. Round each projected scale *up* to the next sixteenth
  // stop, consistently using the higher detail of that interval.
  const a=Math.ceil(Math.log2(sx)*16),b=Math.ceil(Math.log2(sy)*16),c=Math.ceil(Math.log2(sz)*16);
  const signature=[a,b,c,error].join("/");
  const cache=record.variants;
  if(!cache.has(signature)){
    if(cache.size>=12)cache.delete(cache.keys().next().value!);
    cache.set(signature,reduce(geo,2**(a/16),2**(b/16),2**(c/16),error));
  }
  return cache.get(signature);
}
function reduce(geo:T.BufferGeometry,sx:number,sy:number,sz:number,error:number){
  const {position,normal}=geo.attributes;
  const n=position.count,m=geo.index?.count??n;
  const k=kernel();
  if(!k||m<54||m%3||n>1000000||!Number.isFinite(sx+sy+sz)||!(sx*sy*sz>0))return;
  if(geo.type==="LatheGeometry"){
    const strip=wheel(geo);
    if(strip)return strip;
  }
  const p=Number(k.__heap_base.value),norm=p+12*n,tri=norm+12*n,out=tri+4*m,work=out+4*m;
  reserve(k.memory,work+k.workSize(n,m/3));
  const heap=k.memory.buffer;
  new Float32Array(heap,p,n*3).set(position.array);
  new Float32Array(heap,norm,n*3).set(normal.array);
  const index=new Uint32Array(heap,tri,m);
  if(geo.index)index.set(geo.index.array);
  else for(let i=0;i<m;i++)index[i]=i;
  const size=k.reduce(p,norm,n,tri,m/3,sx,sy,sz,error,12,out,work)*3;
  if(size>=m*.93||size<18)return;
  return new Uint32Array(heap,out,size).slice();
}
