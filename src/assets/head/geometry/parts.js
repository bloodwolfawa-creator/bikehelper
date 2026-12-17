// Adapted from BikeHelper head and fork studies, MIT. See LICENSE.
import * as T from 'three'
import {drops} from './roadCockpit'
import {CROWN,HEAD,H,X,Y,Z,U,v,aim,at,axis,clamp,body,chamfer,steel,dark,recess} from './skeleton.js'
import {fits,lug,shaft} from './fasteners.js'
export {stem,headset,bars}
function turn(f,p,d,profile,color,segments=32) {
  const path=profile.map(([r,h])=>new T.Vector2(r,h))
  f.add(new T.LatheGeometry(path,segments),p,color,aim(Y,d))
}
function collar(f,p,d,r,bore,h,c,bevel=.0014,n=32) {
  turn(f,p,d,[[bore,0],[r-bevel,0],[r,bevel],[r,h-bevel],[r-bevel,h],[bore,h],[bore,0]],c,n)
}
function split(f,p,d,r,bore,depth,gap,angle,c) {
  const h=depth/2
  const profile=[[bore,-h],[r-.003,-h],[r,-h+.003],[r,h-.003],[r-.003,h],[bore,h],[bore,-h]]
  const arc=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),32,angle+gap*.5,2*Math.PI-gap)
  // End faces close each side of the split.
  const q=aim(Y,d)
  f.add(arc,p,c,q)
  for(const a of [angle+gap/2,angle-gap/2]) {
    const wall=new T.Shape(profile.map(([x,y])=>new T.Vector2(x,y)))
    const g=new T.ShapeGeometry(wall)
    if (a<angle) g.rotateX(Math.PI)
    g.rotateY(a-Math.PI/2)
    f.add(g,p,c,q)
  }
}
function socket(f,p,d,spec,low) {
  const r=spec.head
  // Open six-sided recess with dark floor, round outer shoulder and washer.
  // Keep the original outer head. Close the underside down to the shaft,
  // with a solid core reaching the recess floor.
  turn(f,p,d,[[spec.major,0],[r*1.095,0],[r*1.16,r*.065],
    [r*1.16,r*.165],[r*1.095,r*.23],[r*.62,r*.23],[r*.62,r*.41],[0,r*.41]],chamfer,low?18:36)
  collar(f,at(p,d,r*.21),d,r,r*.62,r*.64,steel,r*.095,20)
  const hex=new T.Shape()
  hex.absarc(0,0,r*.91,0,Math.PI*2,false)
  const hole=new T.Path()
  for(let i=0;i<=6;i++) {
    const a=-i*Math.PI/3
    hole[i?'lineTo':'moveTo'](.52*r*Math.cos(a),.52*r*Math.sin(a))
  }
  hex.holes.push(hole)
  f.add(new T.ExtrudeGeometry(hex,{depth:r*.27,bevelEnabled:false,curveSegments:10}),at(p,d,r*.66),steel,aim(Z,d))
  f.rod(at(p,d,r*.41),at(p,d,r*.59),r*.593,recess,undefined,12)
  shaft(f,p,d,spec,low)
}
function stem(layer,tag,low) {
  const f=layer('body'),m=layer('steel')
  tag("back")
  split(f,axis(.133),U,.052,.034,.106,.115,-Math.PI/2,body)
  const a=axis(.135)
  // A tapered forging with a radiused lightening window, connecting
  // the two clamp seats. The relief stays inside the structural webs.
  tag("stem")
  const rear=new T.Vector2(a[0]+.038,a[1]+.012)
  const front=new T.Vector2(clamp[0]-.045,clamp[1]-.012)
  const vec=front.clone().sub(rear), span=vec.length()
  const bridge=new T.Shape()
  bridge.moveTo(0,-.038)
  bridge.bezierCurveTo(span*.31,-.031,span*.71,-.027,span,-.037)
  bridge.lineTo(span,.036)
  bridge.bezierCurveTo(span*.66,.027,span*.34,.031,0,.039)
  bridge.closePath()
  const relief=new T.Path()
  relief.absarc(.016,0,.013,Math.PI/2,3*Math.PI/2,false)
  relief.absarc(span-.015,0,.009,-Math.PI/2,Math.PI/2,false)
  relief.closePath()
  bridge.holes.push(relief)
  const forge=new T.ExtrudeGeometry(bridge,{depth:.074,bevelEnabled:true,
    bevelThickness:.0025,bevelSize:.002,bevelSegments:low?1:3,curveSegments:low?8:20})
  forge.translate(0,0,-.037).rotateZ(vec.angle())
  f.add(forge,[rear.x,rear.y,0],body)
  // Lathe sweeps from +Z towards +X, so the front half has its gap at -X.
  const frontGap=-Math.PI/2
  split(f,clamp,Z,.051,.0375,.099,Math.PI+.098,-frontGap,body)
  tag("face")
  split(f,clamp,Z,.045,.0375,.039,Math.PI+.098,frontGap,dark)
  split(f,clamp,Z,.046,.044,.004,Math.PI+.16,frontGap,'#5badc9')
  for(const side of [-1,1]) {
    tag("stem")
    f.beam([a[0]+.044,a[1]+.035,side*.039],[.837,H+.198,side*.039],.006,.003,chamfer,.001)
    // Separate halves and a visible gap at both ends of the clamp.
    tag("face")
    split(f,at(clamp,Z,.034*side),Z,.051,.0375,.032,Math.PI+.098,frontGap,'#798b9a')
    for(const z of [-.034,.034]) {
      const p=[clamp[0],clamp[1]+side*.0555,z]
      for(const k of [-1,1]) {
        tag(k>0?"face":"stem")
        lug(f,p,X.clone().multiplyScalar(k),fits.face,low)
      }
      tag("faceBolt"+(side<0?0:2)+(z<0?"L":"R"),at(p,X,.032),X)
      socket(m,at(p,X,.032),X,fits.face,low)
    }
  }
  for(const h of [.111,.155]) {
    const p=axis(h)
    p[0]-=.054;p[1]-=.022
    tag("back")
    for(const s of [-1,1]) lug(f,p,Z.clone().multiplyScalar(s),fits.rear,low)
    tag(h<.13?"rearBolt1":"rearBolt2",at(p,Z,.038),Z)
    socket(m,at(p,Z,.038),Z,fits.rear,low)
  }
  tag("preload")
  socket(m,axis(.198),U,fits.cap,low)
}
function headset(layer,tag,seat) {
  const f=layer('body'),seal=layer('rubber')
  tag("upper")
  collar(seal,axis(-.003),U,.081,.034,.009,recess)
  turn(f,HEAD,U,[[.034,.006],[.080,.006],[.080,.011],[.074,.016],[.057,.031],[.054,.033],[.034,.033],[.034,.006]],body,44)
  for(const [y,h,id] of [[.033,.011,"bottom"],[.044,.022,"middle"],[.066,.014,"top"]]){
    tag(id,axis(y))
    collar(f,axis(y),U,.052,.034,h,y===.044?dark:chamfer)
  }
  // Pack 2A fig A/B: adjacency only. The old outer band does not seat on the crown.
  tag("race",at(CROWN,U,seat))
  collar(f,at(CROWN,U,seat),U,.0755,.034,.0064,chamfer)
  tag("lower",at(CROWN,U,seat+.0064))
  // Split the lower cartridge into a race, a dust seal and a cup.
  collar(f,at(CROWN,U,seat+.0064),U,.081,.034,.0054,chamfer,.0009,48)
  collar(seal,at(CROWN,U,seat+.0118),U,.082,.034,.0031,recess,.0005,48)
  collar(f,at(CROWN,U,seat+.0149),U,.084,.034,.0135,body,.0014,48)
  collar(seal,at(CROWN,U,seat+.0014),U,.083,.076,.005,dark,.0008)
  tag("tube",HEAD)
  const height=v(HEAD).distanceTo(v(CROWN))-seat-.0284-.003
  collar(layer('tube'),at(CROWN,U,seat+.0284),U,.076,.034,height,'#394956',.0014,96)
}
function bars(layer,road,low,barWidth) {
  const f=layer('body'),r=layer('rubber')
  f.rod(at(clamp,Z,-.073),at(clamp,Z,.073),.037,dark,undefined,36)
  for(const s of [-1,1]) {
    for(const z of [.056,.062,.068]) f.rod(at(clamp,Z,s*z),at(clamp,Z,s*(z+.0014)),.0374,chamfer,undefined,32)
    if(road){
      // Match the validated G1 slots for shoulders, rubber and end fittings.
      const bar=drops(s,low,barWidth),zero=[0,0,0]
      f.add(bar.clamp,zero,body)
      f.add(bar.shoulder,zero,body)
      r.add(bar.core,zero,'#414a55')
      f.add(bar.trim,zero,chamfer)
      r.add(bar.tape,zero,'#212b34')
      f.add(bar.collar,zero,body)
      r.add(bar.cap,zero,recess)
      f.add(bar.bolt,zero,chamfer)
      continue
    }
    f.rod(at(clamp,Z,s*.072),at(clamp,Z,s*.18),.037,body,.024,28)
    const start=[.84,H+.238,s*.45],end=[.78,H+.24,s*.64]
    f.cable([at(clamp,Z,s*.18),[.892,H+.20,s*.25],[.865,H+.23,s*.387],start],.024,body,24)
    const d=v(end).sub(v(start)).normalize()
    r.rod(start,end,.036,'#414a55',undefined,24)
    collar(f,start,d,.039,.035,.016,chamfer)
    // Dual-density lock-on grip. Keep the ribs and end-plug socket
    // independent of the lever seats on the curved inner section.
    const profile=[[.0357,0]]
    for(let i=0;i<23;i++) {
      const u=i*.007
      profile.push([.036,u],[.0377,u+.001],[.0374,u+.004],[.036,u+.005])
    }
    profile.push([.0357,.16],[.0357,0])
    turn(r,at(start,d,.019),d,profile,'#212b34',32)
    collar(f,at(end,d,-.014),d,.038,.035,.013,body,.001,36)
    turn(r,end,d,[[0,0],[.038,0],[.036,.004],[.029,.006],[.014,.006],[.012,.004],[0,.004]],recess,36)
    f.rod(at(end,d,.004),at(end,d,.007),.009,chamfer,undefined,6)
  }
}
