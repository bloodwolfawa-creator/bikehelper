import * as T from "three";
import {aim,screw} from "../sandbox/fasteners";
import {headFit,orbitRatio,preloaded,seatHeight,travelOf,type HeadTest} from "./preload";
import {length,ray,type Datums,type XY} from "./geometry";
import {bright,carbon,dark,gold,grey,gun,ink,sea,silver,black,tau,polar,type Drawing,type Node,type XYZ} from "./art";
import type {Section} from "./sections";
import type {Params,Reading} from "./mechanisms";

// Every revolved part shares the same steering axis, local +Z up. The
// section keeps the rear half. End faces at the cutting plane show the
// true wall and contact thicknesses, including the conical seats.
function turned(m:Drawing,p:Node,tone:string,profile:XY[],cut:boolean,name="",slot=0){
  const key="head/"+profile+"/"+cut+"/"+slot;
  const start=cut?Math.PI/2:slot/2;
  const g=m.geo(key,()=>new T.LatheGeometry([...profile,profile[0]].map(([r,z])=>new T.Vector2(r,z)),cut?56:48,start,cut?Math.PI:tau-slot).rotateX(Math.PI/2));
  const skin=m.mesh(p,g,tone,[0,0,0]);
  if(name)skin.userData.inspect=name;
  if(cut||slot){
    const end=m.geo(key+"/section",()=>new T.ShapeGeometry(new T.Shape(profile.map(([r,z])=>new T.Vector2(r,z)))).rotateX(Math.PI/2));
    for(const dir of [-1,1]){
      const face=m.mesh(p,end,tone,[0,0,0]);
      face.rotation.z=dir*(start-Math.PI/2)+(dir<0?Math.PI:0);
      if(name)face.userData.inspect=name;
    }
  }
  return skin;
}
export function headTube(m:Drawing,p:Node,finish:string,L:number,cut=false){
  // OD falls from 59 mm at the crown to 50 at the upper face.
  turned(m,p,finish,[[20.94,0],[24.5,0],[25,-.5],[25,-9],[24.4,-11],[28.6,13-L],
    [29.5,10-L],[29.5,.6-L],[28.9,-L],[25.94,-L],[25.94,5.39-L],[24.54,6.79-L],
    [23.6,6.79-L],[23.6,10-L],[19.1,-10],[19.1,-6.29],[19.54,-6.29],[20.94,-4.89]],cut);
  if(!cut)for(const [r,z] of [[25,-6.2],[29.5,6.5-L]])m.ring(p,finish,[0,0,z],r,.37,48);
}
function anchor(m:Drawing,p:Node,plug:boolean,cut:boolean){
  if(plug){
    turned(m,p,silver,[[3,42],[8.4,42],[9.9,45],[8.4,49],[8.4,54],[10,58],[10,61],
      [5.2,61],[5.2,56],[3,56]],cut,"膨胀塞芯");
    const ribs:XY[]=[];
    for(let i=0;i<10;i++)ribs.push([11.72,33+i*2.56],[11.96,34+i*2.56]);
    turned(m,p,gun,[[8.6,33],...ribs,[11.92,60],[10.08,60],[10.08,58],[8.5,54],[8.5,49],
      [10.04,45],[8.56,42]],cut,"膨胀套",.18);
    turned(m,p,grey,[[3.1,56.2],[5.01,56.2],[5.01,61],[3.1,61]],cut);
  }else{
    turned(m,p,gun,[[3,42.7],[5.02,42.7],[5.02,53.7],[3,53.7]],cut,"太阳花螺母");
    for(const z of [44,50.6]){
      turned(m,p,grey,[[5,z],[7.9,z],[7.9,z+.82],[5,z+.82]],cut);
      // Two staggered rows of bent spring tabs on a threaded barrel.
      const tooth=m.geo("star-leaf",()=>new T.ExtrudeGeometry(new T.Shape([[0,-2.2],[4.4,-3.1],
        [5.1,-2.3],[5.1,2.3],[4.4,3.1],[0,2.2]].map(([x,y])=>new T.Vector2(x,y))),
        {depth:.61,bevelEnabled:false}).rotateY(-.5));
      for(let i=0;i<8;i++){
        const a=tau*i/8+(z===44?.25:.64);
        if(cut&&Math.sin(a)<0)continue;
        const tab=m.mesh(p,tooth,grey,polar(a,7.22,z+.07));
        tab.rotation.z=a;tab.userData.inspect="太阳花弹片";
      }
    }
  }
}
export function steerer(m:Drawing,p:Node,L:number,plug:boolean,cut=false){
  turned(m,p,plug?carbon:gun,[[16.25,-L-4],[19.9,-L-4],[19.9,6-L],[19.05,13-L],
    [14.3,-25],[14.3,61],[12,61],[12,-25],[16.25,12-L]],cut,"锥形舵管");
  // Integrated crown shoulder and a dust lip. The 45° face meets the
  // chamfered inner race. It does not bear on the outer race or head tube.
  turned(m,p,grey,[[19.9,-L-4],[26.2,-L-4],[26.2,-L-1.16],[22,-L-.99],[19.9,1.11-L]],cut,"下冠座");
  turned(m,p,black,[[23,-L-1.03],[26.2,-L-1.18],[27.1,-L-.14],[26.45,-L-.14],[25.82,-L-.72],[23,-L-.66]],cut);
  anchor(m,p,plug,cut);
}
function bearing(m:Drawing,p:Node,top:boolean,cut=false){
  const spec=top?headFit.upper:headFit.lower;
  const {od:R,bore:r,ball:b,depth,angle}=spec,h=depth/2,c=(r+R)/2;
  const fixed=m.group(p),turning=m.group(p);
  if(!top){fixed.rotation.x=Math.PI;turning.rotation.x=Math.PI}
  const inner=m.group(turning);
  const track=(d:number):XY[]=>{
    const t:XY[]=[];
    // Contact band about the nominal line of action, with groove relief.
    for(let i=0;i<=16;i++){
      const z=b*(-.45+1.37*i/16);
      t.push([c+d*(.086*Math.cos(.698)-Math.sqrt((b+.086)**2-(z+.086*Math.sin(.698))**2)),d*z]);
    }
    return t;
  };
  const ramp=1.1/Math.tan(angle*Math.PI/180);
  turned(m,inner,silver,[[r,-h+.18],[c-b-.24,-h+.18],[c-b-.24,-b*.8],...track(1),
    [c-b+.59,h-.28],[c-b+.43,h],[r+ramp,h],[r,h-1.1]],cut,"内圈");
  turned(m,fixed,grey,[[R,h-.28],[R-.16,h-.12],[c+b+.21,h-.12],[c+b+.21,b*.82],...track(-1),
    [c+b-.52,-h+.25],[c+b-.36,-h],[R-1.4,-h],[R,-h+1.4]],cut,"外圈");
  for(const s of [-1,1]){
    const z=s*(h-.49),a=c-b+(s===1?.68:-.13),e=c+b+(s===1?.12:-.6);
    turned(m,fixed,s===1?carbon:gun,[[a,z-.22],[e,z-.22],[e,z+.22],[a,z+.22]],cut,"密封唇");
    if(!cut&&s===1)m.ring(fixed,black,[0,0,z+.25],c,.13,40);
  }
  // On the complete bicycle the balls remain enclosed by the seals.
  const row=m.group(p);
  if(cut){
    for(let i=0;i<spec.count;i++)m.ball(row,bright,polar(i*tau/spec.count,c),b,20);
    m.batch(row);
  }else{
    for(let i=0;i<3;i++)m.box(inner,gold,polar(i*tau/3,c-b-.14,h+.02),[.21,1.08,.07],0,i*tau/3);
  }
  return (turn:number)=>{
    if(!cut)inner.rotation.z=(top?1:-1)*turn;
    row.rotation.z=turn*orbitRatio(top);
  };
}
function compression(m:Drawing,p:Node,cut=false){
  const lip=15.25+1.1/Math.tan(36*Math.PI/180);
  turned(m,p,gold,[[14.31,-2.75],[15.18,-2.75],[15.25,-.85],[lip,.25],[16.98,.47],
    [16.98,2.5],[14.31,2.5]],cut,"36° 锥面",.155);
}
function cover(m:Drawing,p:Node,cut=false){
  turned(m,p,carbon,[[14.44,2.5],[17.15,2.5],[17.15,1],[23.82,1],[23.82,2.1],[19,6.1],[18,6.5],[14.44,6.5]],cut);
  turned(m,p,black,[[21.3,.98],[22.5,.98],[23.88,.12],[24.68,.12],[23.93,1.38],[21.3,1.38]],cut);
}
function spacers(m:Drawing,p:Node,cut=false){
  let h=headFit.cover;
  for(const [i,d] of headFit.spacers.entries()){
    turned(m,p,i===2?grey:gun,[[14.37,h],[17.91,h],[18.06,h+.37],[18.06,h+d-.37],[17.91,h+d],[14.37,h+d]],cut,"垫圈 "+(i+1));
    h+=d;
  }
}
function cap(m:Drawing,p:Node,cut=false){
  turned(m,p,gun,[[3.14,0],[17.95,0],[17.95,1.68],[17.16,2.42],[7.1,4.6],[5.6,4.6],[5.6,3.7],[3.14,3.7]],cut);
}
export function steeringParts(m:Drawing,g:Datums){
  const {top,head,stem}=g,L=length(top,g.crown);
  const u:XYZ=[-Math.cos(head),Math.sin(head),0];
  const stack=(id:string,h:number)=>aim(m.group(m.root,...ray(top,-head,-h),0,id),u);
  const upper=bearing(m,stack("upperRace",seatHeight(L,true)),true);
  const lower=bearing(m,stack("lowerRace",seatHeight(L,false)),false);
  compression(m,stack("splitRing",0));cover(m,stack("headset",0));spacers(m,stack("spacers",0));
  const lid=stack("cap",headFit.cap);
  cap(m,lid);screw(m,lid,"capBolt",[0,0,3.7],6,headFit.reach);
  const block=m.group(m.root,0,0,0,"stem");
  // The physical slot and the two opposed ears face rearward. Bolt axes
  // cross the slot beyond the back of the steerer, never through its bore.
  const sleeve=aim(m.group(block,...stem),u);
  sleeve.rotateZ(Math.PI/2-head);
  m.arc(sleeve,dark,[0,0,0],19.18,14.36,headFit.clamp,-Math.PI+.06,Math.PI-.06,52);
  for(const [i,sign] of [-1,1].entries()){
    const point=ray(ray(stem,-head,sign*7.7),Math.PI/2-head,-21.3);
    for(const side of [-1,1]){
      const ear=m.group(block,...point,side*7.18);
      ear.rotation.z=Math.PI/2-head;
      m.shape(ear,dark,[0,0,0],[[-6,-3.4],[-4,-5.85],[5.7,-5.85],[5.7,5.85],[-4,5.85],[-6,3.4]],12.38,.18,[[0,0,side>0?2.74:2.44]]);
    }
    screw(m,block,"stemPinch"+i,[...point,13.6],5,24);
  }
  return {block,turn:(a:number)=>{upper(a);lower(a)}};
}

// A cut is an inspection, not a disassembly permission. Split only
// separates the service units along their common axis. The steerer and
// crown always move together, the two cartridges keep their balls.
export function headSection(m:Section,h:HeadTest){
  const L=h.span;
  const root=m.group(m.root);root.rotation.x=-Math.PI/2;
  const stem=m.group(root),capGroup=m.group(root),frame=m.group(root),post=m.group(root);
  const upper=m.group(root),lower=m.group(root),ring=m.group(root),skirt=m.group(root),stack=m.group(root);
  const top=seatHeight(L,true),base=seatHeight(L,false);
  m.metal("#396578",.42,.28);
  headTube(m,frame,"#396578",L,true);
  const topBearing=bearing(m,upper,true,true),baseBearing=bearing(m,lower,false,true);
  compression(m,ring,true);cover(m,skirt,true);spacers(m,stack,true);
  steerer(m,post,L,h.plug,true);
  turned(m,stem,dark,[[14.35,32],[18.65,32],[19.18,32.6],[19.18,63.4],[18.65,64],[14.35,64]],true);
  for(const z of [40.3,55.7]){
    m.washer(stem,grey,[-21.3,7,z],5.82,2.72,13.5,36).rotation.x=Math.PI/2;
    m.disk(stem,silver,[-21.3,5.3,z],2.44,10.6).rotation.x=Math.PI/2;
  }
  cap(m,capGroup,true);
  m.disk(capGroup,grey,[0,0,-8.8],2.98,headFit.reach,32);
  m.washer(capGroup,silver,[0,0,6],5.15,2.55,4.56,28);
  m.disk(capGroup,ink,[0,0,6.48],2.55,.12,6);
  const marker=m.group(post);
  m.box(marker,gold,[0,-14.28,16],[1.1,.33,22],.14);
  m.box(marker,gold,[0,-19.18,13-L],[1,.42,5],.1);
  const loads=[-1,1].flatMap(sign=>[true,false].map(top=>{
    const arrow=m.arrow(m.root,top?sea:gold,sign*(top?14:18),0,7,Math.atan2(top?-1:1,sign),11,.91);
    return {arrow,top};
  }));
  m.yaw=-.22;m.elevation=.115;
  // The zoomed cuts are the same assembly, never rescaled copies.
  if(h.focus==="upper"){
    m.width=94;m.height=72;m.focus=[0,5,0];
    m.tag("上轴承",upper,[18.4,-2,0],.91,.62);
    m.tag("压紧环",ring,[-15.7,0,1.3],-.9,.61);
    m.tag("防尘盖",skirt,[-20.6,0,2.2],-.9,-.69);
    m.tag("把立垫圈",stack,[16.2,0,13.4],.91,-.69);
  }else if(h.focus==="lower"){
    m.width=94;m.height=78;m.focus=[0,2-L,0];
    m.tag("锥形舵管",post,[18,0,23-L],.92,-.68);
    m.tag("头管下座",frame,[-27,0,6-L],-.92,-.69);
    m.tag("下轴承",lower,[22,-2,0],.92,.62);
    m.tag("冠座",post,[-22.6,0,-2-L],-.92,.65);
  }else{
    m.width=147;m.height=146+L;m.focus=[0,(83-L)*.5,0];
    m.tag(h.plug?"膨胀塞":"太阳花",post,[-6,0,47],-.9,-.66);
    m.tag("上轴承",upper,[18,-2,0],.89,-.52);
    m.tag("锥形舵管",post,[15.7,0,-L*.53],.9,.54);
    m.tag("下轴承",lower,[-23,0,0],-.91,.73);
  }
  return (t:number,p:Params)=>{
    const q=p.headset!,draw=travelOf(q,p.wear),f=preloaded(draw,p.clearance,p.force);
    const a=p.split*.01,angle=(q.turn+Math.sin(t*1.62)*26)*Math.PI/180;
    topBearing(angle);baseBearing(angle);marker.rotation.z=angle;
    // Indicate the free side of the stack by opening only its external
    // conical seat. There is no axial translation of a fixed outer ring.
    upper.position.z=top+7.5*a;lower.position.z=base-7.5*a;
    ring.position.z=12*a+f.topGap*.019;skirt.position.z=17*a+f.topGap*.019;
    stack.position.z=22*a+f.topGap*.019;stem.position.z=27*a+f.topGap*.019;
    capGroup.position.z=64+43*a+f.topGap*.019;
    post.position.z=-14*a-f.baseGap*.019;
    for(const {arrow,top} of loads){
      const value=top?f.upper:f.lower;
      arrow.visible=p.arrows&&value>.1&&a<.18;
      arrow.position.y=top?upper.position.z+4.2:lower.position.z-4.2;
      arrow.scale.x=.55+Math.min(.65,Math.sqrt(value/1700));
    }
    const held=q.locked&&draw!==p.wear;
    const state=held?"把立锁定 · 预紧不变":f.play?"仍有轴向间隙":f.bind?"预紧偏高":!f.upper||!f.lower?"单侧承载":"双侧承载";
    const readings:Reading[]=[["预紧力",f.preload.toFixed(0),"N"],["剩余间隙",f.play.toFixed(0),"µm"],
      ["上轴承",f.upper.toFixed(0),"N"],["下轴承",f.lower.toFixed(0),"N"]];
    return {state,readings};
  };
}

// Miter both ends against the actual clamp cylinders. A box or a long
// cylinder here would pass straight through the steerer or handlebar.
export function stemBridge(m:Drawing,p:Node,g:Datums){
  const x=g.bar[0]-g.stem[0],y=g.bar[1]-g.stem[1],len=Math.hypot(x,y),rise=Math.atan2(y,x);
  const normal=Math.max(.1,Math.sin(g.head+rise)),tilt=Math.cos(g.head+rise);
  const geom=m.geo("stem/"+[len,g.head,rise],()=>{
    const points:number[]=[],index:number[]=[],n=48;
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      const t=Math.min(1,Math.max(.36,normal*1.3));
      const dz=14.8*Math.sin(a),cross=13.9*t*Math.cos(a);
      const start=(Math.sqrt(18.9**2-dz**2)-tilt*cross)/normal;
      const end=len-Math.sqrt(21.6**2-cross**2);
      for(const u of [Math.min(start,end),end])
        points.push((u*x-cross*y)/len,(u*y+cross*x)/len,dz);
      const k=i*2,b=(k+2)%(2*n);
      if(end>start)index.push(k,b,b+1,k,b+1,k+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points,3));g.setIndex(index);g.computeVertexNormals();
    return g;
  });
  m.mesh(p,geom,dark,[...g.stem,0]);
}
