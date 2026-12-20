import {splineTurn} from "./spline";
import {repairPitch,sequence,transmissionPose,wheelTravel} from "./cassette";
import {Rig,type Node,ink,black,gun,grey,silver,bright,teal,aqua,amber,brass} from "./rig";
import {clampBlock,keyTool,lever,rotor,socket,spanner,sprockets,wheel,whip} from "./parts";
import {commitTravel,limit,type Work} from "./model";
import {closedRoute,pitchLength,runningChain,type Wheel} from "./train";
import type {XYZ} from "./rig";

export function axleModel(m:Rig,w:Work){
  const v=w.v,n=v.step,qr=w.bike.qr||v.family===1,off=n>=5&&n<=17;
  const tall=m.portrait;m.fit(812,876);
  const base=m.group(m.root,tall?319:328,tall?261:258);
  const hub=m.group(base,0,0,-14,"wheel");
  const spin=m.group(hub);spin.name="wheel.rim";
  wheel(m,spin,182,true,false);
  m.washer(spin,gun,[0,0,-32],26,12.5,31);
  // The end caps sit against the two dropout faces. The bore through
  // the wheel, lockring and hanger remains open after shaft removal.
  const bore=qr?6.2:10.6;
  m.washer(hub,silver,[0,0,18],12.5,bore,146).name="wheel.sleeve";
  m.washer(hub,grey,[0,0,-50],17,bore,10);
  m.washer(hub,grey,[0,0,v.family===1?67:72],16,bore,v.family===1?47:37);
  if(v.family===1)m.washer(hub,gun,[0,0,35],15.5,12.5,43);
  rotor(m,m.group(spin,0,0,-44),117);
  m.at("wheel",hub,[124,132,0],[87,-37],69);
  const gears=m.group(hub,0,0,26);gears.name="wheel.drive";
  sprockets(m,gears,.53,v.family===1);
  socket(m,gears,v.family===1?29:39,v.family===1,false,.53);

  const stay=m.group(base,0,0,87);stay.name="frame.end";
  m.rod(stay,teal,[14,13,0],[190,176,0],13);
  m.rod(stay,teal,[14,13,-159],[190,176,-99],11);
  m.rod(stay,teal,[19,-1.5,-161],[270,-22,-120],11);
  m.rod(stay,teal,[-17,12,-164],[-93,65,-164],12);
  m.rod(stay,teal,[19,-1.5,-2],[270,-22,-26],14);
  m.rod(stay,aqua,[108,96,11],[151,137,11],4);
  for(const d of [-164,0]){
    m.dropout(stay,gun,[0,0,d],32,13,21,qr);
    m.dropout(stay,silver,[0,0,d+12],21,13,4,qr);
  }
  // The rotor plane is at -14-44. Leave a real slot between the pads
  // and put the connecting bridge outside the spinning track.
  const cal=m.group(base,-81,65,-58,"caliper");
  cal.rotation.z=-Math.atan2(65,81);
  m.box(cal,gun,[-25,0,0],[18,75,46],6);
  for(const side of [-1,1]){
    m.box(cal,ink,[-2,0,side*16],[51,77,17],8);
    m.box(cal,brass,[0,0,side*6],[22,48,5],2);
    m.disk(cal,gun,[0,0,side*24],17,6);
  }
  for(const y of [-28,28])m.bolt(cal,[12,y,25],6);
  m.rod(cal,silver,[-16,31,-7],[-17,41,-7],5);
  const block=m.group(cal);block.scale.set(.64,.7,.57);
  if(n===16)clampBlock(m,block);
  m.at("caliper",n===16?block:cal,n===16?[64,30,5]:[0,0,30],[-112,-35]);
  m.onDrag("caliper",q=>{block.position.x=limit(q/commitTravel,0,1)*105});

  // Pivot at the hanger screw. Both jockey wheels, cage plates and the
  // return spring share this frame. No moving part owns the dropout.
  const hanger=m.group(base,0,0,106);hanger.name="frame.hanger";
  m.dropout(hanger,gun,[0,0,0],25,13,10,qr);
  m.box(hanger,gun,qr?[-21,-27,0]:[-9,-37,0],qr?[19,47,13]:[30,41,13],6,qr?.06:-.2);
  const pivot=qr?-32:-12,reach=-4-pivot;
  m.bolt(hanger,[pivot,-43,14],12);
  const cage=m.group(hanger,pivot,-43,0,"cage");
  m.rod(cage,grey,[0,0,0],[reach,-60,0],12);
  m.box(cage,gun,[4,-22,3],[58,37,25],10,.18);
  m.box(cage,ink,[4,-24,17],[36,11,4],4,.18);
  m.rod(cage,silver,[reach,-60,-80],[reach,-60,1],6);
  m.rod(cage,black,[reach,-60,-32],[reach,-60,3],12);
  m.bolt(cage,[reach,-60,5],10);
  const guide=m.group(cage,reach,-60,0);guide.name="derailleur.guide";
  const lower:XYZ=[-30,-82,0];
  for(const side of [-1,1])m.rod(guide,side>0?gun:black,[0,0,side*13],[-30,-82,side*13],8);
  const pulleys=([[0,0,0],lower] as XYZ[]).map(p=>{
    const g=m.group(guide,...p);g.name="derailleur.pulley";
    m.gear(g,black,[0,0,0],22,12,6,7);
    m.disk(g,grey,[0,0,5],11,4);
    m.rod(guide,silver,[p[0],p[1],-14],[p[0],p[1],14],5);
    m.bolt(guide,[p[0],p[1],17],8);
    return g;
  });
  m.at("cage",guide,[-30,-82,18],[-92,10],41);
  // The front ring closes the chain loop. Its axle lives on the frame,
  // not on the wheel that the mechanic removes.
  const front:Wheel=[270,-22,38,85];
  const bracket=m.group(base,front[0],front[1],0);
  m.rod(stay,teal,[190,176,-58],[270,-22,-82],17);
  m.rod(stay,grey,[190,176,-99],[190,176,0],16);
  m.rod(stay,ink,[270,-22,-120],[270,-22,-26],23,24);
  m.rod(stay,gun,[190,176,-58],[167,220,-58],12);
  m.rod(stay,gun,[125,219,-58],[227,219,-58],12);
  m.rod(stay,teal,[190,176,-58],[375,113,-58],13);
  m.rod(stay,teal,[270,-22,-82],[375,113,-58],16);
  m.rod(stay,gun,[375,113,-58],[382,144,-58],11);
  m.box(stay,grey,[195,191,-58],[34,12,32],4,.32);
  const crank=m.group(bracket,0,0,38);crank.name="drive.chainring";
  m.gear(crank,gun,[0,0,0],88,46,59,5);
  m.washer(crank,grey,[0,0,0],76,64,4);
  for(let j=0;j<4;j++){
    const arm=m.group(crank);arm.rotation.z=.45+j*Math.PI/2;
    m.rod(arm,gun,[0,0,0],[69,0,0],9);
    m.bolt(arm,[71,0,4],6);
  }
  m.disk(crank,black,[0,0,1],22,21);
  m.rod(crank,gun,[0,0,16],[55,-78,16],12);
  m.rod(crank,silver,[0,0,26],[47,-66,26],3);
  m.bolt(crank,[0,0,22],10);
  const pedal=m.group(crank,55,-78,29);
  m.box(pedal,black,[0,0,0],[53,14,32],4);m.box(pedal,amber,[0,0,16],[37,6,3],1);
  m.bolt(pedal,[0,0,19],5);
  const pitch=repairPitch,count=106;
  const links=runningChain(m,base,pitch,4.5,count);
  let slack=n>=4&&n<18?1:0;
  function transmission(delta=0){
    const {shift,radius,drivePhase,chainPhase:roll,wheelPhase}=transmissionPose(w,delta);
    cage.rotation.z=-slack*.92-.13*shift;
    const z=31+(v.family===1?5:15)*shift;
    const c=Math.cos(cage.rotation.z),s=Math.sin(cage.rotation.z);
    // Translate the jockeys along their guide shaft to follow the chainline.
    guide.position.z=z-hanger.position.z;
    const high:Wheel=[pivot+reach*c+60*s,-43+reach*s-60*c,z,-21.6];
    const low:Wheel=[0,0,z,21.6];
    // Once lifted clear of the small cog the upper run heads directly
    // to the guide pulley. Fade the last wrap out at its own tangent.
    const points:Wheel[]=[front];
    const release=limit((slack-.25)/.75,0,1);
    if(release<1){
      const dx=high[0]-front[0],dy=high[1]-front[1];
      const theta=Math.atan2(dy,dx)+Math.asin((front[3]-high[3])/Math.hypot(dx,dy));
      const a=.78,r=front[3]*(1-a)+high[3]*a;
      const blend=release*release*(3-2*release);
      const x=front[0]+dx*a+r*Math.sin(theta),y=front[1]+dy*a-r*Math.cos(theta);
      points.push([x*blend,y*blend,z+(front[2]+(high[2]-front[2])*a-z)*blend+31*Math.sin(Math.PI*release),radius*(1-blend)]);
    }
    points.push(high,low);
    // Solve the second hinge for constant chain length. Pulling the
    // derailleur away must never add links or unpin either pulley.
    const adjust=(tilt:number)=>{
      guide.rotation.z=tilt;
      const a=cage.rotation.z+tilt;
      low[0]=high[0]+lower[0]*Math.cos(a)-lower[1]*Math.sin(a);
      low[1]=high[1]+lower[0]*Math.sin(a)+lower[1]*Math.cos(a);
    };
    let a=-.68,b=.65;
    for(let j=0;j<13;j++){
      const mid=(a+b)/2;adjust(mid);
      if(pitchLength(points)>count*pitch)a=mid;else b=mid;
    }
    adjust((a+b)/2);
    links(closedRoute(points),roll);
    crank.rotation.z=roll*pitch/front[3];pedal.rotation.z=-crank.rotation.z;
    spin.rotation.z=wheelPhase;
    gears.rotation.z=drivePhase;
    pulleys[0].rotation.z=-roll*pitch/21.6;
    pulleys[1].rotation.z=roll*pitch/21.6;
  }
  // A released wheel must clear the caliper before being put on the mat.
  // The reverse motion ends exactly on the axle. It also brings the chain
  // back onto the smallest sprocket while the hanger remains attached.
  function seatWheel(t:number){
    const out=limit(t,0,1),drop=limit(out/.46,0,1);
    const beyond=limit((out-.46)/.14,0,1),slide=limit((out-.60)/.4,0,1);
    const mat=limit((slide-.53)/.47,0,1),lift=drop-mat;
    // A common work surface clears space for the loose wheel. All frame
    // fixtures move together, including hand controls and their hoses.
    base.position.x=(tall?319:328)-slide*(tall?9:133);
    base.position.y=(tall?261:258)+drop*(tall?190:93)-(tall?0:93)*mat;
    base.scale.setScalar(1-lift*(tall?.22:.33)-mat*(tall?.22:.20));
    hub.position.set((tall?253:734)*slide,-350*lift+(tall?-458:-4)*mat,-14+279*beyond-87*mat);
  }
  seatWheel(off?1:0);transmission();
  if(n===3)m.onDrag("cage",q=>{slack=limit(-q/commitTravel,0,1);transmission()});
  if(n===4||n===17)m.onDrag("wheel",q=>{
    const t=limit((n===4?q:-q)/wheelTravel,0,1);
    seatWheel(n===4?t:1-limit(t/.69,0,1));
    if(n===17){slack=1-limit((t-.69)/.31,0,1);transmission()}
  });
  if(n===21)m.onDrag("wheel",transmission);
  if(n===20)m.onDrag("wheel",q=>hub.rotation.y=limit(q,-1,1)*.012);

  const removed=!qr&&n>=3&&n<19;
  const axle=m.group(qr?hub:base,0,0,qr?-85:126,"axle");
  if(qr){
    // The skewer stays with the wheel. The cam turns around its own
    // pivot, while the adjusting nut lives on the opposite end.
    const rod=m.group(hub);rod.name="wheel.skewer";
    m.rod(rod,silver,[0,0,-102],[0,0,146],5.5);
    m.disk(rod,black,[0,0,128],23,26);
    m.disk(rod,grey,[0,0,141],17,5,12);
    m.disk(axle,black,[0,0,0],20,23,12);
    m.disk(axle,grey,[0,0,-13],15,6,12);
    m.box(axle,teal,[-10,0,-17],[6,4,3],1);
    const handle=m.group(hub,0,0,147,"lever");
    const opened=n>=3&&n<20;
    handle.rotation.z=opened?1.61:-.87;
    m.disk(handle,silver,[0,0,0],14,18);
    m.box(handle,black,[62,0,0],[122,23,17],8);
    m.box(handle,teal,[100,0,8],[47,22,12],6);
    m.at("lever",handle,[99,0,12],[92,-31]);
    m.onDrag("lever",q=>handle.rotation.z=(opened?1.61:-.87)-limit(q/commitTravel,-1,1)*2.48);
  }else{
    // Keep the tray outside the entire vertical wheel path. Lower the
    // withdrawn axle onto it only after it has cleared the frame.
    const tray=m.group(base,390,-179,0);tray.name="axle.tray";
    if(n>=2&&n<=18){
      m.box(tray,gun,[0,0,0],[231,61,10],10);
      for(const side of [-1,1])m.box(tray,grey,[0,side*27,7],[225,5,11],2);
      for(const x of [-57,47])m.box(tray,black,[x,0,13],[12,37,18],3);
    }
    m.bolt(axle,[0,0,0],24);
    m.disk(axle,gun,[0,0,-10],20,10);
    m.rod(axle,silver,[0,0,-210],[0,0,0],10);
    for(let i=0;i<6;i++)m.ring(axle,grey,[0,0,-210+4*i],10,1.45,20);
    if(n===1||n===19)keyTool(m,axle,18,w.tool);
    const withdraw=(amount:number)=>{
      const t=limit(amount,0,1),out=limit((t-.46)/.36,0,1);
      const down=limit((t-.82)/.18,0,1);
      axle.position.set((tray.position.x+99)*out,tray.position.y*out,126+221*limit(t/.46,0,1)-315*down);
      axle.rotation.y=out*Math.PI/2;
    };
    withdraw(removed?1:0);
    if(n===2||n===18)m.onDrag("axle",q=>withdraw((n===2?0:1)+q/commitTravel));
  }
  m.at("axle",axle,[0,0,22],removed?[16,-46]:[-95,-69]);

  const controls=m.group(base,401,111,28);
  m.rod(base,gun,[382,144,29],[404,147,29],12);
  m.rod(base,gun,[399,147,29],[399,147,3],16);
  m.bolt(base,[399,147,42],8);
  m.rod(controls,grey,[-42,37,-25],[131,37,-25],14);
  m.box(controls,black,[107,37,-18],[103,35,38],9);
  for(let i=0;i<8;i++)m.box(controls,gun,[73+10*i,37,1],[4,30,3],1,-.18);
  m.rod(controls,gun,[1,-8,0],[0,-52,2],9);
  m.disk(controls,grey,[0,-33,12],11,10);
  const brake=m.group(controls,0,0,0,"brake"),pull=lever(m,brake);
  m.at("brake",brake,[98,-49,10],[18,54]);
  const paddle=m.group(controls,0,-43,3,"shifter");
  m.box(paddle,teal,[0,-28,0],[33,61,14],8,-.28);
  m.box(paddle,aqua,[0,-45,9],[22,9,3],2,-.28);
  m.bolt(controls,[0,-43,12],8);
  m.at("shifter",paddle,[0,-40,5],[73,35]);
  m.label(controls,"后刹  /  指拨",[42,75,0],157,24);
  m.hose(m.root,ink,3.5,cal,[-17,39,-7],[-71,155,-36],brake,[-19,14,0],tall?[-162,80,-100]:[-101,170,-80]);
  m.hose(m.root,gun,2.6,cage,[19,-18,-6],[146,-2,2],controls,[-4,-17,-14],[-124,-99,-40]);
  m.onDrag("shifter",q=>{
    const t=limit(q/commitTravel,-1,1);
    paddle.rotation.z=t*.52;
    transmission(q);
  });
  m.onDrag("brake",q=>pull(q*.32));
}
function quickRelease(m:Rig,w:Work,face:Node,tall:boolean){
  const {v}=w,n=v.step;
  const plate=m.group(m.root,tall?585:825,tall?-1:117,0);
  m.box(plate,ink,[0,0,-20],[248,122,18],12);
  m.label(plate,"快拆杆   ·   锥簧",[0,38,0],190,21,bright);
  const through=(v.skewer??0)<2||!!v.retainer,capped=!v.skewer||!!v.retainer;
  const shaft=m.group(m.root,0,0,0,"skewer");
  m.rod(shaft,silver,[0,0,-103],[0,0,109],5.5);
  for(let i=0;i<8;i++)m.ring(shaft,grey,[0,0,86+3*i],5.8,1.1,18);
  const lever=m.group(shaft,0,0,-102);
  m.disk(lever,gun,[0,0,0],14,16);
  m.box(lever,teal,[0,-11,30],[14,15,77],6).rotation.x=.33;
  const nut=m.group(m.root,0,0,0,"nut");
  m.washer(nut,gun,[0,0,0],20,5.5,22,14);m.washer(nut,grey,[0,0,11],15,5.5,4,12);
  m.box(nut,aqua,[12,0,15],[7,3,3]);
  m.at("skewer",shaft,[0,0,through?107:15],through?[-118,-65]:[0,-70],through?33:47);
  m.at("nut",nut,[0,0,17],capped?[-92,-64]:[29,-62]);
  const springs=[-1,1].map(d=>{
    const spring=m.group(m.root);spring.name=d<0?"skewer.spring.l":"skewer.spring.r";
    const coils:XYZ[]=[];
    for(let j=0;j<=72;j++){
      const a=j*2*Math.PI/18,r=6+6*j/72;
      coils.push([r*Math.cos(a),r*Math.sin(a),d*17*j/72]);
    }
    m.path(spring,silver,1.35,...coils);
    return spring;
  });
  // Keep one copy of each part. The same shaft, nut and springs slide
  // along the bore, then turn as a unit onto their place in the tray.
  const at=(node:Node,depth:number,x:number,y:number,u:number,back=false,turn=false)=>{
    const t=limit(u,0,1),free=limit((t-.43)/.57,0,1);
    const exit=back?-234:depth+72;
    node.position.set(0,0,depth+(exit-depth)*Math.min(1,t/.43));
    node.position.applyQuaternion(face.quaternion).add(face.position);
    node.position.lerp(plate.position.clone().add(plate.position.clone().set(x,y,2)),free);
    node.quaternion.copy(face.quaternion).slerp(turn?trayTurn:plate.quaternion,free);
    node.scale.setScalar(1-free*.17);
  };
  const trayTurn=plate.quaternion.clone().setFromAxisAngle(plate.position.clone().set(0,1,0),Math.PI/2);
  const set=(s:number,t:number)=>{
    at(shaft,0,0,5,s,true,true);
    at(nut,n===9?107:96,82,-31,t);
    nut.rotateZ(t*Math.PI*2);
    at(springs[0],-77,-13,-31,n===9?1:s,true,true);
    at(springs[1],68,13,-31,n===9?1:t,false,true);
  };
  set(through?0:1,capped?0:1);
  m.onDrag("skewer",q=>{
    const t=limit(Math.abs(q)/commitTravel,0,1);
    if(n===9)set(1-limit(t/.76,0,1),1-limit((t-.76)/.24,0,1));
    else set(n===6?t:1-t,1);
  });
  m.onDrag("nut",q=>{
    const t=limit(Math.abs(q)/commitTravel,0,1);
    if(n===9)set(limit((t-.27)/.73,0,1),limit(t/.27,0,1));
    else set(0,n===6?t:1-t);
  });
}

export function cassetteModel(m:Rig,w:Work){
  const {v}=w,n=v.step,thread=v.family===1;
  const tall=m.portrait;m.fit(712,782);
  const face=m.group(m.root,tall?451:458,tall?319:251,0);face.rotation.x=-.14;face.rotation.y=-.18;
  const root=m.group(face,0,0,-55);root.name="cassette.rim";wheel(m,root,212,true,false);
  m.washer(root,grey,[0,0,25],30,8,24);
  m.washer(face,gun,[0,0,-6],thread?29:13,6,137);
  m.washer(face,silver,[0,0,66],13,6,8);
  const set=m.group(face,0,0,-7,"sprocket");
  const initial=v.angle||0;
  set.rotation.z=initial;root.rotation.z=v.rimPhase||0;
  sprockets(m,set,1,thread);
  const depth=thread?45:63,ringZ=depth-1;
  m.box(set,amber,[0,157,4],[9,25,4]);
  m.box(set,amber,[0,67,depth+4],[7,13,3]);
  m.at("sprocket",set,[-123,34,28],[-110,-45],58);
  const ring=m.group(face,0,0,ringZ,"ring");
  ring.rotation.z=thread?0:initial;
  socket(m,ring,0,thread,!!v.socket);
  const counter=v.held?m.group(face,0,0,11,"brace"):undefined;
  let free=0;
  if(counter){
    whip(m,counter);
    m.at("brace",counter,[317,85,39],[-12,79],49);
    m.brace=holding=>{counter.rotation.z=free+(holding?-.026:0)};
  }
  if(thread&&n===13&&w.tool==="whip"){
    const handle=m.group(set,0,0,18);handle.scale.y=-1;whip(m,handle,true);
  }
  if(!w.job.transfer&&(w.bike.qr||thread))quickRelease(m,w,face,tall);
  m.at("ring",ring,[0,0,28],[97,58],42);
  if(v.socket&&(w.tool==="wrench"||w.tool==="torque")){
    const tool=m.group(face,0,0,ringZ);tool.rotation.z=2.42;
    spanner(m,tool,42,229,w.tool==="torque");
    tool.userData.part="ring";tool.name="cassette.wrench";
    m.onDrag("ring",q=>{
      const slip=n===8||n===9&&!thread&&!m.holding;
      const rotation=slip?Math.max(-.69,q):q;
      tool.rotation.z=2.42-rotation;
      ring.rotation.z=(thread?0:initial)-rotation;
      free=slip?-rotation:0;
      if(!thread)set.rotation.z=initial+free;
      if(counter)m.brace?.(m.holding);
    });
  }else if(thread&&v.cracked&&!v.retainer)m.onDrag("ring",q=>{
    const d=limit(-q,0,1);
    ring.rotation.z=d;
    set.position.z=-7+d*11;ring.position.z=ringZ+d*11;
  });
  m.onDrag("sprocket",q=>{
    if(n===14){
      const play=limit(q,-1,1)*.52;
      set.position.z=-7+play;ring.position.z=ringZ+play;
    }else{
      set.rotation.z=initial-q;
      if(!thread)ring.rotation.z=set.rotation.z;
      if(n===15){
        const drive=Math.max(0,q);
        root.rotation.z=(v.rimPhase||0)-drive;
        if(thread)ring.rotation.z=-drive;
      }
    }
  });
  m.label(m.root,"驱动侧",tall?[330,22,0]:[157,402,0],143,26);
  m.label(m.root,n===6?"参照线":thread?"旋飞总成":"锁环接口",tall?[330,-12,0]:[157,365,0],157,24);
  m.box(m.root,amber,tall?[189,319,0]:[184,252,0],[70,5,4],1);
}
// Axial contact planes in the enlarged model. The training carrier has
// four solidly spaced cogs, plus a separate middle and self-spaced top cog.
const gearSeat=[120.6,106.4,86.4,76.2,12,4.3];
function piece(m:Rig,g:Node,i:number,thread:boolean){
  if(thread){
    sprockets(m,g,.86,true);socket(m,g,47,true,false);return;
  }
  if(!i){
    m.washer(g,ink,[0,0,0],59,30,20);m.ring(g,silver,[0,0,11],53,3);
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      m.box(g,grey,[35*Math.cos(a),35*Math.sin(a),10],[9,6,7],1,a);
    }
  }
  if(i===1||i===2||i===4){
    const r=i===1?79:i===2?99:158;
    if(i===4)for(let j=1;j<=3;j++){
      m.washer(g,gun,[0,0,j*18-9],43,31,9.6);
      m.gear(g,j%2?grey:silver,[0,0,j*18],r-j*15,46-4*j,31,7,true);
    }
    if(i===1)m.washer(g,grey,[0,0,-10],43,31,11.6);
    m.gear(g,silver,[0,0,0],r,Math.round(r*.29),31,7,true);
    const top=i===4?54:0,mark=i===4?113:r;
    m.box(g,amber,[0,(mark*.91+22)/2,top+5],[5,mark*.91-22,2]);
    m.box(g,amber,[0,26.4,top+4.7],[9,7,2],.7);
  }
  if(i===3||i===5){
    m.washer(g,i===3?ink:brass,[0,0,0],57,31,i===3?12:7);
    m.ring(g,i===3?grey:amber,[0,0,i===3?4:2],54,1.5);
  }
}
export function stackModel(m:Rig,w:Work){
  const v=w.v,thread=v.family===1,labels=sequence(w),len=labels.length;
  const tall=m.portrait;m.fit(632,837);
  const row=m.group(m.root,tall?142:0,tall?159:0);
  const hub=m.group(row,thread?216:179,249,-6);hub.rotation.y=.81;
  hub.name="stack.freehub";
  const seatZ=(i:number)=>thread?94:gearSeat[i];
  m.disk(hub,gun,[0,0,-65],119,23);m.ring(hub,grey,[0,0,-49],102,6);
  if(!thread){
    const shoulder=v.family===2?.8:7.8;
    m.washer(hub,gun,[0,0,(shoulder-54)/2],68,29,shoulder+54);
    m.washer(hub,silver,[0,0,shoulder-3],74,29,6);
    m.freehub(hub,grey,[0,0,40],180);
    m.washer(hub,black,[0,0,131],19,10,2);
    m.ring(hub,silver,[0,0,132],13,1.5);
    m.box(hub,amber,[0,20.1,42],[7,1,177]);
    if(v.out===len||v.key)m.box(hub,amber,[0,48,131],[4,51,4]);
  }else{
    m.disk(hub,gun,[0,0,37],24,194);
    m.disk(hub,grey,[0,0,2],46,108);
    const threads=m.group(hub,0,0,90,"threads");
    for(let j=0;j<12;j++)m.ring(threads,v.greased?brass:grey,[0,0,-31+5*j],25,2);
    m.at("threads",threads,[0,25,8],[58,-65]);
  }
  m.label(row,thread?"花鼓螺纹":"塔基 · 宽槽",[203,68,12],192,25);
  const tray=m.group(m.root,tall?500:749,tall?38:249,-64);
  m.box(tray,ink,[0,0,-14],tall?[496,311,17]:[328,423,17],16);
  m.label(tray,"零件盘   /   拆下顺序",[0,tall?126:183,3],270,26,aqua);
  const slots:Node[]=[];
  const scale=(i:number)=>thread?.24:[.52,.46,.34,.52,.25,.52][i];
  for(let i=0;i<len;i++){
    const g=m.group(tray,tall?(thread?0:(i%3-1)*156):i%2?76:-76,tall?45-Math.floor(i/3)*126:107-Math.floor(i/2)*119,3);
    slots.push(g);g.name="slot."+i;
    m.box(g,gun,[0,0,-5],[140,110,8],8);
    const show=i<v.out&&v.selected!==i+1;
    if(show){
      const part=m.group(g,0,8,9,"tray"+i);
      part.scale.setScalar(scale(i));
      piece(m,part,i,thread);
      m.at("tray"+i,part,[0,0,0],tall?[-91,-24]:[0,38],40);
    }
    m.label(g,show?labels[i]:String(i+1),[0,show?-38:0,10],124,show?21:25,show?bright:grey);
  }
  for(let i=len-1;i>=v.out;i--){
    if(i===5&&v.step===10)continue;
    const outer=i===v.out&&v.step===10;
    const g=m.group(hub,0,0,seatZ(i),outer?"outer":undefined);g.name="stack.part."+i;
    piece(m,g,i,thread);
    if(outer){
      m.at("outer",g,[0,48,7],[60,-61],80);
      const seat=m.pin(hub,slots[i],[0,8,9]);
      m.onDrag("outer",q=>{
        const t=limit(q/commitTravel,0,1);
        // Take the innermost face fully past the splines. Only then turn
        // the component in the hand and lower it into its own tray slot.
        const withdraw=limit(t/.48,0,1),rotate=limit((t-.48)/.25,0,1);
        const lateral=limit((t-.73)/.27,0,1);
        g.position.set(0,0,seatZ(i)+(234-seatZ(i))*withdraw);
        if(lateral)g.position.lerp(seat(),lateral);
        g.rotation.y=-hub.rotation.y*rotate;
        g.scale.setScalar(1-(1-scale(i))*rotate);
      });
    }
  }
  if(v.selected){
    const g=m.group(row,441,244,87,"loose");g.rotation.y=.30;
    const i=v.selected-1;
    const a=v.key;g.rotation.z=a;
    piece(m,g,i,thread);
    m.at("loose",g,[0,0,5],[47,87],66);
    if(v.key){
      m.box(row,amber,[441,393,21],[8,29,6],1);
      m.label(row,"对准",[441,428,0],88,25);
      m.onDrag("loose",q=>{
        const offset=splineTurn(a,q);
        g.rotation.z=offset;
        m.feedback=!q?"":!offset?"已对齐 · 松手":"还差 "+Math.round(Math.abs(offset)*180/Math.PI)+"°";
      });
    }else{
      // First approach the exposed end. Only then travel down the shaft.
      // Moving straight to the final pose would clip through the splines.
      const start=g.position.clone();
      const along=(z:number)=>hub.position.clone().add(start.clone().set(0,0,z).applyQuaternion(hub.quaternion));
      const lip=along(177),seat=along(seatZ(i));
      const threaded=thread||!i;
      m.onDrag("loose",q=>{
        const t=limit((threaded?q:-q)/commitTravel,0,1),reach=Math.min(t/.38,1);
        if(reach<1)g.position.lerpVectors(start,lip,reach);
        else g.position.lerpVectors(lip,seat,(t-.38)/.62);
        g.rotation.y=.30+reach*(hub.rotation.y-.30);
        if(threaded)g.rotation.z=-limit((t-.38)/.62,0,1)*Math.PI*2;
        m.feedback=t>=1?"已落座 · 松手":"";
      });
    }
  }
}
