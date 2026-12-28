import * as T from "three";
import {datums,forkLength} from "../design/geometry";
import {seatSpec} from "../design/seat";
import {cageSite} from "../design/members";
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
  let step=bolt?0:1,withdraw=bolt?bolt.length+1:0;
  const along=(distance:number,dir=Z)=>v.copy(dir).multiplyScalar(distance);
  const offset=(x:number,y:number,z:number)=>v.set(x,y,z);
  if(bolt)along(Math.max(31,bolt.length+25),n);
  switch(p.plate){
    case "front":case "rear":{
      const ray=order.match(/^(Spoke|Nipple)(\d+)/);
      if(ray){
        const i=+ray[2],a=2*Math.PI*(i+.5)/d.spokes;
        const nut=ray[1]==="Nipple",s=i%2?1:-1;
        const gap=nut?133:62;
        offset(gap*Math.cos(a),gap*Math.sin(a),nut?s*54:s*27);
        // The nut follows the true spoke inclination until past the rim.
        if(nut)withdraw=d.depth+13;
        else{n.set(0,0,(i+d.spokes/4)%4<2?-1:1);withdraw=7}
        step=nut?2.08:3;
      }else if(order==="Rim"){along(185);step=2.84}
      else if(order==="Tyre"){along(593);step=0}
      else if(order==="Valve"||order==="Tube"){
        along(451);step=.68;
        n.set(0,-1,0);withdraw=35+d.depth;
      }
      else if(order==="Tape"){along(316);step=1.37}
      else if(order==="Axle"){
        offset(-34,0,-638);n.set(0,0,-1);
        withdraw=Math.max(withdraw,197);step=w.build.quick?.72:0;
      }
      else if(order==="Nut"){offset(0,0,342);step=0}
      else if(order==="ConeL"){offset(-30,0,-483);step=.75}
      else if(order==="ConeR"){offset(0,0,249);step=.34}
      else if(order.startsWith("End")){along(order.endsWith("L")?-184:138);step=1.18}
      else if(order.startsWith("Bearing")){along(order.endsWith("L")?-76:68);step=3}
      else if(order==="Spindle"){along(-362);step=2.05}
      break;
    }
    case "frontBrake":case "rearBrake":{
      const sub=id.slice(side.length);
      if(sub==="Rotor"){along(-104);step=1.6}
      else if(sub.startsWith("DiscBolt")){along(-152);step=.2}
      else if(sub==="Union")v.add(new T.Vector3(29,34,-26));
      else if(sub==="PadPin")offset(0,0,-102);
      else if(sub==="PadSpring"){offset(4,94,0);step=1.79}
      else if(sub==="Inboard"||sub==="Outboard"){offset(4,94,sub==="Inboard"?43:-43);n.set(0,1,0);withdraw=54;step=1.79}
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
        along(a);step=id==="lockring"?0:.79+k*1.9/w.outer.length;
      }else{along(-48);step=3}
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
      const spec=seatSpec(d,w.build.dropper);
      const q=Math.max(205,spec.length-spec.exposed+75);
      if(id==="seatClamp"){along(62,seat);step=3}
      if(id==="post"){along(q,seat);step=1.94}
      if(id==="saddle"){
        along(q+149,seat);v.x+=74;step=1.38;
        n.copy(seat);withdraw=46;
      }
      if(id==="postBolt")v.addScaledVector(seat,62).addScaledVector(Z,67);
      if(id==="saddleBolt"||id==="saddleFrontBolt"){
        v.addScaledVector(seat,q);
        if(spec.dropper){v.x+=id==="saddleBolt"?-92:92;v.z+=58}
        else v.z+=125;
      }
      if(id==="jawR"||id==="jawL"){
        const sign=id==="jawR"?1:-1;
        along(q,seat).addScaledVector(Z,sign*72);n.set(0,0,sign);
        withdraw=48;step=.72;
      }
      if(id==="lowerCradle"){along(q+63,seat);step=1.94}
      if(id==="upperCradle"){
        along(q+102,seat).addScaledVector(Z,106);step=.67;
        n.set(0,1,0);withdraw=55;
      }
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
      const s=/^(front|left|drop|remote)/.test(id)?-1:1;
      if(d.bars==="drop"){
        if(id.includes("Plug")){v.x-=bolt?153:78;v.z+=s*44;step=bolt?0:.68;
          if(!bolt){n.set(-1,-.07,0).normalize();withdraw=26}break}
        if(id.endsWith("Grip")){offset(25,-127,s*148);step=2.71;break}
        if(id.endsWith("Hood")){offset(31,116,s*82);step=0;break}
        if(id.endsWith("LeverBolt")){v.x+=199;v.y+=54;v.z+=s*43;step=.69;break}
        if(id.endsWith("Band")){offset(5,-101,s*94);step=3;break}
        if(id.endsWith("Lever")){offset(146,0,s*38);step=2.29;break}
      }
      const a=id.includes("Grip")?208:id.includes("Lever")?126:/^(drop|remote)/.test(id)?29:69;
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
      else if(id==="upperBolt"||id==="lowerBolt"){v.z-=99}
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
      const bottle=id.match(/^fit(Bottle|Reserve)(Cage)?(Bolt\d)?$/);
      if(bottle){
        const site=cageSite(d,datums(d),bottle[1]==="Bottle"?"bottle":"reserve");
        const sign=site.down?1:-1;
        if(!bottle[2]){
          n.set(Math.cos(site.tilt),Math.sin(site.tilt),0);
          withdraw=159;along(206,n).addScaledVector(Z,sign*196);step=0;
        }else{
          const normal=new T.Vector3(Math.cos(site.normal),Math.sin(site.normal),0);
          along(bolt?123:55,normal).addScaledVector(Z,sign*(bolt?119:67));
          if(!bolt){n.copy(normal);withdraw=31}
          step=bolt?.79:1.69;
        }
      }else if(id==="postAdapter"){offset(-40,-58,-48);step=2.66}
      else if(id==="postAdapterBolt"){along(69,n);step=1.73}
      else if(id==="rack"){offset(0,77,0);step=2.17}
      else if(/Bag$/.test(id)){
        offset(id==="seatBag"?-104:0,id==="deckBag"?208:60,id==="leftBag"?-218:id==="rightBag"?218:0);step=0;
      }
      else if(!bolt)offset(0,id.includes("Guard")?125:45,id.includes("Left")?-135:135);
      break;
    }
    case "cables":{
      const deltas:Record<string,XYZ>={frontHose:[0,57,-236],rearHose:[0,0,-127],shiftCable:[0,0,139],fdCable:[0,60,258],dropWire:[0,-82,-374]};
      v.set(...(deltas[id]??[0,0,0]));break;
    }
  }
  // Leave each threaded or press-fit joint on its own axis before using
  // any lateral space for the drawing. A parent can then travel farther
  // than its screw without changing the initial release direction.
  if(!withdraw&&v.lengthSq()){
    n.copy(v).normalize();
    withdraw=Math.min(v.length()*.48,44);
  }
  return {offset:v,initial:n.multiplyScalar(withdraw),stage:step};
}

export function progress(stage:number,spread:number){
  const t=(spread-stage*.207)/.379;
  const first=ease(t/.355),last=ease((t-.355)/.645);
  return {first,last};
}
