import * as T from "three";
import {closedRoute} from "../garage/train";
import {baggageLoads} from "../sandbox/equipment";
import {along,cogZ,gearR,forkLength,linkage,linkSpacing,plus,ray,stays,tensioner,type XY} from "./geometry";
import {axleSpec} from "./standards";
import {lacing} from "./spokes";
import type {Studio} from "./studio";
import {carbon,gun,silver,black,grey,gold,wall,rubber,type XYZ} from "./art";

// A live dimension drawing. All distances stay in millimetres. It uses the
// production axle, lacing, linkage and pitch-line calculations, but omits
// threads, tread blocks, lettering and internal parts during a pointer drag.
// Nothing in this drawing is used for picking, inventory or simulation.
const up=new T.Vector3(0,1,0),matrix=new T.Matrix4(),delta=new T.Vector3();
const q=new T.Quaternion(),at=new T.Vector3(),size=new T.Vector3();
const z=(p:XY,n=0):XYZ=>[...p,n];
const mid=(p:XYZ,b:XYZ,f:number):XYZ=>[p[0]+(b[0]-p[0])*f,p[1]+(b[1]-p[1])*f,p[2]+(b[2]-p[2])*f];

function hoop(sides:number,part?:"tread"|"wall"){
  const segments=76;
  const geo=new T.TorusGeometry(1,.25,sides,segments);
  if(part){
    // A single cross-section with complementary index ranges. Both flanks
    // meet the crown on a shared seam, even at the narrowest tyre width.
    const src=geo.index!.array,indices:number[]=[];
    for(let j=0;j<sides;j++){
      const face=Math.cos(2*Math.PI*(j+.5)/sides);
      const wall=face<.4&&face>-.7;
      if(wall===(part==="wall"))indices.push(...src.subarray(j*6*segments,(j+1)*6*segments));
    }
    geo.setIndex(indices);
  }
  const {position:p,normal:n}=geo.attributes;
  const base=p.clone();
  let last="";
  return {geo,fit(r:number,t:number,width:number){
    const key=[r,t,width].join();
    if(last===key)return;
    last=key;
    for(let i=0;i<p.count;i++){
      p.setXYZ(i,(base.getX(i)-.25*n.getX(i))*r+t*n.getX(i),
        (base.getY(i)-.25*n.getY(i))*r+t*n.getY(i),width*n.getZ(i));
    }
    p.needsUpdate=true;
    geo.computeBoundingSphere();
  }};
}

export class Fitting {
  readonly root=new T.Group();
  private tyre=hoop(16,"tread");
  private sidewall=hoop(16,"wall");
  private rim=hoop(8);
  private ring=hoop(6);
  private shapes={
    tube:new T.CylinderGeometry(1,1,1,12),
    rod:new T.CylinderGeometry(1,1,1,5,1,true),
    block:new T.BoxGeometry(),
    round:new T.SphereGeometry(1,14,8),
    tyre:this.tyre.geo,side:this.sidewall.geo,rim:this.rim.geo,ring:this.ring.geo
  };
  private layers=new Map<string,T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>>();
  private instance(shape:keyof Fitting["shapes"],tone:string){
    const key=shape+tone;
    let layer=this.layers.get(key);
    if(!layer){
      const metal=tone===silver||tone===grey||tone===gun;
      const paint=new T.MeshStandardMaterial({color:tone,roughness:metal?.43:.53,metalness:metal?.56:.19});
      layer=new T.InstancedMesh(this.shapes[shape],paint,shape==="rod"?384:shape==="tube"?128:32);
      layer.count=0;layer.frustumCulled=false;
      layer.castShadow=shape!=="rod";
      layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.root.add(layer);this.layers.set(key,layer);
    }
    layer.setMatrixAt(layer.count++,matrix.compose(at,q,size));
  }
  private body(shape:keyof Fitting["shapes"],tone:string,p:XYZ,x=1,y=1,w=1){
    q.identity();at.set(...p);size.set(x,y,w);this.instance(shape,tone);
  }
  private bar(c:string,a:XYZ,b:XYZ,r:number,thin=false){
    delta.set(...b).sub(at.set(...a));at.addScaledVector(delta,.5);
    const l=delta.length();if(l<.0001)return;
    size.set(r,l,r);q.setFromUnitVectors(up,delta.multiplyScalar(1/l));
    this.instance(thin?"rod":"tube",c);
  }
  private pipe(c:string,ps:XYZ[],r:number,thin=false){
    for(let i=1;i<ps.length;i++)this.bar(c,ps[i-1],ps[i],r,thin);
  }
  private disk(c:string,p:XY,r:number,depth:number,axial=0){
    this.bar(c,z(p,axial-depth*.5),z(p,axial+depth*.5),r);
  }
  private wheel(s:Studio,p:XY,front:boolean,angle:number){
    const d=s.drawing,spec=axleSpec(d,s.quick,front);
    this.body("tyre",rubber,z(p));
    this.body("rim",carbon,z(p));
    this.body("side",d.width>41?wall:rubber,z(p));
    this.disk(gun,p,15,spec.width);
    this.disk(black,p,9,spec.width+28);
    this.disk(silver,p,d.width>41?90:80,2,spec.disc);
    this.disk(carbon,p,d.width>41?67:57,3,spec.disc);
    for(const root of [spec.rightFlange,spec.leftFlange])this.disk(grey,p,27,4,root);
    for(let i=0;i<d.spokes;i++){
      const {a,b,start,seat,weave,contact}=lacing(d,spec,i);
      const u=z(ray(p,angle+b,25),start),v=z(ray(p,angle+a,seat));
      if(weave){
        const bend=mid(u,v,weave);bend[2]=contact;
        this.bar(gun,u,bend,1.15,true);this.bar(gun,bend,v,1.15,true);
      }else this.bar(gun,u,v,1.15,true);
    }
  }
  update(s:Studio){
    const {drawing:d,datums:g,stroke}=s;
    for(const layer of this.layers.values())layer.count=0;
    const {head,bb,top,tube,crown,saddle,bar,stem,r,deck,pivot,axis,foot}=g;
    const rigid=d.suspension==="rigid",soft=d.suspension==="full";
    const nose=ray(g.front,Math.PI-head,stroke*s.strokeMM);
    const k=linkage(d,g),rear=k.pose(soft?stroke*120:0);
    const back=soft?rear.x:g.rear,finish=d.paint;
    const split=linkSpacing(d);
    const {hand,shoulder}=forkLength(d,g);
    const crankAngle=-.5-s.turns*2*Math.PI;
    this.tyre.fit(r-d.width*.5,d.width*.5,d.width*.5);
    this.sidewall.fit(r-d.width*.5,d.width*.5,d.width*.5);
    this.rim.fit(d.rim*.5-d.depth*.48,d.depth*.53,Math.min(21,d.width*.47));
    this.wheel(s,nose,true,0);
    this.wheel(s,back,false,-s.turns*2*Math.PI*d.ring/s.cog);

    this.bar(finish,z(bb),z(g.down),d.bars==="drop"?27:31);
    this.bar(finish,z(tube),z(top),18);
    this.bar(finish,z(bb),z(tube),19);
    this.bar(finish,z(top),z(crown),26);
    this.disk(finish,bb,31,68);
    for(const [a,b,c] of [[.06,.18,carbon],[.19,.205,gold],[.84,.92,carbon]] as const)
      this.bar(c,z(along(bb,g.down,a)),z(along(bb,g.down,b)),d.bars==="drop"?28:32);
    this.bar(carbon,z(top),z(stem),17);
    this.bar(gun,z(stem),z(bar),18);
    this.bar(carbon,z(bar,-d.bar/2),z(bar,d.bar/2),13);
    this.bar(carbon,z(tube),z(saddle),15);
    this.bar(black,z(tube),z(ray(tube,g.seat,-21)),22);
    this.body("round",black,z(plus(saddle,[-34,9])),93,17,70);
    this.body("round",carbon,z(plus(saddle,[58,8])),90,14,27);
    this.bar(gun,z(crown),z(hand),22);
    for(const side of [-1,1]){
      const w=side*(rigid?48:59);
      const leg=z(shoulder,w),span=z(nose,w);
      this.bar(rigid?finish:carbon,z(hand),leg,20);
      this.bar(rigid?finish:gold,leg,span,rigid?15:16);
      if(!rigid){
        this.bar(carbon,span,mid(span,leg,.72),21);
        this.bar(gun,mid(span,leg,.69),mid(span,leg,.74),23);
      }
      const grip=side*d.bar*.5;
      if(d.bars==="flat"){
        this.bar(black,z(bar,grip),z(bar,grip-side*126),18);
        this.bar(grey,z(bar,grip-side*137),z(plus(bar,[42,-27]),grip-side*53),5);
      }else{
        let last=z(bar,grip);
        for(let i=1;i<=15;i++){
          const a=i/15*Math.PI,next=z(plus(bar,[66*Math.sin(a),62*(Math.cos(a)-1)]),grip);
          this.bar(black,last,next,15);last=next;
        }
        this.bar(black,last,z(plus(bar,[-47,-124]),grip),15);
        this.bar(carbon,z(plus(bar,[48,-24]),grip),z(plus(bar,[86,23]),grip),15);
      }
      const at=soft?rear.joint:along(bb,tube,.86);
      const rails=stays(d,g,soft?k.home.joint:at);
      const rotation=soft?Math.atan2(back[1]-pivot[1],back[0]-pivot[0])-Math.atan2(g.rear[1]-pivot[1],g.rear[0]-pivot[0]):0;
      const transform=([x,y,h]:XYZ):XYZ=>[pivot[0]+Math.cos(rotation)*(x-pivot[0])-Math.sin(rotation)*(y-pivot[1]),
        pivot[1]+Math.sin(rotation)*(x-pivot[0])+Math.cos(rotation)*(y-pivot[1]),side*h];
      this.pipe(finish,rails.lower.map(transform),12);
      this.pipe(finish,rails.upper.map(transform),10);
      if(soft){
        this.pipe(finish,rails.strut.map(transform),10);
        this.bar(gun,z(rear.joint,side*split.joint),z(rear.tip,side*split.tip),11);
        this.bar(carbon,z(rear.tip,side*split.tip),z(axis,side*24),16);
        this.bar(carbon,z(axis,side*24),z(rear.eye,side*19),14);
      }
    }
    if(soft){
      this.bar(finish,z(bb),z(pivot),18);
      this.bar(finish,z(g.mountSeat),z(foot),16);
      const end=along(rear.eye,foot,Math.min(.88,k.home.shock*.5/Math.max(1,rear.shock)));
      this.bar(gold,z(foot),z(rear.eye),13);
      this.bar(black,z(rear.eye),z(end),22);
      for(const p of [axis,pivot,rear.tip,rear.joint])this.disk(grey,p,11,92);
    }
    const ring=gearR(d.ring),chainline=54;
    this.ring.fit(ring-4,5,3);this.body("ring",gun,z(bb,chainline));
    for(let i=0;i<5;i++)this.bar(carbon,z(bb,chainline),z(ray(bb,crankAngle+i*2*Math.PI/5,ring-5),chainline),8);
    for(const side of [-1,1]){
      const toe=ray(bb,crankAngle+(side<0?Math.PI:0),d.crank);
      this.bar(gun,z(bb,side*74),z(toe,side*74),15);
      this.body("block",carbon,z(toe,side*125),91,18,89);
    }
    const spec=axleSpec(d,s.quick,false);
    const plane=(i:number)=>cogZ(i,d.cogs.length,spec.offset);
    for(const [i,n] of d.cogs.entries())this.disk(i===s.gear?grey:gun,back,gearR(n),2,plane(i));
    const {path}=tensioner(d,g,back,s.cog,plane(s.gear));
    const [, ,u,v]=path;
    for(const [x,y,h,t] of [u,v])this.disk(gun,[x,y],Math.abs(t),8,h);
    this.bar(carbon,z(back,spec.hanger),[u[0],u[1],u[2]+8],12);
    this.bar(black,[u[0],u[1],u[2]+8],[v[0],v[1],v[2]+8],9);
    this.pipe(s.review.closed?grey:"#cc533a",closedRoute(path),3.5,true);
    if(d.rack!=="none"){
      const load=baggageLoads(d,s.b.config.plan?.kit);
      const p=d.rack==="post"?along(tube,saddle,d.anchor*.01):along(back,soft?rear.joint:along(bb,tube,.86),d.anchor*.01);
      const half=d.rackLength*.5;
      for(const side of [-1,1]){
        const a=side*78;
        const l=z(plus(deck,[-half,0]),a),v=z(plus(deck,[half,0]),a);
        this.bar(carbon,l,v,7);
        this.bar(gun,z(p,d.rack==="post"?side*16:a),v,6);
        if(d.rack==="stay")this.bar(gun,z(p,a),l,6);
        const mass=side>0?load.right:load.left;
        if(mass>0){
          const h=100+Math.min(215,mass*18);
          this.body("block","#a25d34",z(plus(deck,[0,-h*.48]),side*146),Math.min(225,1.62*half),h,122);
        }
      }
      for(const dx of [-half,0,half])this.disk(gun,plus(deck,[dx,0]),6,156);
    }
    for(const layer of this.layers.values()){
      layer.visible=layer.count>0;
      layer.instanceMatrix.needsUpdate=true;
    }
    return {nose,back};
  }
  dispose(){
    this.root.removeFromParent();
    for(const g of Object.values(this.shapes))g.dispose();
    for(const layer of this.layers.values()){layer.dispose();layer.material.dispose()}
    this.layers.clear();
  }
}
