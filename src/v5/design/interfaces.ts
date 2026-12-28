import type {XY} from "./geometry";
const tau=2*Math.PI;
const pt=(a:number,r:number):XY=>[Math.cos(a)*r,Math.sin(a)*r];

export type KeyType="hex"|"star"|"driver";
// Dimensions are across flats for hex bits. The six-lobe and cross
// sections are working profiles for this model, not machining drawings.
export function keyProfile(type:KeyType,size:number,recess=false):XY[]{
  const allowance=recess ? .15 : 0;
  if(type==="driver"){
    const a=2.12*size/2+allowance,b=.47*size/2+allowance;
    return [[a,b],[b,b],[b,a],[-b,a],[-b,b],[-a,b],[-a,-b],[-b,-b],[-b,-a],[b,-a],[b,-b],[a,-b]];
  }
  const n=type==="hex"?6:48;
  return Array.from({length:n},(_,i)=>{
    const a=i*tau/n;
    return type==="hex"?pt(a+Math.PI/6,(size+2*allowance)/Math.sqrt(3)):
      pt(a,(1.91+.31*Math.cos(6*a))*size/25+allowance);
  });
}
export function keySize(id:string,diameter:number,length:number){
  if(id==="upperBolt"||id==="lowerBolt")return 3;
  if(id==="mountBolt"||id.startsWith("ringBolt")||id.endsWith("LeverBolt")&&length===22)return 5;
  return diameter>=12?8:diameter>=8?6:diameter-1;
}

// 68 mm BSA example. Distances are from BB midplane along the shaft.
// A 24 mm keyed crank, not an interchangeability drawing of a specific set.
export const bottom={
  shell:34,cup:11.5,land:45.5,left:58.5,right:67,pedal:76.5,stop:58.5,
  boltX:18.65,boltZ:6,bore:10.06,drive:70.55,halfSlot:1.46
};
// Two widened keys at unequal angular spacing index the left arm. The
// first and last flank terminate on the clamp slot of the female profile.
export function crankKey(female=false,port=false){
  const fit=female?.064:0,out:XY[]=[];
  const n=24,p=tau/n;
  const notch=port?1.16:female?bottom.halfSlot:0;
  const start=Math.asin(notch/(11.22+fit));
  out.push(female?[12.06,notch]:pt(start,11.22+fit));
  for(let i=0;i<n;i++){
    if(i===7||i===20)continue;
    const b=i===6||i===19?2:1;
    for(const [u,r] of [[.17,11.22],[.27,11.96],[b-.27,11.96],[b-.17,11.22]]){
      const a=(i+u)*p;
      if(a>start&&a<tau-start)out.push(pt(a,r+fit));
    }
  }
  if(notch)out.push(female?[12.06,-notch]:pt(tau-start,11.22+fit));
  return out;
}
// A 16-notch socket and its mating cup. The preload key instead drives
// eight recesses on the *inside* of the cap. All radii in mm.
export function crankDrive(cap:boolean,tool=false){
  const n=cap?8:16,inner=cap?6.2:19.99,outer=cap?8.25:22;
  const sign=tool?(cap?-1:1):0;
  const points:XY[]=[];
  for(let i=0;i<n;i++)
    for(const [a,r] of [[-.5,outer],[-.29+sign*.025,outer],[-.21+sign*.025,inner],
      [.21-sign*.025,inner],[.29-sign*.025,outer]])
      points.push(pt(tau*(a+i)/n,r+sign*.13));
  return points;
}
export const pedalRows=[
  {z:20,count:14,pcd:12.34},
  {z:88,count:17,pcd:14.65}
] as const;
export const pedalBall=25.4*3/32/2;
// Vertical reactions on the rotating pedal body. Beyond the bearing
// span one race is loaded on its opposite side. Clipping that reaction
// to zero would introduce a spurious moment on the platform.
export function footLoads(force:number,at:number){
  const [a,b]=pedalRows;
  const outer=force*(at-a.z)/(b.z-a.z);
  return {inner:force-outer,outer,moment:force*at*.001};
}
export function pedalOrbit(index:number,shaft:number,body:number){
  const ratio=2*pedalBall*Math.cos(Math.PI/4)/pedalRows[index].pcd;
  return .5*((1-ratio)*shaft+(1+ratio)*body);
}
