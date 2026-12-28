import * as T from "three";
import {REAR_X} from "../../engine/frameDatums";
import {Tiles} from "./tiles";
import {compiled,kernel,outline,reserve} from "./kernel";

import {poseOf} from "./poses";
export {updateVisible} from "./poses";

type Binding={
  node:T.Mesh;material:T.MeshStandardMaterial;geo:T.BufferGeometry;entry:Entry;
  position:T.BufferAttribute;matrix:number;instances:number;colors:number;count:number;flags:number;
  r:number;g:number;b:number;light:number;er:number;eg:number;eb:number;rough:number;metal:number;opacity:number;
};
const step=28,peak=8192;
type Entry={p:number;position:number;normal:number;size:number;version:number;index:number;density:number};
const matrix=new T.Matrix4(),vp=new T.Matrix4(),scale=new T.Vector3();
const tiny=new T.Box3(),colour=new T.Color();
const lastPaint=new WeakMap<HTMLCanvasElement,Raster>();

// A normal JS number array takes the slow conversion path in TypedArray.set.
// Write the affine part directly. Instance matrices and authored wheel shears
// use the same column-major convention.
function writeMatrix(data:Float32Array,k:number,m:T.Matrix4){
  const e=m.elements;
  data[k]=e[0];data[k+1]=e[1];data[k+2]=e[2];data[k+3]=e[3];
  data[k+4]=e[4];data[k+5]=e[5];data[k+6]=e[6];data[k+7]=e[7];
  data[k+8]=e[8];data[k+9]=e[9];data[k+10]=e[10];data[k+11]=e[11];
  data[k+12]=e[12];data[k+13]=e[13];data[k+14]=e[14];data[k+15]=e[15];
}
function sameCommands(old:Uint32Array,now:Uint32Array){
  for(let i=0;i<old.length;i++)if(old[i]!==now[i])return false;
  return true;
}

// Software WebGL implementations can be vertex-bound even at a small
// viewport. This alternative projects the very same 3D meshes and matrices
// to a depth buffer, without a round trip through an emulated GPU.
export class Raster{
  private ctx:CanvasRenderingContext2D;
  private revision=0;
  private changed=true;
  private still=false;
  private projection=new T.Matrix4();
  // Bind stable geometry, paint and instance buffers to the command offset
  // from the previous frame. A change in visibility can reorder the list.
  private records:(Binding|undefined)[]=[];
  private readonly core=kernel(true)!;
  private end=Number(this.core.__heap_base.value);
  private readonly view=this.alloc(32);
  private readonly commands=this.alloc(peak*step);
  private order=new Float32Array(peak*step);
  private ints=new Uint32Array(this.order.buffer);
  private shapes=new Map<T.BufferGeometry,Entry>();
  private buffer?:ImageData;
  private pixelCount=0;
  private max=0;
  private count=0;
  private pixels=0;
  private scratch=0;
  private density=0;
  private extra?:T.Object3D;
  private tiles=new Tiles();
  tiled=false;
  frame=0; triangles=0; vertices=0; objects=0;
  constructor(readonly root:T.Object3D,readonly canvas:HTMLCanvasElement){
    this.ctx=canvas.getContext("2d",{willReadFrequently:true})!;
  }
  private alloc(words:number){
    const p=this.end;
    this.end+=words*4;
    reserve(this.core.memory,this.end);
    return p;
  }
  private copy(g:T.BufferGeometry,e:Entry){
    this.changed=true;
    const {position,normal}=g.attributes;
    const mem=this.core.memory.buffer;
    new Float32Array(mem,e.position,e.size*3).set(position.array);
    if(g.attributes.uv&&g.type==="PlaneGeometry"){
      const uv=g.attributes.uv.array,d=new Float32Array(mem,e.normal,e.size*3);
      for(let i=0;i<e.size;i++){d[3*i]=uv[2*i];d[3*i+1]=1-uv[2*i+1]}
    }else if(normal)new Float32Array(mem,e.normal,e.size*3).set(normal.array);
    this.tiles.change(e.p,64);
    this.tiles.change(e.position,e.size*24);
    e.version=(position as T.BufferAttribute).version;
    tiny.setFromBufferAttribute(position as T.BufferAttribute);
    const v=new Float32Array(mem,e.p,16);
    tiny.getCenter(scale).toArray(v,6);
    tiny.getSize(scale).multiplyScalar(.5).toArray(v,9);
  }
  private load(g:T.BufferGeometry,model:T.Matrix4,flags:number){
    const n=g.attributes.position.count,m=g.index?.count??n;
    const p=this.alloc(16),position=this.alloc(3*n),normal=this.alloc(3*n),index=this.alloc(m);
    const e={p,position,normal,size:n,index,version:-1,density:this.density};
    this.max=Math.max(this.max,n);
    this.shapes.set(g,e);
    if(g.index)new Uint32Array(this.core.memory.buffer,index,m).set(g.index.array);
    else this.core.sequence(index,m);
    scale.setFromMatrixScale(model).multiplyScalar(this.density);
    const error=.39;
    const reduced=!flags&&g.attributes.normal?outline(g,scale.x,scale.y,scale.z,error):undefined;
    const tint=g.attributes.color&&!flags?this.alloc(3*n):0;
    const short=reduced?this.alloc(reduced.length):0,mem=this.core.memory.buffer;
    if(reduced)new Uint32Array(mem,short,reduced.length).set(reduced);
    const header=new Uint32Array(mem,p,16);
    header.set([position,normal,index,m,short,reduced?.length??0]);
    new Float32Array(mem,p,16)[12]=error/this.density;
    header[13]=g.drawRange.start;header[14]=Math.min(g.drawRange.count,m);
    if(flags&64){
      const color=g.attributes.color.array,t=new Float32Array(mem,normal,3*n);
      for(let i=0;i<t.length;i++)t[i]=Math.min(255,Math.sqrt(color[i])*255);
    }
    if(tint){
      const color=g.attributes.color,t=new Float32Array(mem,tint,3*n);
      // The rider combines many pieces of fabric and metal in one mesh.
      // Preserve its linear colour attributes even for normalized byte data.
      for(let i=0;i<n;i++){
        t[i*3]=color.getX(i);t[i*3+1]=color.getY(i);t[i*3+2]=color.getZ(i);
      }
    }
    header[15]=tint;
    if(flags&64){
      const p2=this.alloc(this.core.ranges(p,0));
      new Uint32Array(this.core.memory.buffer,p,16)[15]=p2;
      this.copy(g,e);
      this.core.ranges(p,p2);
    }else this.copy(g,e);
    return e;
  }
  private decals=new Map<T.Texture,{p:number;version:number;w:number;h:number}>();
  private decal(map:T.Texture){
    const prior=this.decals.get(map);
    if(prior?.version===map.version)return prior.p;
    const image=map.image;
    if(!image)return 0;
    const {width:w,height:h}=image;
    const data=image instanceof HTMLCanvasElement?
      image.getContext("2d")?.getImageData(0,0,w,h).data:image.data;
    if(!w||!h||!data||data.length!==w*h*4||data.BYTES_PER_ELEMENT!==1)return 0;
    this.changed=true;
    const p=prior&&prior.w===w&&prior.h===h?prior.p:this.alloc(w*h+2);
    const mem=this.core.memory.buffer;
    new Uint32Array(mem,p,2).set([w,h]);
    const pixels=new Uint8ClampedArray(mem,p+8,w*h*4);
    if(map.flipY)pixels.set(data);
    else for(let i=0;i<h;i++)pixels.set(data.subarray(i*w*4,(i+1)*w*4),(h-i-1)*w*4);
    this.decals.set(map,{p,w,h,version:map.version});this.tiles.change(p,8+w*h*4);return p;
  }
  private world=this.alloc(48);
  private openAir=false;
  private path=0;
  private track="";
  private sky(u:T.ShaderMaterial["uniforms"]){
    const a=new Float32Array(this.core.memory.buffer,this.world,48);
    for(const [i,k] of ["sky","haze","lake","rock","sun","peak","shade","ice","forest"].entries()){
      colour.copy(u[k].value).convertLinearToSRGB().multiplyScalar(255).toArray(a,3*i);
    }
    a[36]=u.cape.value;a[37]=REAR_X;
  }
  private asphalt(u:T.ShaderMaterial["uniforms"]){
    if(!this.path)this.path=this.alloc(1024*256);
    const signature=[u.kind.value,u.scenic.value,u.wet.value,u.tint.value.getHex()].join("/");
    if(signature!==this.track){
      const mark=this.decal(u.mark.value);
      colour.copy(u.tint.value).convertLinearToSRGB().toArray(new Float32Array(this.core.memory.buffer,this.world,48),27);
      this.core.track(this.path,u.kind.value,u.scenic.value,u.wet.value,mark,this.world+27*4);
      this.tiles.change(this.path,1024*256*4);
      this.track=signature;
    }
    const a=new Float32Array(this.core.memory.buffer,this.world,48);
    a[35]=Math.sin(u.panoramaPhase.value);a[38]=u.trip.value;
    a[40]=u.kind.value;
    new Uint32Array(this.core.memory.buffer,this.world,48)[39]=this.path;
  }
  private visit=(node:T.Object3D)=>{
    const o=node as T.Mesh;
    const line=(node as T.Line).isLine;
    if(!(o.isMesh||line))return;
    const g=o.geometry as T.BufferGeometry;
    const s=o.material as T.MeshStandardMaterial & Partial<Pick<T.MeshBasicMaterial,"isMeshBasicMaterial"> &
      Pick<T.ShadowMaterial,"isShadowMaterial"> & Pick<T.ShaderMaterial,"isShaderMaterial">> &
      Pick<T.ShaderMaterial,"uniforms">;
    if(Array.isArray(s)||!s.visible||!g.attributes.position?.count)return;
    const group=node as T.InstancedMesh,many=group.isInstancedMesh;
    const n=many?group.count:1;if(!n||this.count>=peak)return;
    const index=this.count,prior=this.records[index];
    const standard=s.isMeshStandardMaterial&&!s.map&&!Number.isFinite(g.drawRange.count)&&!g.drawRange.start;
    const tag=standard?poseOf(o):undefined;
    const instances=many?group.instanceMatrix.version:0,colors=many?group.instanceColor?.version??-1:0;
    if(tag&&prior?.node===o&&s===prior.material&&prior.geo===g&&n===prior.count&&
       prior.position===g.attributes.position&&prior.position.version===prior.entry.version&&instances===prior.instances&&colors===prior.colors&&
       s.color.r===prior.r&&s.color.g===prior.g&&s.color.b===prior.b&&s.opacity===prior.opacity&&
       s.emissiveIntensity===prior.light&&s.emissive.r===prior.er&&s.emissive.g===prior.eg&&s.emissive.b===prior.eb&&
       s.roughness===prior.rough&&s.metalness===prior.metal&&
       ((s.depthTest?0:512)+Number(s.side===T.DoubleSide)+(o.userData.span?8:0)+(s.transparent?16:0)+(s.vertexColors?4096:0))===prior.flags){
      if(tag===prior.matrix||!many){
        if(tag!==prior.matrix){
          writeMatrix(this.order,index*step,o.matrixWorld);prior.matrix=tag;
        }
        this.count+=n;return;
      }
    }
    let type=0,layer=0;
    if(s.isShaderMaterial){
      if(!this.openAir)return;
      const u=s.uniforms;
      if(u.kind){this.asphalt(u);type=32}
      else if(u.layer){type=256;layer=.4-u.layer.value*.12}
      else if(u.hideNear){
        type=64+(u.hideNear.value?128:0);
        colour.copy(u.mist.value).convertLinearToSRGB().multiplyScalar(255).toArray(
          new Float32Array(this.core.memory.buffer,this.world,48),30);
      }else{if(u.sky)this.sky(u);return}
    }else if(!s.color||s.isShadowMaterial)return;
    if(line)type=1024+((node as T.LineSegments).isLineSegments?2048:0);
    let e=this.shapes.get(g);
    if(!e){
      if(many){group.getMatrixAt(0,matrix);matrix.premultiply(o.matrixWorld)}
      e=this.load(g,many?matrix:o.matrixWorld,type);
    }else if(e.version!==(g.attributes.position as T.BufferAttribute).version)this.copy(g,e);
    if(type&1024||Number.isFinite(g.drawRange.count)){
      const header=new Uint32Array(this.core.memory.buffer,e.p,16);
      const n=Math.min(g.drawRange.count,header[3]);
      if(header[13]!==g.drawRange.start||header[14]!==n){
        this.changed=true;
        this.tiles.change(e.p,64);
        header[13]=g.drawRange.start;header[14]=n;
      }
    }
    const a=this.order,b=this.ints,basic=s.isMeshBasicMaterial||line;
    const col=type&64?colour.copy(s.uniforms.tint.value).convertLinearToSRGB():type&288?colour:basic?colour.copy(s.color).convertLinearToSRGB().multiplyScalar(255):s.color;
    const emit=s.emissive,glow=s.emissiveIntensity;
    const tex=basic&&s.map&&g.type==="PlaneGeometry"?this.decal(s.map):0;
    const flags=type+(s.depthTest?0:512)+Number(s.side===T.DoubleSide)+(basic?2:0)+(o.userData.span?8:0)+(s.transparent?16:0)+(s.vertexColors?4096:0);
    if(tag&&index+n<=peak){
      this.records[index]={node:o,material:s,geo:g,entry:e,position:g.attributes.position as T.BufferAttribute,
        matrix:tag,instances,colors,count:n,flags,r:col.r,g:col.g,b:col.b,opacity:s.opacity,light:glow,
        er:emit.r,eg:emit.g,eb:emit.b,rough:s.roughness,metal:s.metalness};
    }else this.records[index]=undefined;
    for(let j=0;j<n&&this.count<peak;j++){
      if(j)this.records[this.count]=undefined;
      const k=this.count++*step;
      if(many){
        group.getMatrixAt(j,matrix);
        writeMatrix(a,k,matrix.premultiply(o.matrixWorld));
      }else writeMatrix(a,k,o.matrixWorld);
      a[k+16]=col.r;a[k+17]=col.g;a[k+18]=col.b;a[k+19]=s.opacity;
      if(many&&group.instanceColor){
        const rgb=group.instanceColor;
        a[k+16]*=rgb.getX(j);a[k+17]*=rgb.getY(j);a[k+18]*=rgb.getZ(j);
      }
      a[k+20]=emit?emit.r*glow:0;a[k+21]=emit?emit.g*glow:0;a[k+22]=emit?emit.b*glow:0;
      a[k+23]=type&256?layer:s.roughness??.6;a[k+24]=s.metalness??0;
      b[k+25]=e.p;b[k+26]=flags;b[k+27]=tex;
    }
  };
  sync(check=false){
    const previous=this.count;
    this.count=0;
    this.root.traverseVisible(this.visit);
    this.extra?.traverseVisible(this.visit);
    if(this.records.length>this.count)this.records.length=this.count;
    const dst=new Uint32Array(this.core.memory.buffer,this.commands,this.count*step);
    if(check&&!this.changed&&previous===this.count&&sameCommands(dst,this.ints))return true;
    this.revision++;
    dst.set(this.ints.subarray(0,this.count*step));
    return false;
  }
  draw(camera:T.PerspectiveCamera|T.OrthographicCamera,width:number,height:number,density:number,update:boolean,moving:boolean,onReady?:()=>void,road?:T.Object3D,outline?:T.Object3D){
    this.extra=road&&road.parent===this.root?undefined:road??outline;this.openAir=!!road;
    this.density=density;
    const ratio=moving?Math.min(1,Math.sqrt((road?510000:760000)/(width*height))):Math.min(1.5,Math.sqrt(2020000/(width*height)));
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    // Controls can reopen a panel or refresh a label without changing
    // a single pixel. Reuse a still frame only on its original display,
    // after checking all commands, the lens and the mutable resources.
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const check=this.still&&!moving&&!road&&lastPaint.get(this.canvas)===this&&
      this.canvas.width===w&&this.canvas.height===h&&this.projection.equals(vp);
    if(!this.frame||update){
      if(this.sync(check))return false;
    }else if(check)return false;
    this.changed=false;
    this.still=!moving&&!road;
    this.projection.copy(vp);
    const k=this.core,pixels=w*h;
    const scratch=this.end;
    const rgba=scratch+this.max*32;
    reserve(k.memory,rgba+pixels*8);
    const mem=k.memory.buffer;
    if(this.scratch!==scratch||this.pixelCount!==pixels||this.canvas.width!==w||this.canvas.height!==h||this.buffer?.width!==w||this.buffer?.height!==h||this.buffer.data.buffer!==mem){
      this.pixelCount=pixels;this.scratch=scratch;this.pixels=rgba;
      new Uint32Array(mem,scratch,this.max*8).fill(0);
      this.buffer=new ImageData(new Uint8ClampedArray(mem,rgba,4*pixels),w,h);
    }
    const a=new Float32Array(mem,this.view,32),b=new Uint32Array(mem,this.view,32);
    vp.toArray(a);
    camera.position.toArray(a,16);a[19]=camera.near;
    b[20]=w;b[21]=h;b[22]=rgba;b[23]=rgba+4*pixels;b[24]=scratch;
    a[29]=moving?.68:0;
    b[30]=this.openAir?this.world:0;
    // Camera roll, orbit elevation and off-axis tiles do not change focal length.
    const ortho=camera instanceof T.OrthographicCamera;
    if(ortho)a[19]=.01;
    a[31]=camera.projectionMatrix.elements[5]*h*(ortho?-.5:.5);
    if(this.openAir){
      const land=new Float32Array(mem,this.world,48);
      const c=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
      land[33]=(1+p[9])*c[5]/p[5]-c[9];land[34]=-2*c[5]/(p[5]*h);
    }
    const display=()=>{
      // Changing either canvas dimension clears the image. Defer it until
      // a full set of tiles is ready, avoiding a flash at gesture boundaries.
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}
      lastPaint.set(this.canvas,this);
    };
    const direct=()=>{
      this.tiled=false;
      k.draw(this.view,this.commands,this.count);
      this.triangles=b[26];this.vertices=b[27];this.objects=b[28];
      display();this.ctx.putImageData(this.buffer!,0,0);
      this.frame++;
    };
    if(onReady&&compiled&&this.count>300)this.tiles.warm(compiled,this.end);
    if(onReady&&this.frame&&this.count>300&&this.tiles.paint(mem,{
        view:this.view,commands:this.commands,world:this.world,memory:rgba,w,h,count:this.count
      },this.end,step,this.revision,out=>{
        if(!out)direct();
        else{
          display();this.tiled=true;this.triangles=this.vertices=this.objects=0;
          for(const q of out){
            const [x,y,right,bottom]=q.area;
            this.ctx.putImageData(new ImageData(q.pixels,right-x,bottom-y),x,y);
            this.triangles+=q.triangles;this.vertices+=q.vertices;this.objects+=q.objects;
          }
          this.frame++;
        }
        onReady();
      }))return true;
    direct();return false;
  }
  dispose(){
    if(lastPaint.get(this.canvas)===this)lastPaint.delete(this.canvas);
    this.tiles.dispose();
    this.shapes.clear();this.decals.clear();this.records.length=0;
  }
}
