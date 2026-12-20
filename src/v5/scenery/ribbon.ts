import * as T from "three";
import {surface,type Setup} from "../physics";
import type {Landscape} from "./landmarks";
import {farRoad,type Light} from "./horizon";

// A small seamless aggregate atlas. Mipmaps prevent distant stones and
// weathered paint from flickering in the first-person camera.
function aggregate(){
  let r=507;
  const random=()=>((r=(Math.imul(1664525,r)+1013904223)>>>0)/4294967296);
  const n=512,pixels=new Uint8Array(n*n*4);
  const cloud=Float32Array.from({length:64*64},()=>random());
  const f=(x:number,y:number)=>cloud[(x&63)+(y&63)*64];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const o=(x+y*n)*4;
    const a=x>>3,b=y>>3,u=x/8-a,v=y/8-b;
    const noise=(f(a,b)*(1-u)+f(a+1,b)*u)*(1-v)+(f(a,b+1)*(1-u)+f(a+1,b+1)*u)*v;
    pixels[o]=random()*256;
    pixels[o+1]=noise*255;
    pixels[o+2]=127;
    pixels[o+3]=255;
  }
  for(let i=0;i<8500;i++){
    const x=Math.floor(random()*n),y=Math.floor(random()*n),w=.72+random()**4*5,h=w*(.6+random()*.5);
    const light=random()>.44?1:-1;
    for(let a=-Math.ceil(w);a<=w;a++)for(let b=-Math.ceil(h);b<=h;b++){
      const k=(a/w)**2+(b/h)**2;
      if(k>1)continue;
      const index=(((x+a)&511)+((y+b)&511)*n)*4;
      pixels[index+2]=Math.min(255,Math.max(0,128+light*(54+random()*37)+b*21/h-26*k));
    }
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
// Original road stencil, stored as a single small mipmapped alpha mask.
// The texture is projected along the actual riding direction (+x).
function stencil(){
  const c=document.createElement("canvas");c.width=256;c.height=512;
  const g=c.getContext("2d")!;
  g.strokeStyle="white";g.fillStyle="white";g.lineWidth=11;
  g.lineCap="round";g.lineJoin="round";
  const line=(...coords:number[])=>{
    g.beginPath();g.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
    g.stroke();
  };
  const hoop=(x:number,y:number,r:number)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke()};
  // Double chevrons and the chainstays, fork, saddle and bars.
  g.lineWidth=19;line(55,116,128,45,201,116);line(55,189,128,118,201,189);
  g.lineWidth=10;hoop(66,399,43);hoop(190,399,43);
  line(66,399,96,332,132,399,66,399,130,399,171,336,96,332);
  line(190,399,165,309,187,301);line(93,337,85,314);line(68,314,101,314);
  hoop(132,399,10);line(131,399,117,418,103,418);
  const t=new T.CanvasTexture(c);
  t.anisotropy=4;return t;
}
const vertex=farRoad+`
  varying vec3 coord,at;
  void main(){
    coord=position;
    vec4 world=modelMatrix*vec4(position,1.);
    levelDistance(world);
    at=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`;
const fragment=`
  varying vec3 coord,at;
  uniform float trip,wet;
  uniform int kind,scenic;
  uniform sampler2D stone,mark;
  uniform vec3 tint,air;
  float band(float a,float w){
    float fade=clamp(fwidth(a),.002,.04);
    return 1.-smoothstep(w-fade,w+fade,abs(a));
  }
  void main(){
    vec2 p=coord.xz+vec2(trip,0.);
    vec3 near=texture2D(stone,p*.72).rgb;
    vec3 mid=texture2D(stone,p*vec2(.124,.21)+.331).rgb;
    vec3 faraway=texture2D(stone,p*vec2(.0125,.03125)).rgb;
    float rough=near.b-.5,grain=near.r-.5;
    float mottle=(mid.g+faraway.g)*.5-.5;
    float wear=sin(p.y*8.+.21*faraway.g);
    float bend=faraway.g-.5;
    float edge=abs(p.y)+.077*(mid.g-.5)+.043*grain;
    float granular=clamp(.55+rough*1.22+(mid.b-.5)*.61+.31*grain,.0,1.);
    vec3 gravel=mix(vec3(.174,.102,.06),vec3(.50,.368,.244),granular)*(.97+.32*mottle);
    vec3 tarmac=vec3(.104,.126,.143)*(.95+grain*.62+rough*.37+.32*mottle-.03*wear);
    float strip=abs(p.y+.042*bend+.012*mid.g);
    float tread=1.-smoothstep(.09,.39,abs(strip-.63));
    tarmac*=1.-.067*tread;
    vec3 road=mix(tarmac,gravel,smoothstep(1.966,2.067,edge));
    float chips=smoothstep(.055,.50,mid.r*.43+near.r*.46+near.g*.22);
    vec3 white=vec3(.853,.843,.718);
    vec3 warm=vec3(.897,.60,.175);
    vec3 green=vec3(.028,.388,.335);
    float z=abs(p.y);
    float lines=band(z-1.795,.031);
    float paint=chips*(.82+.16*mid.g);
    if(kind==1){
      // The compacted wheel tracks are less loose than the pale centre
      // ridge. The curve is visual only outside the tyre contact patches.
      float track=abs(strip-.735+.05*sin(p.x*.78)+.07*bend);
      float compact=1.-smoothstep(.096,.36,track+.115*mottle);
      float ridges=smoothstep(.49,.86,granular);
      float fleck=smoothstep(.63,.9,near.b)*smoothstep(.56,.73,mid.b);
      vec3 sand=mix(vec3(.228,.126,.062),vec3(.474,.307,.164),.5+grain*.42+rough*.4+mid.g*.16);
      road=mix(gravel,sand,compact*.83);
      road=mix(road,vec3(.185,.146,.083),smoothstep(1.38,1.97,edge+.26*bend)*(.51+.26*mid.g));
      road*=.91+.36*mottle+.14*ridges-.185*compact;
      road+=fleck*vec3(.216,.191,.13);
      float shoots=smoothstep(.61,.82,mid.g*.6+faraway.g*.4+.14*rough);
      road=mix(road,vec3(.156,.201,.059)*(.83+grain+.26*near.b),shoots*(1.-smoothstep(.0,.31,strip)));
      road=mix(road,vec3(.098,.069,.04),.27*band(track+.015*grain,.021));
    }else{
      // Route-specific edge paint leaves the riding line clear. Short
      // reflector tabs, joints and aggregate are all anchored to the trip.
      float dash=band(mod(p.x+.5,4.)-2.,1.);
      if(scenic==3){
        road=mix(road,vec3(.405,.088,.068)*(.96+.37*mottle+.47*grain+.28*rough),1.-smoothstep(1.70,1.74,edge));
        lines=max(lines,band(z-1.666,.013));
      }else if(scenic==2){
        float seam=band(z-1.59,.17);
        road=mix(road,vec3(.025,.315,.321)*(.88+grain*.39+.41*mottle),seam*chips);
        lines=max(lines,band(z-1.396,.014));
      }else if(scenic==0&&kind!=3){
        road=mix(road,green*(.84+.24*mottle),paint*band(z-1.65,.087));
        lines=max(lines,band(z-1.525,.013));
      }
      if(scenic==1)road=mix(road,warm,paint*band(p.y+1.09,.031)*dash);
      float bead=band(mod(p.x+1.,4.)-2.,.072)*band(z-1.884,.025);
      road=mix(road,warm,.88*bead);
      float cuts=band(mod(p.x+.55+.027*mid.g,20.)-10.,.009);
      road*=1.-.25*cuts;
      float phase=mod(p.x-3.8+8.,16.)-8.;
      vec2 uv=vec2(p.y/1.12+.5,phase/2.15+.5);
      float icon=texture2D(mark,uv).a;
      if(kind==0)road=mix(road,white,.92*paint*icon);
      if(kind==2){
        float u=mod(p.x-4.8+1.8,3.6)-2.16;
        float zone=band(p.y,1.79);
        if(coord.y>.00008&&z<1.795){
          float cell=mod(p.y+.225,.45)-.225;
          float groove=band(cell,.006);
          float block=mod(p.y+.45,.9)-.45;
          float chevron=band(u+.68*abs(block)-.15,.087);
          float raised=band(u,.29);
          vec3 rubber=vec3(.049,.062,.074)*(.95+.33*near.g);
          vec3 tip=mix(white,warm,smoothstep(.72,.9,z));
          road=mix(rubber,tip,paint*chevron*raised*.77);
          road=mix(road,vec3(.029,.035,.041),groove*.61);
          float stud=length(vec2(abs(cell)-.086,abs(u)-.233));
          road=mix(road,vec3(.194,.22,.234),1.-smoothstep(.011,.021,stud));
          road=mix(road,warm,.91*step(1.68,z));
        }
        if(p.x>3.55)road=mix(road,warm,.65*paint*zone*band(u+.55,.025));
      }
      if(kind==3){
        float tick=band(mod(p.x+.5,1.)-.5,.024)*step(1.38,z);
        float major=band(mod(p.x+2.5,5.)-2.5,.035)*step(1.06,z);
        lines=max(lines,max(major,tick));
        float square=mod(floor(p.y*5.)+step(3.5,p.x),2.);
        float checker=band(p.x-3.5,.2)*(1.-smoothstep(1.69,1.72,z));
        road=mix(road,mix(vec3(.047),white,square),.87*checker*chips);
        road=mix(road,vec3(.91,.25,.102),.85*paint*band(p.x-3.16,.046));
      }
      road=mix(road,white,paint*lines);
      float border=band(z-1.961,.033);
      road=mix(road,vec3(.43,.414,.361)*(.89+.44*grain),border*(1.-.85*band(mod(p.x+.5,1.)-.5,.006)));
      if(scenic==3){
        // Tiny windblown petals collect at the verge and clear in two tracks.
        vec2 cell=p*vec2(7.5,7.5);
        vec2 seed=fract(sin(vec2(dot(floor(cell),vec2(17.1,71.9)),dot(floor(cell),vec2(53.1,18.9))))*4837.);
        vec2 petal=(fract(cell)-.21-.58*seed);
        petal.y+=petal.x*(seed.x-.5)*1.9;
        float weight=smoothstep(.02,.13,.18-length(petal*vec2(1.,1.44)))*smoothstep(.78,.97,seed.y+z*.095);
        road=mix(road,vec3(.982,.544,.587),.86*weight*(1.-smoothstep(4.,18.,length(cameraPosition-at))));
      }
    }
    vec3 turf=mix(vec3(.113,.149,.045),vec3(.276,.295,.097),mid.g)*(.87+grain*.54+near.g*.2);
    road=mix(road,turf,smoothstep(2.026,2.17,edge));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 eye=normalize(cameraPosition-at);
    vec3 sun=normalize(vec3(.69,1.,-.64));
    float slope=dot(n,sun);
    float glint=pow(max(0.,dot(reflect(-sun,n),eye)),12.);
    float sheen=pow(1.-clamp(eye.y,.0,1.),4.);
    float canopy=texture2D(stone,p*vec2(.018,.026)+vec2(.12,.64)).g;
    float leaves=texture2D(stone,p*vec2(.068,.11)+vec2(p.y*.017,.1)).g;
    float dappling=smoothstep(scenic==1?.432:scenic==3?.466:.571,.709,canopy*.48+faraway.g*.25+leaves*.19+mid.g*.08+.035*p.y);
    dappling*=.6+.4*smoothstep(.22,.68,leaves);
    float lit=clamp(.91+.76*(slope-sun.y),.39,1.38);
    road*=tint*lit*mix(vec3(1.),vec3(.42,.556,.683),dappling);
    float film=wet*smoothstep(.472,.63,canopy*.39+faraway.g*.37+mid.g*.24-.071*tread);
    road*=1.-.38*wet-.24*film;
    road+=air*film*(.036+.35*sheen)*(.77+mid.g*.27);
    road+=air*(.012+.062*glint+(.08+wet*.64)*sheen*(.18+faraway.g*.84));
    road=mix(road,air,smoothstep(17.,94.,length(cameraPosition-at))*.78);
    gl_FragColor=vec4(road,1.);
    #include <colorspace_fragment>
  }`;
export class Ribbon {
  private positions:T.BufferAttribute;
  private x:number[]=[];
  private map=aggregate();
  private glyph=stencil();
  private material=new T.ShaderMaterial({uniforms:{
    panoramaPhase:{value:0},scenic:{value:0},mark:{value:this.glyph},stone:{value:this.map},trip:{value:0},wet:{value:0},kind:{value:0},tint:{value:new T.Color()},air:{value:new T.Color()}
  },vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide});
  constructor(road:T.Group){
    const idx:number[]=[];
    for(let x=-66;x<66;x+=Math.abs(x)<4?.021:Math.abs(x)<12?.052:.115)this.x.push(x);
    const geo=new T.BufferGeometry(),p=this.positions=new T.BufferAttribute(new Float32Array(this.x.length*6),3);
    this.x.forEach((x,i)=>{
      const j=2*i;
      p.setXYZ(j,x,0,-2.17);p.setXYZ(j+1,x,0,2.17);
      if(j)idx.push(j-2,j-1,j,j,j-1,j+1);
    });
    p.setUsage(T.DynamicDrawUsage);geo.setAttribute("position",p);geo.setIndex(idx);
    geo.computeVertexNormals(); // ShadowMaterial uses the local up vector for normal bias.
    const roadMesh=new T.Mesh(geo,this.material);roadMesh.frustumCulled=false;road.add(roadMesh);
    const shadow=new T.Mesh(geo,new T.ShadowMaterial({color:0x091b29,transparent:true,opacity:.53,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    shadow.receiveShadow=true;shadow.renderOrder=1;shadow.frustumCulled=false;road.add(shadow);
  }
  update(s:Setup,distance:number,light:Light,land:Landscape){
    const p=this.positions;
    for(let i=0;i<this.x.length;i++){
      const y=surface(s,this.x[i]+distance);
      p.setY(2*i,y);p.setY(2*i+1,y);
    }
    p.needsUpdate=true;
    const u=this.material.uniforms;
    u.panoramaPhase.value=.8+distance*.038;
    u.scenic.value=land==="bloom"?3:land==="cape"?2:land==="wood"||land==="route"&&(s.route==="gravel"||s.route==="hill")?1:0;
    // 7200 m is divisible by the stencil, sleeper and test-track periods.
    u.trip.value=distance%7200;u.wet.value=Number(s.wet);
    u.kind.value=s.route==="gravel"?1:s.route==="bumps"?2:s.route==="stop"?3:0;
    u.tint.value.set(light==="amber"?0xffb789:light==="cloud"?0xc9d5e4:0xfff6ef);
    u.air.value.set(light==="amber"?0xffbc83:light==="cloud"?0xcbd6de:0xc1dde6);
  }
  dispose(){this.map.dispose();this.glyph.dispose()}
}
