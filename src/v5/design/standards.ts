import type {Design} from "./geometry";

// Distances in mm along the hub axis. Positive Z is the drive side.
// OLD is between the two faces pressing against the inside of the dropouts.
// The sample 6-bolt disc seats on the left. Offset is the mounting face,
// not the centre of the friction track (half a rotor thickness further out).
export function axleSpec(d:Pick<Design,"bars">,quick:boolean,front:boolean){
  const boost=!quick&&d.bars==="flat";
  const width=front?(boost?110:100):quick?135:boost?148:142;
  const diameter=quick?5:front&&boost?15:12;
  const half=width/2,outer=half+(front?14:11);
  const mount=-half+(front?11:quick?15.5:19);
  const core=quick?5:diameter/2+1.75;
  const shoulder=front?half+7:half+5.5;
  const hanger=outer-3;
  const right=front?shoulder:half+2.5;
  const hole=quick?(front?4.65:5.15):diameter/2+.24;
  const head=outer+(quick?6:5);
  const offset=front?0:half-74;
  const leftFlange=front?24-half:-37+Math.max(0,-offset-3);
  const rightFlange=front?half-21:15+offset;
  return {boost,width,diameter,half,outer,mount,disc:mount-.9,core,shoulder,hanger,right,hole,head,offset,
    leftFlange,rightFlange,quick,front};
}
export type AxleSpec=ReturnType<typeof axleSpec>;
