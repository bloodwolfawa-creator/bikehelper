import type {Surface} from "../../v4/head/surface";
import {outline} from "./kernel";
import {poseOf} from "./poses";
import * as T from "three";

// The operating model is also the picking model. Keep its hierarchy, per-part
// materials, transforms and exact geometry. Only the draw submission is flat.
// Each rigid surface gets eight RGBA texels (one row never straddles a texture
// scanline). An animated frame uploads the poses, not all the vertices.
const stride=32,width=1024;
const header=`
attribute float body;
uniform highp sampler2D bodies;
vec4 recordAt(int field) {
  int i = int(body) * 8 + field;
  return texelFetch(bodies, ivec2(i % 1024, i / 1024), 0);
}
`;
const finish=`
varying vec4 vPaint;
varying vec4 vGlow;
`;
const transform=`
  vec4 rw0 = recordAt(0);
  vec4 rw1 = recordAt(1);
  vec4 rw2 = recordAt(2);
  vec4 localPoint = vec4(position, 1.);
  vec3 transformed = vec3(dot(rw0, localPoint), dot(rw1, localPoint), dot(rw2, localPoint));
`;
function program(texture:T.DataTexture,depth:boolean){
  return (shader:Parameters<T.Material["onBeforeCompile"]>[0])=>{
    shader.uniforms.bodies={value:texture};
    const vertex=header+shader.vertexShader.replace("#include <begin_vertex>",transform);
    if(depth){shader.vertexShader=vertex;return}
    shader.vertexShader=finish+vertex.replace("#include <beginnormal_vertex>",`
      vec4 n0=recordAt(3);
      vec3 objectNormal=vec3(dot(n0.xyz,normal),dot(recordAt(4).xyz,normal),dot(recordAt(5).xyz,normal));
      vPaint=recordAt(6);
      vGlow=recordAt(7);`);
    shader.fragmentShader=finish+shader.fragmentShader
      .replace("vec4( diffuse, opacity )","vec4( vPaint.rgb, opacity )")
      .replace("vec3 totalEmissiveRadiance = emissive;","vec3 totalEmissiveRadiance = vGlow.rgb;")
      .replace("#include <roughnessmap_fragment>","float roughnessFactor = vPaint.a;")
      .replace("#include <metalnessmap_fragment>","float metalnessFactor = vGlow.a;");
  };
}

function solid(m:T.Material|T.Material[]):m is T.MeshStandardMaterial {
  return m instanceof T.MeshStandardMaterial&&m.type==="MeshStandardMaterial"&&
    !m.transparent&&!m.envMap&&!m.map&&!m.normalMap&&!m.roughnessMap&&!m.metalnessMap&&!m.alphaMap&&
    !m.vertexColors&&!m.flatShading&&!m.wireframe&&!m.clippingPlanes&&m.depthWrite&&m.depthTest&&m.visible;
}
type Slot={
  pose?:number;instances?:number;
  source:T.Mesh;geo:T.BufferGeometry;version:number;start:number;capacity:number;
  small?:Uint32Array;count:number;visible:number;skin:T.Material;first:number;length:number;side:T.Side;index:number;
};
type Pool={mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;slots:Slot[];all:Uint32Array};
const matrix=new T.Matrix4();
function write(a:Float32Array,o:number,m:T.Matrix4,s:T.MeshStandardMaterial){
  const e=m.elements;
  // Cofactors already give the inverse transpose up to a scalar,
  // which the lighting shader removes when normalizing. Mirrored
  // meshes use the stock renderer's per-draw winding reversal.
  const x=e[5]*e[10]-e[6]*e[9],y=e[6]*e[8]-e[4]*e[10],z=e[4]*e[9]-e[5]*e[8];
  if(e[0]*x+e[1]*y+e[2]*z<=0)return false;
  a[o]=e[0];a[o+1]=e[4];a[o+2]=e[8];a[o+3]=e[12];
  a[o+4]=e[1];a[o+5]=e[5];a[o+6]=e[9];a[o+7]=e[13];
  a[o+8]=e[2];a[o+9]=e[6];a[o+10]=e[10];a[o+11]=e[14];
  a[o+12]=x;a[o+13]=e[9]*e[2]-e[10]*e[1];a[o+14]=e[1]*e[6]-e[2]*e[5];
  a[o+16]=y;a[o+17]=e[10]*e[0]-e[8]*e[2];a[o+18]=e[2]*e[4]-e[0]*e[6];
  a[o+20]=z;a[o+21]=e[8]*e[1]-e[9]*e[0];a[o+22]=e[0]*e[5]-e[1]*e[4];
  a[o+24]=s.color.r;a[o+25]=s.color.g;a[o+26]=s.color.b;a[o+27]=s.roughness;
  a[o+28]=s.emissive.r*s.emissiveIntensity;a[o+29]=s.emissive.g*s.emissiveIntensity;
  a[o+30]=s.emissive.b*s.emissiveIntensity;a[o+31]=s.metalness;
  return true;
}
export class Solids{
  private cache=new T.Group();
  private extras=new T.Group();
  private lookup=new Map<T.Object3D,Slot>();
  private texture:T.DataTexture;
  private data:Float32Array;
  private pools:Pool[]=[];
  private depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  private light=false;
  constructor(readonly root:T.Object3D,readonly density:number,private surface?:Surface){
    this.cache.add(this.extras);
    const sets=new Map<number,Slot[]>();
    let total=0;
    root.traverse(source=>{
      if(!(source instanceof T.Mesh)||source.userData.accessory||!solid(source.material))return;
      const geo=source.geometry as T.BufferGeometry;
      const {position,normal}=geo.attributes;
      if(!position||!normal||!position.count||position.itemSize!==3||normal.itemSize!==3||
        geo.drawRange.start||Number.isFinite(geo.drawRange.count)||source instanceof T.SkinnedMesh||source instanceof T.InstancedMesh&&source.instanceColor)return;
      const capacity=source instanceof T.InstancedMesh?source.instanceMatrix.count:1;
      if(!capacity||total+capacity>65535)return;
      const side=source.material.side;
      const key=side+4*Number(source.castShadow)+8*Number(source.receiveShadow);
      let slots=sets.get(key);
      if(!slots)sets.set(key,slots=[]);
      slots.push({source,geo,version:(position as T.BufferAttribute).version,start:total,capacity,side,
        count:-1,visible:0,skin:source.material,first:0,length:0,index:0});
      this.lookup.set(source,slots[slots.length-1]);
      total+=capacity;
    });
    const rows=Math.max(1,Math.ceil(total*8/width));
    this.data=new Float32Array(width*rows*4);
    this.texture=new T.DataTexture(this.data,width,rows,T.RGBAFormat,T.FloatType);
    this.depth.onBeforeCompile=program(this.texture,true);
    this.depth.customProgramCacheKey=()=>"body-depth";
    for(const slots of sets.values())this.build(slots);
    if(density>0)this.prepare();
  }
  private prepare(){
    const cache=new Map<string,Uint32Array|undefined>();
    const factor=this.density,scale=new T.Vector3(),instance=new T.Vector3();
    for(const s of this.lookup.values()){
      if(s.length<54)continue;
      const m=s.source;
      scale.setFromMatrixScale(m.matrixWorld);
      if(m instanceof T.InstancedMesh){
        m.getMatrixAt(0,matrix);
        scale.multiply(instance.setFromMatrixScale(matrix));
      }
      scale.multiplyScalar(factor);
      const key=s.geo.id+"/"+scale.x.toFixed(3)+"/"+scale.y.toFixed(3)+"/"+scale.z.toFixed(3);
      if(!cache.has(key))cache.set(key,outline(s.geo,scale.x,scale.y,scale.z,.22));
      const idx=cache.get(key);
      if(!idx)continue;
      const small=s.small=new Uint32Array(idx.length*s.capacity);
      for(let i=0;i<s.capacity;i++){
        const base=s.index+i*s.geo.attributes.position.count,offset=i*idx.length;
        for(let j=0;j<idx.length;j++)small[offset+j]=idx[j]+base;
      }
    }
  }
  private build(slots:Slot[]){
    let vertices=0,indices=0;
    for(const s of slots){
      const n=s.geo.attributes.position.count;
      s.length=s.geo.index?.count??n;
      s.first=indices;s.index=vertices;
      vertices+=n*s.capacity;
      indices+=s.length*s.capacity;
    }
    const positions=new Float32Array(vertices*3),normals=new Int16Array(vertices*3),bodies=new Uint16Array(vertices);
    const all=new Uint32Array(indices);
    for(const s of slots){
      const {position,normal}=s.geo.attributes,idx=s.geo.index?.array;
      const n=position.count;
      for(let i=0;i<s.capacity;i++){
        const offset=s.index+n*i;
        positions.set(position.array,offset*3);
        if(!i)for(let j=0;j<n*3;j++)normals[offset*3+j]=Math.round(normal.array[j]*32767);
        else normals.copyWithin(offset*3,s.index*3,s.index*3+n*3);
        bodies.fill(s.start+i,offset,offset+n);
        const at=s.first+s.length*i;
        if(idx)for(let j=0;j<s.length;j++)all[at+j]=idx[j]+offset;
        else for(let j=0;j<s.length;j++)all[at+j]=j+offset;
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(positions,3));
    g.setAttribute("normal",new T.BufferAttribute(normals,3,true));
    g.setAttribute("body",new T.BufferAttribute(bodies,1));
    g.setIndex(new T.BufferAttribute(new Uint32Array(indices),1).setUsage(T.DynamicDrawUsage));
    g.boundingSphere=new T.Sphere(new T.Vector3(),Infinity);
    const {source,side}=slots[0],mat=new T.MeshStandardMaterial({side});
    mat.onBeforeCompile=program(this.texture,false);mat.customProgramCacheKey=()=>"body-standard";
    const mesh=new T.Mesh(g,mat);
    mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;
    mesh.frustumCulled=false;mesh.customDepthMaterial=this.depth;
    mesh.matrixAutoUpdate=false;
    this.cache.add(mesh);
    this.pools.push({mesh,slots,all});
  }
  private visit=(node:T.Object3D)=>{
    const s=this.lookup.get(node);
    if(!s){
      if(node instanceof T.Mesh||node instanceof T.Line||node instanceof T.Points)this.extras.children.push(node);
      return;
    }
    const {source:m,geo:g}=s,skin=m.material;
    if(skin!==s.skin||!skin.visible||skin.transparent||skin.side!==s.side||m.layers.mask!==1||m.geometry!==g||
      (g.attributes.position as T.BufferAttribute).version!==s.version||g.drawRange.start||Number.isFinite(g.drawRange.count)){
      if(!solid(skin)||skin.side!==s.side||m.layers.mask!==1||m.geometry!==g||
        (g.attributes.position as T.BufferAttribute).version!==s.version||g.drawRange.start||Number.isFinite(g.drawRange.count)){
        this.extras.children.push(m);return;
      }
      s.skin=skin;
    }
    const mat=skin as T.MeshStandardMaterial;
    const pose=poseOf(m),instances=(m as T.InstancedMesh).instanceMatrix?.version;
    if(pose&&pose===s.pose&&instances===s.instances&&s.count>0&&s.count===((m as T.InstancedMesh).count??1)){
      const a=this.data,o=s.start*stride;
      if(a[o+24]===Math.fround(mat.color.r)&&a[o+25]===Math.fround(mat.color.g)&&a[o+26]===Math.fround(mat.color.b)&&
         a[o+27]===Math.fround(mat.roughness)&&a[o+28]===Math.fround(mat.emissive.r*mat.emissiveIntensity)&&
         a[o+29]===Math.fround(mat.emissive.g*mat.emissiveIntensity)&&a[o+30]===Math.fround(mat.emissive.b*mat.emissiveIntensity)&&
         a[o+31]===Math.fround(mat.metalness)){
        s.visible=s.count;return;
      }
    }
    s.pose=pose;s.instances=instances;
    if(m instanceof T.InstancedMesh){
      if(m.count>s.capacity){this.extras.children.push(m);return}
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,matrix);
        if(!write(this.data,(s.start+i)*stride,matrix.premultiply(m.matrixWorld),mat)){
          this.extras.children.push(m);return;
        }
      }
      s.visible=m.count;
    }else if(write(this.data,s.start*stride,m.matrixWorld,mat))s.visible=1;
    else this.extras.children.push(m);
  };
  private sync(low:boolean){
    this.extras.children.length=0;
    this.root.traverseVisible(this.visit);
    for(const {mesh,slots,all} of this.pools){
      let dirty=this.light!==low;
      for(const s of slots){
        if(s.visible!==s.count){s.count=s.visible;dirty=true}
        s.visible=0;
      }
      // Rebuild the element list only on a change of membership.
      if(!dirty)continue;
      const index=mesh.geometry.index!;
      let count=0;
      for(const s of slots)if(s.count){
        if(low&&s.small){
          const n=s.count*s.small.length/s.capacity;
          index.array.set(s.count===s.capacity?s.small:s.small.subarray(0,n),count);
          count+=n;continue;
        }
        const n=s.count*s.length;
        index.array.set(all.subarray(s.first,s.first+n),count);count+=n;
      }
      mesh.visible=count>0;
      mesh.geometry.setDrawRange(0,count);
      index.clearUpdateRanges();if(count)index.addUpdateRange(0,count);
      index.needsUpdate=true;
    }
    this.light=low;
    this.texture.needsUpdate=true;
  }
  draw(scene:T.Scene,camera:T.Camera,renderer:T.WebGLRenderer,update:boolean,low:boolean){
    if(update||low!==this.light)this.sync(low);
    // Keep the source hierarchy attached for picking. With world
    // matrices current, the renderer can draw the remaining leaf objects
    // directly without revisiting several thousand groups in each pass.
    scene.add(this.cache);
    this.root.visible=false;
    try{renderer.render(scene,camera);this.surface?.rendered()}
    finally{
      this.root.visible=true;
      scene.remove(this.cache);
    }
  }
  dispose(){
    this.texture.dispose();
    for(const p of this.pools)p.mesh.geometry.dispose();
    const materials=[this.depth,...this.pools.map(p=>p.mesh.material)];
    if(this.surface)this.surface.retire(materials);
    else for(const material of materials)material.dispose();
  }
}
