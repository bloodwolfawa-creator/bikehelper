import * as T from "three";
import {REAR_X} from "../../engine/frameDatums";

// The distant landscape is a set of folded ridges in world space. At the
// scale of a short test ride the horizon is fixed. Verges travel in metres.
export type Light = "morning"|"amber"|"cloud";
export const skies:Record<Light,string>={morning:"晴昼",amber:"夕照",cloud:"薄雾"};
const values=(sky:number,haze:number,peak:number,rock:number,shade:number,forest:number,ice:number,lake:number,sun:number)=>
  ({sky,haze,peak,rock,shade,forest,ice,lake,sun});
const themes={
  morning:values(0x348fc9,0xfff1d9,0x93b8d3,0x50749a,0x1c4562,0x134644,0xfff9e8,0x378d9d,0xffe1ad),
  amber:values(0x616ba0,0xffb36b,0xc5908c,0x745c71,0x483e5d,0x303c51,0xffdac6,0x596681,0xffb166),
  cloud:values(0x788fa7,0xdde8e9,0xaebfca,0x8395a9,0x596c81,0x36505a,0xe7f4fb,0x658997,0xe6eff3),
};
const palette=(l:Light)=>Object.fromEntries(Object.entries(themes[l]).map(([key,n])=>[key,{value:new T.Color(n)}]));
const uniforms="uniform vec3 sky,haze,peak,rock,shade,forest,ice,lake,sun; uniform float mood,cape;";
const noises=`
  float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float fbm(vec2 p){
    mat2 r=mat2(1.61,1.23,-1.23,1.61);
    float s=.55*noise(p);
    p=r*p+5.91;s+=.27*noise(p);
    p=r*p-1.3;s+=.13*noise(p);
    return s+.05*noise(r*p);
  }
`;
const exposure=`
 #include <colorspace_fragment>
`;
const skyVert=`
 varying vec3 ray;
 void main(){
   ray=position;
   vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
   gl_Position=p.xyww;
 }`;
const skyFrag=uniforms+noises+`
 varying vec3 ray;
 void main(){
   vec3 rd=normalize(ray);
   float h=clamp(rd.y,0.,1.);
   vec3 day=mix(haze,sky,1.-exp(-6.8*pow(h,.77)));
   vec3 light=normalize(vec3(.57,mood==1.?.157:.24,-1.));
   float d=length(rd-light);
   vec2 v=rd.xz/(h+.025);
   float whorl=fbm(v*vec2(1.15,2.7)+fbm(v*1.2));
   float cover=smoothstep(.49,.768,whorl+.04*noise(v*23.)+(mood==2.?.13:0.));
   vec3 vapor=mix(mix(peak,haze,.35),mix(vec3(1.),sun,.46),smoothstep(.38,.66,whorl+.08*noise(v*3.)));
   day=mix(day,vapor,.91*cover*smoothstep(.025,.21,h));
   if(mood!=2.){
     day+=sun*(.056/(.18+5.5*d*d)+.13*exp(-26.*d));
     day=mix(day,vec3(1.,.986,.87),1.-smoothstep(.019,.021,d));
   }
   gl_FragColor=vec4(day,1.);
   `+exposure+`
 }`;
// Do not extend a constant test slope infinitely through the lake. Roll
// the distant section gently back to the lakeshore, outside contact range.
// The near bike, bumps, shadows and tyre contacts are still in world metres.
export const farRoad=`
  uniform float panoramaPhase;
  void levelDistance(inout vec4 p){
    float d=abs(p.x-(${REAR_X}));
    float slope=modelMatrix[0].y/modelMatrix[0].x;
    float beyond=max(0.,d-4.);
    float turnoff=beyond-3.7*(1.-exp(-beyond/3.7));
    p.y-=sign(p.x-(${REAR_X}))*slope*turnoff;
    // Farther than the measured strip a gentle visual bend helps the
    // straight test lane disappear behind the trees. No steering force.
    float away=clamp(d-7.,0.,106.);
    p.z+=.00123*away*away*sin(panoramaPhase+.013*d);
  }
`;
const worldVert=`
 varying vec3 at;
 void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    at=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
 }`;
const ridgeVert="uniform float cape;\n"+worldVert.replace("at=p.xyz;",`
    if(cape>.5){
      float a=atan(p.x,-p.z);
      p.y=.27*p.y+length(p.xz)*(.029*cos(a*5.+2.)+.017*cos(a*9.)-.053);
    }
    at=p.xyz;
`);
const ridgeFrag=uniforms+noises+`
 uniform float layer;
 varying vec3 at;
 void main(){
   vec3 n=normalize(cross(dFdx(at),dFdy(at)));
   float hill=length(at.xz);
   float y=at.y/hill;
   vec2 uv=vec2(atan(at.x,-at.z)*17.,y*14.);
   float strata=fbm(uv*vec2(4.,2.)+n.y*.22);
   float face=.42+.58*dot(n,normalize(vec3(.71,.43,-.26)));
   float c=clamp(face*.84+strata*.46-.14,0.,1.);
   vec3 base=mix(shade,mix(rock,peak,.4),c);
   float seam=fbm(uv*vec2(8.,4.)+strata*1.5);
   base*=.70+.6*seam;
   if(layer==0.&&cape<.5){
     float snow=smoothstep(.123,.14,y+.035*n.y+.10*(strata-.54)+.09*(seam-.5));
     vec3 snowCol=mix(peak,ice,smoothstep(.14,.86,c));
     base=mix(base,snowCol,snow);
   }else{
     base=mix(base,forest*(.60+.62*c),.52+.23*seam);
   }
   float mist=clamp(.286-.128*layer+.154*exp(-max(0.,y)*16.)+.058*strata,0.,.79);
   if(mood==2.)mist+=.17;
   vec3 col=mix(base,mix(peak,haze,.11),mist);
   col=mix(col,haze,.126*exp(-max(.0,y)*28.));
   gl_FragColor=vec4(col,1.);
   `+exposure+`
 }`;
const lakeFrag=uniforms+noises+`
 varying vec3 at;
 uniform float flow;
 void main(){
    if(abs(at.z)<7.68&&abs(at.x)<38.) discard;
    vec3 dir=normalize(at-cameraPosition);
    vec2 xz=at.xz+vec2(flow,0.);
    float d=length(at.xz);
    // Wavelets refract the two bands of skylight and reflected forest.
    float ripple=noise(xz*vec2(2.45,31.))-.5;
    float wave=noise(xz*vec2(.32,4.)+ripple*.5);
    float strip=fbm(xz*vec2(.13,1.82)+ripple*.19);
    vec3 tone=mix(lake,peak,smoothstep(19.,104.,d)*.64);
    tone=mix(tone,mix(vec3(.025,.21,.276),sky*.61,smoothstep(8.,92.,d)),cape*(mood==0.?.83:.16));
    vec3 water=mix(tone,vec3(.08,.55,.51),.2*(1.-smoothstep(15.,31.,d))*(mood==0.?1.:0.));
    water=mix(water,haze,.18*strip+smoothstep(36.,93.,d)*.15);
    water=mix(water,forest,.22*smoothstep(19.,44.,d+ripple*6.+strip*6.));
    float glint=smoothstep(.705,.935,wave+ripple*.24);
    float path=exp(-(dir.x-.49)*(dir.x-.49)*100.);
    water=mix(water,sun,glint*(.10+.62*path));
    water+=.016*ripple;
    if(cape>.5){
      float crest=smoothstep(.72,.843,strip+.071*ripple+.094*wave);
      water=mix(water,mix(ice,haze,.45),.58*crest*(1.-smoothstep(22.,77.,d)));
    }
    gl_FragColor=vec4(water,1.);
    `+exposure+`
 }`;
function ridge(row:number,sector:number){
  const positions:number[]=[],indices:number[]=[];
  const count=[1080,724,536][row],rings=[26,13,9][row],radius=[171,112,74][row];
  const pi=Math.PI*2;
  // Domain warp follows each drainage channel towards the lake. Steep
  // ridgelines keep their rock colour under the shared snow shader.
  const first=Math.floor(count*sector/10),end=Math.floor(count*(sector+1)/10);
  for(let i=first;i<=end;i++){
    const a=pi*(i%count)/count;
    const jag=(x:number)=>Math.abs(Math.sin(x));
    const seed=a+row*1.695;
    const ridge=.053+.058*jag(seed*3-.54)+.065*jag(seed*5+.6)+.029*jag(seed*11+.1)
      -.022*jag(seed*21+.6)-.011*jag(seed*49)-.008*jag(seed*104-.3)+.003*Math.sin(seed*194);
    const top=row===0?ridge:row===1?.043+.029*Math.cos(seed*6+1.72)+ridge*.22:
      .017+.018*Math.sin(seed*7)+ridge*.088;
    for(let j=0;j<=rings;j++){
      const t=j/rings,k=seed+t*.109+.018*Math.sin(seed*24+t*7);
      const channel=Math.sin(k*28)+.52*Math.sin(k*68-.4)+.29*Math.cos(k*139+t*1.3);
      const r=radius*(1-t*.327+.03*channel+.028*Math.cos(a*17+row));
      const h=radius*(top*(1-t)-.034*t+.019*channel*Math.sin(t*3.14))-.5;
      const azimuth=a+t*(.075*Math.sin(seed*5)+.012*Math.cos(13*seed+t*8.3));
      positions.push(Math.sin(azimuth)*r,h,-Math.cos(azimuth)*r);
      const n=(i-first)*(rings+1)+j;
      if(i>first&&j)indices.push(n-rings-2,n-1,n,n-rings-2,n,n-rings-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  return g;
}

export class Horizon {
  private readonly colors=palette("morning");
  private readonly mood={value:0};
  private readonly flow={value:0};
  private readonly cape={value:0};
  private level?:Light;
  constructor(root:T.Group){
    const props={...this.colors,mood:this.mood,flow:this.flow,cape:this.cape};
    const sky=new T.Mesh(new T.SphereGeometry(5,40,22),new T.ShaderMaterial({
      uniforms:props,vertexShader:skyVert,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false,
    }));
    sky.frustumCulled=false;sky.renderOrder=60;root.add(sky);
    for(let layer=0;layer<3;layer++){
      const material=new T.ShaderMaterial({side:T.DoubleSide,
        uniforms:{...props,layer:{value:layer}},vertexShader:ridgeVert,fragmentShader:ridgeFrag});
      for(let sector=0;sector<10;sector++){
        const m=new T.Mesh(ridge(layer,sector),material);
        m.name="Alpine ridge";m.renderOrder=45-layer;root.add(m);
      }
    }
    const lake=new T.Mesh(new T.PlaneGeometry(400,400),new T.ShaderMaterial({
      uniforms:props,vertexShader:worldVert,fragmentShader:lakeFrag,side:T.DoubleSide}));
    lake.renderOrder=50;lake.rotation.x=-Math.PI*.5;lake.position.y=-1.42;
    root.add(lake);
  }
  update(light:Light,x:number,cape:boolean){
    this.cape.value=Number(cape);
    this.flow.value=x*.095;
    if(light===this.level)return;
    this.level=light;
    this.mood.value=light==="amber"?1:light==="cloud"?2:0;
    for(const [key,n] of Object.entries(themes[light]))this.colors[key].value.set(n);
  }
}
