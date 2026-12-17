// Adapted from BikeHelper head and fork studies, MIT. See LICENSE.
import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {CROWN,FORK_LENGTH,HEAD,U,v,aim,Y} from './skeleton.js'

// Coordinates are thousandths of the lab scene unit, never a measurement.
const {abs,min,max,hypot,sin,cos,PI,exp}=Math
const mixMin=(a,b,k)=>min(a,b)-max(0,k-abs(a-b))**2/(4*k)
function rounded(a,b,r){
  a+=r;b+=r
  return min(0,max(a,b))+Math.sqrt(max(0,a)**2+max(0,b)**2)-r
}
const radius=(x,z)=>Math.sqrt(x*x+z*z)
function crown(x,y,z){
  z=abs(z)
  const l=radius(x,z-140)
  const end=rounded(l-50-.041*(y+25),abs(y+26)-46,7)
  const delta=Math.atan(.5)-Math.asin(.43/FORK_LENGTH)
  const h=y*cos(delta)-x*sin(delta)
  const hub=rounded(radius(x*cos(delta)+y*sin(delta),z)-75+.16*h,abs(h-28)-26.6,7)
  const u=min(1,max(0,(z-40)/99))
  const web=rounded(abs(x+3*(1-u))-(56-19*u-7*sin(PI*u))+.19*y,
    abs(y-(21-39*u+2*sin(PI*u)))-22-6*u**2,11)
  // Boolean union rounding must never lift the mating face above its datum.
  return max(h-54.6,mixMin(mixMin(end,max(web,z-135),20),hub,18))
}
function bridge(x,y,z){
  z=abs(z)
  const t=min(1,max(0,(40-y)/80))
  // A continuous shoulder joins each lower on the front of the leg.
  // Leave the stanchion bore clear even at the bottom of the arch.
  const center=71-14*t*t*t
  const d=radius(z*.755,max(0,y+41))-103
  return rounded(abs(x-center)-18,abs(d)-15,10)+max(0,-y-38)*1.7
}
function surface(field,n,rx,ry,rz){
  const iso=new MarchingCubes(n,new T.MeshBasicMaterial(),false,false,n<60?34000:180000)
  iso.isolation=0
  let idx=0
  for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++)
    iso.field[idx++]=-field((2*i/n-1)*rx,(2*j/n-1)*ry,(2*k/n-1)*rz)
  iso.update()
  if(iso.count*3>=iso.positionArray.length)throw Error('surface capacity')
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(iso.positionArray.slice(0,3*iso.count),3))
  g.setAttribute('normal',new T.BufferAttribute(iso.normalArray.slice(0,3*iso.count),3))
  g.scale(rx,ry,rz)
  iso.geometry.dispose(); iso.material.dispose()
  return g
}
function finish(color,metalness,roughness,clearcoat=0){
  return new T.MeshPhysicalMaterial({color,metalness,roughness,clearcoat,clearcoatRoughness:.21})
}
// A continuous oval blade for the rigid fork. Its centreline has a
// forward sweep near the crown and meets the common axle datum exactly.
function rigidBlade(low,sign) {
  const L=FORK_LENGTH*1000, n=low?20:48;
  const sections=[[0,49,41,0],[.065,47,40,17],[.23,42,33,40],
    [.51,32,23,41],[.78,27,19,24],[.92,23,15,7],[1,21,12,0]];
  const g=new T.CylinderGeometry(1,1,1,n,sections.length-1);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const k=Math.round((.5-pos.getY(i))*(sections.length-1));
    const [t,rx,rz,curve]=sections[k];
    pos.setXYZ(i,rx*pos.getX(i)+curve,-41-(L-101)*t,rz*pos.getZ(i)+sign*11*t*t);
  }
  g.computeVertexNormals();
  return g;
}

// Keep the steering race and hub interfaces, turning the long upper section
// into a tapered shoulder. The short, oval legs flare around the slick tyre
// and finish on the original through-axle eyes. Local units match rigidBlade.
function roadColumn(low,sign=0) {
  const sections=sign ? [
    [-264,38,37,52,26],[-292,39,50,51,28],[-327,40,67,48,26],
    [-380,42,80,45,23],[-460,45,91,42,22],[-600,45,108,38,20],
    [-820,36,131,34,18],[-980,28,148,31,15],[-1100,15,151,26,13],
    [60-FORK_LENGTH*1000,0,151,21,11]
  ] : [
    [54.6,0,0,75,72],[46,0,0,76,71],[20,0,0,77,68],
    [-48,0,0,78,62],[-166,0,0,76,57],[-242,0,0,70,63],
    [-278,0,0,66,74],[-311,0,0,56,78],[-332,0,0,45,70],[-345,0,0,33,52],
    [-350,0,0,20,27]
  ]
  const g=new T.CylinderGeometry(1,1,1,low?20:48,sections.length-1)
  const pos=g.attributes.position
  for(let i=0;i<pos.count;i++){
    const [y,x,z,rx,rz]=sections[Math.round((.5-pos.getY(i))*(sections.length-1))]
    pos.setXYZ(i,x+rx*pos.getX(i),y,(z-140)*sign+rz*pos.getZ(i))
  }
  g.computeVertexNormals()
  return g
}

// One real through-bore at each tip, shared by both fork types. The
// carrier occupies the space between the hub and QR cone/skewer head.
function axleEnd(low) {
  const outline=new T.Shape();
  outline.absarc(0,0,32,Math.PI,2*Math.PI,false);
  outline.lineTo(21,69);outline.lineTo(-21,69);outline.closePath();
  const eye=new T.Path();
  eye.absarc(0,0,22,0,2*Math.PI,true);outline.holes.push(eye);
  return new T.ExtrudeGeometry(outline,{depth:14,bevelEnabled:true,bevelSize:1,
    bevelThickness:1,bevelSegments:2,curveSegments:low?12:28}).translate(0,0,-7);
}
export function makeFork(low=false,variant='air_suspension_120mm_boost',road=false){
  const rigid=variant==='rigid_carbon_fork', coil=variant==='coil_fork_100mm'
  if(!rigid && !coil && variant!=='air_suspension_120mm_boost')throw Error('Unknown fork')
  const root=new T.Group()
  root.position.set(...CROWN)
  root.rotation.z=Math.asin(.43/FORK_LENGTH)
  root.scale.setScalar(.001)
  const paint=finish(0x252c34,.44,.344,.24),enamel=finish(0x171e26,.36,.273,.36)
  const tube=finish(coil?0xa7b4c0:0x939ca5,.94,coil?.28:.175),seal=finish(0x15191d,.02,.60)
  const satin=finish(0x383e43,.77,.28),dial=finish(0x13181e,.31,.205,.43)
  const blue=finish(0x1757b6,.55,.23,.22),bright=finish(0xced1d2,.92,.24)
  function put(name,parent,g,m,x=0,y=0,z=0,shade){
    if(shade){
      const p=g.attributes.position, colors=[]
      for(let i=0;i<p.count;i++){
        const a=shade(p.getX(i),p.getY(i),p.getZ(i))
        colors.push(a,a,a)
      }
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      m=m.clone();m.vertexColors=true
    }
    const obj=new T.Mesh(g,m);obj.position.set(x,y,z);obj.name=name
    parent.add(obj);return obj
  }
  const lathe=(id,parent,m,path,shade)=>put(id,parent,new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),low?36:128),m,0,0,0,shade)
  const localU=U.clone().applyQuaternion(root.quaternion.clone().invert())
  if(road && rigid){
    const shoulder=put('crown',root,roadColumn(low),paint,0,0,0,()=>1)
    shoulder.quaternion.copy(aim(Y,localU))
  }else put('crown',root,surface(crown,low?52:124,94,92,214),paint,0,0,0,(x,y,z)=>{
    const edge=hypot(x,abs(z)-140)
    return 1-.66*exp(-abs(edge-39)/4-abs(y-20)/6)-.60*exp(-abs(y-53)/7-abs(hypot(x,z)-68)/12)
  })
  if(!rigid)put('arch',root,surface(bridge,low?52:124,112,98,194),enamel,0,-292)
  // Start at the central seating plane. Keep L1 upper datum.
  const length=v(HEAD).distanceTo(v(CROWN))+.186-.0546
  const steerer=put('steerer',root,new T.CylinderGeometry(33.5,33.5,length*1000,48),satin)
  steerer.quaternion.copy(aim(Y,localU))
  steerer.position.copy(localU).multiplyScalar(54.6+length*500)
  for(const sign of [-1,1]){
    const leg=new T.Group();leg.position.z=sign*140;root.add(leg)
    put('axle end',leg,axleEnd(low),satin,0,-FORK_LENGTH*1000,sign*11)
    if(rigid){
      put('blade',leg,road&&rigid?roadColumn(low,sign):rigidBlade(low,sign),enamel)
      continue
    }
    const profile=[[0,-296],[35,-296],[35,-275],[35,-271],[35,-268],[35,-265],[35,-259],[35,-247],[35,-218],[35,-130],[35,-103],[35,-90],[35,-82],[35,-77],[35,-72],[0,-72]]
    lathe('stanchion',leg,tube,profile,(x,y)=>max(.12,1-.86*exp(-abs(y+72)/11)-.87*exp(-abs(y+269)/7)))
    // Keep a recessed bore behind the seal for the moving stanchion.
    lathe('lower',leg,enamel,[[0,65-FORK_LENGTH*1000],[27,65-FORK_LENGTH*1000],
      [31,76-FORK_LENGTH*1000],[34,82-FORK_LENGTH*1000],[coil?37:42,-850],[45,-400],[45,-365],[45.5,-354],[47,-347],[51,-340],[54,-333],[55,-326],[55,-288],[54.8,-285],[54,-283.5],[52,-283],[48,-283],[45,-283],[45,-290],[36,-290],[36,-525],[0,-525]],(x,y,z)=>1-.65*exp(-abs(hypot(x,z)-44)/3-abs(y+283)/5))
    lathe('wiper',leg,seal,[[35,-289],[44,-289],[44.8,-284],[44.8,-282],[43,-281],[41,-280],[40.2,-278.5],[39.8,-277],[39.7,-275.5],[40.3,-274.5],[41,-274],[41,-272],[40.4,-271],[36,-269],[35,-269.4],[35,-270],[35,-289]])
    // Wiper garter spring, external only (Pack 3 p30).
    class Coil extends T.Curve{
      getPoint(t,p=new T.Vector3()){
        const a=t*PI*2,b=a*202,r=41.9+1.05*cos(b)
        return p.set(r*cos(a),-276.6+1.05*sin(b),r*sin(a))
      }
    }
    put('garter',leg,low?new T.TorusGeometry(41.9,1.61,8,56).rotateX(Math.PI/2).translate(0,-276.6,0):new T.TubeGeometry(new Coil(),2424,.56,6,true),bright)
    lathe('seat',leg,satin,[[0,20],[38,20],[39,20.3],[39,22],[38.7,23],[36,23.4],[36,24.8],[35,25],[0,25]])
    if(coil){
      // On the left the lobed preload dial replaces the air valve.
      // A flush service cap differentiates the non-adjustable shoulder.
      if(sign<0){
        lathe('preload dial',leg,dial,[[0,25],[32,25],[34,27],[34,41],[31,44],[0,44]])
        for(let i=0;i<12;i++){
          const a=PI*i/6
          put('dial lobe',leg,new T.CylinderGeometry(3,4,12,low?6:10),
            satin,33*cos(a),34,33*sin(a))
        }
        lathe('dial register',leg,bright,[[14,44],[26,44],[26,45],[14,45],[14,44]])
        put('dial pointer',leg,new T.BoxGeometry(17,2,4),blue,15,46)
      }else{
        lathe('cap plug',leg,satin,[[0,25],[34,25],[36,28],[34,33],[28,35],[0,35]])
        put('cap hex',leg,new T.CylinderGeometry(16,16,6,6),bright,0,38)
      }
    }else if(sign>0){
      // Manual crown adjust only, no cable stop or remote spool.
      const lever=new T.LatheGeometry([[0,25],[34,25],[36,26],[36.7,27],[36.7,33],[36.1,34.8],[34,36],[30,36.6],[26,37],[22,37],[16,37],[0,37]].map(p=>new T.Vector2(...p)),low?60:180)
      const p=lever.attributes.position
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),a=Math.atan2(z,x)-.55
        const f=1+.55*exp(-((Math.atan2(sin(a),cos(a))/.255)**4))*max(0,(hypot(x,z)-26)/11)
        p.setXYZ(i,x*f,p.getY(i),z*f)
      }
      lever.computeVertexNormals()
      put('adjuster',leg,lever,dial)
      lathe('blue inlay',leg,blue,[[24,36.9],[27,36.9],[27,37.25],[24,37.25],[24,36.9]])
      lathe('centre',leg,dial,[[0,37],[19,37],[16,38],[12,40],[9,40],[0,40]])
      lathe('retainer',leg,satin,[[0,40],[8,40],[8,40.6],[7,41.3],[5,41.6],[0,41.6]])
    }else{
      lathe('air cover',leg,dial,[[0,25],[36,25],[37,26],[37,30],[36,32],[30,34],[19,35],[0,35]])
      const handle=put('air cover grip',leg,new T.SphereGeometry(1,low?20:48,low?12:24),dial,0,34)
      handle.scale.set(8,5,29);handle.rotation.y=.4
    }
  }
  return root
}
