import { Path } from "three";
import { roadCogs, ROAD_RINGS } from "../../data/road";
import { mountedLoop, routeSeats, seatedShape, toothWidth } from "../sprockets";
import { BB, CHAIN_Z, CHAIN_PITCH, REAR_X, AXLE_Y, mm, pitchRadius } from "../frameDatums";
import { nominalLinks } from "../chain";
import { type Fabricator, radial, palette, tau } from "../geometry";

export const ROAD_LINKS = 134;
export const ROAD_CLAMP_RISE = .068;

// Set the upper pulley to the same 9 mm neutral gap for each cassette.
// Rotate the lower pulley around the guide until the polygonal chain
// closes on a whole number of link pairs. The mounted solver starts from
// this exact pose, so the phase of all four toothed wheels must match it.
function setup(cogs:number[]){
  const path=mountedLoop(ROAD_RINGS[0]);
  path[0].r=pitchRadius(cogs[0]);
  const tip=path[0].r+.0035;
  const reach=tip+path[3].r*1.06+mm(9);
  const dx=-.01;
  const guide=path[3].c=[REAR_X+dx,AXLE_Y-Math.sqrt(reach*reach-dx*dx)] as [number,number];
  const tension=path[2].c=[...path[2].c] as [number,number];
  let lo=-1.85,hi=-1;
  for(let k=0;k<32;k++){
    const a=(lo+hi)/2;
    tension[0]=guide[0]+.23*Math.cos(a);
    tension[1]=guide[1]+.23*Math.sin(a);
    if(nominalLinks(path,CHAIN_PITCH)>ROAD_LINKS)lo=a;else hi=a;
  }
  if(Math.abs(nominalLinks(path,CHAIN_PITCH)-ROAD_LINKS)>1e-5)throw Error("Road chain length");
  return {cogs,gears:[...cogs].reverse(),path,guide,tension,tip,seats:routeSeats(path)};
}
export type RoadKit = ReturnType<typeof setup>;
const kits=new Map<number,RoadKit>();
export function roadKit(max?:number){
  const cached=kits.get(max??0);
  if(cached)return cached;
  const cogs=roadCogs({"road.cassette":String(max)});
  const kit=kits.get(cogs[0])??setup(cogs);
  kits.set(cogs[0],kit);
  return kit;
}

// One continuous four-arm spider. Cut windows out of the blank to leave
// the material beneath each bolt. Both rings rotate on the same spindle.
export function roadRings(f:Fabricator,spacing:number,kit:RoadKit){
  const [x,y]=BB;
  const {steel,graphite,bright,alloy}=palette;
  for(const [k,teeth] of ROAD_RINGS.entries()){
    const z=CHAIN_Z-k*spacing;
    const outer=pitchRadius(teeth)*1.05;
    const blank=seatedShape(teeth,outer,k?0:kit.seats[1]);
    const bore=new Path();
    bore.absarc(0,0,k?.091:.026,0,tau,true);
    blank.holes.push(bore);
    if(!k)for(let i=0;i<4;i++){
      const angle=tau*i/4;
      const cut=new Path();
      cut.absarc(0,0,.176,angle-.57,angle+.57,false);
      cut.absarc(0,0,.052,angle+.46,angle-.46,true);
      cut.closePath();
      blank.holes.push(cut);
    }
    f.plate(blank,toothWidth,[x,y,z],k?alloy:steel);
  }
  for(let i=0;i<4;i++){
    const angle=tau*(i+.5)/4;
    const center=(z:number)=>radial(x,y,z,.115,angle);
    f.rod(center(CHAIN_Z-spacing-.004),center(CHAIN_Z+.005),.008,graphite,.008,12);
    f.bolt(center(CHAIN_Z+.005),.007,.003,bright);
    f.bolt(center(CHAIN_Z+.008),.0035,.001,graphite);
  }
}
