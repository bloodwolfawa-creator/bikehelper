import { ROAD_COGS } from "../../../data/road";
import { ROAD_GUIDE, ROAD_TENSION, roadSeats } from "../../../engine/variants/drivetrainRoad";
import * as T from "three";
import { GUIDE, TENSION, RD_B, RD_P, RD_B_SCREW, RD_BT_DIR, RD_PIN_AXIS,
  RD_STOP, RD_STOP_DIR, RD_B_AXIS, RD_PULLEY_TIP, rearDerailleur } from "../../../engine/bike";
import { AXLE_Y, CHAIN_Z as Z, REAR_X, pitchRadius, QR_REAR_HALF_WIDTH } from "../../../engine/frameDatums";
import { boneShape, slotPath, stadiumShape } from "../../../engine/chain";
import { discShape } from "../../../engine/geometry";
import { seatedShape, toothSeats, toothWidth } from "../../../engine/sprockets";
import type { Unit } from "../../../engine/sceneTypes";
import { Solids, joint, hole, tau, v, zAxis } from "./solids";

const axle = v(REAR_X, AXLE_Y, Z);
const plus = (a:T.Vector3,b:T.Vector3,n:number) => a.clone().addScaledVector(b,n);
const local = (a:T.Vector3,b:T.Vector3) => a.clone().sub(b);
// The mounted barrel runs outside the chain's full lateral range.
// Share this endpoint with the live housing and cable control.
export const mountedStop = RD_STOP.clone().add(v(-.033,.049,.09));
const outlines = {
  cassette: [51,45,38,32,28,24,21,18,15,13,11],
  cassette_12s: [51,45,39,33,28,24,21,18,16,14,12,10],
  single_speed_cog: [18],
};

// The mounted sprocket is clocked to the installed ring and roller route.
export function stack(s: Solids, id: keyof typeof outlines, ring = 32, quick = false, road = false) {
  const root = new T.Group(), teeth = road ? ROAD_COGS : outlines[id];
  const single = teeth.length === 1, depth = toothWidth;
  const seat = .0195;
  // The Horst QR seat ends at H-.008. The last of twelve sprockets
  // plus its lock ring occupy Z + 11*.007 + .003 + .010 = .156,
  // leaving .00051 before the sleeve ends. Keep the mounted 51T plane.
  const pitch = quick ? .007 : .0085;
  // Fit the second gear between its neighbours. Keep the hub, the end
  // of the stack and the contact planes of the other ten cogs unchanged.
  const pair = !quick && id==="cassette" && ring===32;
  const station = (i:number) => pair && i===1 ? .011 : i*pitch;
  const last = station(teeth.length-1);
  teeth.forEach((n,i) => {
    const r = single ? pitchRadius(n)*1.05 : pitchRadius(n)+.0035;
    const shape = seatedShape(n,r,i ? 0 : road ? roadSeats[0] : toothSeats(ring,single)[0]);
    hole(shape,seat);
    // In-plane cutouts leave five flat webs in place of the intersecting rods.
    const inner = seat+.006, outer = .45*r;
    if (outer>inner+.004) for(let k=0;k<5;k++) {
      const a = tau*k/5+.14, b = tau*(k+1)/5-.14;
      const window = new T.Path();
      window.absarc(0,0,outer,a,b,false);
      window.absarc(0,0,inner,b,a,true);
      window.closePath();
      shape.holes.push(window);
    }
    const g = joint(root,"drive.cog."+n,plus(axle,zAxis,station(i)));
    g.userData.teeth = n;
    s.plate(g,"cog",shape,depth,i%2?"satin":"nickel",v(),0);
    if(i) s.ring(g,"spacer",.024,seat,station(i-1)-station(i)+depth/2,-depth/2,"oxide",.0001);
  });
  const cap = joint(root,"drive.lockring",plus(axle,zAxis,last+depth/2));
  if(single) {
    s.ring(cap,"outboard",.03,seat,0,.0105,"oxide");
    s.ring(cap,"lock",.027,seat,.0105,.0185,"satin");
    s.ring(root,"inboard",.03,seat,Z-.008,Z-toothWidth/2,"oxide").position.setX(REAR_X).setY(AXLE_Y);
  } else {
    s.ring(cap,"lock",teeth.length===12?.03:.026,seat,0,.01,"body");
  }
  return root;
}

function wheel(s: Solids, parent: T.Group, name: string, p: T.Vector3, phase:number, single=false) {
  const rotor = joint(parent,name,p);
  const shape = seatedShape(11,RD_PULLEY_TIP,phase);
  hole(shape,.014);
  for(let i=0;i<5;i++) hole(shape,.0065,.028*Math.cos(i*tau/5),.028*Math.sin(i*tau/5));
  // Keep the teeth inside the B0 roller lane. The raised cheeks surround
  // the hub only. Both guide centers now use the center of the first plate.
  s.plate(rotor,"11T",shape,toothWidth,"seal",v(),0);
  for(const side of [-1,1]) {
    const low = side<0 ? -.0089 : toothWidth/2;
    const high = side<0 ? -toothWidth/2 : .0089;
    s.ring(rotor,"shield"+side,.019,.0144,low,high,"oxide",.00016);
  }
  const hub = joint(parent,name+".hub",p);
  s.ring(hub,"sleeve",.0136,.0066,-.0095,.0095,"satin",.00016);
  for(const side of [-1,1]) {
    const start = side<0 ? -.0175 : .0145;
    s.ring(hub,"seat"+side,.014,.0066,start,start+.003,"steel");
  }
  // The screws remain with the plate, never with the spinning wheel.
  const sign = single ? -1 : 1;
  // The single-speed bolt faces the spokes. Use a low-profile socket
  // while preserving its seat, shank, thread and pulley centre.
  s.screw(parent,name+".bolt",plus(p,zAxis,sign*.0175),single?.059:.035,
    v(0,0,sign),.0052,single?.0034:undefined);
}

export function cage(s: Solids, root:T.Object3D, ring: number, road:boolean) {
  const seats = road?roadSeats:toothSeats(ring);
  const a=v(...(road?ROAD_GUIDE:GUIDE),Z), b=v(...(road?ROAD_TENSION:TENSION),Z), mid=a.clone().lerp(b,.5);
  const g=joint(root,"cage_and_pulleys_group",mid);
  const span=a.distanceTo(b), theta=Math.atan2(b.y-a.y,b.x-a.x);
  g.userData.swingPivot=v(...RD_P).toArray();
  for(const side of [-1,1]) {
    const plate=boneShape(span,.032,.018);
    for(const sign of [-1,1]) hole(plate,.007,sign*span/2);
    plate.holes.push(slotPath(span-.097,.009));
    s.plate(g,"cage"+side,plate,.005,side>0?"body":"oxide",v(0,0,side*.012),.00055)
      .rotation.z=theta;
  }
  const p=local(v(...RD_P),mid), guide=local(a,mid);
  const arm=stadiumShape([guide.x,guide.y],.023,[p.x,p.y],.018);
  hole(arm,.015,guide.x,guide.y);
  s.plate(g,"bridge",arm,.007,"body",v(0,0,.018),.00055);
  s.ring(g,"pivot",.0115,0,.0215,.035,"satin").position.setX(p.x).setY(p.y);
  wheel(s,g,"guide_pulley_group",guide,seats[3]);
  wheel(s,g,"tension_pulley_group",local(b,mid),seats[2]);
}

// DR-01/02. Keep the B0 four-bar, P cover and pivots. Separate the exposed
// adjusters from the old fused casting so each has a bore and one travel axis.
function knuckle(s:Solids,root:T.Object3D,width:number) {
  const B=v(...RD_B), mounting=v(REAR_X,AXLE_Y,width+.015);
  const hanger=joint(root,"hanger_group",mounting);
  const end=local(B,mounting);
  const center=plus(end,RD_PIN_AXIS,-.026/RD_PIN_AXIS.z);
  const hook=stadiumShape([0,0],.026,[center.x,center.y],.023);
  // The rear axle (or the releasing QR cone spring) passes through
  // this eye, keeping the four-bar pivot and axis unchanged.
  hole(hook,width===QR_REAR_HALF_WIDTH?.0225:.021);
  hole(hook,.0126,center.x,center.y);
  const eye=s.plate(hanger,"dropout",hook,.013,"oxide",v(0,0,end.z-.026),.001);
  // Offset the axle land over the 148 dropout without moving the
  // B-knuckle datum. The 135 land already sits outside its thinner web.
  if (width!==QR_REAR_HALF_WIDTH) {
    const pos=eye.geometry.attributes.position;
    const shift=width+.024+.0065-(RD_B[2]-.026);
    for(let i=0;i<pos.count;i++) {
      const r=Math.hypot(pos.getX(i),pos.getY(i));
      pos.setZ(i,pos.getZ(i)+shift*(1-T.MathUtils.smoothstep(r,.03,center.length()-.024)));
    }
    eye.geometry.computeVertexNormals();
  }
  const body=joint(root,"b_knuckle_group",B,v(...RD_B_AXIS));
  const boss=joint(body,"drive.mount",v(),RD_PIN_AXIS);
  boss.quaternion.setFromUnitVectors(zAxis,RD_PIN_AXIS);
  s.ring(boss,"knuckle",.022,.0106,-.011,.028,"body",.001);
  s.ring(boss,"collar",.011,.0103,-.022,-.011,"satin",.0001);
  s.ring(boss,"washer",.0165,.0105,.028,.031,"satin");
  s.screw(boss,"drive.mount.bolt",v(0,0,.031),.068,zAxis,.0072);
  const connect=(name:string,start:T.Vector3,finish:T.Vector3,r:number) => {
    const d=local(finish,start), len=d.length();
    const geo=new T.CylinderGeometry(r,r,len,s.fine?24:10);
    const m=s.mesh(body,name,geo,"body",start.clone().lerp(finish,.5));
    m.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());
  };
  const base=local(RD_B_SCREW,B), dir=RD_BT_DIR;
  const stop=joint(body,"drive.boss",base,dir);
  stop.quaternion.setFromUnitVectors(zAxis,dir);
  s.ring(stop,"seat",.0125,0,0,.014,"oxide");
  connect("stop-web",v(-.016,.004,0),base,.007);
  // The screw travels through the hanger tab and meets the reaction face.
  const tip=plus(RD_B_SCREW,dir,.038);
  const tab=joint(hanger,"drive.tab",local(tip,mounting),dir);
  tab.quaternion.setFromUnitVectors(zAxis,dir);
  s.ring(tab,"land",.011,.0068,0,.012,"body");
  const back=plus(tip,dir,.004);
  const link=stadiumShape([end.x-.024,end.y+.011],.010,[back.x-mounting.x,back.y-mounting.y],.009);
  s.plate(hanger,"rib",link,.008,"oxide",v(0,0,end.z-.017));
  s.screw(hanger,"drive.b-tension",local(plus(RD_B_SCREW,dir,.054),mounting),.04,dir,.0047);
  const cable=local(mountedStop,B);
  connect("cable-arm",v(.002,.012,.015),plus(cable,RD_STOP_DIR,-.014),.008);
  const barrel=joint(body,"drive.stop",cable,RD_STOP_DIR);
  barrel.quaternion.setFromUnitVectors(zAxis,RD_STOP_DIR);
  s.ring(barrel,"socket",.0108,.0067,-.014,.012,"body");
  const adjuster=joint(barrel,"drive.adjuster",v());
  s.ring(adjuster,"hollow",.0054,.0027,-.008,.023,"satin");
  s.ridge(adjuster,.0054,.0008,-.007,.022,8);
  s.ring(adjuster,"grip",.0094,.0027,.023,.038,"seal");
  for(let i=0;i<12;i++) {
    const a=i*tau/12;
    s.mesh(adjuster,"rib"+i,new T.BoxGeometry(.0015,.0019,.012),"oxide",
      v(.0098*Math.cos(a),.0098*Math.sin(a),.0305)).rotation.z=a;
  }
}

export function derailleur(s:Solids,u:Pick<Unit,"id"|"major"|"minor">,width:number,ring=32,road=false) {
  const old=rearDerailleur(u.id,u.major,u.minor,width)[0];
  const root=old.mesh;
  for(const obj of [...root.children]) {
    if (obj.name==="parallelogram_group" || obj.name==="p_knuckle_clutch_group") continue;
    obj.traverse(m=>{if (m instanceof T.Mesh) m.geometry.dispose()});
    obj.removeFromParent();
  }
  for (const m of old.materials) {
    let used=false;
    root.traverse(o=>{if(o instanceof T.Mesh && o.material===m) used=true});
    if (!used) m.dispose();
  }
  // Use a local finish for the two inherited castings. Vertex colour and
  // source recipes are retained and the material is exclusive to this build.
  for(const m of old.materials) if(root.children.some(g=>(g.children[0] as T.Mesh).material===m)) {
    m.color.setHex(0x627385);
    m.metalness=.78;
    m.roughness=.38;
    m.name="drive.linkage";
  }
  knuckle(s,root,width);
  cage(s,root,ring,road);
  return root;
}

export function tensioner(s:Solids,width:number) {
  const root=new T.Group(), p=v(-1.33,.8,.139), t=v(-1.22,.64,Z);
  const fixed=joint(root,"drive.single.fixed",p);
  const a=joint(root,"drive.single.arm",p), d=local(t,p);
  // Locate the hanger on the outboard dropout face. Keep the pulley
  // datum and bridge the resulting offset at the tensioner pivot.
  const cx=REAR_X-p.x, cy=AXLE_Y-p.y;
  const mounting=stadiumShape([cx,cy],.026,[0,0],.018);
  const seat=width+.024;
  hole(mounting,.0225,cx,cy);
  hole(mounting,.008);
  s.plate(fixed,"hanger",mounting,.01,"oxide",v(0,0,seat+.005-p.z));
  s.ring(fixed,"bushing",.0115,.008,-.046,-.011,"satin");
  s.ring(fixed,"flange",.016,.008,-.049,-.046,"satin");
  s.ring(fixed,"seat",.014,.008,-.001,.002,"steel");
  s.screw(fixed,"drive.single.pivot",v(0,0,.002),.048,zAxis,.006);
  const arm=stadiumShape([0,0],.020,[d.x,d.y],.018);
  hole(arm,.013);
  hole(arm,.007,d.x,d.y);
  s.plate(a,"swing",arm,.014,"body",v(0,0,-.038),.001);
  // Raised face of the formed arm, around an uninterrupted pivot bore.
  const spine=stadiumShape([d.x*.16,d.y*.16],.013,[d.x*.87,d.y*.87],.008);
  s.plate(a,"pressing",spine,.004,"oxide",v(0,0,-.029),.0009);
  const spring=[];
  for(let i=0;i<=96;i++) {
    const angle=i*tau*4/96;
    spring.push(v(.016*Math.cos(angle),.016*Math.sin(angle),-.029+i*.016/96));
  }
  s.mesh(a,"spring",new T.TubeGeometry(new T.CatmullRomCurve3(spring),s.fine?96:48,.0016,s.fine?8:5,false),"satin");
  const carry=joint(a,"drive.single.carrier",d);
  s.ring(carry,"extension",.012,.0069,.0175,.028,"oxide");
  s.ring(carry,"end-cap",.011,0,.042,.046,"satin",.00075);
  for(const side of [-1,1]) {
    const disc=discShape(.055,.007);
    for(let i=0;i<5;i++) {
      const h=slotPath(.017,.008);
      const angle=tau*i/5;
      const path=new T.Path(h.getPoints(s.fine?16:6).map(pt=>pt.add(new T.Vector2(0,.038))
        .rotateAround(new T.Vector2(),angle)));
      path.closePath();
      disc.holes.push(path);
    }
    s.plate(carry,"guard"+side,disc,.005,"body",v(0,0,side*.012));
  }
  wheel(s,a,"drive.single.pulley",d,toothSeats(32,true)[2],true);
  s.ring(fixed,"hanger-stub",.012,.007,.002,seat-p.z,"satin");
  return root;
}
