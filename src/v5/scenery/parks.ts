import type {Tile} from "./verge";

type Point=[number,number,number];
type Dice=()=>number;
const tau=Math.PI*2;
const bark=0x66493e,twig=0x543e3b;
function stem(g:Tile,p:Point,q:Point,r:number,s:number,tone:number,n=6){
  const point=(a:Point,i:number,w:number):Point=>[a[0]+w*Math.cos(tau*i/n),a[1],a[2]+w*Math.sin(tau*i/n)];
  for(let i=0;i<n;i++){
    const k=.82+.26*Math.cos(tau*(i+.5)/n);
    g.quad(point(p,i,r),point(p,i+1,r),point(q,i+1,s),point(q,i,s),tone,k);
  }
}
function crown(g:Tile,r:Dice,at:Point,w:number,h:number,tone:number,light=1,fine=false){
  const [x,y,z]=at;
  const point=(j:number,k:number,v:number,phase:number):Point=>{
    const a=phase+j*tau/8,d=v*w*(.76+r()*.31);
    return [x+d*Math.cos(a),y+(k+r()*.23)*h,z+d*Math.sin(a)];
  };
  const lower=Array.from({length:8},(_,i)=>point(i,-.5,.72,.29));
  const middle=Array.from({length:8},(_,i)=>point(i,-.13,1,.02));
  const upper=Array.from({length:8},(_,i)=>point(i,.26,.70,.27));
  for(let i=0;i<8;i++){
    const j=(i+1)%8,a=lower[i],b=middle[i],c=upper[i];
    const k=light*(.8+.19*Math.cos(tau*i/8+.5));
    g.tri(a,lower[j],[x,y-.59*h,z],tone,k*.49);
    g.tri(a,lower[j],b,tone,k*.62);g.tri(b,lower[j],middle[j],tone,k*.75);
    g.tri(c,b,middle[j],tone,k*.95);g.tri(c,middle[j],upper[j],tone,k*1.13);
    g.tri(c,upper[j],[x,y+.57*h,z],tone,light*(1.08+r()*.34));
    if(!fine)continue;
    for(let j=0;j<6;j++){
      const q=j<2?a:j<4?b:c,l=.046+.11*r();
      const u=q[0]+(r()-.5)*w*.46,v=q[1]+(r()-.5)*.28,t=q[2]+(r()-.5)*w*.45;
      const pale=j%2?0xffe4d9:0xffbac1;
      g.tri([u-l,v,t],[u+l,v-.025,t+.024],[u,v+l*1.6,t-l*.4],pale,(j<2?.83:1.06)*light);
      g.tri([u,v-l,t-l],[u+.021,v+l,t],[u,v,t+l],pale,(j<2?.78:1.15)*light);
    }
  }
}
function sakura(g:Tile,r:Dice,x:number,z:number,height:number){
  const base:Point=[x,-.17,z],bend:Point=[x+.12,height*.29,z+.11],centre:Point=[x-.06,height*.53,z-.13];
  stem(g,base,bend,.132,.088,bark,8);
  stem(g,bend,centre,.095,.068,bark,8);
  const pink=[0xf6a7b4,0xffc7c9,0xf8a3b0,0xfaced0,0xee93a6,0xffd6cf];
  const tilt=r()*2.7;
  for(let i=0;i<8;i++){
    const a=tilt+tau*i/8,d=i<6?1.21+.48*r():.54;
    const fork:Point=[x+.55*Math.cos(a),height*(.55+.11*r()),z+.54*Math.sin(a)];
    const end:Point=[x+d*Math.cos(a),height*((i<6?.72:.93)+.13*r()),z+d*Math.sin(a)];
    stem(g,i%2?centre:bend,fork,.054,.034,twig);
    stem(g,fork,end,.039,.016,bark);
    const hue=pink[Math.floor(r()*pink.length)];
    crown(g,r,end,.95+.56*r(),.87+.63*r(),hue,i<6?.9:1.09,true);
    const edge:Point=[end[0]+.49*Math.cos(a+.63),end[1]-.22,end[2]+.51*Math.sin(a+.63)];
    crown(g,r,edge,.68,.71,pink[(i+2)%6],.96);
    if(i%2===0)crown(g,r,[edge[0]-.27,edge[1]-.21,edge[2]-.2],.51,.52,0xb96c80,.96);
  }
  for(let i=0;i<4;i++){
    const a=tau*i/4;
    stem(g,[x+.33*Math.cos(a),-.04,z+.27*Math.sin(a)], [x,.14,z],.082,.029,bark);
  }
}
// Baked clusters use no alpha test or external textures. Their highlights
// are deliberately smaller than the triangular silhouettes on the horizon.
export function blossoms(trees:Tile,common:Tile,r:Dice){
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const x=-19+i*5.77+.41*r()+(side>0?1.76:0);
    if(side<0&&i===3)continue; // a window towards the river and bridge
    sakura(trees,r,x,(2.99+.28*r())*side,3.61+1.27*r());
    for(let j=0;j<6;j++)crown(common,r,[x+1.75*r()-1,.22,side*(2.75+.3*r())],.28+.33*r(),.42+.19*r(),j%3?0x579469:0x80ae6b);
    for(let j=0;j<56;j++){
      const u=2.19+r()*.67,v=x+(r()-.5)*3.2,y=.07+r()*.33,d=.013+.020*r();
      const tint=j%5===0?0xffde94:j%3?0xffc5d3:0xfff4df;
      common.tri([v-d,y,u*side],[v+d,y+.02,u*side+.014],[v,y+d*2,u*side-.027],tint);
    }
  }
  for(let i=0;i<20;i++){
    const x=i*2-20,z=-2.68;
    common.block(x,-.033,z,.099,.684,.105,0x705040);
    common.block(x,.633,z,.122,.03,.126,0xc59154);
    common.block(x+1,.51,z,2,.074,.084,0x9f6750);
    common.block(x+1,.214,z,2,.036,.048,0xb18061);
  }
  for(const x of [-12.5,5.4,17.8]){
    trees.block(x,-.03,-2.45,.067,2.49,.067,0x374645);
    trees.block(x,2.355,-2.45,.28,.046,.28,0x3c5554);
    trees.block(x,2.39,-2.45,.187,.312,.187,0xffe9b3);
    trees.block(x,2.70,-2.45,.32,.046,.32,0x354443);
    trees.block(x,2.746,-2.45,.102,.079,.102,0x5c746b);
  }
}
export function footbridge(g:Tile,y:number){
  const z=-11.9;
  const rise=(x:number)=>y+.58+.83*Math.max(0,1-x*x/36);
  for(let i=0;i<32;i++){
    const a=i*.4-6.4,b=a+.4,c=rise(a),d=rise(b);
    g.quad([a,c,z-.55],[b,d,z-.55],[b,d,z+.55],[a,c,z+.55],0x8e5c47);
    for(const side of [-1,1]){
      const t=z+side*.54;
      g.quad([a,c,t],[a,c-.22,t],[b,d-.22,t],[b,d,t],0xad4a34);
      g.quad([a,c+.58,t],[a,c+.51,t],[b,d+.51,t],[b,d+.58,t],0xd45b3d);
      g.quad([a,c+.34,t],[a,c+.30,t],[b,d+.30,t],[b,d+.34,t],0xb44932);
      if(i%2===0){
        g.block(a,c,t,.064,.64,.074,0x813c32);
        g.block(a,c+.64,t,.075,.064,.082,0xe6a559);
      }
    }
    if(i%8===0||i===31)g.block(a,y-.13,z,.32,c-y+.06,1.23,0x69514a);
  }
}
export function thicket(g:Tile,r:Dice,x:number,z:number,y:number,h:number){
  const tone=[0x456c4b,0x2b5c48,0x73904c,0x506649,0x637e43][Math.floor(r()*5)];
  crown(g,r,[x,y+.4*h,z],h*(.69+r()*.46),h,tone,.76+.37*r());
}
export function flowers(g:Tile,r:Dice,x:number,z:number,shade=false){
  const n=7+Math.floor(r()*11);
  const tone=shade?0xffde9e:r()>.58?0xf0c562:0xdab8ed;
  for(let i=0;i<n;i++){
    const a=x+(r()-.5)*.68,b=z+(r()-.5)*.26,h=.12+r()*.29;
    const d=.011+.017*r();
    g.tri([a-.006,0,b],[a+.007,0,b],[a+.03,h,b+.01],0x547e43);
    for(let j=0;j<3;j++){
      const p=a+.024+.01*j,q=h-j*.02;
      g.tri([p-d,q,b],[p+d,q,b+d],[p,q+d*1.2,b-d],j?tone:0xfff5d6);
    }
  }
}
