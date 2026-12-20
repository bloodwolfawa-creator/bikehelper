import type {Tile} from "./verge";

export const landscapes={route:"随路段变化",lake:"雪山湖畔",wood:"云杉林道",cape:"海角灯塔",bloom:"樱花河堤"};
export type Landscape=keyof typeof landscapes;
type V=[number,number,number];
const cream=0xfaf2d6,red=0xea573b,dark=0x233c48,wood=0x725442;

// World-space landmarks have the same parallax and atmospheric perspective
// as the shore. Materials are baked into the tile's vertex colours.
function taper(g:Tile,x:number,y:number,z:number,a:number,b:number,h:number,ink:number,n=16){
  const polar=(i:number,r:number,d:number):V=>[x+Math.cos(i*2*Math.PI/n)*r,y+d,z+Math.sin(i*2*Math.PI/n)*r];
  for(let k=0;k<n;k++){
    const p=polar(k,a,0),q=polar(k+1,a,0),s=polar(k,b,h),t=polar(k+1,b,h);
    const light=.66+.36*Math.cos((k+.5)*2*Math.PI/n+.7);
    g.quad(p,q,t,s,ink,light);
    if(b)g.tri(s,t,[x,y+h,z],ink,1.2);
  }
}

function cottage(g:Tile,x:number,y:number,z:number,s:number,roof:number){
  const v=(a:number,b:number,c:number):V=>[x+s*a,y+s*b,z+s*c];
  g.block(x,y-.13*s,z,1.5*s,.79*s,.91*s,cream);
  for(const side of [-1,1]){
    g.tri(v(.75*side,.66,-.455),v(.75*side,.66,.455),v(.75*side,1.037,0),cream,.63+.19*side);
    g.quad(v(-.86,.60,side*.57),v(.86,.60,side*.57),v(.86,1.06,0),v(-.86,1.06,0),roof,side<0?1.5:.81);
    for(const j of [-1,1]){
      g.block(...v(j*.46,.29,side*.46),.25*s,.24*s,.028*s,dark);
      g.block(...v(j*.46,.29,side*.48),.022*s,.24*s,.018*s,cream);
    }
    g.block(...v(0,.01,side*.46),.24*s,.48*s,.03*s,wood);
  }
  g.block(...v(.48,.86,-.13),.14*s,.39*s,.15*s,0xad7359);
}

export function lighthouse(g:Tile,y:number){
  const x=10.8,z=-17.7,top=y+.82;
  // The broken headland is asymmetric and dips below the water plane.
  for(let i=0;i<36;i++){
    const point=(j:number,k:number):V=>{
      const a=j*Math.PI/18,r=1+.06*Math.sin(a*11)+.08*Math.sin(a*7+.7);
      return [x+1.38+Math.cos(a)*[5.05,4.37,3.43][k]*r,y+[-.37,.54+.24*Math.cos(a*7),.81][k],
        z+Math.sin(a)*[3.18,2.71,2.24][k]*r];
    };
    const a=point(i,0),b=point(i+1,0),c=point(i,1),d=point(i+1,1),e=point(i,2),f=point(i+1,2);
    const shade=.65+.14*Math.cos(i*3)+.23*Math.cos(i*.174);
    g.tri(a,b,c,0x736459,shade);g.tri(b,c,d,0x63544b,shade);
    g.tri(c,d,e,0xa28964,shade);g.tri(d,e,f,0xb9a16a,shade);
    g.tri(e,f,[x+1.3,top,z],0xb4ad67,shade+.36);
  }
  taper(g,x,top,z,.68,.58,.21,0xa28f74);
  for(let j=0;j<5;j++)taper(g,x,top+.2+.57*j,z,.555-j*.045,.51-j*.045,.575,j%2===0?cream:red);
  taper(g,x,top+3.04,z,.347,.471,.14,cream);
  taper(g,x,top+3.18,z,.48,.48,.061,dark);
  taper(g,x,top+3.236,z,.281,.281,.407,0xfed57f);
  for(let i=0;i<12;i++){
    const a=i/6*Math.PI;
    const post=(r:number,h:number)=>g.block(x+Math.cos(a)*r,top+3.224,z+Math.sin(a)*r,.024,h,.024,dark);
    post(.457,.195);
    if(!(i%2))post(.283,.43);
    const point=(u:number,d:number):V=>[x+.46*Math.cos(u),top+3.432+d,z+.46*Math.sin(u)];
    g.quad(point(a,0),point(a,.019),point(a+Math.PI/6,.019),point(a+Math.PI/6,0),dark);
  }
  taper(g,x,top+3.64,z,.363,.34,.047,dark);
  taper(g,x,top+3.68,z,.343,.026,.249,red);
  taper(g,x,top+3.91,z,.043,.021,.197,dark,8);
  for(let j=0;j<3;j++){
    const h=top+.41+j*1.125;
    g.block(x,h,z+.52-j*.09,.104,.222,.028,dark);
    g.block(x-.52+j*.09,h,z,.028,.222,.104,dark);
  }
  cottage(g,x+1.57,top,z+.58,.92,red);
  cottage(g,x+3.11,top,z-.13,.69,0x595e67);
  for(let j=0;j<8;j++){
    const a=x-.97+j*.573;
    g.block(a,top-.1,z+1.34,.036,.29,.036,wood);
    if(j<7)g.block(a+.29,top+.11,z+1.34,.58,.035,.035,cream);
  }
  for(let i=0;i<7;i++){
    const xx=x-4.4+Math.sin(i*3)*1.42,yy=top+2.8+Math.cos(i*4.16)*.43,zz=z-3+i*.86;
    const k=.59+i*.086;
    for(const s of [-1,1]){
      g.tri([xx,yy,zz],[xx+s*.12*k,yy+.085*k,zz],[xx+s*.28*k,yy+.027*k,zz],dark);
      g.tri([xx,yy,zz],[xx+s*.12*k,yy+.085*k,zz],[xx+s*.072*k,yy-.011*k,zz],dark);
    }
  }
}
export function cabin(g:Tile,y:number,x:number,z:number){
  taper(g,x,y-.17,z,3.4,2.13,.53,0x69725a,10);
  cottage(g,x,y+.36,z,.93,0xb15237);
  g.block(x+.42,y+.084,z+2.25,.65,.086,2.41,wood);
  for(const side of [-1,1])for(let j=0;j<3;j++){
    g.block(x+.42+side*.32,y-.12,z+1.6+j*.86,.06,.39,.06,wood);
  }
}
