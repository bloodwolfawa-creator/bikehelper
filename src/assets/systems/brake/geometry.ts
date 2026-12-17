import * as T from 'three'
import {insideDownTube,insideStay,roadSurface} from '../../head/geometry/roadCockpit'
import {roadControls} from '../../head/geometry/roadControls'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type {Vec3} from '../../../data/schema'
import {HEAD, AXLE_Y, FRONT_X, REAR_X} from '../../../engine/frameDatums'

export type Side = 'front'|'rear'
export const v=(a:Vec3)=>new T.Vector3(...a)
const tau=Math.PI*2
const Z=new T.Vector3(0,0,1)
const at=(p:Vec3,b:Vec3):Vec3=>v(p).add(v(b)).toArray()
type Geo=T.BufferGeometry
type Emit=(id:string,parent:string|null,point:Vec3,axis:Vec3,role:string)=>
  (name:string,slot:string,geometry:Geo)=>void

// Only model-space proportions. No physical hole spacing, thread pitch or travel.
export function build(side:Side,mechanical:boolean,high:boolean,emit:Emit,road=false,barWidth=400){
  const front=side==='front', sign=front?1:-1
  const n=high?48:24
  const round=(x:number,y:number,z:number,r:number)=>new RoundedBoxGeometry(x,y,z,high?3:1,r)
  const disk=(r:number,d:number,k=n)=>new T.CylinderGeometry(r,r,d,k).rotateX(Math.PI/2)
  const hole=(r:number,x=0,y=0)=>new T.Path().absarc(x,y,r,0,tau,false)
  const circle=(r:number)=>new T.Shape().absarc(0,0,r,0,tau,true)
  function plate(shape:T.Shape,d:number,b=0,curveSegments=n/2){
    return new T.ExtrudeGeometry(shape,{depth:d-2*b,bevelEnabled:b>0,bevelSize:b,
      bevelThickness:b,bevelSegments:high?3:1,curveSegments}).translate(0,0,b-d/2)
  }
  function sleeve(r:number,ri:number,d:number){
    const shape=circle(r)
    shape.holes.push(hole(ri))
    return plate(shape,d)
  }
  const pipe=(points:Vec3[],r:number,count:number)=>new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map(v)),count,r,high?12:8,false)
  const rotor='brake_rotor_'+side
  const cal='brake_caliper_'+(mechanical?'mechanical_':'')+side
  const controls=mechanical?'brake_levers_mechanical':'brake_levers_hoses'
  const lever=front?controls:controls+'/left'
  const axis:Vec3=[0,0,1]
  const axle:Vec3=[front?FRONT_X:REAR_X,AXLE_Y,0]
  const R=front?.211:.188
  const ring=emit(rotor,null,axle,axis,'rotor')
  // A05 / A06 windows, F1 radii, six spokes and bench six-fixing example.
  const track=circle(R)
  track.holes.push(hole(R-.041))
  for(let i=0;i<24;i++){
    const a=i*tau/24, path=new T.Path()
    const xy=(u:number,w:number)=>new T.Vector2(u,w).rotateAround(new T.Vector2(),a)
    for(let j=0;j<2;j++){
      const s=j?-1:1
      for(let k=0;k<=6;k++){
        const t=k*Math.PI/6+(j?Math.PI:0)
        const p=xy(R-.020+s*.002+.005*Math.cos(t),s*.008+.005*Math.sin(t))
        if(!k&&!j)path.moveTo(p.x,p.y)
        else path.lineTo(p.x,p.y)
      }
    }
    path.closePath()
    track.holes.push(path)
  }
  ring('friction-track','steel',plate(track,.004,.00032,n*2).translate(0,0,-.090))
  const carrier=circle(.058)
  carrier.holes.push(hole(.040))
  const bolts:Vec3[]=[]
  for(let i=0;i<6;i++){
    const a=tau*i/6
    const x=.049*Math.cos(a),y=.049*Math.sin(a)
    carrier.holes.push(hole(.0059,x,y))
    bolts.push([x,y,-.0906])
    const rib=new T.Shape()
    const r=R-.041
    rib.moveTo(.056,-.018)
    rib.bezierCurveTo(.093,-.014,r-.021,.008,r-.004,-.003)
    rib.lineTo(r-.004,.044)
    rib.bezierCurveTo(r-.022,.024,.083,.009,.056,.013)
    rib.closePath()
    ring('web-'+i,'alloy',plate(rib,.0036,.00045).rotateZ(a+.39).translate(0,0,-.090))
  }
  ring('carrier','alloy',plate(carrier,.0102,.00018).translate(0,0,-.0853))
  for(const [i,p] of bolts.entries()){
    const screw=emit(rotor+'/bolt-'+i,rotor,at(axle,p),axis,'bolt')
    const head=circle(.009)
    const socket=new T.Path()
    for(let j=0;j<6;j++){
      const x=.0046*Math.cos(tau*j/6),y=.0046*Math.sin(tau*j/6)
      if(j)socket.lineTo(x,y)
      else socket.moveTo(x,y)
    }
    socket.closePath()
    head.holes.push(socket)
    screw('head','titanium',plate(head,.0032,.0003).translate(0,0,-.0016))
    screw('socket-floor','oxide',disk(.005,.001).translate(0,0,-.0006))
    screw('shank','steel',disk(.00455,.0098).translate(0,0,.0049))
    const thread:Vec3[]=Array.from({length:97},(_,j)=>[
      .00477*Math.cos(tau*j/24),.00477*Math.sin(tau*j/24),.0025+.0065*j/96])
    screw('thread','titanium',pipe(thread,.00068,high?128:56))
  }

  // Keep the legacy datum for the bench. The rendered shoe lies on the annulus.
  const mount:Vec3=at(axle,[-.115,.14,-.116])
  const angle=front?-.28:-.84
  const rot=(p:Vec3):Vec3=>v(p).applyAxisAngle(Z,angle).toArray()
  const centre=at(axle,rot([.021-R,0,-.090]))
  const point=(p:Vec3)=>at(centre,rot(p))
  const radial=rot([-1,0,0])
  const cast=emit(cal,null,mount,axis,'caliper')
  const castGeo=(g:Geo)=>g.rotateZ(angle).translate(...v(centre).sub(v(mount)).toArray())
  // Open U section. Two independent cheeks outside the swept track.
  cast('outer-cheek','enamel',castGeo(round(.071,.113,.022,.009).translate(-.010,0,-.022)))
  cast('inner-cheek','enamel',castGeo(round(.068,.108,.003,.0013).translate(-.012,0,.008)))
  for(const j of [-1,1]){
    cast('bridge-'+j,'enamel',castGeo(round(.023,.030,.042,.005).translate(-.035,j*.034,-.012)))
    cast('edge-'+j,'alloy',castGeo(round(.003,.020,.030,.001).translate(-.046,j*.034,-.012)))
  }
  cast('boss','oxide',castGeo(disk(.033,.009).translate(0,0,-.036)))
  cast('rim','alloy',castGeo(sleeve(.030,.026,.003).translate(0,0,-.041)))
  for(const j of [-1,1]){
    const pad=emit(cal+(j===1?'/inner':'/outer'),cal,point([0,0,j*(j>0?.0049:.0078)]),axis,j===1?'inner':'outer')
    pad('lining','friction',round(.032,.067,j>0?.0018:.0046,.00043).translate(0,0,-j*(j>0?.0008:.0012)).rotateZ(angle))
    pad('backing','copper',round(.037,.073,j>0?.0015:.0021,.00055).translate(0,0,j*(j>0?.00085:.0021)).rotateZ(angle))
  }
  let end:Vec3
  if(mechanical){
    const adjust=emit(cal+'/adjuster',cal,point([0,0,.010]),axis,'adjuster')
    adjust('dial','alloy',disk(.021,.0016))
    adjust('socket','oxide',disk(.009,.0006,6).translate(0,0,.001))
    const arm=emit(cal+'/arm',cal,point([0,0,-.048]),axis,'arm')
    arm('link','graphite',round(.024,.081,.012,.005).translate(-.012,-.028,0).rotateZ(-.42))
    arm('pivot','graphite',disk(.024,.012))
    arm('cap','alloy',disk(.016,.003).translate(0,0,-.007))
    arm('hex','oxide',disk(.009,.003,6).translate(0,0,-.009))
    arm('pinch','titanium',disk(.010,.020,6).translate(-.038,-.053,-.003))
    const stop=at(centre,[-.055,.063,-.059])
    const ferrule=emit(cal+'/stop',cal,stop,[0,1,0],'stop')
    ferrule('stop','enamel',disk(.013,.020).rotateX(-Math.PI/2))
    ferrule('lock','alloy',disk(.013,.009,6).rotateX(-Math.PI/2).translate(0,.014,0))
    ferrule('barrel','graphite',disk(.012,.021,12).rotateX(-Math.PI/2).translate(0,.029,0))
    ferrule('bracket','enamel',pipe([[0,0,0],[.023,-.014,0],[.042,-.036,.033]],.009,12))
    ferrule('core','steel',pipe([[0,-.009,0],[.008,-.078,0],[.017,-.116,0],[.042,-.132,0]],.0022,18))
    end=at(stop,[0,.039,0])
  }else{
    cast('cap','graphite',castGeo(disk(.025,.006).translate(0,0,-.043)))
    cast('bezel','alloy',castGeo(sleeve(.021,.020,.002).translate(0,0,-.046)))
    const entry=point([-.026,.043,-.026])
    const union=emit(cal+'/union',cal,entry,[0,1,0],'union')
    union('eye','titanium',disk(.012,.017).translate(0,0,-.008))
    union('plug','graphite',disk(.008,.005,6).translate(0,0,-.018))
    union('ferrule','oxide',disk(.009,.027).rotateX(Math.PI/2).translate(0,.020,-.008))
    end=at(entry,[0,.033,-.008])
  }
  const port=emit(cal+'/end',cal,end,[0,1,0],'end')
  port('terminal','rubber',disk(.007,.03).rotateX(Math.PI/2).translate(0,.015,0))

  const H=HEAD[1]
  if(road && !mechanical){
    const {band,tangent,blade:pivot,hose:start}=roadControls(sign,barWidth)
    const housing=emit(lever,null,band,tangent,'lever')
    housing('band','graphite',sleeve(.040,.035,.037).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(Z,v(tangent))))
    // Rounded elastomer hood with a rising pommel ahead of the hand.
    // The lower lip wraps the clamp, keeping the blade free below its pivot.
    const hood=roadSurface([
      [-.029,.031,.014,.011],[-.024,.050,-.017,.024],[-.014,.065,-.034,.036],
      [.009,.075,-.049,.042],[.029,.077,-.046,.041],[.048,.076,-.027,.038],
      [.076,.075,-.014,.035],[.112,.081,-.016,.035],[.132,.101,-.018,.037],
      [.148,.121,-.020,.041],[.170,.128,-.016,.043],[.187,.117,.002,.039],
      [.197,.093,.024,.030],[.202,.073,.042,.016],[.203,.063,.055,.004]
    ],high,(x,y,z)=>[x,y,z-sign*.082*x])
    housing('hood','rubber',hood.mesh)
    const contour=(n:number,f:(u:number)=>Vec3)=>Array.from({length:n+1},(_,i)=>f(i/n))
    const marks=contour(16,u=>hood.at(.38+.36*u,sign*(1.55-.27*u)))
    housing('hood-trim','alloy',pipe(marks,.0015,high?26:16))
    housing('seal','oxide',pipe(contour(42,u=>hood.at(.304+.008*Math.cos(u*tau),u*tau)),.0018,48))
    for(let i=0;i<7;i++){
      const groove=contour(9,t=>hood.at(.36+i*.033+.008*Math.sin(t*Math.PI),t*1.62-.81))
      housing('grip-'+i,'oxide',pipe(groove,.0018,12))
    }
    const blade=emit(lever+'/blade',lever,pivot,axis,'blade')
    blade('pivot','titanium',disk(.012,.087))
    blade('pivot-socket','oxide',disk(.007,.089,6))
    const forged=roadSurface([
      [-.009,.012,-.009,.012],[.002,.022,-.014,.020],[.02,.036,-.004,.022],
      [.048,.053,.012,.022],[.077,.061,.021,.020],[.099,.058,.019,.017],
      [.127,.046,.009,.016],[.156,.029,-.003,.016],[.179,.020,-.009,.017],
      [.197,.020,-.009,.019],[.207,.021,-.007,.019],[.213,.017,-.002,.016],
      [.216,.013,.004,.011],[.217,.010,.006,.004]
    ],high,(d,x,z)=>[x,-d,z+sign*.075*d])
    blade('brake-spoon','graphite',forged.mesh)
    blade('blade-inlay','alloy',pipe(contour(22,u=>forged.at(.18+.54*u,sign*1.18)),.0016,24))
    const master=emit(lever+'/out',lever,at(band,[.059,.006,0]),[1,0,0],'master')
    master('barrel','graphite',disk(.022,.092).rotateY(Math.PI/2))
    master('ferrule','alloy',disk(.017,.011,6).rotateY(Math.PI/2).translate(-.047,0,0))
    // Hose hidden below the tape, emerging underneath the bar top.
    const lead=emit(lever+'/start',lever,start,[0,0,-sign],'start')
    lead('terminal','rubber',disk(.009,.026).translate(0,0,-sign*.013))
    const a=at(start,[0,0,-sign*.026]),b=at(end,[0,.03,0])
    const points:Vec3[]=[a,at(a,front?[.03,-.034,-.04]:[.023,-.049,.017]),...(
      front?[[1.016,H+.02,.062],[1.04,H-.072,-.068],[1.035,H-.215,-.123],
        [1.06,1.87,-.135],[1.14,1.53,-.153]]:
        [[.925,H+.034,-.105],[.895,H-.051,-.073],[.842,H-.105,-.027],
         ...insideDownTube(0),...insideStay(-1),[-1.286,.895,-.173],[-1.385,1.014,-.159]]
    ) as Vec3[],at(b,[0,.067,0]),b]
    const route=emit(lever+'/guide',null,[0,0,0],axis,'guide')
    route('static-only','rubber',pipe(points,.0069,high?144:80))
    return {side,rotor,cal,lever,centre,radial,R,points,start,end,guide:lever+'/guide',
      from:lever+'/start',to:cal+'/end',mode:'static-diagram' as const}
  }
  const origin:Vec3=[.84,H+.236,sign*.425]
  const clamp:Vec3=[.859,H+.232,sign*.403]
  const dir=v([-.025,.008,sign*.063]).normalize()
  const housing=emit(lever,null,origin,dir.toArray(),'lever')
  const place=(g:Geo)=>g.translate(...v(clamp).sub(v(origin)).toArray())
  housing('band','graphite',place(sleeve(.037,.031,.032).applyQuaternion(
    new T.Quaternion().setFromUnitVectors(Z,dir))))
  housing('neck','enamel',place(round(.046,.039,.033,.009).translate(.056,0,0)))
  housing('perch','enamel',place(round(.047,.044,.091,.01).translate(.072,0,-sign*.028)))
  const pivot=at(clamp,[.074,0,sign*.012])
  const blade=emit(lever+'/blade',lever,pivot,[0,1,0],'blade')
  blade('pivot','titanium',disk(.011,.05).rotateX(Math.PI/2))
  blade('blade','graphite',pipe([[0,0,0],[.021,-.006,sign*.035],[.012,-.016,sign*.105],
      [-.007,-.021,sign*.179],[.002,-.022,sign*.195]],.011,high?40:20))
  blade('tip','alloy',new T.SphereGeometry(.012,n,12).translate(.002,-.022,sign*.195))
  const base=at(clamp,[.072,0,-sign*.074])
  const nipple=emit(lever+'/out',lever,base,[0,0,-sign],mechanical?'barrel':'master')
  if(mechanical){
    // A09: three aligned openings, with a visible core. No inferred pitch.
    for(const [i,r,d,z] of [[0,.016,.009,.0045],[1,.019,.010,.014],[2,.016,.029,.0335]]){
      const shape=new T.Shape()
      shape.absarc(0,0,r,.20,tau-.20,false)
      shape.absarc(0,0,.006,tau-.35,.35,true)
      shape.closePath()
      nipple('slot-'+i,i===1?'oxide':'alloy',plate(shape,d,.0005).rotateZ(-Math.PI/2).translate(0,0,-sign*z))
    }
    nipple('wire','steel',disk(.002,.048).translate(0,0,-sign*.024))
  }else{
    housing('reservoir','graphite',place(round(.048,.018,.088,.008).translate(.073,.023,-sign*.026)))
    housing('lid','alloy',place(round(.045,.005,.082,.002).translate(.073,.034,-sign*.026)))
    nipple('sleeve','alloy',disk(.013,.019,6).translate(0,0,-sign*.0095))
    nipple('boot','rubber',disk(.011,.029).translate(0,0,-sign*.0335))
  }
  const start=at(base,[0,0,-sign*.048])
  const lead=emit(lever+'/start',lever,start,[0,0,-sign],'start')
  lead('terminal','rubber',disk(.007,.03).translate(0,0,-sign*.015))
  // Optional diagram at rest only, never presented as measured routing.
  const a=at(start,[0,0,-sign*.03]),b=at(end,[0,.03,0])
  const points:Vec3[]=[a,at(a,[.016,0,-sign*.055]),...(
    front?[[1.17,2.37,.108],[1.26,2.19,-.157],[1.11,1.87,-.246],[.998,1.52,-.234]]:
    [[.966,2.30,-.17],[.48,1.99,-.218],[-.52,1.49,-.224],[-1.18,1.38,-.245]]
  ) as Vec3[],at(b,[0,.107,0]),b]
  const route=emit(lever+'/guide',null,[0,0,0],axis,'guide')
  route('static-only','rubber',pipe(points,.0069,high?144:80))
  return {side,rotor,cal,lever,centre,radial,R,points,start,end,guide:lever+'/guide',
    from:lever+'/start',to:cal+'/end',mode:'static-diagram' as const}
}
