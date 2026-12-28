import {black,bright,gun,silver,grey,dark,carbon,gold,sea,ice,fire,polar,tau,type Node,type XYZ} from "./art";
import type {Section} from "./sections";
import {hydraulic,type Params} from "./mechanisms";
import {sealedBrake} from "./actuation";
import {rotorArc} from "./caliper";

const oil="#148ba5",glass="#95b6c5",skin="#284052",lining="#c77647",ceramic="#e5e6dd";
export function fluidSection(m:Section){
  m.width=365;m.height=263;m.focus=[-2,7,0];m.yaw=-.31;m.elevation=.22;
  m.metal(oil,.15,.22,.56,.09);m.metal(glass,.16,.18,.19);m.metal(skin,.52,.19);
  m.metal(lining,.39,.54);m.metal(ceramic,.11,.37);
  const root=m.root;
  const xAxis=(obj:Node)=>{obj.rotation.y=Math.PI/2;return obj};
  const barrel=(p:Node,c:string,x:number,r:number,h:number)=>{
    const v=m.disk(p,c,[x,0,0],r,h,44);v.rotation.y=Math.PI/2;return v;
  };
  const ring=(p:Node,c:string,x:number,r:number,h:number,bore:number)=>{
    const v=m.washer(p,c,[x,0,0],r,bore,h,40);v.rotation.y=Math.PI/2;return v;
  };
  const shell=(p:Node,c:string,x:number,r:number,bore:number,h:number,front=false)=>{
    const a=front?.5:-.5;
    const v=m.arc(p,c,[x,0,0],r,bore,h,a*Math.PI,(a+1)*Math.PI,38);
    v.rotation.y=Math.PI/2;return v;
  };
  // Radial section of a lever with an open reservoir. A pressure seal
  // sweeps past the feed port at the start of the working stroke.
  const master=m.group(root,-21,70,0),lid=m.group(master);
  shell(master,skin,2,17,12,103);shell(lid,glass,2,17,12,103,true);
  ring(master,gun,-48,18,7,7);ring(master,black,-43,13,3,7);
  barrel(master,gun,54,15,8);ring(master,grey,59,9,10,4.2);ring(master,silver,65,8,4,4.2);
  const reservoir=m.group(master,3,22,-2);
  m.box(reservoir,dark,[0,1,-8],[66,21,14],3.5);
  m.box(reservoir,oil,[0,-.5,2],[60,11,15]);
  m.path(master,oil,1.45,[-15,10,3],[-15,17,3],[-11,22,3]);
  for(const s of [-1,1]){
    m.box(reservoir,skin,[s*31.5,0,3],[5,15,18],1);
    const v=m.disk(reservoir,silver,[s*27,11,3],3.1,3,6);v.rotation.x=-Math.PI/2;
  }
  m.box(reservoir,black,[0,6,2],[59,2.3,19],.6);
  m.box(reservoir,skin,[0,8.7,0],[68,5,28],2);
  m.box(lid,glass,[3,22,10],[62,15,2]);
  const plunger=m.group(master,-24,0,0,"master");
  barrel(plunger,silver,0,10.4,20);
  ring(plunger,black,8,12,4.2,9);ring(plunger,black,-5,12,2.5,9);
  barrel(plunger,gun,-10,6,6);barrel(plunger,grey,11,7,4);
  const lever=m.group(master,-79,22,0,"lever");
  m.path(master,skin,8,[-42,2,-9],[-60,13,-9],[-79,22,-9]);
  m.path(lever,carbon,7,[0,0,0],[0,-24,0],[-9,-55,0],[-22,-88,0],[-29,-94,0]);
  m.path(lever,gun,2.4,[0,-24,6],[-8,-55,6],[-22,-87,6]);
  m.disk(lever,silver,[0,0,0],10,24);m.bolt(lever,[0,0,13],6);
  m.disk(lever,grey,[0,-25,0],6.4,17);m.bolt(lever,[0,-25,9],4.3);
  const push=m.span(master,grey,3.8);
  const charge=barrel(master,oil,16,11.85,1);
  const bubble=m.ball(master,bright,[33,3,7],6,24);
  const squeeze=m.arrow(lever,fire,-57,-66,9,0,31,2.6);
  const spring:XYZ[]=[];
  for(let i=0;i<=168;i++){
    const t=i/168,[y,z]=polar(7*t*tau,7);spring.push([t,y,z]);
  }
  // A guide under the transparent oil makes the return motion visible.
  const guide=m.group(master);
  m.path(guide,silver,.9,...spring.map(([x,y,z]):XYZ=>[x*58,y,z]));
  // A single hose, one banjo, and a crossover inside the caliper bridge.
  // No external T connector.
  const pipe=m.group(root);
  const tube:XYZ[]=[[44,70,0],[72,70,0],[121,61,-6],[131,19,-6],[105,1,-10],[89,-9,-12]];
  for(const r of [3,5.7])m.path(pipe,r<4?oil:glass,r,...tube);
  const end=m.group(pipe,89,-9,-12);
  m.washer(end,grey,[0,0,0],10,5,9);
  m.disk(end,silver,[0,0,5],7,6,6);
  const disc=xAxis(m.group(root,7,-151,0,"rotor"));
  rotorArc(m,disc,134,64,8,.42);
  const fixture=m.group(root,7,-44,0);
  const block=m.group(fixture);
  m.box(block,gold,[0,0,0],[8,55,41],1.2);
  m.box(block,gold,[0,30,0],[8,13,17],1);
  const bridge=m.group(fixture);
  m.box(bridge,skin,[0,34,-27],[137,16,19],4);
  m.box(bridge,gun,[0,42,-27],[90,7,18],2);
  m.path(bridge,oil,2.6,[80,34,-12],[69,36,-17],[10,35,-17],[-48,35,-17],[-68,33,-15]);
  for(const sign of [-1,1]){
    m.bolt(bridge,[sign*53,34,-17],5.2);
    m.box(bridge,carbon,[sign*48,29,17],[21,16,12],3);
  }
  const retainer=m.group(fixture);
  m.rod(retainer,grey,[-61,31,16],[61,31,16],2.7);
  m.bolt(xAxis(m.group(retainer,62,31,16)),[0,0,0],4.7);
  const units=[-1,1].map(sign=>{
    const stator=m.group(fixture),piston=m.group(fixture,0,0,0,sign<0?"outPiston":"inPiston");
    const pad=m.group(fixture);
    shell(stator,skin,sign*53,30,22,55);shell(stator,glass,sign*53,30,22,55,true);
    ring(stator,gun,sign*79,31,6,20);barrel(stator,dark,sign*82,27,7);
    m.path(stator,oil,2.6,[sign*68,33,-15],[sign*71,26,-11],[sign*72,10,0]);
    shell(stator,black,sign*31,23.6,21.7,4);
    m.box(stator,skin,[sign*53,22,-21],[63,15,15],3);
    m.box(stator,skin,[sign*56,-21,-20],[58,15,15],3);
    for(const y of [-22,22]){
      m.box(stator,gun,[sign*65,y,15],[18,12,15],2.5);
      m.bolt(stator,[sign*65,y,23],4);
    }
    const fluid=barrel(stator,oil,sign*62,21.8,1);
    ring(piston,ceramic,sign*31,21.7,31,16);
    barrel(piston,ceramic,sign*45,17,3);
    ring(piston,grey,sign*16,21.6,1.2,16);
    const back=xAxis(m.group(pad,sign*13.4,0,0));
    m.shape(back,gun,[0,0,0],[[-26,-19],[-26,24],[-21,26],[-21,37],[-11,37],[-11,26],
      [21,26],[26,19],[26,-19],[21,-25],[-21,-25]],3.8,.8,[[-16,31,3.4]]);
    for(const k of [-1,1])m.box(back,lining,[k*11.9,0,-sign*5.7],[22.6,43,7.4],1.4);
    const arrow=m.arrow(fixture,sea,sign*77,1,28,sign<0?0:Math.PI,37,3.3);
    return {sign,stator,piston,pad,fluid,arrow};
  });
  m.tag("主缸",master,[17,-2,13],-.49,-.9);
  m.tag("油路",pipe,[124,53,-3],.89,-.59);
  m.tag("活塞",units[0].piston,[-27,-6,20],-.9,.65);
  m.tag("来令片",units[1].pad,[10,-4,21],.8,.76);
  return (t:number,p:Params)=>{
    const f=hydraulic(t,p),input=p.fluid??sealedBrake,a=f.stroke;
    plunger.position.x=-24+13.5*a;
    // Solve the two intersecting circles of the blade and pushrod. The
    // plunger translates and the pushrod never changes length.
    const dx=plunger.position.x-10+79;
    const distance=Math.hypot(dx,22),rod=Math.hypot(45,3);
    lever.rotation.z=Math.PI/2-Math.atan2(22,dx)-Math.acos((distance**2+25**2-rod**2)/(50*distance));
    push([-79+25*Math.sin(lever.rotation.z),22-25*Math.cos(lever.rotation.z)],[plunger.position.x-10,0],0,0);
    const length=52-plunger.position.x-10;
    charge.scale.z=length;charge.position.x=52-length/2;
    guide.position.x=plunger.position.x+13;guide.scale.x=(52-guide.position.x)/58;
    lid.position.set(0,p.split*.21,p.split*.39);
    bubble.visible=p.wear>0&&input.attached;bubble.scale.setScalar(1.19*Math.cbrt(f.volume));
    bubble.position.set(34+a*6,3,6);
    squeeze.visible=p.arrows&&a>.02;squeeze.scale.x=.43+p.force*.006;
    pipe.rotation.z=input.attached?0:.14;
    disc.visible=input.rotor&&!input.block;
    disc.position.y=-151-p.split*.64;
    block.visible=input.block;block.scale.x=input.outPad&&input.inPad?1:3.85;
    bridge.position.set(0,p.split*.32,-p.split*.37);
    retainer.visible=input.outPad&&input.inPad;retainer.position.y=p.split*.39;
    for(const {sign,stator,piston,pad,fluid,arrow} of units){
      const side=sign<0;
      const advance=side?f.outer:f.inner;
      const gap=input.block?.04:Math.max(0,side?input.out:input.inside);
      const delta=Math.max(-4.5,Math.min(16,(gap-advance)*14));
      pad.visible=side?input.outPad:input.inPad;
      pad.position.x=sign*(delta+p.split*.11);
      stator.position.x=sign*p.split*.43;
      piston.position.x=sign*(delta+p.split*.235);
      const width=32-delta+p.split*.195;
      fluid.scale.z=width;fluid.position.x=sign*(78.5-width/2);
      arrow.visible=p.arrows&&f.pressure>.001;
      arrow.position.x=sign*(77+p.split*.39);arrow.scale.x=.44+f.pressure*.109;
    }
    return f;
  };
}
