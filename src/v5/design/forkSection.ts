import {formed,type Station} from "./tubes";
import * as T from "three";
import {black,bright,gun,silver,grey,dark,carbon,gold,sea,ice,fire,polar,tau,type Node,type XYZ} from "./art";
import {telescopic,rigidLoad,damper,type Params} from "./mechanisms";
import type {Section} from "./sections";

const mist="#8ba9bc",positive="#20b594",negative="#db9063",fluid="#0c8ea8",blue="#1464b2",red="#d14d38";
// A coil changes pitch. Scale only the centres of its turns so that the
// cross section of the wire does not collapse at full compression.
function helical(m:Section,parent:Node,turns:number,r:number,wire:number,color:string){
  const steps=turns*24,around=10,n=around+1;
  const mesh=m.mesh(parent,m.geo("coil/"+turns,()=>{
    const xyz=[],faces=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      for(let j=0;j<=around;j++){
        const u=tau*j/around,x=r+wire*Math.cos(u);
        xyz.push(x*Math.cos(tau*t*turns),wire*Math.sin(u),x*Math.sin(tau*t*turns));
        const k=i*n+j;
        if(i&&j)faces.push(k-n-1,k-1,k,k-n-1,k,k-n);
      }
    }
    const g=new T.BufferGeometry();g.setIndex(faces);
    g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));return g;
  }),color,[0,0,0]);
  const g=mesh.geometry,v=g.attributes.position,ys=Array.from({length:n},(_,k)=>v.getY(k));
  mesh.name="coil-"+turns;mesh.frustumCulled=false;
  let last=-1;
  return (bottom:number,top:number)=>{
    mesh.position.y=bottom;
    const L=top-bottom;
    if(L===last)return;
    last=L;
    for(let i=0;i<=steps;i++)for(let j=0;j<n;j++)v.setY(i*n+j,L*i/steps+ys[j]);
    v.needsUpdate=true;g.computeVertexNormals();g.boundingSphere=null;
  };
}

function fit(m:Section){
  m.metal(mist,.17,.25,.19);
  m.metal(positive,.15,.24,.48,.07);m.metal(negative,.18,.24,.46,.06);
  m.metal(fluid,.1,.3,.36,.03);m.metal(blue);m.metal(red);
  return {
    drum:(host:Node,c:string,y:number,r:number,h:number)=>{
      const v=m.disk(host,c,[0,y,0],r,h,44);v.rotation.x=-Math.PI/2;return v;
    },
    band:(host:Node,c:string,y:number,r:number,bore:number,h:number)=>{
      const v=m.washer(host,c,[0,y,0],r,bore,h,44);v.rotation.x=-Math.PI/2;return v;
    },
    shell:(host:Node,c:string,y:number,r:number,bore:number,h:number,front=false)=>{
      const v=m.arc(host,c,[0,y,0],r,bore,h,front?Math.PI:0,front?tau:Math.PI,44);
      v.rotation.x=-Math.PI/2;return v;
    }
  };
}

export function frontSection(m:Section,coil:boolean){
  const root=m.root,{drum,band,shell}=fit(m);
  m.width=285;m.height=463;m.focus=[0,-20,0];m.yaw=-.2;m.elevation=.12;
  const uppers=m.group(root),sliders=m.group(root),guards=m.group(root);
  band(uppers,grey,177,14,11,62);band(uppers,silver,161,19,14,7);
  m.shape(uppers,carbon,[0,149,-6],[[-77,11],[-56,16],[-16,5],[16,5],[56,16],[77,11],[72,-13],[38,-7],[18,-14],[-18,-14],[-38,-7],[-72,-13]],19,1.7);
  const left=m.group(uppers,-59,0),right=m.group(uppers,59,0);
  const spring=m.group(sliders,-59,0,0,"springSeat"),damper=m.group(sliders,59,0,0,"valve");
  sliders.name="oneLowerCasting";
  const faces:Node[]=[],boots:Node[]=[];
  for(const side of [-1,1]){
    const head=side<0?left:right,foot=side<0?spring:damper;
    const upper=m.group(guards,side*59),lower=m.group(guards,side*59);
    faces.push(upper);boots.push(lower);
    shell(head,gold,41,19,16,214);
    shell(head,silver,40,16,15.2,207);
    shell(upper,mist,41,19,16,214,true);
    shell(foot,dark,-114,24,20,231);
    shell(lower,mist,-114,24,20,231,true);
    shell(foot,gun,-26,20.1,19,12);
    shell(foot,gun,-47,20.1,19,12);
    band(foot,black,3,24,18.95,7);band(foot,grey,6,22,19,2);band(foot,gun,-2,25,19,3);
    band(head,black,-66,15.7,6.5,4);
    band(head,grey,-62,15.7,6.5,5);
    drum(head,dark,150,22,22);
    band(head,silver,162,18,11,4);
    drum(foot,carbon,-223,23,16);drum(foot,silver,-232,12,3);
    drum(foot,side>0?red:gun,-239,side>0?11:7,11);
    m.washer(foot,black,[0,-212,0],17,7,36).rotation.y=Math.PI/2;
    m.washer(foot,silver,[0,-212,0],8,6,38,32).rotation.y=Math.PI/2;
    // The shaft is fastened to a moving foot. A fixed seal head slides
    // on it, exactly as the two shafts enter the upper tubes.
    drum(foot,side<0?gold:grey,-115,5.75,183);
    drum(foot,silver,-26,10,9);band(foot,black,-31,12.5,6,2);
    drum(foot,carbon,-20,15.1,10);
    band(foot,black,-19,15.35,13,3);
    m.box(foot,grey,[0,-202,-9],[25,20,8],2);
  }
  m.path(sliders,carbon,9,[-59,-19,-15],[-51,4,-38],[-23,13,-47],[0,14,-48],[23,13,-47],[51,4,-38],[59,-19,-15]);
  m.path(sliders,gun,3,[-59,-15,-21],[-47,1,-33],[0,11,-43],[47,1,-33],[59,-15,-21]);
  // Linear spring with short top-out spring, or two sealed chambers.
  const top=m.group(left);
  drum(top,gun,135,15,7);
  drum(left,coil?gun:dark,167,coil?15:8,11);band(left,silver,166,14,8,3);
  const turns=coil?helical(m,left,9,11.3,1.55,gold):undefined;
  const returnCoil=coil?helical(m,left,5,9.6,1.49,grey):undefined;
  const sag=coil?null:m.ring(left,red,[0,11,0],20,1.6);
  if(sag)sag.rotation.x=-Math.PI/2;
  const pos=coil?null:drum(left,positive,61,15,1);
  const neg=coil?null:band(left,negative,-37,15,6,1);
  if(coil){
    drum(left,carbon,174,12,5);
    for(let i=0;i<10;i++){
      const [x,z]=polar(i*tau/10,14);m.box(left,grey,[x,168,z],[3,9,3]);
    }
  }else{
    drum(left,silver,174,5,10);drum(left,black,181,6.5,8);
  }
  // The damper is a separate cartridge. Its compression unit stays at
  // the crown; the rebound piston is carried by the moving shaft.
  drum(right,blue,169,16,9);m.box(right,blue,[11,175,0],[28,6,10],1);
  drum(right,grey,138,13,12);drum(right,blue,128,15,8);
  shell(right,fluid,27,15.1,.3,173);
  drum(right,gun,122,13,4);band(right,gold,115,15,5,6);
  drum(right,grey,126,4,23);
  const leaves=[-1,1].map(k=>drum(damper,gold,-20+6*k,13.5,1.2));
  const motes=Array.from({length:19},(_,i)=>m.ball(right,ice,[0,0,0],1.4+(i%3)*.28,10));
  const push=m.arrow(spring,sea,-28,-6,14,-Math.PI/2,42,2.35);
  const oil=m.arrow(damper,ice,-7,0,20,-Math.PI/2,25,2.65);
  const drag=m.arrow(damper,fire,28,0,11,-Math.PI/2,36,2.4);
  const gasPoint=m.group(left);
  m.tag(coil?"主弹簧":"正气室",gasPoint,[0,0,9],-.91,-.55);
  m.tag(coil?"顶出缓冲簧":"负气室",spring,[8,-31,10],-.94,.52);
  m.tag("压缩阀",right,[0,117,9],.93,-.62);
  m.tag("回弹活塞",damper,[6,-18,11],.93,.61);
  return (time:number,p:Params)=>{
    const f=telescopic(time,p),x=f.x,rising=f.velocity>0;
    sliders.position.y=x;
    // Peel back only the cut faces; no casting or rod comes apart.
    for(let i=0;i<2;i++){
      const a=p.split*.6*(i?1:-1);
      faces[i].position.set((i?59:-59)+a,0,p.split*.29);
      boots[i].position.set((i?59:-59)+a,x,p.split*.29);
    }
    top.position.y=coil?-p.clearance:0;
    gasPoint.position.y=(131+top.position.y-15+x)/2;
    turns?.(-12+x,129-p.clearance);
    returnCoil?.(-59,Math.min(-32+x,-25));
    if(sag)sag.position.y=10+Math.max(x,time>=1.9?Math.min(p.force,p.valve?.locked?1.5:120):0);
    if(pos&&neg){
      pos.scale.z=146-x;pos.position.y=131-pos.scale.z/2;
      neg.scale.z=34+x;neg.position.y=-59+neg.scale.z/2;
    }
    leaves.forEach((v,i)=>v.position.y=-20+(i?1:-1)*(6+((rising?i===0:i===1)?Math.min(2.5,.04*Math.abs(f.velocity)):0)));
    for(const [i,o] of motes.entries()){
      const y=((i/motes.length+1.2-x/170)%1)*148-55;
      o.position.set(Math.abs(y+20-x)<12?(rising?-9:9):(i%2?1:-1)*(7+i%5),y,13);
    }
    push.visible=p.arrows&&f.load>.01;push.scale.x=.3+Math.min(1.2,f.load/1250);
    drag.visible=oil.visible=p.arrows&&Math.abs(f.velocity)>.02;
    drag.scale.x=.51+Math.min(1.1,Math.abs(f.resistance)/147);
    oil.position.set(rising?-8:8,rising?-7:-33,19);drag.position.y=-20;
    oil.rotation.z=drag.rotation.z=rising?-Math.PI/2:Math.PI/2;
    return f;
  };
}

// Cut through the head tube. Both blades and the steerer stay together.
// Only the window of the housing opens, never the bearing cartridges.
export function rigidSection(m:Section,p:Params){
  const {drum,band,shell}=fit(m),g=p.mount!,base=m.root;
  m.width=295;m.height=400;m.focus=[2,2,0];m.yaw=-.68;m.elevation=.14;
  const body=m.group(base,0,0,0,"monocoque");
  const steel="#487388";m.metal(steel,.55,.21);
  const axis=g.reach*Math.sin(g.head)-g.rise*Math.cos(g.head);
  const offset=Math.max(-28,Math.min(60,axis*.5)),axle=-164;
  const upper=123,lower=36;
  const visor=m.group(base);
  shell(base,steel,79,29,24.6,77);shell(visor,mist,79,29,24.6,77,true);
  for(const y of [lower,upper]){
    shell(base,steel,y,31,26,12);shell(visor,mist,y,31,26,12,true);
    shell(base,bright,y,26,23,10);
    shell(visor,mist,y,26,23,10,true);
    band(base,silver,y,17.6,14.6,10);
    band(base,black,y-4.7,24,17,.8);
    shell(base,black,y+4.6,24,17,.8);
    for(let i=0;i<18;i++){
      const [x,z]=polar(i*tau/18,20.3);
      m.ball(base,bright,[x,y,z],2.97,14);
    }
    band(base,gold,y-3.1,23,18,.5);
  }
  shell(body,carbon,91,14.5,11,160);
  shell(body,gun,81,14.5,11,140,true);
  band(body,gun,28,23,14.4,5);
  band(body,silver,130,21,14.5,4);band(body,black,135,28,14.5,6);
  band(body,gun,140,20,14.5,4);
  band(body,carbon,156,22,14.6,28);
  m.box(body,carbon,[-19,155,0],[12,26,23],2);
  for(const y of [148,162])m.bolt(body,[-19,y,12],4);
  drum(body,grey,170,10.8,21);drum(body,silver,174,21,4);
  drum(body,carbon,177,19,3);drum(body,bright,180,6,4);drum(body,black,182.1,3,1);
  // Compound curvature at the shoulder blends into tapered blades.
  for(const k of [-1,1]){
    const a:XYZ=[0,7,k*36],b:XYZ=[offset,axle+8,k*54];
    formed(m,body,steel,[0,10,k*-2],[0,5,k*39],
      [[0,21,17],[.5,20,16],[1,17,13]],.87);
    const stations:Station[]=[[0,21,14],[.14,20,12.8,-3,k*8],[.47,17,10,-5,k*8],
      [.75,14,8,-4,k*3],[.95,11,6.5],[1,10,6]];
    formed(m,body,steel,a,b,stations,.9);
    formed(m,body,sea,a,b,stations,.9,.68,.7,.19);
    formed(m,body,carbon,a,b,stations,.9,.71,.91,.13);
    m.dropout(body,carbon,[offset,axle,k*54],13,g.quick?5:6.4,13,g.quick);
    m.dropout(body,silver,[offset,axle,k*60.6],10,g.quick?5:6.2,1,g.quick);
  }
  m.disk(body,gun,[offset,axle,0],g.quick?4.95:6,127);
  m.washer(body,silver,[offset,axle,0],10,g.quick?5:6.2,94);
  m.disk(body,black,[offset,axle,-63],9,4);
  if(g.quick){
    m.disk(body,gun,[offset,axle,64],10,9);
    m.shape(body,black,[offset,axle,70],[[-5,-4],[-11,6],[-23,36],[-17,38],[-2,11],[5,4],[5,-4]],5,1);
    m.bolt(body,[offset,axle,73],4);
  }else m.bolt(body,[offset,axle,63],8);
  const weight=m.arrow(body,sea,offset,axle,81,0,56,3.4);
  const drag=m.arrow(body,fire,offset,axle,81,0,56,3.4);
  weight.rotation.z=g.head;drag.rotation.z=g.head+Math.PI/2;
  const forces=[lower,upper].map(y=>m.arrow(base,gold,0,y,17,0,65,3.1));
  m.tag("上碗轴承",base,[18,upper,10],.89,-.68);
  m.tag("下碗轴承",base,[-18,lower,10],-.94,-.38);
  m.tag("整体叉肩",body,[1,6,34],.95,.17);
  m.tag(g.quick?"快拆杆":"贯通轴",body,[offset,axle,62],-.93,.66);
  return (time:number,settings:Params)=>{
    const r=rigidLoad(time,settings);
    visor.position.set(-settings.split*.57,0,settings.split*.38);
    weight.visible=settings.arrows&&r.weight>0;weight.scale.x=r.weight/630;
    drag.visible=settings.arrows&&r.brake>0;drag.scale.x=r.brake/630;
    [r.lower,r.upper].forEach((v,i)=>{
      const a=forces[i];
      a.visible=settings.arrows&&Math.abs(v)>.01;
      a.rotation.z=v>0?0:Math.PI;
      a.position.x=v>0?25:-25;
      a.scale.x=Math.min(1.44,.12+Math.abs(v)/1330);
    });
    return r;
  };
}

// The shaft eyelet, outer air can, shaft and shim stack share one datum.
// The lower eye drives the oil cylinder and its annular air piston.
export function rearSection(m:Section){
  const {drum,shell,band}=fit(m);
  m.width=211;m.height=310;m.focus=[0,-10,0];m.yaw=-.34;m.elevation=.095;
  const top=m.group(m.root,0,0,0,"shaftEye"),cylinder=m.group(m.root,0,0,0,"damperBody");
  const cover=m.group(top),window=m.group(cylinder);
  const stem=m.group(top,0,0,0,"rod"),valve=m.group(stem,0,-16,0,"shimStack");
  const seal=m.group(cylinder,0,0,0,"sealHead"),ifp=m.group(cylinder,0,-91,0,"floating");
  for(const [parent,y] of [[top,115],[cylinder,-137]] as const){
    m.washer(parent,gun,[0,y,0],15,7,24);
    m.washer(parent,black,[0,y,0],9,7,25);
    m.washer(parent,silver,[0,y,0],7,5,27);
  }
  drum(top,dark,100,17,12);drum(top,carbon,91,33,10);
  drum(top,grey,85,34,2);drum(top,dark,82,36,4);
  drum(top,grey,78.5,12,3);drum(stem,bright,30,7,92);
  band(stem,gun,76,13,7,2);const bumper=band(stem,black,68,16,7,1);
  const head=m.group(top,17,102);head.rotation.z=-1.1;
  drum(head,silver,3,5,16);drum(head,black,11,6,8);
  m.disk(top,gun,[12,95,22],9,15);m.disk(top,red,[12,95,32],12,8);
  for(let i=0;i<16;i++){
    const [x,y]=polar(i*tau/16,11.4);
    m.box(top,red,[12+x,95+y,32],[2.2,2.2,7],.4);
  }
  m.bolt(top,[12,95,37],3);
  // Half shells can be peeled back. The rear halves remain in place.
  shell(top,carbon,21,36,31,118);shell(cover,mist,21,36,31,118,true);
  shell(top,gun,-33,31,20,10);shell(cover,gun,-33,31,20,10,true);
  band(top,black,-38,29,20,4);
  const banding=m.arc(cover,dark,[0,20,0],36.5,35.9,105,1.78*Math.PI,tau,22);
  banding.rotation.x=-Math.PI/2;
  const stripe=m.arc(cover,gold,[0,55,0],37,35.9,8,1.78*Math.PI,tau,22);
  stripe.rotation.x=-Math.PI/2;
  m.label(cover,"A I R",[32,18,19],46,9,bright).rotation.set(0,1.04,Math.PI/2,"YXZ");
  const pos=shell(top,positive,38,30.8,7.1,1);
  const neg=shell(top,negative,-17,30.8,20,1);
  const origin=m.group(top),balance=m.group(top);
  shell(cylinder,gold,-61.5,20,16.9,113);shell(window,mist,-61.5,20,16.9,113,true);
  drum(cylinder,dark,-119,20,9);drum(cylinder,grey,-126,12,6);
  shell(seal,dark,0,30.9,7,10);shell(seal,silver,0,31,7,3);
  band(seal,black,4,30.8,27,2);band(seal,gun,-4,31,27,2);
  shell(seal,grey,-6,18,7,3);
  const oil=shell(cylinder,fluid,-47,16.7,.15,1),gas=shell(cylinder,negative,-98,16.7,.15,1);
  drum(ifp,gun,0,16.8,7);band(ifp,black,0,17,14,2);drum(ifp,silver,3.5,15,1);
  drum(valve,dark,0,16.75,9);band(valve,gold,0,16.8,14,2);
  drum(valve,silver,-7,6,14);band(valve,black,4,16,8,1);
  const shims=[-1,1].map(s=>drum(valve,grey,s*5.7,14,1.2));
  const bubbles=Array.from({length:15},(_,i)=>m.ball(top,ice,[0,0,0],.98+(i%4)*.22,10));
  const flow=m.arrow(valve,ice,-10,-19,19,Math.PI/2,35,2.2);
  const elastic=m.arrow(seal,sea,39,2,21,-Math.PI/2,33,2.9);
  const drag=m.arrow(valve,fire,12,0,25,Math.PI/2,35,2.5);
  const marker=m.ring(cylinder,red,[0,-42,0],21,1.27);marker.rotation.x=-Math.PI/2;
  m.tag("正气室",origin,[-21,0,8],-.9,-.68);
  m.tag("负气室",balance,[-22,0,10],-.93,.3);
  m.tag("主活塞与阀片",valve,[7,0,15],.95,-.38);
  m.tag("浮动活塞",ifp,[1,0,14],.87,.69);
  return (t:number,p:Params)=>{
    const f=damper(t,p),up=f.velocity>=0,x=f.x;
    cylinder.position.y=x;bumper.scale.z=Math.min(13,70-x);bumper.position.y=75-bumper.scale.z/2;
    cover.position.set(p.split*.58,0,p.split*.49);
    window.position.set(-p.split*.48,0,p.split*.44);
    pos.scale.z=75-x;pos.position.y=80-pos.scale.z/2;
    neg.scale.z=23+x;neg.position.y=-28+neg.scale.z/2;
    origin.position.y=pos.position.y;balance.position.y=neg.position.y;
    ifp.position.y=-91-f.floating;
    oil.scale.z=-7.5-ifp.position.y-4;oil.position.y=-7.5-oil.scale.z/2;
    gas.scale.z=ifp.position.y+111;gas.position.y=-115+gas.scale.z/2;
    marker.position.y=-42-Math.max(x,Math.min(p.force,p.shaftMM??67)*(t>=1.9?1:0));
    for(const [i,v] of bubbles.entries()){
      const r=((i/bubbles.length+1+x/97)%1);
      const y=x-7.5-oil.scale.z*(1-r);
      v.position.set(Math.abs(y+16)<10?(up?-9:9):i%2?8:10,y,13);
    }
    flow.visible=drag.visible=p.arrows&&Math.abs(f.velocity)>.1;
    elastic.visible=p.arrows&&f.load>.5;
    elastic.scale.x=.3+Math.min(1.33,f.load/1430);
    drag.rotation.z=up?Math.PI/2:-Math.PI/2;drag.scale.x=.35+Math.min(1.18,Math.abs(f.resistance)*.005);
    flow.position.set(up?-10:10,up?-17:17,20);flow.rotation.z=drag.rotation.z;
    shims.forEach((v,i)=>{v.position.y=(i?1:-1)*(5.7+((up?i===1:i===0)?Math.min(3,.065*Math.abs(f.velocity)):0))});
    return f;
  };
}
