import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RIM, TIRE, REAR_HALF_WIDTH, QR_REAR_HALF_WIDTH, CHAIN_Z, mm } from '../../../engine/frameDatums'

const tau = 2 * Math.PI
const V = T.Vector3
const polar = (r:number, a:number, z:number) => new V(r*Math.cos(a), r*Math.sin(a), z)
type Geo = T.BufferGeometry
export type Emit = (group:string, name:string, slot:string, geometry:Geo) => void

// Join only like surfaces within one movable piece. All coordinates are axle-local.
function batch(items:Geo[]) {
  const flat = items.map(g => g.index ? g.toNonIndexed() : g)
  const out = mergeGeometries(flat)
  new Set([...items,...flat]).forEach(g=>g.dispose())
  if (!out) throw Error('Incompatible wheel surfaces')
  return out
}

function lathe(points:number[][], n:number) {
  const p = points.map(([x,y])=>new T.Vector2(x,y))
  return new T.LatheGeometry([...p,p[0]],n)
}
function sleeve(lo:number,hi:number,r:number,bore:number,n:number) {
  const bevel = Math.min((r-bore)/5,(hi-lo)/5,.002)
  return lathe([[bore,lo],[r-bevel,lo],[r,lo+bevel],[r,hi-bevel],[r-bevel,hi],[bore,hi]],n)
}
function along(g:Geo, a:T.Vector3, b:T.Vector3) {
  const dir=b.clone().sub(a).normalize()
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir))
  return g.translate(a.x,a.y,a.z)
}

// Inner band with a radial opening. Build on an unwrapped cylinder and map
// tangential arc / axial depth / band height to the wheel XY plane.
// Use short quads away from the valve to avoid long chords across the wheel.
function band(r:number, hole:number, n:number, road:boolean, depth:number) {
  const ri=r-depth, ro=r, w=.03, d=.024
  const steps=road?6:1
  const width=(t:number)=>road?.021+.013*Math.sin(t*Math.PI*.6):w
  const patch = new T.Shape()
  patch.moveTo(-d,-w); patch.lineTo(d,-w); patch.lineTo(d,w); patch.lineTo(-d,w); patch.closePath()
  const cut=new T.Path()
  cut.absarc(0,0,hole,0,tau,true)
  patch.holes.push(cut)
  const near = new T.ExtrudeGeometry(patch,{depth:ro-ri,steps,bevelEnabled:false,curveSegments:n/8})
  const pos=near.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const angle=Math.PI/2+pos.getX(i)/r, radius=ri+pos.getZ(i)
    pos.setXYZ(i,radius*Math.cos(angle),radius*Math.sin(angle),pos.getY(i)*width(pos.getZ(i)/(ro-ri))/w)
  }
  // Positive tangent cross +Z points outward.
  near.computeVertexNormals()
  const a=d/r
  const side=Array.from({length:steps+1},(_,i)=>new T.Vector2(ri+(ro-ri)*i/steps,-width(i/steps)))
  const profile=[...side,...side.slice().reverse().map(p=>new T.Vector2(p.x,-p.y)),side[0]]
  const far=new T.LatheGeometry(profile,n,a,tau-2*a).rotateX(Math.PI/2).rotateZ(Math.PI)
  return batch([far,near])
}

function crossing(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3) {
  const ab=b.clone().sub(a), cd=d.clone().sub(c), ac=c.clone().sub(a)
  const det=ab.clone().cross(cd).z
  if(Math.abs(det)<1e-10) return -1
  const u=ac.clone().cross(ab).z/det
  return u>0 && u<1 ? ac.cross(cd).z/det : -1
}

// R4 A1.1.1 rear.ts: the 51T inboard face is CHAIN_Z-.003, and the
// single-speed inboard spacer reaches CHAIN_Z-.008. Keep the same .001
// display margin as at the outer end of the seat. No measured dimensions.
const seatStart=CHAIN_Z-.008-.001
// The outer wire rises .004 from the flange; include its .0028 radius.
// Keep the other three flange stations and all rim drilling unchanged.
const flangeZ=(drive:boolean,side:number)=>drive && side>0 ? seatStart-.007 : .08

export function lace(qr:boolean,r:number,side:number,drive=false) {
  const count=qr?12:16
  const lines=Array.from({length:count},(_,i)=>{
    const sign=i%2?1:-1
    const angle=tau*i/count+(qr?side*.045:side*tau/64)
    const delta=qr?side*sign*.56:sign*6*tau/32
    return {sign,from:polar(.065,angle+delta,side*flangeZ(drive,side)),to:polar(r-.033,angle,side*.006)}
  })
  return lines.map(({from,to,sign})=>{
    const hits=lines.map(b=>crossing(from,to,b.from,b.to)).filter(t=>t>0 && t<1).sort((a,b)=>a-b)
    const point=(t:number)=>{
      const p=from.clone().lerp(to,t)
      // WH-08. Same-flange leading spokes pass over, over, under.
      // Reverse the offset on the opposing family, taper before the nipples.
      const flip=qr?0:T.MathUtils.smoothstep(t,hits[1],hits[2])
      p.z+=side*sign*.004*(1-2*flip)*(1-T.MathUtils.smoothstep(t,.5,.92))
      return p
    }
    return {hits,point,sign}
  })
}

function spokes(r:number,qr:boolean,high:boolean,emit:Emit,drive:boolean,road:boolean) {
  for(const side of [-1,1]){
    const wires:Geo[]=[], nipples:Geo[]=[], heads:Geo[]=[]
    for(const s of lace(qr,r,side,drive)){
      const {point}=s
      const path=new T.CatmullRomCurve3([0,...s.hits,.56,.9,1].sort((a,b)=>a-b).map(point))
      const wire=new T.TubeGeometry(path,high?48:24,road?.0021:.0028,high?8:5,false)
      wires.push(wire)
      const end=point(1), start=point(0), foot=point(.96)
      const len=foot.distanceTo(end)
      nipples.push(along(sleeve(0,len-.005,.005,.003,high?8:6),foot,end),
        along(sleeve(len-.005,len,.008,.003,high?16:8),foot,end))
      heads.push(new T.SphereGeometry(.005,high?12:6,high?8:4)
        .translate(start.x,start.y,side*(flangeZ(drive,side)+.001)))
    }
    const suffix=side<0?'left':'right'
    emit('body','spokes-'+suffix,'spoke',batch(wires))
    emit('body','heads-'+suffix,'wire',batch(heads))
    emit('body','nipples-'+suffix,'alloy',batch(nipples))
  }
}

// Preserve the legacy casing and knob layout. No inferred carcass or tread compound.
function tyre(qr:boolean,tubeless:boolean,high:boolean,emit:Emit,rear:boolean){
  const major=qr?(TIRE+.058)*27.5/29-.058:TIRE
  emit('tyre','casing','rubber',new T.TorusGeometry(major,.058,high?24:8,high?192:96))
  const knobs:Geo[]=[]
  function lug(a:number,z:number,d:number,w:number,h:number,l:number){
    const p=polar(major+d,a,z)
    knobs.push(new T.BoxGeometry(w,h,l).rotateZ(a).translate(p.x,p.y,p.z))
  }
  for(let i=0;i<80;i++){
    const a=i*tau/80
    if(tubeless) lug(a,0,.058,.024,.04,.03)
    for(const s of [-1,1]){
      lug(a+s*.012,s*.033,tubeless? .046:.044,.027,.038,.035)
      // Preserve the crown height and knob count. On the rear wheel,
      // stop the shoulders at the casing edge (.058), short of the
      // pin envelope CHAIN_Z - .266 * CHAIN_PITCH.
      if(tubeless) lug(a+s*.03,s*(rear?.045:.052),.036,.022,.042,.026)
    }
  }
  emit('tyre','tread','knob',batch(knobs))
}

function valve(r:number,tubeless:boolean,n:number,emit:Emit,bed:number){
  const tip=bed-(tubeless? .078:.068)
  if(!tubeless){
    emit('body','tube-valve','alloy',new T.CylinderGeometry(.009,.009,.06,n).translate(0,tip+.03,0))
    return
  }
  // WH-05. The bore, locknut and push-on cap share a radial Y axis.
  emit('body','valve-base','rubber',sleeve(r,r+.003,.015,.008,n))
  emit('body','valve','oxide',sleeve(tip,r+.003,.008,.004,n))
  emit('body','valve-tip','wire',sleeve(tip-.009,tip,.005,.003,n))
  const grip:Geo[]=[sleeve(bed-.054,bed-.034,.019,.0085,n)]
  for(let i=0;i<n;i++)
    grip.push(new T.BoxGeometry(.0016,.016,.0014).translate(.019,bed-.044,0).rotateY(i*tau/n))
  emit('body','locknut','alloy',batch(grip))
  // Relief on the stem is distinct from the press-on cap.
  const relief=Array.from({length:6},(_,i)=>new T.TorusGeometry(.008,.0007,6,n)
    .rotateX(Math.PI/2).translate(0,tip+.005+.0026*i,0))
  emit('body','stem-relief','dark',batch(relief))
  emit('cap','push-cap','dark',lathe([[0,tip-.016],[.009,tip-.016],[.011,tip-.014],
    [.011,tip-.01],[.0085,tip-.007],[.0085,tip-.003],[.011,tip-.002],[.011,tip],
    [.0057,tip],[.0057,tip-.011],[0,tip-.011]],n))
  const ribs:Geo[]=[]
  for(let i=0;i<n;i++){
    const a=tau*i/n
    ribs.push(new T.BoxGeometry(.001,.004,.001).translate(.011,tip-.012,0).rotateY(a))
  }
  emit('cap','cap-grip','oxide',batch(ribs))
}

// WH-01/02: coaxial envelope only, no inferred spline, bearing or thread.
// A1.1.1 has a .0195 bore. Its 16-sided low LOD inscribes
// .0195*cos(pi/16), while the fine lock bevel starts at .0195-.00022.
// Fit a thin display sleeve in the *smaller* envelope around the unchanged
// .019 axis marker. Even the inner polygon must clear it at every angle.
function rearHub(half:number,bore:number,high:boolean,emit:Emit){
  const barrelSegments=high?48:16, n=high?96:64
  const pin=.019, limit=.0195*Math.cos(Math.PI/16)
  const inner=pin+(limit-pin)/3, outer=limit-(limit-pin)/3
  // Retain the .00035 transition and the drive-side axle end.
  const start=seatStart, shoulder=start-.00035
  const end=CHAIN_Z+11*.0085+.003+.010+.001
  // Keep both end faces, the non-drive barrel and the right flange land.
  // The separate seat shares boundary rings, not overlapping end plates.
  function hubSurface(profile:number[][]){
    const g=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),n)
    // Subdivide the existing barrel chords without rounding them out into
    // the original 16/48-sided flange bores. Only the neck needs finer arcs.
    const pos=g.getAttribute('position'), stride=profile.length, step=n/barrelSegments
    for(let i=0;i<n;i++)if(i%step){
      const t=i%step/step
      profile.forEach(([radius],j)=>{
        if(radius<bore)return
        const a=(i-i%step)*stride+j, b=a+step*stride
        pos.setXYZ(i*stride+j,T.MathUtils.lerp(pos.getX(a),pos.getX(b),t),
          pos.getY(a),T.MathUtils.lerp(pos.getZ(a),pos.getZ(b),t))
      })
    }
    return g.rotateX(Math.PI/2)
  }
  const shell=hubSurface([[inner,start],[bore,shoulder],[bore,-half],
    [.036,-half],[.038,-half+.002],[.038,shoulder],[.036,start],[outer,start]])
  const tip=hubSurface([[outer,end],[.036,end],[.038,end+.002],
    [.038,half-.002],[.036,half],[bore,half],[bore,end+.002],[inner,end]])
  // Keep indices for the I1 lockring BVH narrow phase.
  function join(a:Geo,b:Geo){
    const merged=mergeGeometries([a,b])
    a.dispose()
    b.dispose()
    if(!merged?.index)throw Error('Missing hub surface index')
    return merged
  }
  emit('body','shell','alloy',join(shell,tip))
  emit('body','freehub-seat','oxide',join(
    hubSurface([[outer,start],[outer,end]]),hubSurface([[inner,end],[inner,start]])
  ))
}

// A narrow road casing returns to the bead under a continuous slick crown.
// The two profiles meet on the same edge, with no overlaid torus or lugs.
function roadTyre(r:number,high:boolean,emit:Emit,width:number){
  const n=high?192:96, tube=mm(width/2)
  // The same bead seats all widths. Taper a narrow sidewall before the rim.
  const flank=Math.min(.035,tube*.98), heel=(flank+.029)/2
  const profile=(a:number)=>new T.Vector2(r+tube*(1+Math.cos(a)),tube*Math.sin(a))
  const crown=Array.from({length:13},(_,i)=>profile((i-6)*.155))
  const wall=[crown[12],profile(1.16),profile(1.37),profile(Math.PI/2),
    new T.Vector2(r+.019,flank),new T.Vector2(r+.004,heel),new T.Vector2(r,.029)]
  const sides=[...wall,...wall.slice().reverse().map(p=>new T.Vector2(p.x,-p.y))]
  emit('tyre','casing','rubber',new T.LatheGeometry(sides,n).rotateX(Math.PI/2))
  const centre=new T.LatheGeometry(crown,n).rotateX(Math.PI/2)
  if(width<38){emit('tyre','tread','knob',centre);return}
  const tread:Geo[]=[centre]
  for(let i=0;i<88;i++)for(const side of [-1,1]){
    const a=(i+(side>0?.47:0))*Math.PI/44
    const shoulder=side*(i%2?.51:.79)
    tread.push(new T.BoxGeometry(.008,.028,.02).rotateX(side*.38).translate(tube+.001,0,0)
      .rotateY(shoulder).translate(r+tube,0,0).rotateZ(a))
  }
  emit('tyre','tread','knob',batch(tread))
}

// Short slanted race stripes move with the rim and its truing deformation.
// Keep them in the same batch as the protective outer lip on each side.
function roadLip(r:number,n:number,roadDepth:number){
  const ink=(g:Geo,color:string)=>{
    const rgb=new T.Color(color),data=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<data.length;i+=3)rgb.toArray(data,i)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    return g
  }
  const parts=[ink(lathe([[r-.009,.032],[r,.032],[r,.035],[r-.003,.036],[r-.009,.035]],n)
    .rotateX(Math.PI/2),'#151c23')]
  for(const angle of [.39,.39+Math.PI])for(const [start,arc] of [[0,.087],[.103,.019],[.137,.011]]){
    const profile=[5,4,3,2].map(i=>new T.Vector2(r-roadDepth*(1-i/6),.022+.013*Math.sin(i*Math.PI*.1)))
    const stripe=new T.LatheGeometry(profile,7,angle+start,arc).rotateX(Math.PI/2)
    const pts=stripe.attributes.position
    for(let i=0;i<pts.count;i++){
      const shift=(3-i%4)*.013
      const p=polar(Math.hypot(pts.getX(i),pts.getY(i)),Math.atan2(pts.getY(i),pts.getX(i))+shift,pts.getZ(i))
      pts.setXYZ(i,p.x,p.y,p.z)
    }
    stripe.computeVertexNormals()
    parts.push(ink(stripe,'#dadedd'))
  }
  return batch(parts)
}

export function geometry(front:boolean,qr:boolean,tubeless:boolean,high:boolean,emit:Emit,road?:{rim:number,width:number}){
  const n=high?48:16
  const depth=road?mm(road.rim):.034
  const r=RIM*(qr?584/622:1)
  const half=qr?(front? .163:QR_REAR_HALF_WIDTH+.012):(front? .14:REAR_HALF_WIDTH)
  const shaft=qr? .011:front?mm(15/2):.038/2
  const drive=!front
  const z=(g:Geo)=>g.rotateX(Math.PI/2)
  emit('body','rim','dark',band(r,.011,high?192:96,!!road,depth))
  for(const side of [-1,1]){
    const lip=road?roadLip(r,high?192:96,depth):z(lathe([[r-.021,.03],[r,.03],[r,.031],[r-.004,.034],[r-.018,.034]],high?192:96))
    emit('body',side<0?'left-lip':'right-lip',road?'rimAccent':'oxide',lip.rotateY(side<0?Math.PI:0))
    const face=flangeZ(drive,side)
    emit('body',side<0?'left-flange':'right-flange','dark',
      z(sleeve(face-.01,face,.075,.038,n)).rotateY(side<0?Math.PI:0))
  }
  // Translate the nipple and valve assembly together with the inner rim
  // wall. The truing solver uses the same lacing reference as the mesh.
  const spokeRadius=road?r-depth+.034:r
  spokes(spokeRadius,qr,high,emit,drive,!!road)
  if(road)roadTyre(r,high,emit,road.width)
  else tyre(qr,tubeless,high,emit,drive)
  valve(r,tubeless,n,emit,spokeRadius)
  const bore=shaft+.0015
  if(drive && qr){
    // QR cone springs and the fixed sleeve retain their axial stations.
    // The splined seat is schematic. Keep a continuous radial channel
    // between the moving hub (.0155..0185) and the static sleeve (.0145).
    const shell=lathe([[.0155,-half+.02],[.036,-half+.02],[.038,-half+.022],
      [.038,seatStart-.002],[.036,seatStart],[.0185,seatStart],
      [.0185,half-.02],[.0155,half-.02]],n)
    emit('body','shell','alloy',z(shell))
  }else if(drive)rearHub(half,bore,high,emit)
  else emit('body','shell','alloy',z(sleeve(qr?-half+.02:-half,qr?half-.02:half,.038,qr? .020:bore,n)))
  // WH-01/03/04 are principle-only. Preserve B0 end stations and lever vectors.
  // Rear through pin is a section marker derived from the shell, not an axle standard.
  if(qr){
    const coil=(side:number)=>{
      const pts=Array.from({length:65},(_,i)=>{
        const t=i/64
        return polar(.014+.005*t,3*t*tau,side*(half-.018+.014*t))
      })
      return new T.TubeGeometry(new T.CatmullRomCurve3(pts),high?72:36,.0016,high?6:4,false)
    }
    emit('mount','fixed-sleeve','oxide',z(sleeve(-half+.02,half-.02,drive?.0145:.019,bore,n)))
    emit('axle','lever-cam','dark',z(sleeve(-half-.045,-half-.001,.03,.011,n)))
    const lever=front?new V(-.125,-.035,0):new V(.097,.101,0)
    const length=lever.length(),outline=new T.Shape()
    outline.moveTo(0,-.013)
    outline.bezierCurveTo(.047,-.012,length*.50,-.011,length-.018,-.017)
    outline.bezierCurveTo(length+.003,-.021,length+.003,.021,length-.018,.017)
    outline.bezierCurveTo(length*.50,.011,.047,.012,0,.013)
    outline.closePath()
    const slot=new T.Path(),near=length*.53,end=length-.024
    slot.moveTo(near,-.0045);slot.lineTo(end,-.0045)
    slot.absarc(end,0,.0045,-Math.PI/2,Math.PI/2,false)
    slot.lineTo(near,.0045);slot.absarc(near,0,.0045,Math.PI/2,Math.PI*1.5,false)
    outline.holes.push(slot)
    const handle=new T.ExtrudeGeometry(outline,{depth:.009,curveSegments:high?10:5,
      bevelEnabled:true,bevelSegments:high?3:1,bevelThickness:.0015,bevelSize:.0012})
    handle.rotateZ(Math.atan2(lever.y,lever.x)).translate(0,0,-half-.0265)
    handle.userData.cam={z:-half-.022,x:lever.x,y:lever.y}
    emit('axle','lever','alloy',handle)
    emit('axle','cam-face','alloy',new T.SphereGeometry(1,n,n/2).scale(.036,.036,.022).translate(0,0,-half-.022))
    emit('axle','skewer','wire',z(sleeve(-half-.05,half-.008,shaft,.0001,n)))
    emit('axle','thread-core','oxide',z(sleeve(half-.008,half+.032,.009,.0001,n)))
    const thread=Array.from({length:129},(_,i)=>polar(.0098,i*tau/16,half-.006+i*.036/128))
    emit('axle','thread-symbol','wire',new T.TubeGeometry(new T.CatmullRomCurve3(thread),high?192:96,.0011,high?6:4,false))
    emit('springL','spring-L','wire',coil(-1))
    emit('springR','spring-R','wire',coil(1))
    // The narrower support enters the hanger eye. The knurled head
    // stays outboard of the hanger over the whole extraction stroke.
    if(drive){
      emit('nut','adjuster','oxide',z(lathe([[.012,half+.004],[.014,half+.004],
        [.014,half+.024],[.028,half+.024],[.028,half+.03],[.012,half+.03]],n)))
    }else emit('nut','adjuster','oxide',z(sleeve(half+.004,half+.03,.028,.012,12)))
  }else{
    // Both 29" builds must extract the shaft before the wheel drops.
    // The left pull head follows the pin, never the stationary dropout.
    const span=drive?half+.018:.159
    emit('axle','axis-pin','wire',z(sleeve(-span,span,shaft,.0001,n)))
    emit('axle','pull-head','alloy',z(sleeve(-span-.008,-span,.024,.009,n)))
  }
  return {half,shaft,bore,r,spokeRadius}
}
