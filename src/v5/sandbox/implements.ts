import {toolSlots} from "../design/gearStack";
import {crankDrive,keyProfile} from "../design/interfaces";
import {bright,gun,ink,black,silver,grey,fire,sea,dark,gold,ice,carbon,rubber,tau,polar,type Node} from "../design/art";
import type {Bicycle} from "../design/bicycle";
import {tools,type Tool} from "./kit";

const clear="#99e1e9";
export function bleedCup(m:Bicycle,lever:Node){
  m.metal(clear,.04,.15,.45);
  const cup=m.group(lever,...(m.d.bars==="drop"?[31,44,0]:[21,10,0]) as [number,number,number]);
  cup.rotation.x=-Math.PI/2;
  m.washer(cup,silver,[0,0,6],4,1.4,14,6);
  m.washer(cup,gun,[0,0,12],7,1.4,7);
  m.disk(cup,clear,[0,0,19],20,8);
  m.washer(cup,clear,[0,0,39],23,21,39);
  m.ring(cup,bright,[0,0,58],23,1.2);
  m.disk(cup,sea,[0,0,29],20.9,15);
  for(let i=0;i<6;i++)m.box(cup,ink,[0,23,25+i*5],[i%2?6:10,1,.8]);
  cup.visible=false;
  return cup;
}

// Tool origin is always the contact surface. Working end along local +Z.
export function makeTool(m:Bicycle,parent:Node,tool:Tool){
  const a=m.group(parent),shape=tools[tool].shape;
  const grip=(x:number,y:number,z:number,l:number,c=sea)=>{
    m.box(a,rubber,[x+l/2,y,z],[l+8,17,16],5);
    m.box(a,c,[x+l/2,y,z],[l-4,18,17],6);
    for(let i=0;i<5;i++)m.box(a,dark,[x+l*(.32+i*.108),y,z],[1.75,18.5,17.4],.75);
  };
  if(tool==="breaker"){
    // Split anvil and threaded barrel straddle the same chain pin.
    m.shape(a,gun,[0,0,-14],[[-12,-12],[14,-12],[29,-7],[90,-6],[96,-3],[96,8],[16,10],[9,13],[-12,12]],
      10,1,[[0,0,3.1],[86,1,4]]);
    m.box(a,black,[15,0,11],[9,23,44],2);
    for(const x of [-8,8])m.box(a,silver,[x,0,-5],[2.8,15,10],.45);
    m.disk(a,gun,[0,0,31],11,33);m.disk(a,silver,[0,0,14],7,8);
    m.disk(a,grey,[0,0,5],1.68,16);
    m.disk(a,grey,[0,0,52],5.1,24);
    for(let i=0;i<8;i++)m.ring(a,silver,[0,0,47+i*1.45],4.96,.5,16);
    m.rod(a,sea,[0,-57,65],[0,57,65],6.4);
    m.disk(a,sea,[0,0,63],10,16);
    for(const s of [-1,1])m.ball(a,sea,[0,s*57,65],6.4,12);
  }else if(tool==="chainGauge"){
    m.shape(a,silver,[0,0,0],[[-77,-3],[-75,-3],[-74,12],[37,9],[39,2],[41,2],[43,11],[73,10],[75,-2],[77,-2],
      [79,16],[78,21],[74,23],[-73,20],[-77,19]],2.15,.24,[[72,17,2.6]]);
    m.box(a,dark,[17,16,1.25],[96,10,.5]);
    m.label(a,"0.5   /   0.75",[9,16,1.6],51,8,bright);
    for(const x of [-61,-56,-51,-46,-41])m.box(a,gun,[x,18,1.22],[.5,4,.3]);
  }else if(tool==="tension"){
    // Two fixed posts, spring-loaded centre finger and an arc scale.
    m.shape(a,gun,[0,0,16],[[-8,1],[8,1],[14,58],[45,70],[51,79],[51,85],[17,78],[-5,60]],5,1);
    m.shape(a,sea,[0,0,22],[[-58,-8],[58,-8],[62,5],[52,10],[29,13],[22,23],[17,39],[13,67],[22,84],
      [57,97],[59,108],[39,116],[-6,121],[-43,114],[-56,108],[-55,100],[-23,87],[-12,69],
      [-11,42],[-21,22],[-33,15],[-59,10]],4,.7,[[0,85,4.5]],[[[-6,-5],[-6,7],[6,7],[6,-5]]]);
    for(const i of [-1,0,1]){
      m.disk(a,silver,[i*51,i?4.3:-4.3,11],3.25,30);
      m.disk(a,grey,[i*51,i?4.3:-4.3,26],4.4,3);
    }
    for(let i=-9;i<=9;i++){
      const a0=i*.043;
      m.box(a,ink,[104*Math.sin(a0),-4+117*Math.cos(a0),24.3],[.72,i%3?3:6,.4],0,-a0);
    }
    m.disk(a,grey,[0,76,26],7.4,5);
    const needle=m.group(a,0,76,29);needle.name="needle";
    m.rod(needle,fire,[0,0,0],[0,37,0],1.3);
  }else if(tool==="bleed"){
    m.metal(clear,.04,.15,.45);
    m.washer(a,silver,[0,0,7],4,1.4,15,6);
    m.path(a,clear,2.7,[0,0,13],[5,8,33],[38,8,57],[62,21,58],[81,49,58]);
    const tube=m.group(a,81,49,58);tube.rotation.x=-Math.PI/2;
    m.disk(tube,silver,[0,0,7],4,16);
    m.disk(tube,clear,[0,0,62],12,94);
    const fluid=m.disk(tube,sea,[0,0,44],10.8,54);fluid.name="fluid";
    const piston=m.group(tube);piston.name="piston";
    m.disk(piston,gun,[0,0,73],11.1,6);m.disk(piston,grey,[0,0,111],4,77);
    m.box(tube,sea,[0,0,107],[51,18,4],2);m.disk(piston,dark,[0,0,150],13,5);
    for(let j=0;j<15;j++)m.box(tube,ink,[j%5?6:4,11.7,24+5*j],[j%5?5:9,.85,.82]);
  }else if(tool==="spreader"){
    m.shape(a,silver,[0,0,0],[[-7,-12],[22,-14],[35,-11],[36,11],[27,12],[-7,12],[-11,8],[-11,-8]],1.65,.34);
    m.rod(a,silver,[21,0,1],[54,0,8],4,8);
    m.rod(a,sea,[44,0,7],[95,0,8],10);
    m.rod(a,rubber,[70,0,8],[151,0,8],13);
    m.rod(a,sea,[143,0,8],[154,0,8],12);
  }else if(tool==="hangerGauge"){
    m.disk(a,grey,[0,0,27],5,78);m.disk(a,gun,[0,0,62],15,22);
    m.rod(a,carbon,[0,0,62],[413,0,62],10);
    m.rod(a,rubber,[362,0,62],[422,0,62],11.6);
    m.rod(a,silver,[0,-36,78],[0,36,78],4);
    for(const i of [-1,1])m.rod(a,sea,[0,i*25,78],[0,i*36,78],5);
    const slider=m.group(a);slider.name="indicator";
    m.box(slider,dark,[0,0,62],[32,32,34],4);
    const needle=m.group(slider);needle.name="stylus";
    m.disk(needle,silver,[0,0,26],3.4,184);m.disk(needle,fire,[0,0,-31],5,5);
    m.rod(slider,gun,[0,10,62],[0,26,62],5);
    m.rod(slider,black,[0,24,62],[0,31,62],11);
    for(let i=0;i<12;i++)m.box(a,bright,[112+i*5,0,72],[.65,i%5?4:8,.5]);
  }else if(tool==="pullBolt"||tool==="insert"){
    const isKit=tool==="insert";
    m.disk(a,silver,[0,0,17],isKit?2.5:3,47,10);
    m.disk(a,gun,[0,0,44],9.3,35,8);
    m.rod(a,grey,[-56,0,53],[56,0,53],4);
    for(const i of [-1,1])m.rod(a,sea,[i*36,0,53],[i*59,0,53],5.7);
    for(let j=0;j<8;j++)m.ring(a,isKit?gold:gun,[0,0,j*1.5],isKit?3.1:2.5+j*.12,.69,17).rotation.x=.14;
  }else if(tool==="patch"){
    m.disk(a,fire,[0,0,.41],14,.82,36);
    m.disk(a,black,[0,0,1],11,.46,32);
    m.ring(a,rubber,[0,0,1.32],9,.28,28);
  }else if(tool==="thermometer"){
    m.disk(a,gun,[0,0,44],12,20);
    m.box(a,fire,[0,0,86],[32,37,78],7);
    m.rod(a,gun,[0,0,80],[0,-79,105],12);
    m.box(a,black,[0,0,125],[28,26,3],2);m.box(a,ice,[0,0,127],[24,16,1]);
    m.disk(a,fire,[0,0,2],1.5,.8);
  }else if(shape==="bottle"){
    const label=tool==="oil"?"OIL":tool==="grease"?"GREASE":tool==="sealant"?"SEAL":tool==="wash"?"CLEAN":"TEST";
    const paint=tool==="oil"?gold:tool==="grease"?fire:tool==="sealant"?bright:sea;
    const bottle=m.group(a);bottle.rotation.x=-1.07;
    const r=tool==="sealant"?24:tool==="grease"?11:17;
    m.disk(bottle,grey,[0,0,13],1.75,27);
    m.disk(bottle,gun,[0,0,27],5,12);m.disk(bottle,carbon,[0,0,35],r*.63,12);
    m.disk(bottle,paint,[0,0,78],r,78,30);
    m.disk(bottle,gun,[0,0,77],r+.31,49,30);
    m.disk(bottle,dark,[0,0,117],r,4,32);
    const tag=m.label(bottle,label,[0,-r-.5,77],r*1.5,9,bright);tag.rotation.x=Math.PI/2;
    if(tool==="wash"||tool==="leakTest"){
      m.box(bottle,grey,[11,0,24],[35,17,19],3);
      m.box(bottle,gun,[22,0,44],[7,6,32],2,.13);
    }
  }else if(tool==="hex"||tool==="star"){
    if(tool==="star"){
      m.shape(a,silver,[0,0,5.5],keyProfile("star",25),11).name="bit";
      m.disk(a,silver,[0,0,24],3.35,29,12);
    }else m.shape(a,silver,[0,0,19.5],keyProfile("hex",5),39).name="bit";
    m.ball(a,silver,[0,0,39],3.6,12);
    m.rod(a,silver,[0,0,39],[131,0,39],3.45,6);
    m.rod(a,sea,[39,0,39],[118,0,39],4.4,6);
    m.ball(a,gun,[131,0,39],3.5,9);
  }else if(tool==="socket"||tool==="torque"){
    if(tool==="socket"){
      m.shape(a,silver,[0,0,6.8],toolSlots(false),13.6,0,[[0,0,9.51]]);
      m.washer(a,grey,[0,0,17.73],10.19,6.12,8.34,48);
    }else m.shape(a,silver,[0,0,11],keyProfile("hex",5),22).name="bit";
    m.disk(a,gun,[0,0,28],tool==="socket"?15:6,16,18);
    m.disk(a,grey,[0,0,46],15,17);m.bolt(a,[0,0,56],8);
    m.rod(a,grey,[0,0,46],[227,0,46],7.4);
    m.rod(a,bright,[55,0,46],[159,0,46],7.6);
    grip(157,0,46,94);
    if(tool==="torque")for(let i=0;i<9;i++)m.rod(a,gun,[135+i*2,0,46],[135+i*2+.68,0,46],7.95);
  }else if(tool==="bb"||tool==="preload"){
    const cap=tool==="preload",size=cap?12:25;
    const outside=Array.from({length:72},(_,i)=>polar(i*tau/72,size).slice(0,2) as [number,number]);
    if(cap){
      m.shape(a,grey,[0,0,2.9],crankDrive(true,true),5.63,0,[[0,0,3.8]]).name="preloadKey";
      m.disk(a,gun,[0,0,11.9],10,12.5,42);
    }else m.shape(a,silver,[0,0,8.8],outside,15.4,0,[],[crankDrive(false,true)]).name="bbSocket";
    m.disk(a,gun,[0,0,21.5],size,10.15);
    m.rod(a,silver,[0,0,29],[118,0,29],5.1);
    m.rod(a,sea,[93,0,29],[169,0,29],9);
  }else if(tool==="press"||tool==="puller"){
    m.disk(a,grey,[0,0,28],4,180);
    m.disk(a,gun,[0,0,24],18,14);
    m.rod(a,sea,[-45,0,105],[45,0,105],5.5);
    if(tool==="press")m.disk(a,silver,[0,0,-38],16,15);
    else for(const k of [-1,1]){
      m.box(a,silver,[k*8,0,3],[4,7,38],1);
      m.box(a,gun,[k*10,0,-14],[8,7,6],1);
    }
  }else if(tool==="driver"){
    m.shape(a,silver,[0,0,4],keyProfile("driver",2),8).name="bit";
    m.disk(a,silver,[0,0,50],2.6,86);
    m.disk(a,ink,[0,0,102],14,20,12);
    m.disk(a,sea,[0,0,151],16,82,12);m.disk(a,black,[0,0,196],18,10);
    for(let i=0;i<6;i++)m.disk(a,gun,polar(i*tau/6,14.6,149),3,68);
  }else if(tool==="whip"){
    m.shape(a,grey,[0,0,0],[[-11,-4],[-7,-12],[64,-12],[83,-16],[123,-13],[265,-13],
      [271,-6],[271,6],[265,13],[30,12],[0,9]],5,1,[[252,0,9]]);
    m.box(a,sea,[155,0,0],[157,31,9],4);
    for(let i=0;i<6;i++){
      for(const z of [-4,4])m.box(a,silver,[i*12.7,-10,z],[16,9,1.7],.78);
      m.disk(a,gun,[i*12.7-5,-10,0],3,10);
    }
    if(parent.name!=="counterhold")for(let i=0;i<13;i++){
      const a0=i*.073,u=70+Math.sin(a0)*164,v=-11-(1-Math.cos(a0))*164;
      for(const z of [-4,4])m.box(a,silver,[u,v,z],[16,9,1.7],.78,-a0);
      m.disk(a,gun,[u,v,0],3,10);
    }
  }else if(tool==="nipple"){
    // Open sided SW-0 style tool. Back of wire loop stands clear of
    // the spoke and both parallel lands touch the square at 3.23 mm.
    const h=3.23/2+.13;
    m.shape(a,silver,[0,0,0],[[-3.5,-h],[-3.5,-5.8],[-2,-7.75],[2,-7.75],[4.8,-5.2],
      [4.8,5.2],[2,7.75],[-2,7.75],[-3.5,5.8],[-3.5,h],[1.82,h],[1.82,-h]],3.8,.12);
    for(const i of [-1,1])m.rod(a,grey,[.25,i*5.36,-1.7],[.4,i*5.5,-7.3],1.77,16);
    m.path(a,black,2.36,[.4,5.4,-5.2],[1.6,7.1,-12],[3.5,11.7,-24],
      [4.8,9.2,-33],[5,0,-37.1],[4.8,-9.2,-33],[3.5,-11.7,-24],
      [1.6,-7.1,-12],[.4,-5.4,-5.2]);
    for(const j of [-1,1])m.ring(a,gun,[.42,j*5.48,-4.98],1.8,.38,18);
  }else if(tool==="wrench"){
    for(const side of [-1,1])m.box(a,silver,[4,side*11.04,2],[30,7,7.8],1.1).name="pedalFlat";
    m.box(a,grey,[22,0,2],[14,24,8],3);
    m.rod(a,silver,[26,0,2],[125,0,2],7,6);
    grip(80,0,2,67);
  }else if(shape==="pump"||tool==="gauge"){
    m.disk(a,gun,[0,0,9],7,17);
    m.path(a,black,3,[0,0,15],[15,0,51],[67,-35,58],[121,-9,65],[139,24,64]);
    m.disk(a,gun,[139,24,64],23,14);m.disk(a,bright,[139,24,72],20,3);
    for(let i=0;i<12;i++)m.box(a,gun,[139+16*Math.cos(i*tau/12),24+16*Math.sin(i*tau/12),74],[4,1,1],0,i*tau/12);
    m.rod(a,fire,[139,24,75],[146,35,75],1);
    if(tool!=="gauge"){
      m.rod(a,gun,[139,20,64],[139,134,64],13);
      m.rod(a,sea,[139,50,64],[139,113,64],13.5);
      m.rod(a,silver,[139,134,64],[139,196,64],6);
      m.rod(a,rubber,[101,196,64],[177,196,64],10);
    }
  }else if(tool==="cutters"){
    for(const side of [-1,1]){
      const arm=m.group(a,0,-17,side*2.8);arm.name=side>0?"nearJaw":"farJaw";arm.scale.x=side;
      m.shape(arm,gun,[0,0,0],[[-11,0],[-8,13],[-13,22],[-10,28],[1,27],[6,22],
        [-1,18],[-2,14],[7,10],[13,4],[18,-37],[4,-38],[0,-13]],5,.8);
      m.path(arm,silver,1.2,[6,21,2],[-1,18,2],[-2,15,2],[5,11,2]);
      m.path(arm,black,9,[11,-31,0],[17,-57,0],[15,-97,0],[21,-133,0]);
      m.rod(arm,sea,[12,-33,0],[14,-44,0],11);
      m.rod(arm,sea,[20,-127,0],[21,-134,0],9.75);
      for(let i=0;i<6;i++)m.rod(arm,gun,[15,-61-i*4,7],[21,-60-i*4,6],1.5,8);
    }
    m.bolt(a,[0,-17,4],6.2);
  }else if(tool==="hoseTool"){
    m.box(a,carbon,[30,-14,0],[114,18,19],4);
    m.box(a,sea,[127,-14,0],[87,17,19],5);
    for(const x of [-21,16,77])m.bolt(a,[x,-13,10],4.4);
    m.box(a,dark,[-9,6,0],[31,7,18],1);
    const blade=m.box(a,silver,[-4,3,0],[21,1.9,13]);
    blade.name="knife";
    for(const side of [-1,1])m.box(a,grey,[44,2.5,side*5.5],[14,15,6],1.5);
    m.rod(a,gun,[44,9,0],[44,15,0],5);
    m.disk(a,black,[44,15,0],10,18,13).rotation.x=Math.PI/2;
    const punch=m.group(a);punch.name="press";
    m.rod(punch,grey,[76,4,0],[52,4,0],2.2);
    m.washer(punch,gold,[51.5,4,0],2.45,1,1).rotation.y=Math.PI/2;
    m.washer(punch,gold,[47.5,4,0],1.28,.9,7).rotation.y=Math.PI/2;
    m.box(a,ink,[77,-2,0],[16,14,13],3);
    m.path(a,sea,8,[33,-21,0],[31,-53,0],[8,-98,0]);
    const trigger=m.group(a,70,-14);trigger.name="trigger";
    m.path(trigger,gun,6,[0,0,0],[0,-29,0],[13,-53,0],[14,-78,0]);
  }else if(tool==="pliers"){
    // Bent tips enter the two neighbouring gaps from the outboard
    // side. Both shanks and handles turn around the same pivot.
    for(const side of [-1,1]){
      const z=side*2.2,jaw=m.group(a,0,-48,17+z);
      jaw.name=side<0?"linkJawL":"linkJawR";
      m.path(jaw,gun,3.3,[side*11.8,48,0],[side*17,31,0],[side*11,8,0],[0,0,0],[-side*17,-25,0],[-side*26,-55,0]);
      m.rod(jaw,silver,[side*11.8,48,-6-z],[side*11.8,48,2],3.5);
      m.rod(jaw,grey,[side*11.8,48,-17-z],[side*11.8,48,-6-z],1.65);
      m.rod(jaw,gun,[-side*26,-55,0],[-side*35,-115,0],5);
      m.path(jaw,sea,7.1,[-side*23,-48,0],[-side*31,-78,0],[-side*36,-111,0],[-side*34,-119,0]);
      m.rod(jaw,dark,[-side*25,-52,0],[-side*26,-56,0],7.6);
      m.disk(jaw,gun,[0,0,0],10,4.3);
    }
    m.disk(a,silver,[0,-48,17],7.7,11);
    m.bolt(a,[0,-48,23],4.3);
  }else if(tool==="lever"||tool==="block"){
    m.shape(a,tool==="block"?fire:sea,[0,0,3],[[-4,-8],[13,-6],[39,-9],[122,-9],[128,6],[39,9],[13,6],[-4,8]],6,1);
  }else if(shape==="gauge"){
    m.box(a,grey,[90,15,13],[189,14,5]);
    for(const x of [0,36])m.box(a,silver,[x,-3,13],[5,70,5]);
    m.box(a,dark,[36,15,14],[41,29,15],4);
    for(let i=0;i<23;i++)m.box(a,bright,[65+i*5,19,16],[1,4,1]);
  }
  a.traverse(o=>{o.userData.accessory=true});
  a.visible=false;
  return a;
}
