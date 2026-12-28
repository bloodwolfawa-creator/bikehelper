import * as T from "three";

// A revision covers the local pose *and* its parent. Hidden components
// keep their old revision so an axle moved while hidden is solved again
// as soon as it is visible. Weak keys do not retain retired scenes.
type Pose={
  x:number;y:number;z:number;i:number;j:number;k:number;w:number;
  a:number;b:number;c:number;parent:number;world:T.Matrix4;manual?:T.Matrix4;stamp:number;
};
const poses=new WeakMap<T.Object3D,Pose>();
let serial=0;
export function poseOf(node:T.Object3D){return poses.get(node)?.stamp}

function solve(node:T.Object3D,parent:number){
  if(!node.visible)return;
  const p=node.position,q=node.quaternion,s=node.scale;
  let last=poses.get(node);
  if(!last){
    last={x:0,y:0,z:0,i:0,j:0,k:0,w:0,a:0,b:0,c:0,parent:-1,world:new T.Matrix4(),stamp:0};
    poses.set(node,last);
  }
  const world=node.matrixWorld;
  if(!node.matrixWorldAutoUpdate){
    // Application-owned world matrices also drive their children.
    if(!last.stamp||!last.world.equals(world)){
      last.world.copy(world);last.stamp=++serial;
    }
    last.parent=-1;
  }else{
    let dirty=false;
    if(node.matrixAutoUpdate){
      if(last.parent<0||last.manual||p.x!==last.x||p.y!==last.y||p.z!==last.z||
          q.x!==last.i||q.y!==last.j||q.z!==last.k||q.w!==last.w||
          s.x!==last.a||s.y!==last.b||s.z!==last.c){
        last.x=p.x;last.y=p.y;last.z=p.z;
        last.i=q.x;last.j=q.y;last.k=q.z;last.w=q.w;
        last.a=s.x;last.b=s.y;last.c=s.z;last.manual=undefined;
        dirty=true;
      }
      // A temporary pose used for picking may have composed a different
      // matrix and then returned the local components to their old values.
      if(dirty||node.matrixWorldNeedsUpdate)node.updateMatrix();
    }else if(!last.manual||!last.manual.equals(node.matrix)){
      (last.manual??=new T.Matrix4()).copy(node.matrix);dirty=true;
    }
    if(dirty||last.parent!==parent){
      // A moving hub does not require re-composing each local spoke, bolt
      // and bearing transform. Only propagate the changed parent matrix.
      if(node.parent)world.multiplyMatrices(node.parent.matrixWorld,node.matrix);
      else world.copy(node.matrix);
      last.world.copy(world);last.parent=parent;last.stamp=++serial;
    }else if(!last.world.equals(world)){
      world.copy(last.world);
      if(node.matrixAutoUpdate)node.updateMatrix();
    }
    node.matrixWorldNeedsUpdate=false;
  }
  const children=node.children;
  for(let i=0;i<children.length;i++)solve(children[i],last.stamp);
}
export function updateVisible(node:T.Object3D){
  // Subtrees can be measured independently of their containing scene.
  solve(node,node.parent?++serial:0);
}
