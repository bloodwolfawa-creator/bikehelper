import * as T from "three";

// A revision covers the local pose *and* its parent. Hidden components
// keep their old revision so an axle moved while hidden is solved again
// as soon as it is visible. Weak keys do not retain retired scenes.
type Pose={
  x:number;y:number;z:number;i:number;j:number;k:number;w:number;
  a:number;b:number;c:number;parent:number;world:T.Matrix4;stamp:number;
};
const poses=new WeakMap<T.Object3D,Pose>();
let serial=0;
export function poseOf(node:T.Object3D){return poses.get(node)?.stamp}
export function updateVisible(node:T.Object3D,parent=0){
  if(!node.visible)return;
  const p=node.position,q=node.quaternion,s=node.scale;
  let last=poses.get(node);
  if(!last){
    last={x:0,y:0,z:0,i:0,j:0,k:0,w:0,a:0,b:0,c:0,parent:-1,world:new T.Matrix4(),stamp:0};
    poses.set(node,last);
  }
  // Directly authored world matrices and matrices temporarily updated by
  // attachment solvers must never be mistaken for our last displayed pose.
  if(!node.matrixAutoUpdate||!node.matrixWorldAutoUpdate||parent!==last.parent||
    p.x!==last.x||p.y!==last.y||p.z!==last.z||
    q.x!==last.i||q.y!==last.j||q.z!==last.k||q.w!==last.w||
    s.x!==last.a||s.y!==last.b||s.z!==last.c||!last.world.equals(node.matrixWorld)){
    node.updateWorldMatrix(false,false);
    last.x=p.x;last.y=p.y;last.z=p.z;
    last.i=q.x;last.j=q.y;last.k=q.z;last.w=q.w;
    last.a=s.x;last.b=s.y;last.c=s.z;last.parent=parent;
    if(!last.stamp||!last.world.equals(node.matrixWorld)){
      last.world.copy(node.matrixWorld);last.stamp=++serial;
    }
  }
  const children=node.children;
  for(let i=0;i<children.length;i++)updateVisible(children[i],last.stamp);
}
