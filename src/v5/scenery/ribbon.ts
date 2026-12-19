import * as T from "three";
import {surface,type Setup} from "../physics";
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
  uniform int kind;
  uniform sampler2D stone;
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
    float edge=abs(p.y)+.09*(mid.g-.5)+.052*grain;
    vec3 gravel=vec3(.328,.236,.15)*(.89+.39*mottle+rough*.85+(mid.b-.5)*1.18+.34*grain);
    vec3 tarmac=vec3(.115,.137,.155)*(.92+grain*.54+rough*.29+.33*mottle-.064*wear);
    vec3 road=mix(tarmac,gravel,smoothstep(1.952,2.07,edge));
    float chips=smoothstep(.02,.45,mid.r*.4+near.r*.57+near.g*.16);
    float lines=band(abs(p.y)-1.84,.037);
    if(kind==1){
      road=gravel*(.87+.15*wear);
    }else{
      float stripe=band(p.y+1.17,.033)*band(mod(p.x+1.12,3.2)-1.6,.76);
      road=mix(road,vec3(.89,.645,.246),.93*chips*stripe);
      if(kind==2&&coord.y>.001&&abs(p.y)<1.815){
        float bevel=band(mod(p.y+.18,.5)-.25,.133);
        vec3 rubber=mix(vec3(.035,.047,.049),vec3(.88,.464,.079),bevel);
        road=mix(road,rubber,.84*chips);
      }
      if(kind==3){
        float tick=band(mod(p.x+.5,1.)-.5,.032)*step(1.25,abs(p.y));
        lines=max(lines,tick);
        if(abs(p.x-3.5)<.1)road=mix(road,vec3(.8,.21,.06),.85*chips);
      }
      road=mix(road,vec3(.832,.81,.703),chips*lines);
    }
    road=mix(road,vec3(.29,.275,.124)*(.79+.45*mid.r),smoothstep(2.02,2.18,edge));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 eye=normalize(cameraPosition-at);
    vec3 sun=normalize(vec3(.69,1.,-.64));
    float slope=dot(n,sun);
    float glint=pow(max(0.,dot(reflect(-sun,n),eye)),12.);
    float sheen=pow(1.-clamp(eye.y,.0,1.),4.);
    float dappling=smoothstep(.605,.73,faraway.g*.74+mid.g*.21+near.g*.05+.045*p.y);
    float lit=clamp(.91+.76*(slope-sun.y),.39,1.38);
    road*=tint*lit*mix(vec3(1.),vec3(.56,.69,.8),dappling);
    road*=1.-.46*wet;
    road+=air*(.012+.062*glint+(.08+wet*.64)*sheen*(.18+faraway.g*.84));
    road=mix(road,air,smoothstep(17.,94.,length(cameraPosition-at))*.78);
    gl_FragColor=vec4(road,1.);
    #include <colorspace_fragment>
  }`;
export class Ribbon {
  private positions:T.BufferAttribute;
  private x:number[]=[];
  private map=aggregate();
  private material=new T.ShaderMaterial({uniforms:{
    panoramaPhase:{value:0},stone:{value:this.map},trip:{value:0},wet:{value:0},kind:{value:0},tint:{value:new T.Color()},air:{value:new T.Color()}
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
  update(s:Setup,distance:number,light:Light){
    const p=this.positions;
    for(let i=0;i<this.x.length;i++){
      const y=surface(s,this.x[i]+distance);
      p.setY(2*i,y);p.setY(2*i+1,y);
    }
    p.needsUpdate=true;
    const u=this.material.uniforms;
    u.panoramaPhase.value=.8+distance*.038;
    u.trip.value=distance%1600;u.wet.value=Number(s.wet);
    u.kind.value=s.route==="gravel"?1:s.route==="bumps"?2:s.route==="stop"?3:0;
    u.tint.value.set(light==="amber"?0xffb789:light==="cloud"?0xc9d5e4:0xfff6ef);
    u.air.value.set(light==="amber"?0xffbc83:light==="cloud"?0xcbd6de:0xc1dde6);
  }
  dispose(){this.map.dispose()}
}
