import assert from "node:assert/strict";
import {build} from "esbuild";

// Independently compare the two polygon sections used for extrusion.
// A wide tooth must clear its own groove and hit every narrower land.
const {outputFiles}=await build({entryPoints:["src/v5/garage/spline.ts"],bundle:true,format:"esm",write:false});
const {pitch,splineProfile,splineTurn}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const shaft=splineProfile(false),bore=splineProfile(true);
function inside([x,y],points){
  let contained=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [u,v]=points[i],[a,b]=points[j];
    if((v>y)!==(b>y)&&x<(a-u)*(y-v)/(b-v)+u)contained=!contained;
  }
  return contained;
}
const turn=([x,y],a)=>[x*Math.cos(a)-y*Math.sin(a),y*Math.cos(a)+x*Math.sin(a)];
for(let i=0;i<9;i++){
  const collides=bore.some(point=>inside(turn(point,i*pitch),shaft))||
    shaft.some(point=>!inside(turn(point,-i*pitch),bore));
  assert.equal(collides,i!==0,"indexed tooth at "+i);
}
assert(shaft.every(p=>inside(p,bore)));
assert(!bore.some(p=>inside(p,shaft)));
for(const direction of [1,-1]){
  assert.equal(splineTurn(direction,direction),0);
  assert.equal(splineTurn(direction,.94*direction),0);
  const partial=splineTurn(direction,.32*direction);
  assert(Math.abs(partial-.68*direction)<1e-7);
  assert.equal(splineTurn(partial,direction),0);
  assert(Math.abs(splineTurn(direction,-.32*direction))>1);
}
console.log("Keyed stack: one fit, eight blocked offsets, two-way incremental rotation and seating passed");
