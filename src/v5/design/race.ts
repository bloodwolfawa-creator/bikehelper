import * as T from "three";
import {bright,black,gun,grey,silver,carbon,gold,sea,fire,polar,tau,type Node} from "./art";
import {bearing,type Params} from "./mechanisms";
import type {Section} from "./sections";

// Separate turned surfaces. Each groove has a slightly greater radius of
// curvature than the ball. At z=0 the two tracks are tangent to the ball.
function turned(m:Section,group:Node,inner:boolean){
  const profile:number[][]=[];
  const s=inner?1:-1,r=inner?44:68,edge=inner?29:90,groove=12.65;
  const lip=r+s*(groove-Math.sqrt(groove**2-7**2));
  profile.push([edge,-15.6],[edge+s*1.4,-17],[lip-s*1.1,-17],[lip,-15.9],[lip,-14.8],
    [lip-s*.85,-14.6],[lip-s*.85,-12.7],[lip,-12.3]);
  for(let i=-14;i<=14;i++){
    const z=i*.5;
    profile.push([r+s*(groove-Math.sqrt(groove**2-z*z)),z]);
  }
  profile.push([lip,12.3],[lip-s*.85,12.7],[lip-s*.85,14.6],[lip,14.8],[lip,15.9],
    [lip-s*1.1,17],[edge+s*1.4,17],[edge,15.6],[edge,-15.6]);
  const g=m.geo("race-profile-"+inner,()=>new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),136).rotateX(Math.PI/2));
  m.mesh(group,g,inner?silver:grey,[0,0,0]);
  for(const z of [-16.96,16.96]){
    m.ring(group,gun,[0,0,z],edge+s*4.7,.36,112);
    m.ring(group,bright,[0,0,z],edge+s*5.6,.21,112);
  }
  m.box(group,inner?fire:sea,[0,edge+s*9.8,17.04],[2.75,6.9,.31],.14);
}

export function race(m:Section){
  const root=m.root,cage=m.group(root,0,0,0,"retainer"),inner=m.group(root,0,0,0,"innerRace"),
    outer=m.group(root,0,0,0,"outerRace"),seal=m.group(root);
  turned(m,inner,true);turned(m,outer,false);
  m.washer(inner,carbon,[0,0,0],29,21,47,72);
  m.washer(inner,grey,[0,0,24],28.9,21,2,72);
  const n=11,pcd=56;
  // Riveted pressed retainer. The windows open on both sides of each ball.
  const holes=Array.from({length:n},(_,i)=>polar(i*tau/n,pcd,7.74));
  const outline=Array.from({length:128},(_,i)=>polar(i*tau/128,64.26).slice(0,2) as [number,number]);
  for(const sign of [-1,1]){
    m.shape(cage,gold,[0,0,sign*10.9],outline,1.06,0,[[0,0,47.74],...holes]);
    for(const [x,y] of holes)m.ring(cage,gold,[x,y,sign*11.36],7.56,.49,32);
  }
  m.washer(outer,carbon,[0,0,-13.5],66.12,46,1.7,96);
  const from=Math.PI*1.072,to=Math.PI*1.43;
  m.arc(seal,black,[0,0,13.5],66.08,46,1.65,from,to,32);
  m.arc(seal,gun,[0,0,14.45],63.64,48.8,.34,from,to,32);
  m.arc(seal,grey,[0,0,14.61],60.1,59.2,.22,from,to,32);
  const balls=holes.map((_,i)=>{
    const a=i*tau/n,holder=m.group(cage,...polar(a,pcd)),mark=m.group(holder);
    holder.rotation.z=a;
    const ball=m.ball(holder,bright,[0,0,0],12,36);
    const spot=m.ball(mark,gun,[4.3,0,11.06],1.25,14);
    spot.scale.z=.51;
    const at=a+tau/(2*n);
    m.disk(cage,gold,polar(at,pcd),3.6,21,18);
    m.disk(cage,gun,polar(at,pcd,11.64),2.66,.67,20);
    m.disk(cage,grey,polar(at,pcd,11.99),1.46,.14,16);
    const arrow=m.arrow(root,fire,0,0,21,0,25,1.8);
    return {holder,ball,mark,arrow};
  });
  m.batch(cage);
  m.tag("外圈",root,[-64,48,17],-.9,-.73);
  const innerPoint=m.group(root);
  m.tag("内圈",innerPoint,[24,30,17],.92,-.61);
  m.tag("滚珠",balls[2].holder,[0,0,12],.89,.67);
  m.tag("保持架",cage,polar(tau*6.5/n,56,12),-.9,.68);
  return (t:number,p:Params)=>{
    const f=bearing(t,p),amp=.028,dx=f.x*amp,dy=f.y*amp,fit=f.offset*amp,split=p.split*.01;
    // Only the removable seal is peeled back in this section. A deep
    // groove traps the rolling elements even if the seal is removed.
    outer.rotation.z=f.outerAngle;inner.rotation.z=f.innerAngle;inner.position.set(dx,dy,0);
    innerPoint.position.copy(inner.position);
    inner.scale.x=inner.scale.y=1+fit/44;
    cage.rotation.z=f.cage;cage.position.set(dx*.5,dy*.5,0);
    seal.position.z=split*39;seal.rotation.z=-split*.44;
    balls.forEach(({ball,holder,mark,arrow},i)=>{
      const theta=i*tau/n,a=theta+f.cage;
      holder.position.set(...polar(theta,pcd+fit*.5));
      const squash=Math.pow(f.loads[i]/6.2,2/3)*amp*.5;
      ball.scale.set(12-squash,12+squash*.38,12+squash*.38);
      mark.rotation.z=f.spin-a;
      arrow.visible=p.arrows&&f.loads[i]>3;
      arrow.position.set(...polar(a,58,20));arrow.rotation.z=a;
      arrow.scale.x=.24+Math.min(1.62,Math.sqrt(f.loads[i])*.027);
    });
    return f;
  };
}
