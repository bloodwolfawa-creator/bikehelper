import {bright,gun,ink,black,silver,grey,fire,sea,dark,gold,rubber,tau,polar,type Node} from "../design/art";
import type {Bicycle} from "../design/bicycle";
import {tools,type Tool} from "./kit";

// Tool origin is always the contact surface. Working end along local +Z.
export function makeTool(m:Bicycle,parent:Node,tool:Tool){
  const a=m.group(parent),shape=tools[tool].shape;
  const grip=(x:number,y:number,z:number,l:number,c=sea)=>{
    m.box(a,rubber,[x+l/2,y,z],[l+8,17,16],5);
    m.box(a,c,[x+l/2,y,z],[l-4,18,17],6);
    for(let i=0;i<5;i++)m.box(a,dark,[x+l*(.32+i*.108),y,z],[1.75,18.5,17.4],.75);
  };
  if(tool==="hex"||tool==="star"){
    m.disk(a,silver,[0,0,19],3.45,40,6);
    m.ball(a,silver,[0,0,39],3.6,12);
    m.rod(a,silver,[0,0,39],[131,0,39],3.45,6);
    m.rod(a,sea,[39,0,39],[118,0,39],4.4,6);
    m.ball(a,gun,[131,0,39],3.5,9);
  }else if(tool==="socket"||tool==="torque"){
    m.disk(a,silver,[0,0,11],tool==="socket"?11:3.1,22,tool==="socket"?12:6);
    m.disk(a,gun,[0,0,28],tool==="socket"?15:6,16,18);
    m.disk(a,grey,[0,0,46],15,17);m.bolt(a,[0,0,56],8);
    m.rod(a,grey,[0,0,46],[227,0,46],7.4);
    m.rod(a,bright,[55,0,46],[159,0,46],7.6);
    grip(157,0,46,94);
    if(tool==="torque")for(let i=0;i<9;i++)m.rod(a,gun,[135+i*2,0,46],[135+i*2+.68,0,46],7.95);
  }else if(tool==="bb"||tool==="preload"){
    const size=tool==="bb"?24:12;
    m.washer(a,silver,[0,0,11],size,size-2.5,16,32);
    m.disk(a,gun,[0,0,21],size,7);
    const teeth=tool==="bb"?16:8;
    for(let i=0;i<teeth;i++){
      const t=i*2*Math.PI/teeth;
      m.box(a,gun,[(size-3)*Math.cos(t),(size-3)*Math.sin(t),7],[2.1,3,10],0,t);
    }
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
    m.disk(a,silver,[0,0,47],2.6,93);
    m.disk(a,ink,[0,0,102],14,20,12);
    m.disk(a,sea,[0,0,151],16,82,12);m.disk(a,black,[0,0,196],18,10);
    for(let i=0;i<6;i++)m.disk(a,gun,polar(i*tau/6,14.6,149),3,68);
  }else if(tool==="whip"){
    m.rod(a,grey,[0,0,0],[223,0,0],9,6);grip(147,0,0,105,fire);
    for(let i=0;i<10;i++)for(const z of [-4,4]){
      m.box(a,silver,[i*12,-10,z],[16,9,1.7],.78);
      m.disk(a,gun,[i*12-5,-10,0],3,10);
    }
  }else if(tool==="wrench"||tool==="nipple"){
    for(const side of [-1,1])m.box(a,silver,[4,side*11,2],[30,7,8],2);
    m.box(a,grey,[22,0,2],[14,24,8],3);
    m.rod(a,silver,[26,0,2],[125,0,2],7,6);
    grip(80,0,2,67);
    if(tool==="nipple")a.scale.setScalar(.45);
  }else if(shape==="pump"||tool==="gauge"||tool==="bleed"){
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
  }else if(shape==="pliers"||tool==="tension"||tool==="breaker"){
    for(const side of [-1,1]){
      m.path(a,silver,3.5,[side*8,0,1],[side*8,0,12],[side*17,-28,16],[0,-57,16],[-side*29,-112,16]);
      m.rod(a,sea,[-side*29,-112,16],[-side*37,-165,16],8);
    }
    m.bolt(a,[0,-57,17],9);
  }else if(tool==="lever"||shape==="lever"||shape==="block"){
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
