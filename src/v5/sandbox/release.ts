import * as T from "three";
import {forkLength} from "../design/geometry";
import {pivots} from "./kit";
import type {Piece} from "./breakdown";
import type {World} from "./state";
import type {XYZ} from "../design/art";

export const ease=(n:number)=>{
  const x=Math.min(1,Math.max(0,n));
  return x*x*(3-2*x);
};
const Z=new T.Vector3(0,0,1);

// Travel starts on the actual axis of the joint. The second portion of the
// stroke increases spacing for reading, especially around hub end fittings.
// Travel in this view is illustrative and never changes wrench engagement.
export function release(w:World,p:Piece,normal:T.Vector3){
  const {d}=w,id=p.id,side=id.startsWith("front")?"front":"rear";
  const order=["front","rear"].includes(p.plate)?id.slice(side.length):id;
  const v=new T.Vector3(),n=normal.clone(),axis=d.head*Math.PI/180;
  const up=new T.Vector3(-Math.cos(axis),Math.sin(axis),0);
  const seat=new T.Vector3(-Math.cos(d.seat*Math.PI/180),Math.sin(d.seat*Math.PI/180),0);
  const bolt=w.bolts.get(id);
  let step=bolt?0:1;
  const along=(distance:number,dir=Z)=>v.copy(dir).multiplyScalar(distance);
  const offset=(x:number,y:number,z:number)=>v.set(x,y,z);
  if(bolt)along(Math.max(31,bolt.length+25),n);
  switch(p.plate){
    case "front":case "rear":{
      const ray=order.match(/^(Spoke|Nipple)(\d+)/);
      if(ray){
        const a=2*Math.PI*(+ray[2]+.5)/d.spokes;
        const nut=ray[1]==="Nipple",s=+ray[2]%2?-1:1;
        const gap=nut?125:65;
        offset(gap*Math.cos(a),gap*Math.sin(a),nut?s*48:s*28);
        n.set(Math.cos(a),Math.sin(a),0);step=nut?2:3;
      }else if(order==="Rim"){along(198);step=3}
      else if(order==="Valve"||order==="Tyre"){along(555);step=0}
      else if(order==="Tube"){along(374);step=1}
      else if(order==="Axle"){const sign=w.build.quick?-1:1;offset(-64,0,820*sign);n.set(0,0,sign);step=0}
      else if(order==="Nut"){offset(-64,0,980);step=0}
      else if(order.startsWith("Cone")){offset(-64,0,order.endsWith("R")?812:-615);step=1}
      else if(order.startsWith("End")){along(order.endsWith("L")?-140:145);step=1}
      else if(order.startsWith("Bearing")){along(order.endsWith("L")?-63:65);step=3}
      else if(order==="Spindle"){along(-336);step=2}
      break;
    }
    case "frontBrake":case "rearBrake":{
      const sub=id.slice(side.length);
      if(sub==="Rotor"){along(-104);step=2}
      else if(sub.startsWith("DiscBolt")){along(-152);step=1}
      else if(sub==="Union")v.add(new T.Vector3(29,34,-26));
      else if(sub==="PadPin")offset(0,0,-102);
      else if(sub==="PadSpring"){offset(4,84,0);step=2}
      else if(sub==="Inboard"||sub==="Outboard"){offset(4,84,sub==="Inboard"?43:-43);step=2}
      else if(sub==="InPad"){along(53);step=2}
      if(sub!=="Rotor"&&!sub.startsWith("DiscBolt")){
        v.x+=side==="front"?-41:16;v.y+=side==="front"?26:44;
      }
      break;
    }
    case "driver":{
      const k=w.outer.indexOf(id);
      const index=id==="lockring"?w.outer.length:k<0?-1:w.outer.length-k-1;
      if(index>=0){
        const a=27+index*26;
        along(a);step=id==="lockring"?0:1+Math.min(2,(k*2)/w.outer.length);
      }else along(-48);
      break;
    }
    case "cranks":{
      const side=id.startsWith("left")?-1:1;
      if(id==="crank"){along(182);step=2}
      if(id==="chainring"){along(308);step=3}
      if(id==="innerRing"){along(98);step=3}
      if(id.startsWith("ringBolt")){along(369);step=2}
      if(id==="leftArm"){along(-158);step=1}
      if(id.endsWith("Cup")){along(side*36);step=3}
      if(id.endsWith("Pedal"))along(side*319);
      if(id==="safetyPlate"){offset(0,41,-158);step=1}
      if(id==="preload")along(-221);
      if(id.startsWith("armPinch"))v.z-=158;
      break;
    }
    case "body":{
      const q=({saddle:345,post:208,seatClamp:56} as Record<string,number>)[id]??0;
      if(q){along(q,seat);step=id==="seatClamp"?3:id==="post"?2:1}
      if(id==="postBolt")v.addScaledVector(seat,56).addScaledVector(Z,52);
      if(id==="saddleBolt")v.addScaledVector(seat,208).addScaledVector(Z,42);
      break;
    }
    case "head":{
      const q=({capBolt:230,cap:177,stem:109,spacers:65,headset:34,splitRing:17,upperRace:-1,lowerRace:-45} as Record<string,number>)[id];
      if(q!==undefined){along(q,up);step=id==="capBolt"?0:q>100?1:q>40?2:3}
      if(id.startsWith("stemPinch"))v.addScaledVector(up,109);
      if(id==="face"||id.startsWith("faceBolt"))v.addScaledVector(up,109).add(new T.Vector3(57,0,0));
      break;
    }
    case "bar":{
      const s=/^(front|left)/.test(id)?-1:1;
      const a=id.includes("Grip")?182:id.includes("Lever")?96:61;
      if(id!=="bar")v.addScaledVector(Z,s*a);
      if(id==="barrel")v.x+=72;
      break;
    }
    case "chain":{
      if(id==="quickLink")offset(0,34,94);
      break;
    }
    case "frontShift":{
      if(id==="fdHigh"||id==="fdLow")along(28,n);
      break;
    }
    case "shift":{
      if(id==="hanger")along(-57);
      else if(id==="hangerBolt")v.z+=19;
      else if(id==="innerPlate"){along(-98);step=2}
      else if(id==="upperPulley"||id==="lowerPulley"){along(-52);step=3}
      else if(id==="cage"){step=1}
      else if(id==="upperBolt"||id==="lowerBolt"){v.z+=26}
      else if(id==="B"||id==="H"||id==="L"){along(45,n);step=0}

      break;
    }
    case "fork":{
      const exit=forkLength(d).slider+58;
      if(id==="lowers"){along(-exit,up);step=1}
      else if(id.endsWith("Foot"))along(-exit-84,up);
      break;
    }
    case "shock":{
      if(id==="shock")along(-156);
      else if(id==="swing")offset(-64,-47,33);
      else if(id==="rocker")along(80);
      else if(id==="link"||id==="leftLink")along(id==="link"?149:-98);
      else if(pivots.includes(id)||id==="mainPivot"){along(237,n);step=0}
      break;
    }
    case "load":{
      if(id==="rack")offset(0,67,0);
      else if(/Bag/.test(id))offset(id==="seatBag"?-85:0,id==="deckBag"?162:54,id==="leftBag"?-174:id==="rightBag"?174:0);
      else if(!bolt)offset(0,id.includes("Guard")?125:45,id.includes("Left")?-135:135);
      break;
    }
    case "cables":{
      const deltas:Record<string,XYZ>={frontHose:[0,57,-236],rearHose:[0,0,-127],shiftCable:[0,0,139],fdCable:[0,60,258]};
      v.set(...(deltas[id]??[0,0,0]));break;
    }
  }
  if(!bolt&&v.lengthSq())n.copy(v).normalize();
  if(bolt&&v.dot(n)<0)n.copy(v).normalize();
  const lift=Math.min(v.length()*.41,bolt?bolt.length:29);
  return {offset:v,initial:n.multiplyScalar(lift),stage:step};
}
