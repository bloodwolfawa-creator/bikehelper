import * as T from "three";
import {wall,black,bright,carbon,dark,grey,gun,polar,silver,tau,type Drawing,type Node,type XYZ} from "../design/art";
import {hubRing} from "../design/floating";
import {bridge} from "./rim";
import {lacedWire} from "./wire";
import {quick,sealed} from "../equipment/plans";
import type {Design} from "../design/geometry";
import {axleSpec,type AxleSpec} from "../design/standards";
import {aim,bearingUnit,keyHead,screw,threadMesh} from "./fasteners";
import type {Side} from "./kit";

// Revolve the actual U section rather than a solid torus. This leaves
// an opening for the tube, a pair of beads and a separate recessed rim bed.
export function wheelSection(m:Drawing,d:Design,rim:Node,tyre:Node,tape:Node){
  const half=d.width/2,bead=d.rim/2,inner=bead-d.depth,wide=d.width>38;
  const flank=Math.min(wide?15.5:12.5,half*.98),seat=flank-2.5;
  const shell=(p:Node,c:string,profile:[number,number][],closed=true)=>{
    const g=m.geo("revolve/"+profile,()=>{
      const outline=profile.map(([r,z])=>new T.Vector2(r,z));
      if(closed)outline.push(outline[0]);
      return new T.LatheGeometry(outline,132).rotateX(Math.PI/2);
    });
    m.mesh(p,g,c,[0,0,0]);
  };
  const arc=(from:number,to:number,r:number,n:number):[number,number][]=>Array.from({length:n+1},(_,i)=>{
    const a=from+(to-from)*i/n;
    return [bead+half+r*Math.cos(a),r*Math.sin(a)];
  });
  const extent=2.13,skin=Math.min(2,half*.1);
  shell(tyre,black,[[bead-1,-seat],[bead+1,-seat-1],...arc(-extent,extent,half,32),
    [bead+1,seat+1],[bead-1,seat],[bead-.5,seat-2.4],[bead+4,seat-2.3],...arc(extent,-extent,half-skin,29),
    [bead+4,-seat+2.3],[bead-.5,-seat+2.4]]);
  for(const sign of [-1,1]){
    m.ring(tyre,gun,[0,0,(seat-1)*sign],bead+.5,1.36,106);
    shell(tyre,wall,arc(sign<0?-2.06:1.18,sign<0?-1.18:2.06,half+.23,10),false);
    m.ring(tyre,black,[0,0,sign*(half+.21)],bead+half,.39,106);
  }
  const hook=flank-1.8,mid=bead-5.6,heel=Math.min(6,flank-3);
  // Separate the two structural bridges. The outer one takes a nipple
  // head during service. The inner one bears against its underside.
  for(const side of [-1,1]){
    const profile:[number,number][]=[[inner,heel],[inner+d.depth*.16,flank*.76],[mid,flank],[bead+3,flank],
      [bead+3,hook+.7],[bead+1.6,hook+.7],[bead+1.6,hook],[bead-1.4,hook],[bead-1.4,heel],
      [bead-3.5,heel-.8],[bead-4.7,heel-.8],[mid-.1,flank-1.3],
      [inner+1.8+d.depth*.16,flank*.76-1.1],[inner+1.8,heel]];
    shell(rim,carbon,profile.map(([x,y])=>[x,side*y]),false);
  }
  bridge(m,rim,inner,inner+1.8,heel,d.spokes,2.32);
  bridge(m,rim,bead-4.7,bead-3.5,heel-.8,d.spokes,3.5);
  bridge(m,tape,bead-3.5,bead-2.92,heel-.7,d.spokes,0,m.b.config.plan?.slots["slot.wheelset"]===sealed?"#223641":"#779eae");
  return flank;
}
function flange(m:Drawing,p:Node,c:string,at:number,n:number,r:number,pitch:number,bore:number,t:number,hole:number,angle:number){
  const g=m.geo("flange/"+[n,r,pitch,bore,t,hole,angle],()=>{
    const shape=new T.Shape();
    shape.absarc(0,0,r,0,tau,false);
    for(let i=-1;i<n;i++){
      const [x,y]=polar(angle+tau*i/n,i<0?0:pitch);
      const cut=new T.Path();cut.absarc(x,y,i<0?bore:hole,0,tau,true);shape.holes.push(cut);
    }
    return new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false,curveSegments:9}).translate(0,0,-t/2);
  });
  m.mesh(p,g,c,[0,0,at]);
}
export function hubAndRays(m:Drawing,d:Design,side:Side,hub:Node,spokes:Node,fixed:Node){
  const front=side==="front",qr=m.b.config.plan?.slots["slot.wheelset"]===quick;
  const spec=axleSpec(d,qr,front);
  const start=spec.leftFlange-4,end=spec.rightFlange+3,shoulder=front?end:end-6.83,centre=(start+shoulder)/2,length=shoulder-start;
  const axleRadius=spec.core,bore=spec.diameter/2+.15;
  m.washer(hub,gun,[0,0,centre],16.6,14,length,36);
  if(!front)hubRing(m,hub,end);
  const spindle=m.group(hub,0,0,0,side+"Spindle");
  const tip=spec.half;
  m.washer(spindle,grey,[0,0,0],axleRadius,bore,2*(tip-3),28);
  for(const s of [-1,1]){
    const z=s>0?spec.rightFlange:spec.leftFlange,label=s>0?"R":"L";
    flange(m,hub,carbon,z,d.spokes/2,29,25,!front&&s>0?20.86:15,2.6,1.22,tau*(s>0?1.5:.5)/d.spokes);
    m.ring(hub,d.paint,[0,0,z],28,1.75,48);
    const unit=m.group(hub,0,0,s>0?shoulder-3:start+3,side+"Bearing"+label);
    bearingUnit(m,unit,14,axleRadius,6);
    const outer=s>0?front?end:d.cogs.length===1?52:65+spec.offset:-start;
    const cap=aim(m.group(hub,0,0,s*tip,side+"End"+label),[0,0,s]);
    m.washer(cap,gun,[0,0,-(tip-outer)/2],!front&&s>0?9.24:10.1,axleRadius+.08,tip-outer,26);
    m.washer(cap,silver,[0,0,-1],!front&&s>0?9.33:11.2,bore,2,28);
    if(qr)m.washer(cap,grey,[0,0,3],front?4.5:5,bore,6,24);
  }
  flange(m,hub,gun,(start+spec.mount)/2,6,25.8,22,13,start-spec.mount,2.52,0);
  // One spoke per rim hole. Alternate both flanges and the elbow side
  // within each flange. The spoke nut shares the spoke's actual axis.
  const rays=Array.from({length:d.spokes},(_,i)=>lacedWire(m,spokes,side,d,spec,i));
  const {outer,head,diameter}=spec;
  if(!qr){
    // Insert from the non-drive side into the threaded far dropout. Both
    // the draw direction and the socket face use the bolt's local +Z.
    fixed.rotation.y=Math.PI;
    keyHead(m,fixed,"hex",6,diameter*.78,5,outer,gun,true);
    m.washer(fixed,grey,[0,0,5.25],diameter/2,3.5,2*outer-10.5,32);
    m.washer(fixed,gun,[0,0,10.5-outer-5.25],diameter/2-.65,3.5,10.5,32);
    threadMesh(m,m.group(fixed,0,0,10.5-outer),diameter/2,10.5,1.5);
  }else{
    m.disk(fixed,grey,[0,0,0],2.5,2*(head+8),16);
    threadMesh(m,m.group(fixed,0,0,head+8),2.6,19,.8);
  }
  return {rays,quick:qr,spec};
}

export function rotor(m:Drawing,p:Node,key:Side,r:number){
  // Floating windows are cut from the braking track, the spider is one
  // stamped web. The six mounting holes share a 44 mm bolt circle.
  const track="#728692";
  m.metal(track,.69,.32);
  const geometry=m.geo("six-bolt/"+r,()=>{
    const shape=new T.Shape();
    const outline=(path:T.Path,theta:number,points:number[][],reverse=false)=>{
      const pts=points.map(([angle,k])=>new T.Vector2(Math.cos(theta+angle)*k,Math.sin(theta+angle)*k));
      if(reverse)pts.reverse();
      path.setFromPoints(pts);path.closePath();
    };
    const hole=(a:number,vertices:number[][])=>{
      const path=new T.Path();outline(path,a,vertices,true);shape.holes.push(path);
    };
    outline(shape,0,Array.from({length:180},(_,i)=>[i*tau/180,r-(i%10>=8?1.38:0)]));
    hole(0,Array.from({length:96},(_,i)=>[i*tau/96,16+2.8*Math.sin(i*tau/32)**2]));
    for(let j=0;j<6;j++){
      const a=j*tau/6;
      const bore=new T.Path();bore.absarc(22*Math.cos(a),22*Math.sin(a),2.75,0,tau,true);shape.holes.push(bore);
      // Rounded inner windows between the six swept webs.
      hole(a,[[.18,29],[.22,28],[.75,28],[.81,29],[1.14,r*.55],[1.148,r*.61],
        [1.087,r*.771],[1.045,r*.805],[.88,r*.813],[.7,r*.813],[.55,r*.813],[.4,r*.809],
        [.313,r*.794],[.31,r*.759],[.378,r*.59],[.37,r*.55]]);
      for(let k=0;k<5;k++){
        const u=a+.259+k*.158;
        hole(u,[[0,r*.855],[.022,r*.839],[.088,r*.84],[.11,r*.857],[.07,r*.913],[.029,r*.938],
          [.008,r*.929],[.012,r*.895]]);
      }
      hole(a,[[.011,r*.846],[.06,r*.725],[.083,r*.713],[.125,r*.791],[.145,r*.866],
        [.134,r*.897],[.038,r*.906],[.017,r*.884]]);
    }
    return new T.ExtrudeGeometry(shape,{depth:1.8,bevelEnabled:false,curveSegments:10}).translate(0,0,-.9);
  });
  const surface=m.mesh(p,geometry,track,[0,0,0]);
  for(let j=0;j<6;j++){
    const u=tau*j/6;
    screw(m,p,key+"DiscBolt"+j,polar(u,22,-1.1),5,9,[0,0,-1],"star");
  }
  m.label(p,String(r*2),polar(.12,31,-1.08),9,3.8,bright).rotation.y=Math.PI;
  return surface;
}
export function axleClasp(m:Drawing,fixed:Node,key:Side,spec:AxleSpec){
  const {head:h,quick:isQuick}=spec;
  const nut=m.group(fixed,0,0,h,key+"Nut");nut.visible=isQuick;
  m.washer(nut,black,[0,0,-.5],10,2.56,11,16);m.washer(nut,silver,[0,0,5.5],4,2.52,1,6);
  const qr=m.group(fixed,0,0,-h);
  qr.visible=isQuick;
  m.disk(qr,silver,[0,0,0],11,12);
  m.path(qr,gun,5,[0,0,-6],[-9,18,-12],[-8,43,-11],[-14,57,-9]);
  m.box(qr,dark,[-12,49,-11],[14,32,9],4,.17);
  if(isQuick){
    for(const s of [-1,1]){
      const spring=m.group(fixed,0,0,h*s,key+(s<0?"ConeL":"ConeR"));
      const nodes=Array.from({length:25},(_,i)=>polar(i*tau/8,6-i/8,-s*(3+.35*i)));
      m.path(spring,silver,.5,...nodes);
    }
  }
  return {qr,nut};
}
