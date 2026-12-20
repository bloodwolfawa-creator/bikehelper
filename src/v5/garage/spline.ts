// Facing the drive side, zero is the witness mark at twelve o'clock.
// Both meshes use the same nine angular stations. The broad tooth fits
// only the broad channel. Radii and clearance are in enlarged model units.
export const pitch=2*Math.PI/9;
export function splineProfile(bore:boolean){
  const points:[number,number][]=[];
  const arc=(r:number,start:number,end:number)=>{
    for(let i=0;i<=5;i++){
      const a=start+(end-start)*i/5;
      points.push([r*Math.sin(a),r*Math.cos(a)]);
    }
  };
  const half=(i:number)=>(i%9===0?.258:.145)-(bore?.057:0);
  for(let i=0;i<9;i++){
    const a=i*pitch;
    arc(bore?22:20,a-half(i),a+half(i));
    arc(bore?31:29,a+half(i),a+pitch-half(i+1));
  }
  return bore?points:points.reverse();
}

// The part can be moved in short strokes from either side of the mark.
// At the correct orientation the shoulder catches and holds it for insertion.
export function splineTurn(before:number,clockwise:number){
  const after=before-clockwise;
  if(before*after<=0)return 0;
  const wrapped=Math.atan2(Math.sin(after),Math.cos(after));
  return Math.abs(wrapped)<.135?0:wrapped;
}
