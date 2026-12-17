import { Path } from "three";
import { ROAD_COGS, ROAD_RINGS } from "../../data/road";
import { mountedLoop, routeSeats, seatedShape, toothWidth } from "../sprockets";
import { BB, CHAIN_Z, pitchRadius } from "../frameDatums";
import { type Fabricator, radial, palette, tau } from "../geometry";

// Mounted 50/34, 11–34. The 34T cassette permits a higher upper pulley.
// Keep the P pivot and both pulley axes on the shared four-bar. The lower
// seat closes the initial loop on 134 equal pitches, including polygon wrap.
export const ROAD_GUIDE: [number,number] = [-1.36, .651];
export const ROAD_TENSION: [number,number] = [-1.31, .42640486];
export const ROAD_LINKS = 134;
export const ROAD_CLAMP_RISE = .068;

export function roadLoop(){
  const path=mountedLoop(ROAD_RINGS[0]);
  path[0].r=pitchRadius(ROAD_COGS[0]);
  path[2].c=ROAD_TENSION;
  path[3].c=ROAD_GUIDE;
  return path;
}
export const roadSeats=routeSeats(roadLoop());

// One continuous four-arm spider. Cut windows out of the blank to leave
// the material beneath each bolt. Both rings rotate on the same spindle.
export function roadRings(f:Fabricator,spacing:number){
  const [x,y]=BB;
  const {steel,graphite,bright,alloy}=palette;
  for(const [k,teeth] of ROAD_RINGS.entries()){
    const z=CHAIN_Z-k*spacing;
    const outer=pitchRadius(teeth)*1.05;
    const blank=seatedShape(teeth,outer,k?0:roadSeats[1]);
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
