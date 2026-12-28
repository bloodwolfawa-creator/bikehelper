import {CubicBezierCurve3,Vector3} from "three";
import {along,linkage,plus,stays} from "./geometry";
import {black,carbon,dark,gold,grey,gun,silver,xyz,type Node,type XYZ} from "./art";
import {aim} from "../sandbox/fasteners";
import {entry,followLine,leads,neutral,sideOfLine,startAt,type Harness,type Lead} from "../sandbox/routing";
import type {Bicycle} from "./bicycle";

const standard=neutral();
const zero:XYZ=[0,0,0];
const Z=new Vector3(0,0,1);

// A flare bears on the cut face. The insert goes inside the hose;
// neither the olive nor the threaded compression nut is part of it.
export function insert(m:Bicycle,end:Node){
  const lip=m.group(end);
  m.washer(lip,gold,[0,0,.49],2.53,.89,.98,24);
  m.washer(lip,gold,[0,0,-3.65],1.33,.8,7.3,20);
  m.washer(end,grey,[0,0,-.32],2.46,1.24,.61,22);
  return lip;
}

// Runs that flex with the handlebar, fork, swingarm or shifting linkage
// live in bike coordinates. The guide and the inner wire have different
// parents, and every endpoint is recomputed from its actual fixing.
export class Loom{
  private choices=standard;
  private steer=0;
  readonly tips=new Map<Lead,Node>();
  private sockets=new Map<Lead,{point:XYZ;seal:Node}>();
  private arcs=new Map<Lead,{frame:Node;curve:CubicBezierCurve3}>();
  constructor(private m:Bicycle){
    const {g,d,bars,drive}=m,frame=m.items.get("frame")!,rail=m.items.get("forkMount")!;
    const swing=m.items.get("swing")!,link=d.suspension==="full"?linkage(d,g).home.joint:along(g.bb,g.tube,.86);
    const lower=stays(d,g,link).lower;
    const rigid=d.suspension==="rigid";
    for(const id of leads){
      const front=id==="frontHose",shift=id.endsWith("Cable"),fd=id==="fdCable",hand=sideOfLine(id);
      if(shift&&d.cogs.length===1||fd&&!drive.fd)continue;
      const line=m.items.get(id)??m.group(m.root,0,0,0,id);
      const color=shift?gun:black,r=shift?2.05:2.55;
      const tip=m.group(line);tip.name="loose.end";this.tips.set(id,tip);
      const wheel=front?m.frontWheel:m.rearWheel;
      const shoulder=!shift&&!wheel.cable?insert(m,tip):undefined;
      const axis=new Vector3();
      // Capture the last cross-section in the same coordinates as the
      // swept mesh, including the actual angle at which it meets the stop.
      const terminal=(at:Vector3[])=>{
        tip.position.copy(at[3]);
        tip.quaternion.setFromUnitVectors(Z,axis.subVectors(at[3],at[2]).normalize());
        if(shoulder)shoulder.visible=this.choices[id].fitted;
      };
      const guide=front?rail:frame;
      const point=entry(d,g,id,standard[id].cross);
      const seal=m.group(guide,...point);
      this.sockets.set(id,{point,seal});
      if(front){
        m.rod(seal,carbon,[0,0,0],[rigid?8:0,0,-wheel.spec.shoulder-point[2]],5);
        m.rod(seal,gun,[-4.7,-5,rigid?2.4:0],[4.7,5,rigid?-2.4:0],4.6,12);
        m.rod(seal,grey,[0,1,-4],[1,1,-6],2.7,6);
      }else{
        const plate=m.box(seal,dark,[-4,-3,-6],[17,9,10],3,g.incline);
        plate.scale.z=1.15;
        m.rod(seal,gun,[0,0,2],[-4,-4,-9],4.8,12);
        m.disk(seal,silver,[-7,-5,-.2],2.1,2.2,8);
      }
      const a=startAt(d,id);
      if(d.bars==="drop"){
        // The run under the tape is attached to the bar, from the hood to
        // the tape termination. No unsupported adjuster under a drop.
        const u=hand*d.bar*.5;
        const mount=m.group(bars.handle);mount.userData.part=id;
        m.path(mount,color,r,[61,-8,u],[32,-12,u*.93],[12,shift?-14:-10,u*.74],[3,-14,hand*104],a);
      }
      const curve=new CubicBezierCurve3();
      this.arcs.set(id,{frame:line,curve});
      let rev=NaN,feed=NaN,cross=false;
      m.hose(line,color,r,bars.handle,a,zero,guide,point,zero,p=>{
        const choice=this.choices[id];
        if(rev===this.steer&&feed===choice.feed&&cross===choice.cross&&
          p[0].distanceToSquared(curve.v0)<1e-10&&p[3].distanceToSquared(curve.v3)<1e-10){
          p[1].copy(curve.v1);p[2].copy(curve.v2);return;
        }
        rev=this.steer;feed=choice.feed;cross=choice.cross;
        followLine(d,id,choice,this.steer,0,p);
        curve.v0.copy(p[0]);curve.v1.copy(p[1]);curve.v2.copy(p[2]);curve.v3.copy(p[3]);
      });

      // A mechanical stop stays with its casting. The inner cable alone
      // continues to the lever arm. A hydraulic hose ends at the union.
      const tail=shift?wheel.port:m.group(wheel.port);
      const end:XYZ=wheel.cable?[0,-3,0]:[6,0,0];
      const into:XYZ=wheel.cable?[0,-47,-4]:[28,-13,-11];
      if(!shift){
        m.ports.push(tail);
        if(wheel.pinch){
          const bind=m.stay(line,silver,zero,[0,1,0],.82,10);
          const start=m.pin(line,tail,[0,0,0]),bolt=m.pin(line,wheel.pinch,[3,0,-1]);
          const endTip=m.stay(line,grey,zero,[0,1,0],1.3,9),tip=new Vector3();
          m.follow(()=>{
            const a=start(),b=bolt(),unit=tip.subVectors(b,a).normalize();
            const extra=tail.position.lengthSq()>0?26:Math.max(8,71-a.distanceTo(b));
            const before=tail.position.lengthSq()>0?a.clone().addScaledVector(unit,37):b;
            const to=before.clone().addScaledVector(unit,extra);
            bind(a.toArray(),to.toArray());
            endTip(to.toArray(),to.addScaledVector(unit,-6).toArray());
          });
        }
      }
      if(front){
        // Route down the outside of the moving left leg. The last bend
        // approaches the caliper behind the leg, outside the disc's plane.
        const guide2:XYZ=[point[0]*.52-6,point[1]*.52,point[2]-2];
        m.rod(rail,black,guide2,[guide2[0]+5,guide2[1],-wheel.spec.shoulder],4.2);
        m.hose(line,color,r,rail,point,[-32,-34,rigid?16:0],rail,guide2,[-16,38,2]);
        m.hose(line,color,r,rail,guide2,[16,-38,-2],tail,end,wheel.cable?into:[21,-33,-26],terminal);
        continue;
      }
      const exit:XYZ=fd?xyz(plus(g.bb,[-25,3]),19):xyz(plus(g.bb,[11,21]),shift?21:-21);
      // The inner run is inside the down tube. Keep separate entries in
      // the first few cm, even when multiple cables use the same side.
      const mid=xyz(along(g.bb,g.down,.72),shift?(fd?-6:10):-10);
      m.hose(line,color,r,frame,point,[-16,-22,0],frame,mid,[40,45,0]);
      m.hose(line,color,r,frame,mid,[-103,-121,0],frame,exit,[61,66,-exit[2]*.58],fd?terminal:undefined);
      if(fd){
        m.hose(line,grey,.72,frame,exit,[-8,48,5],drive.fd!.lug,[0,0,4],[2,-23,2]);
        continue;
      }
      const side=shift?1:-1;
      const seat=(i:number):XYZ=>[lower[i][0],lower[i][1],lower[i][2]*side];
      const bend=seat(2),relief=seat(1);
      m.hose(line,color,r,frame,exit,[-17,-18,2*side],swing,bend,[32,-9,-4*side]);
      m.hose(line,color,r,swing,bend,[-37,2,4*side],swing,relief,[45,-8,-3*side]);
      if(shift){
        const out:XYZ=[...along([relief[0],relief[1]],g.rear,.67),78];
        m.hose(line,color,r,swing,relief,[-51,12,9],swing,out,[49,-8,-8]);
        m.rod(swing,black,out,[out[0]+12,out[1],out[2]-7],4);
        aim(drive.knuckle,[-.68,.86,.035]);
        m.hose(line,color,r,swing,out,[-77,12,5],drive.knuckle,[0,0,5],[0,0,88],terminal);
      }else{
        const out:XYZ=[relief[0]-31,relief[1]+9,relief[2]-12];
        m.hose(line,color,r,swing,relief,[-9,3,-1],swing,out,[13,-3,4]);
        m.hose(line,color,r,swing,out,[-54,38,-23],tail,end,wheel.cable?into:[34,-66,-26],terminal);
      }
    }
    this.set();
  }
  set(lines=standard,angle=0){
    this.steer=angle;this.choices=lines;
    for(const [id,{point,seal}] of this.sockets){
      if(id==="frontHose")continue;
      point[2]=sideOfLine(id)*(lines[id].cross?-1:1)*Math.abs(point[2]);
      seal.position.z=point[2];seal.scale.z=Math.sign(point[2]);
    }
  }
  point(id:Lead){
    const a=this.arcs.get(id);
    return a?.frame.localToWorld(a.curve.getPoint(.51));
  }
}
