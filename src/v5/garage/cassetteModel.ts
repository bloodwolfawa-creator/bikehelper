import {splineTurn} from "./spline";
import {sequence} from "./cassette";
import {Rig,type Node,ink,black,gun,grey,silver,bright,teal,aqua,amber,brass} from "./rig";
import {chain,clampBlock,forkGap,keyTool,lever,socket,spanner,sprockets,wheel,whip} from "./parts";
import type {Work} from "./model";

export function axleModel(m:Rig,w:Work){
  const v=w.v,n=v.step,qr=w.bike.qr||v.family===1,off=n>=5&&n<=17,back=n>=3&&n<18;
  const tall=m.portrait;m.fit(off?762:664,824);
  const base=m.group(m.root,tall?(off?312:440):421,tall?393:270,0);
  const spin=m.group(base,off?306:0,off?-69:0,-14,"wheel");
  wheel(m,spin,184);
  m.at("wheel",spin,[125,132,0],[87,-37],69);
  const gears=m.group(spin,0,0,26);
  sprockets(m,gears,.53,v.family===1);
  socket(m,gears,36,v.family===1,false);
  // Axle and dropout stay on the non-spinning frame. The chain and cage
  // clear the removal path before the wheel can leave the fork.
  const stay=m.group(base,0,0,87);
  m.rod(stay,teal,[0,0,0],[190,176,0],13);
  m.rod(stay,teal,[0,0,-164],[190,176,-99],11);
  m.rod(stay,teal,[0,0,-164],[245,-15,-120],11);
  m.rod(stay,teal,[0,0,-164],[-136,98,-164],12);
  m.path(stay,ink,3,[-136,118,-155],[-91,154,-127],[85,129,-105],[211,181,-96]);
  m.rod(stay,teal,[0,0,0],[245,-15,0],15);
  m.rod(stay,aqua,[108,96,11],[151,137,11],4);
  m.disk(stay,gun,[0,0,0],33,23);m.disk(stay,black,[0,0,15],18,8);
  const cage=m.group(base,back?-88:6,-30,101,"cage");
  m.rod(cage,grey,[back?88:0,30,0],[0,0,3],10);
  m.box(cage,gun,[-4,-12,8],[79,47,32],10,-.44);
  m.box(cage,black,[-9,-28,20],[62,23,10],5,-.44);
  m.box(cage,ink,[-32,-86,0],[31,115,16],6,-.42);
  for(const [x,y] of [[-12,-48],[-52,-137]]){
    m.gear(cage,black,[x,y,18],24,12,6,8);m.bolt(cage,[x,y,23],7);
  }
  m.at("cage",cage,[-50,-130,22],[-90,12]);
  if(!back){
    const d=n===0?65:35;
    chain(m,base,[0,d,60],[237,d,60],12,4);chain(m,base,[-d,4,60],[-11,-76,100],12,4);
    chain(m,base,[-43,-189,111],[210,-143,40],13,4);
    for(let i=0;i<8;i++)chain(m,base,[-d*Math.cos(i*.2),d*Math.sin(i*.2),60],[-d*Math.cos((i+1)*.2),d*Math.sin((i+1)*.2),60],16,4);
    chain(m,base,[-11,-76,100],[-47,-166,123],14,4);
  }
  const removed=!qr&&n>=3&&n<19;
  const axle=m.group(base,removed?376:0,removed?-163:0,114,"axle");
  if(removed)m.rod(axle,silver,[-135,0,0],[0,0,0],10);
  if(qr){m.disk(axle,black,[0,0,0],23,26);m.disk(axle,grey,[0,0,14],17,5,12)}else m.bolt(axle,[0,0,0],24);
  m.at("axle",axle,[0,0,22],removed?[30,57]:[-95,-69]);
  if(n===1||n===19)keyTool(m,axle,18,w.tool);
  if(qr){
    const handle=m.group(off?spin:base,0,0,off?87:128,"lever");
    const opened=n>=3&&n<20;
    handle.rotation.z=opened?1.61:-.87;
    m.disk(handle,silver,[0,0,0],14,18);
    m.box(handle,black,[62,0,0],[122,23,17],8);
    m.box(handle,teal,[100,0,8],[47,22,12],6);
    m.at("lever",handle,[99,0,12],[92,-31]);
    m.onDrag("lever",q=>handle.rotation.z=(opened?1.61:-.87)-q*1.26);
    if(off)axle.visible=false;
  }
  const cal=m.group(base,-136,98,92,"caliper");cal.scale.setScalar(.84);
  forkGap(m,cal);
  if(n===16)clampBlock(m,m.group(cal,0,0,56));
  m.at("caliper",cal,[0,0,40],[-102,-16]);
  const controls=m.group(m.root,tall?428:off?162:789,tall?29:off?161:370,0);
  m.rod(controls,grey,[-42,37,-25],[131,37,-25],14);
  m.box(controls,black,[107,37,-18],[103,35,38],9);
  for(let i=0;i<8;i++)m.box(controls,gun,[73+10*i,37,1],[4,30,3],1,-.18);
  m.rod(controls,gun,[1,-8,0],[0,-73,2],9);
  m.disk(controls,grey,[0,-33,12],11,10);
  lever(m,m.group(controls,0,0,0,"brake"));
  m.at("brake",controls,[98,-49,10],[18,54]);
  const paddle=m.group(controls,0,-71,3,"shifter");
  m.box(paddle,teal,[0,0,0],[33,61,14],8,-.28);
  m.box(paddle,aqua,[0,-17,9],[22,9,3],2,-.28);
  m.at("shifter",paddle,[0,-12,5],[73,35]);
  m.label(controls,"后刹  /  指拨",[42,75,0],157,24);
  m.onDrag("shifter",q=>paddle.rotation.z=q*.48);
  if(n===4||n===17)m.onDrag("wheel",q=>spin.position.y=(off?-69:0)-q*78);
  if(n===3)m.onDrag("cage",q=>cage.position.x=6+q*78);
  if(n===21)m.onDrag("wheel",q=>spin.rotation.z=-q*2.5);
  if(n===20)m.onDrag("wheel",q=>spin.rotation.y=q*.065);
  m.onDrag("brake",q=>m.items.get("brake")!.rotation.z=q*.24);
}
export function cassetteModel(m:Rig,w:Work){
  const {v}=w,n=v.step,thread=v.family===1;
  const tall=m.portrait;m.fit(712,782);
  const face=m.group(m.root,tall?451:458,tall?319:251,0);face.rotation.x=-.14;face.rotation.y=-.18;
  const root=m.group(face,0,0,-55);wheel(m,root,212);
  const set=m.group(face,0,0,-7,"sprocket");
  set.rotation.z=v.angle||0;
  sprockets(m,set,1,thread);
  m.box(set,amber,[0,152,29],[9,33,4]);
  m.box(set,amber,[0,79,65],[7,21,3]);
  m.at("sprocket",set,[-123,34,35],[-110,-45],58);
  const ring=m.group(face,0,0,57,"ring");ring.rotation.z=thread?0:set.rotation.z;
  socket(m,ring,1,thread,!!v.socket);
  const counter=v.held?m.group(face,0,0,65,"brace"):undefined;
  if(counter){
    whip(m,counter);
    m.at("brace",counter,[317,85,7],[-12,79],49);
    m.brace=holding=>{counter.rotation.z=holding?-.035:0};
  }
  if(thread&&n===13&&w.tool==="whip"){
    const handle=m.group(set,0,0,66);handle.scale.y=-1;whip(m,handle);
  }
  const qr=!w.job.transfer&&(w.bike.qr||thread);
  if(qr){
    // Drive-side nut on the face. Lay the skewer and matching springs
    // alongside the wheel, at an enlarged scale for picking up by hand.
    const plate=m.group(m.root,tall?585:825,tall?-1:117,0);
    m.box(plate,ink,[0,0,-20],[248,122,18],12);
    m.label(plate,"快拆杆   ·   锥簧",[0,38,0],190,21,bright);
    const through=(v.skewer??0)<2||!!v.retainer;
    const shaft=m.group(through?face:plate,0,through?0:1,through?96:0,"skewer");
    if(through){
      m.disk(shaft,silver,[0,0,-46],7,168);
      m.at("skewer",shaft,[0,0,18],[-118,-65]);
    }else{
      m.rod(shaft,grey,[-83,4,2],[88,4,2],4);
      m.box(shaft,teal,[-68,-10,0],[72,15,10],5,-.53);
      m.disk(shaft,grey,[-90,4,6],11,12);m.at("skewer",shaft,[14,4,4],[0,-70],47);
    }
    const capped=!v.skewer||v.retainer||n===15&&v.skewer===1;
    const nut=m.group(capped?face:plate,capped?0:84,capped?0:-31,capped?v.retainer?122:96:3,"nut");
    m.disk(nut,gun,[0,0,0],20,22,14);m.disk(nut,grey,[0,0,11],15,4,12);
    m.disk(nut,black,[0,0,14],7,3);m.box(nut,aqua,[12,0,16],[7,3,3]);
    m.at("nut",nut,[0,0,19],[-92,-64]);
    if(v.skewer)for(let j=0;j<5;j++)for(const d of [-1,1]){
      const spring=m.group(plate,d*(14+j*7),-31,0);spring.rotation.y=d*1.16;
      m.ring(spring,silver,[0,0,0],6+j*1.63,1.43,16);
    }
  }
  m.at("ring",ring,[0,0,28],[97,58],42);
  if(v.socket&&(w.tool==="wrench"||w.tool==="torque")){
    const tool=m.group(face,0,0,57);tool.rotation.z=2.42;
    spanner(m,tool,42,229,w.tool==="torque");
    tool.userData.part="ring";
    m.onDrag("ring",q=>{
      const slip=n===8||n===9&&!thread&&!m.holding;
      const rotation=slip?Math.max(-.69,q):q;
      tool.rotation.z=2.42-rotation;
      ring.rotation.z=(thread?0:v.angle||0)-rotation;
      if(!thread)set.rotation.z=slip?ring.rotation.z:v.angle||0;
      if(counter)counter.rotation.z=m.holding?-.035:-rotation;
    });
  }
  m.onDrag("sprocket",q=>{
    if(n===14)set.position.z=-7+q*7;
    else{
      set.rotation.z=(v.angle||0)-q;
      if(!thread)ring.rotation.z=set.rotation.z;
    }
  });
  m.label(m.root,"驱动侧",tall?[330,22,0]:[157,402,0],143,26);
  m.label(m.root,n===6?"参照线":thread?"旋飞总成":"锁环接口",tall?[330,-12,0]:[157,365,0],157,24);
  m.box(m.root,amber,tall?[189,319,0]:[184,252,0],[70,5,4],1);
}
function piece(m:Rig,g:Node,i:number,thread:boolean){
  if(thread){
    sprockets(m,g,.86,true);socket(m,g,44,true,false);return;
  }
  if(!i){m.washer(g,ink,[0,0,0],59,30,20);m.ring(g,silver,[0,0,11],53,3)}
  if(i===1||i===2||i===4){
    const r=i===1?79:i===2?107:144;
    if(i===4)for(let j=1;j<=3;j++)m.gear(g,j%2?grey:silver,[0,0,-j*9],r-j*15,40-4*j,31,5,true);
    m.gear(g,silver,[0,0,0],r,Math.round(r*.29),31,7,true);
    m.box(g,amber,[0,(r*.91+22)/2,5],[5,r*.91-22,2]);
    m.box(g,amber,[0,26.4,4.7],[9,7,2],.7);
  }
  if(i===3||i===5){
    m.washer(g,i===3?ink:brass,[0,0,0],57,31,i===3?12:7);
    m.ring(g,i===3?grey:amber,[0,0,i===3?6:4],54,2);
  }
}
export function stackModel(m:Rig,w:Work){
  const v=w.v,thread=v.family===1,labels=sequence(w),len=labels.length;
  const tall=m.portrait;m.fit(632,837);
  const row=m.group(m.root,tall?142:0,tall?159:0);
  const hub=m.group(row,thread?216:179,249,-6);hub.rotation.y=.81;
  m.disk(hub,gun,[0,0,-65],119,23);m.ring(hub,grey,[0,0,-49],102,6);
  if(!thread){
    m.freehub(hub,grey,[0,0,40],180);
    m.washer(hub,black,[0,0,131],19,10,2);
    m.ring(hub,silver,[0,0,132],13,1.5);
    m.box(hub,amber,[0,20.1,42],[7,1,177]);
    if(v.out===len||v.key)m.box(hub,amber,[0,48,131],[4,51,4]);
  }else{
    m.disk(hub,gun,[0,0,37],24,194);
    const threads=m.group(hub,0,0,90,"threads");
    for(let j=0;j<12;j++)m.ring(threads,v.greased?brass:grey,[0,0,-31+5*j],25,2);
    m.at("threads",threads,[0,25,8],[58,-65]);
  }
  m.label(row,thread?"花鼓螺纹":"塔基 · 宽槽",[203,68,12],192,25);
  for(let i=len-1;i>=v.out;i--){
    if(i===5&&v.step===10)continue;
    const outer=i===v.out&&v.step===10;
    const g=m.group(hub,0,0,109-i*24,outer?"outer":undefined);
    piece(m,g,i,thread);
    if(outer){
      m.at("outer",g,[0,48,7],[60,-61],80);
      m.onDrag("outer",q=>g.position.z=109-i*24+q*84);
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
      const lip=along(158),seat=along(109-i*24);
      const threaded=thread||!i;
      m.onDrag("loose",q=>{
        const t=Math.max(0,Math.min(1,(threaded?q:-q)/.85)),reach=Math.min(t/.38,1);
        if(reach<1)g.position.lerpVectors(start,lip,reach);
        else g.position.lerpVectors(lip,seat,(t-.38)/.62);
        g.rotation.y=.30+reach*(hub.rotation.y-.30);
        if(threaded)g.rotation.z=-Math.max(0,q);
        m.feedback=t>=1?"已落座 · 松手":"";
      });
    }
  }
  const tray=m.group(m.root,tall?500:749,tall?38:249,-64);
  m.box(tray,ink,[0,0,-14],tall?[496,311,17]:[328,423,17],16);
  m.label(tray,"零件盘   /   拆下顺序",[0,tall?126:183,3],270,26,aqua);
  for(let i=0;i<len;i++){
    const g=m.group(tray,tall?(thread?0:(i%3-1)*156):i%2?76:-76,tall?45-Math.floor(i/3)*126:107-Math.floor(i/2)*119,3);
    m.box(g,gun,[0,0,-5],[140,110,8],8);
    const show=i<v.out&&v.selected!==i+1;
    if(show){
      const part=m.group(g,0,8,9,"tray"+i);
      part.scale.setScalar(thread?.24:[.52,.46,.34,.52,.254,.52][i]);
      piece(m,part,i,thread);
      m.at("tray"+i,part,[0,0,0],tall?[-91,-24]:[0,38],40);
    }
    m.label(g,show?labels[i]:String(i+1),[0,show?-38:0,10],124,show?21:25,show?bright:grey);
  }
}
