import * as T from "three";
import {cabin,lighthouse,type Landscape} from "./landmarks";
import {blossoms,flowers,footbridge,thicket} from "./parks";
import type { Setup } from "../physics";
import {farRoad,type Light} from "./horizon";

type Point=[number,number,number];
type Hue=T.ColorRepresentation;
function rng(seed:number){
  let n=seed;
  return ()=>((n=Math.imul(1664525,n)+1013904223|0)>>>0)/4294967296;
}
// Bake irregular timber, vegetation and stones into tiles. All motion
// comes from the travelled metres, including when rewinding a recording.
export class Tile {
  private positions:number[]=[];
  private colors:number[]=[];
  tri(a:Point,b:Point,c:Point,hue:Hue,light=1,root=1){
    this.positions.push(...a,...b,...c);
    const v=new T.Color(hue).multiplyScalar(light);
    this.colors.push(v.r*root,v.g*root,v.b*root,v.r*root,v.g*root,v.b*root,v.r,v.g,v.b);
  }
  quad(a:Point,b:Point,c:Point,d:Point,color:Hue,l=1){
    this.tri(a,b,c,color,l);this.tri(c,d,a,color,l);
  }
  block(x:number,y:number,z:number,w:number,h:number,d:number,color:Hue){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
    this.quad([a,y,c],[b,y,c],[b,t,c],[a,t,c],color,.95);
    this.quad([a,y,e],[b,y,e],[b,t,e],[a,t,e],color,.60);
    this.quad([a,y,c],[a,y,e],[a,t,e],[a,t,c],color,.45);
    this.quad([b,y,c],[b,y,e],[b,t,e],[b,t,c],color,.93);
    this.quad([a,t,c],[a,t,e],[b,t,e],[b,t,c],color,1.36);
  }
  shape(){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(this.positions,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));
    return geo;
  }
}
function pine(g:Tile,rand:()=>number,x:number,y:number,z:number,h:number,far=false){
  const bark=far?0x415c5d:0x6b5240;
  const colors=far?[0x2f5c56,0x2d5653,0x39635c,0x315858]:[0x225447,0x307156,0x3d744e,0x285952,0x567f51];
  const tint=colors[Math.floor(rand()*colors.length)];
  const width=h*(.115+.09*rand()),bend=(rand()-.5)*.073*h;
  const layers=far?6:11,n=far?6:9;
  g.block(x,y-h*.035,z,h*.024,h*.84,h*.024,bark);
  for(let k=0;k<layers;k++){
    const a=k/layers,level=y+h*(.146+.756*a),reach=width*(.96-.85*a)*(.75+rand()*.38);
    const toe=rand()*3,top:Point=[x+bend*(a+.12),Math.min(y+h,level+h*(far?.244:.196)),z];
    const points=Array.from({length:n},(_,j)=>{
      const t=j*Math.PI*2/n+toe,r=reach*(.78+.28*rand());
      return [x+bend*a+Math.cos(t)*r,level+h*(rand()-.5)*.044,z+Math.sin(t)*r] as Point;
    });
    for(let i=0;i<n;i++){
      const b=points[i],c=points[(i+1)%n];
      const lum=(.73+.27*Math.cos(toe+i*Math.PI*2/n+.5))*(.84+a*.44)*(.82+.33*rand());
      if(far){g.tri(b,c,top,tint,lum,.74);continue}
      // Each branch has a lit upper face and two hanging needle sprays.
      const spike:Point=[(b[0]+c[0])*.725-(x+bend*a)*.45,level-h*(.012+.036*rand()),(b[2]+c[2])*.725-z*.45];
      const ridge:Point=[(spike[0]+top[0])*.5,level+h*.074,(spike[2]+top[2])*.5];
      g.tri(b,spike,ridge,tint,lum,.57);g.tri(spike,c,ridge,tint,lum*1.16,.74);
      g.tri(b,c,top,tint,lum,.60);
      if(i%2===0){
        const spray:Point=[.32*b[0]+.68*spike[0],spike[1]+h*.041,.32*b[2]+.68*spike[2]];
        g.tri(spike,spray,ridge,tint,lum*1.44,.8);
      }
    }
  }
}
function boulder(g:Tile,r:()=>number,x:number,y:number,z:number,w:number,h:number){
  const k=.6+r()*.48,color=r()<.6?0xb0aa8d:0x8b9390;
  const ring=Array.from({length:7},(_,i)=>{
    const a=Math.PI*2*i/7;
    const dx=Math.cos(a)*w*(.74+.32*r()),dz=Math.sin(a)*w;
    return [[x+dx,y-h*.1,z+dz],[x+dx*(.35+r()*.43),y+h*(.4+r()*.52),z+dz*.68]] as Point[];
  });
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];
    const light=k*(.49+.24*Math.cos(i*2*Math.PI/7+.7));
    g.tri(a,c,b,color,light,.5);g.tri(b,c,d,color,light*1.15);
    g.tri(b,d,[x,y+h,z],color,k*(.85+.33*r()));
  }
}
function meadow(g:Tile,r:()=>number,x:number,y:number,z:number,autumn:boolean){
  const lush=[0x839444,0x657e42,0xa8b05b,0x617948],gold=[0xddb568,0xd8ad54,0xb79555,0x949453];
  const tone=(autumn?gold:lush)[Math.floor(r()*4)];
  const h=.04+.18*r(),stretch=r()*.9;
  for(let j=0;j<8;j++){
    const a=x+(r()-.5)*.21,c=z+(r()-.5)*.16,w=.003+.01*r();
    const tip:Point=[a+h*(r()-.5-stretch*.32),y+h*(.52+.6*r()),c+(r()-.5)*.13];
    g.tri([a-w,y,c-w],[a+w,y,c+w],tip,tone,.78+r()*.7,.33);
    if(j===0&&r()>.71){
      const [u,v,q]=tip;
      g.tri([u-.014,v,q],[u+.015,v,q],[u+.005,v+.026,q-.011],r()>.28?0xffefb1:0xffb84f);
    }
  }
}
const sceneryVert=farRoad+`
 attribute vec3 color;
 varying vec3 tone;
 uniform vec3 tint,mist;
 uniform float hideNear;
 void main(){
   vec4 p=modelMatrix*vec4(position,1.);
   levelDistance(p);
   vec4 mv=viewMatrix*p;
   float dist=length(mv.xyz);
   tone=mix(color*tint,mist,.74*smoothstep(5.,115.,dist));
   gl_Position=projectionMatrix*mv;
   // Keep the tracking lens clear of trees on the camera's shoulder.
   if(hideNear>.5&&position.z*cameraPosition.z>0.&&abs(cameraPosition.z)>5.52)
      gl_Position=vec4(2.,2.,2.,1.);
 }`;
const sceneryFrag=`
 varying vec3 tone;
 void main(){
   gl_FragColor=vec4(tone,1.);
   #include <colorspace_fragment>
 }`;
function materials(hideNear=false){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{
    panoramaPhase:{value:0},hideNear:{value:Number(hideNear)},tint:{value:new T.Color()},mist:{value:new T.Color(0xa4c4c1)}},
    vertexShader:sceneryVert,fragmentShader:sceneryFrag});
}
type Layer={root:T.Group;length:number;speed:number;shift:number};
export class Verge {
  private base=materials();
  private tall=materials(true);
  private layers:Layer[]=[];
  private low:T.Group;
  private forest:T.Group;
  private barrier:T.Group;
  private flags:T.Group;
  private mass:T.Group;
  private islands=new T.Group();
  private cape:T.Group;
  private lake:T.Group;
  private bloom:T.Group;
  private park:T.Group;
  private bridge:T.Group;
  constructor(private road:T.Group){
    const rand=rng(111),variety=rng(749);
    const add=(tile:Tile,length:number,speed=1,shift=0,tall=false,repeat=3)=>{
      const root=new T.Group();
      const geo=tile.shape();
      for(let i=-Math.floor(repeat/2);i<=Math.floor(repeat/2);i++){
        const mesh=new T.Mesh(geo,tall?this.tall:this.base);
        mesh.position.x=i*length;root.add(mesh);
      }
      this.layers.push({root,speed,length,shift});road.add(root);return root;
    };
    const ground=new Tile(),bush=new Tile(),forest=new Tile(),mass=new Tile(),inland=new Tile();
    for(const sign of [-1,1]){
      // Broken, downward-sloping lip at the water, thicker banks in the forest.
      const edge=Array.from({length:161},(_,i)=>{
        const x=i*.25-20;
        const crest=.065+.046*Math.cos(x*.79)+.034*Math.cos(x*2.1);
        return {x,crest,outer:3.34+.22*Math.sin(x*1.26)};
      });
      for(let i=1;i<edge.length;i++){
        const a=edge[i-1],b=edge[i],side=(z:number)=>sign*z;
        const light=.91+.12*Math.cos(a.x*1.5)+rand()*.084;
        const rows=(p:typeof a):Point[]=>[[p.x,-.025,side(1.96)],[p.x,p.crest*.75,side(2.36)],
          [p.x,p.crest,side(2.88)],[p.x,-.16,side(p.outer)],[p.x,-1.9,side(p.outer+1.8)],[p.x,-11,side(p.outer+5.5)]];
        const u=rows(a),v=rows(b);
        for(let j=0;j<5;j++)ground.quad(u[j],v[j],v[j+1],u[j+1],j<2?0x959953:0x897a5b,light*(j<2?1:.69));
        if(rand()>.45)boulder(ground,rand,a.x,-.11,side(a.outer-.13),.12+.22*rand(),.12+.27*rand());
        for(let j=0;j<5;j++)meadow(bush,rand,a.x+.25*rand(),j<3?.002:.034,side(2.19+.76*rand()),rand()>.69);
        if(rand()>.86)boulder(ground,rand,a.x,.002,side(2.23+.58*rand()),.04+.12*rand(),.05+.09*rand());
      }
      const patches=sign<0?[[-15.6,2],[-8.3,3],[8.2,1],[15.5,3]]:[[-14.2,1],[-6.5,2],[4.2,2],[10.5,4],[17.5,1]];
      for(const [pos,num] of patches)for(let j=0;j<num;j++){
        const x=pos+rand()*1.6-.8;
        pine(forest,rand,x,.012,sign*(2.87+rand()*.22),1.6+rand()*3.5);
      }
      for(let i=0;i<30;i++){
        const x=-20+40*rand(),z=sign*(3.4+rand()*4);
        if(i%2===0)boulder(mass,rand,x,-.11,sign*(2.93+rand()*1.1),.31+rand()*.68,.36+rand()*.51);
        pine(mass,rand,x,-.36,z,3.6+rand()*5,i%3!==0);
      }
      // Keep the ground tessellated so the mist and bends track the road.
      for(let i=-20;i<20;i++){
        const row=(x:number,j:number):Point=>[x,-.1+j*(.054+.043*Math.cos(.62832*x+j)),sign*(3+j*1.65)];
        for(let j=0;j<5;j++)mass.quad(row(i,j),row(i+1,j),row(i+1,j+1),row(i,j+1),j>1?0x526c44:0x7a8c50,.64+variety()*.24);
        if(variety()>.45)flowers(bush,variety,i+variety(),sign*(2.28+variety()*.48));
        if(variety()>.67)flowers(mass,variety,i+variety(),sign*(2.29+variety()*.48),true);
        if(variety()>.35)thicket(inland,variety,i+variety(),sign*(2.96+.22*variety()),-.006,.22+variety()*.57);
        for(let j=0;j<3;j++)thicket(mass,variety,i+variety(),sign*(3.21+variety()*2.36),-.13,.55+variety());
      }
      if(sign>0){
        // A raised, wooded inland bank on the right, an open shore on the left.
        for(let i=0;i<40;i++){
          const x=i-20,crest=(u:number)=>1.94+.87*Math.sin(.31416*u)+.39*Math.cos(.62832*u);
          ground.quad([x,-.145,3.19],[x+1,-.145,3.19],[x+1,crest(x+1),14],[x,crest(x),14],
            0x627349,.8+.26*rand());
          for(let j=0;j<2;j++){
            const z=5+rand()*7,base=crest(x)*(z-3.19)/10.8-.45;
            pine(inland,rand,x+rand(),base,z,1.24+rand()*3.56,true);
            const px=x+rand(),q=3.6+rand()*3.75;
            boulder(inland,rand,px,crest(x)*(q-3.19)/10.8-.25,q,.27+.66*rand(),.19+.48*rand());
          }
        }
      }
    }
    add(inland,40,1,0,true);add(ground,40);this.low=add(bush,40);this.forest=add(forest,40,1,0,true);
    this.mass=add(mass,40,1,0,true);
    const rail=new Tile(),flags=new Tile();
    for(let i=0;i<16;i++){
      const x=i*2.5-20;
      for(const a of [-1,1]){
        if(a===1)continue;
        const z=a*2.28;
        rail.block(x,.026,z,.082,.51,.089,0x8c6543);
        rail.block(x,.495,z,.088,.033,.096,0x9f8560);
        rail.block(x+1.25,.387,z+.043,2.49,.094,.06,0xac8054);
        rail.block(x,.31,z+.055,.048,.068,.011,0xdca13e);
      }
      if(i%2===0){
        flags.block(x,-.02,-2.13,.086,.50,.073,0xedeadc);
        flags.block(x,.351,-2.13,.088,.104,.08,0x253d41);
        flags.block(x,.37,-2.086,.036,.06,.008,0xfe9137);
      }
    }
    this.barrier=add(rail,40);this.flags=add(flags,40);
    // Low wooded islands break up the far shore. They're well beyond
    // the foreground, so only a fraction of the road scroll is needed.
    const shore=new Tile();
    for(const side of [-1,1]){
      for(let i=0;i<125;i++){
        const x=rand()*68-34;
        const h=Math.max(0,.45+.38*Math.sin(x*.28-2.4)+.23*Math.cos(x*.41));
        const z=side*(15.4+rand()*3);
        if(h>.13){
          pine(shore,rand,x,-.66,z,.45+rand()*2.1*h,true);
          boulder(shore,rand,x,-.81,z,1.25,.44+.18*rand());
        }
      }
    }
    // Masts and two sewn panels, with the hull meeting the same water plane.
    for(const [x,z,k] of [[-8.2,-12,.74],[8.2,-13.45,1.15],[17.9,-12.2,.69],[-28.4,-14,.94]]){
      const y=-1.42/road.scale.y;
      const v=(a:number,b:number,c=0):Point=>[x+a*k,y+b*k,z+c*k];
      shore.quad(v(-.56,.125),v(.58,.125),v(.38,-.021),v(-.42,-.021),0x395567);
      shore.block(x,y+.05,z,.012,k*1.36,.011,0x575960);
      shore.tri(v(-.025,.249),v(-.52,.245),v(-.016,1.35),0xfff8e5);
      shore.tri(v(.025,.249),v(.5,.22),v(.035,1.12),0xf8dfb8);
      shore.tri(v(.02,1.3),v(.22,1.29),v(.016,1.21),0xff7042);
    }
    road.add(this.islands);
    cabin(shore,-1.42/road.scale.y,-7.4,-15.9);
    const light=new Tile();
    lighthouse(light,-1.42/road.scale.y);
    this.cape=add(light,62,.28);
    this.lake=add(shore,68,.37);
    const trees=new Tile(),park=new Tile(),bridge=new Tile();
    blossoms(trees,park,variety);
    footbridge(bridge,-1.42/road.scale.y);
    for(const side of [-1,1])for(let j=0;j<18;j++){
      const x=side*(6.8+j*.99),z=-12.9+variety()*1.2,base=-1.42/road.scale.y;
      boulder(bridge,variety,x,base-.2,z,1.34,.79+variety()*.36);
      thicket(bridge,variety,x,z,base+.34,.58+variety()*1.28);
    }
    this.bloom=add(trees,40,1,0,true);
    this.park=add(park,40);this.bridge=add(bridge,58,.33);
    this.islands.add(this.cape,this.lake,this.bridge);
  }
  update(s:Setup,distance:number,light:Light,land:Landscape){
    this.islands.rotation.z=-this.road.rotation.z;
    const deep=land==="wood"||land==="route"&&(s.route==="gravel"||s.route==="hill");
    const spring=land==="bloom";
    this.bloom.visible=this.park.visible=this.bridge.visible=spring;
    this.cape.visible=land==="cape";this.lake.visible=!this.cape.visible&&!spring;
    this.mass.visible=deep;
    this.forest.visible=!this.cape.visible&&!spring;
    this.barrier.visible=!spring&&(land==="cape"||s.route==="down"||s.route==="hill");
    this.flags.visible=s.route==="stop";
    this.low.visible=true;
    const tint=light==="amber"?0xffae79:light==="cloud"?0xb3c3cd:0xfff9df;
    for(const m of [this.base,this.tall]){
      m.uniforms.panoramaPhase.value=.8+distance*.038;
      m.uniforms.tint.value.set(tint);
      m.uniforms.mist.value.set(light==="amber"?0xecad8b:spring?0xf2d0ce:light==="morning"?0xaeccdc:0xc0d1da);
    }
    for(const layer of this.layers){
      const d=layer.length;
      layer.root.position.x=d/2-((distance*layer.speed+layer.shift+d/2)%d);
    }
  }
}
