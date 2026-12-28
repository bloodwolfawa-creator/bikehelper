// Deterministic visibility, geometry and storage checks. No system GPU required.
import {build} from "esbuild";
import assert from "node:assert/strict";

const {outputFiles}=await build({
  stdin:{resolveDir:process.cwd(),contents:'export * as T from "three";export * from "./src/v5/render/kernel";export * from "./src/v5/render/solids";export * from "./src/v5/render/poses"'},
  format:"esm",platform:"node",bundle:true,write:false
});
const {T,kernel,reserve,outline,Solids,poseOf,updateVisible}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const k=kernel(true);
assert(k,"The bundled module must instantiate");
// Include an external measurement, cancellation, hidden and re-parented
// descendants and manual shear matrices in the incremental transform check.
{
  const main=new T.Group(),axle=new T.Group(),rim=new T.Group(),leaf=new T.Group();
  main.add(axle);axle.add(rim);rim.add(leaf);
  main.scale.set(.01,.01,.01);axle.position.set(27,15,-48);
  rim.position.set(-61,-81,-13);leaf.position.set(0,13,1);
  const verify=()=>{
    updateVisible(main);
    main.traverseVisible(o=>{
      if(!o.matrixWorldAutoUpdate)return;
      const m=o.matrixAutoUpdate?new T.Matrix4().compose(o.position,o.quaternion,o.scale):o.matrix.clone();
      if(o.parent)m.premultiply(o.parent.matrixWorld);
      assert.deepEqual(o.matrixWorld.elements,m.elements);
    });
  };
  verify();
  const first=poseOf(leaf);verify();assert.equal(first,poseOf(leaf));
  axle.visible=false;rim.rotation.x+=.21;axle.position.y+=7;verify();
  axle.visible=true;verify();assert.notEqual(first,poseOf(leaf));
  const a=leaf.position.clone();
  leaf.position.set(3,5,7);leaf.getWorldPosition(new T.Vector3());leaf.position.copy(a);verify();
  rim.matrixAutoUpdate=false;
  rim.matrix.makeShear(.1,0,0,0,0,0);verify();
  rim.matrix.elements[9]=-.2;verify();rim.matrixAutoUpdate=true;verify();
  main.add(rim);verify();axle.add(rim);verify();
  main.matrixWorldAutoUpdate=false;main.matrixWorld.makeTranslation(7,4,1);verify();
  main.matrixWorldAutoUpdate=true;verify();
  for(let n=0;n<50;n++){axle.rotation.z=n*.7;verify()}
}
const geom=new T.SphereGeometry(1,54,30),snapshot=geom.attributes.position.array.slice();
const reduced=outline(geom,15,15,15,.35);
assert(reduced?.length<geom.index.count/2&&reduced.length>=36&&reduced.length%3===0);
assert(reduced.every(i=>i<geom.attributes.position.count));
assert.deepEqual(geom.attributes.position.array,snapshot);
assert.equal(outline(geom,1,0,1,.4),undefined);
assert.notEqual(k.memory,kernel().memory);

// An ordinary mesh, two instances and a translucent object remain individually
// selectable. An edited vertex must leave the immutable combined buffer.
const scene=new T.Scene(),root=new T.Group();
scene.add(root);
const skin=new T.MeshStandardMaterial({color:0xf49328});
const sphere=new T.Mesh(geom,skin),copies=new T.InstancedMesh(new T.BoxGeometry(),skin,2);
copies.setMatrixAt(0,new T.Matrix4().makeTranslation(1,0,0));
copies.setMatrixAt(1,new T.Matrix4().makeTranslation(2,0,0));
const lens=new T.Mesh(geom,new T.MeshStandardMaterial({transparent:true,opacity:.5}));
root.add(sphere,copies,lens);
root.updateMatrixWorld();
const solids=new Solids(root,15);
const camera=new T.PerspectiveCamera();
const draw=(count,other,light=false)=>{
  let invoked=0;
  solids.draw(scene,camera,{render(){
    invoked++;
    assert.equal(root.visible,false);
    const sum=solids.pools.reduce((q,p)=>q+(p.mesh.visible?p.mesh.geometry.drawRange.count:0),0);
    if(count===null)assert(sum>0&&sum<geom.index.count);
    else assert.equal(sum,count);
    assert.deepEqual(solids.extras.children.map(c=>c.id),other.map(c=>c.id));
  }},true,light);
  assert.equal(invoked,1);
  assert(root.visible&&scene.children.length===1&&sphere.parent===root);
};
const n=geom.index.count,box=copies.geometry.index.count;
draw(n+2*box,[lens]);
draw(null,[lens],true);
sphere.visible=false;copies.count=1;draw(box,[lens]);
sphere.visible=true;geom.attributes.position.needsUpdate=true;draw(box,[sphere,lens]);
copies.count=0;draw(0,[sphere,lens]);
assert.throws(()=>solids.draw(scene,camera,{render(){throw Error("abort")}},false,false),/abort/);
assert(root.visible&&scene.children.length===1);
solids.dispose();

// C ABI fixture. Test real reciprocal depth, intermittent near-plane cuts,
// non-square viewports, restoration after an empty frame and clipping.
const width=107,height=79,size=width*height;
const v=Number(k.__heap_base.value),list=v+128,shape=list+2*28*4,position=shape+64;
const normal=position+36,index=normal+36,cache=index+12,rgba=cache+3*32,depth=rgba+size*4;
reserve(k.memory,depth+size*4+64);
const mem=k.memory.buffer,f=(address,n)=>new Float32Array(mem,address,n),u=(address,n)=>new Uint32Array(mem,address,n);
const proj=new T.PerspectiveCamera(60,width/height,.1,50).projectionMatrix;
f(v,16).set(proj.elements);
f(v,32)[19]=.1;f(v,32)[31]=height*proj.elements[5]/2;
u(v,32).set([width,height,rgba,depth,cache],20);
u(shape,16).set([position,normal,index,3,0,0]);
f(shape,16).set([0,0,0,1,1,3],6);u(shape,16)[14]=3;
k.sequence(index,3);
for(let i=0;i<2;i++){
  const a=list+i*28*4;
  f(a,28).set(new T.Matrix4().makeTranslation(0,0,-i).elements);
  f(a,28).set(i?[0,255,0,1]:[255,0,0,1],16);
  u(a,28).set([shape,2,0],25);
}
const pixels=u(rgba,size),middle=(size-1)/2;
const sentinel=u(depth+size*4,16);sentinel.fill(0xdeadbeef);
const triangle=(x=-1,y=-1,z=-1)=>{
  f(position,9).set([-.31,-.28,x,.31,-.28,y,0,.36,z]);
  k.draw(v,list,1);
  assert(sentinel.every(n=>n===0xdeadbeef));
  return pixels.reduce((a,c)=>a+Number(c!==0),0);
};
assert(triangle()>500);
assert.equal(pixels[middle],0xff0000ff);
k.draw(v,list,2);assert.equal(pixels[middle],0xff0000ff);
f(list,28)[14]=-2;
k.draw(v,list,2);assert.equal(pixels[middle],0xff00ff00);
f(list,28)[14]=0;
assert(triangle(-1,-1,.01)>0);
assert(triangle(-1,.01,.01)>0);
assert.equal(triangle(.01,.01,.01),0);
assert(triangle()>500);
// Depth must also distinguish the faces of an orthographic workshop jig.
const ortho=new T.OrthographicCamera(-1,1,1,-1,.1,50);
f(v,16).set(ortho.projectionMatrix.elements);f(v,32)[31]=-height*.5;
k.draw(v,list,2);assert.equal(pixels[middle],0xff0000ff);
f(list,28)[14]=-2;
k.draw(v,list,2);assert.equal(pixels[middle],0xff00ff00);
for(const base of [list,list+28*4]){
  u(base,28)[26]|=16;f(base,28)[19]=.5;
}
k.draw(v,list,2);
assert(Math.abs((pixels[middle]>>>24)-191)<=1,"Repeated translucent surfaces must remain translucent");
k.draw(v,list,0);assert(pixels.every(c=>!c));
console.log("Renderer OK. Independent pose storage, index bounds, visibility, near clipping, occlusion, exceptions and empty frames.");
