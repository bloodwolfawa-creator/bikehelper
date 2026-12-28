import type {XY} from "./geometry";
const tau=Math.PI*2;
const pt=(r:number,a:number):XY=>[r*Math.cos(a),r*Math.sin(a)];

// Representative centre pitches in mm. 13/14 and the very small custom
// combinations are layout studies, not OEM interchangeability claims.
export const gearStep=(n:number)=>n<=7?5:n===8?4.8:n===9?4.34:n===10?3.95:n===11?3.77:n===12?3.55:44/(n-1);
export const plateWidth=(n:number)=>n===1?2.6:n<=8?1.8:n===9?1.78:n===10?1.6:n===11?1.57:1.55;
export function cassettePack(cogs:number[]){
  const n=cogs.length,micro=cogs[0]<=10,step=gearStep(n),width=plateWidth(n);
  const trail=micro&&n===12&&cogs.slice(0,6).join()==="10,12,14,16,18,21";
  const loose=n<4?n:Math.min(5,Math.ceil(n*.37));
  const teeth=micro?23:9;
  const core=micro?(cogs[0]===9?13.34:14.48):15.85,top=core+(micro?.91:1.26);
  const special=n>=13||cogs[0]<10||micro&&!trail;
  const name=special?"自定义 "+teeth+" 键":micro?"细花键 · 23 键":"HG 型 · 9 键";
  const outer:string[]=[],span:Record<string,number>={};
  const gap=step-width;
  // Width is the complete axial stack height of a service part. A land
  // formed in a small sprocket is never left loose like a separate ring.
  for(let i=0;i<loose;i++){
    const key="cog"+i;
    const separate=i+1<n&&(trail?i===2||i===3:i>=1);
    const spacer=separate?gap-(trail&&i===3?.26:0):0;
    span[key]=i===n-1?width:step-spacer;
    outer.push(key);
    if(separate){
      outer.push("spacer"+i);span["spacer"+i]=spacer;
    }
  }
  if(loose<n){outer.push("carrier");span.carrier=(n-loose-1)*step+width}
  const total=(n-1)*step+width;
  return {loose,outer,span,total,width,step,teeth,core,top,trail,micro,name};
}
export type Pack=ReturnType<typeof cassettePack>;

// Both the female and the male form use the same phase and index key.
// A shallow ramp on each flank makes the polygon robust at tiny scales.
export function splines(f:Pack,female:boolean){
  const loop:XY[]=[],slack=female?.14:0;
  for(let j=0;j<f.teeth;j++){
    const pitch=tau/f.teeth,half=(j===0?.137:.222)+(female?.017:0);
    const add=(u:number,r:number)=>loop.push(pt(r+slack,pitch*(j+u)));
    add(-.5,f.core);add(-half-.022,f.core);add(-half,f.top);
    add(0,f.top);add(half,f.top);add(half+.022,f.core);
  }
  return loop;
}
export function toolSlots(female:boolean){
  const loop:XY[]=[];
  for(let i=0;i<12;i++){
    const k=tau/12,h=female?.254:.217;
    const lo=female?10.37:10.18,hi=female?11.89:11.7;
    for(const [u,r] of [[-.5,lo],[-h-.022,lo],[-h,hi],[0,hi],[h,hi],[h+.022,lo]])loop.push(pt(r,(i+u)*k));
  }
  return loop;
}

// Form the root around the roller instead of cutting a symmetric star.
// The origin of each pitch is a roller centre at radius r. The lands
// nearest the two rollers are circular pockets of 3.85 mm radius.
export function toothedPlate(teeth:number,r:number){
  const loop:XY[]=[],pitch=tau/teeth;
  const edge=Array.from({length:7},(_,i)=>{
    const a=i*(Math.PI*.466/6),x=r-3.85*Math.cos(a),y=3.85*Math.sin(a);
    return {a:Math.atan2(y,x),r:Math.hypot(x,y)};
  });
  for(let i=0;i<teeth;i++){
    const t=pitch*i,short=teeth>18&&i%7===3;
    for(const u of edge)loop.push(pt(u.r,t+u.a));
    for(const [u,h] of [[.34,1.12],[.423,2.94],[.558,2.94],[.663,1.18]])
      loop.push(pt(r+h*(short?.62:1),t+u*pitch));
    for(let j=edge.length-1;j>0;j--)loop.push(pt(edge[j].r,t+pitch-edge[j].a));
  }
  return loop;
}

export function packPlanes(f:Pack,order:string[],face:number){
  const at:Record<string,number>={};
  let seat=face+f.width*.5-f.total;
  for(let i=order.length-1;i>=0;i--){
    const id=order[i],width=f.span[id];
    seat+=width;
    at[id]=id==="carrier"?seat-f.width*.5+f.step*f.loose-face:seat-(id.startsWith("cog")?f.width:width)*.5;
  }
  return at;
}
