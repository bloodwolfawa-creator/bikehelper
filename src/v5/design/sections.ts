import {cassettePack} from "./gearStack";
import {blade} from "./cassette";
import {pedalSection} from "../sandbox/platform";
import {headSection} from "./headset";
import {race} from "./race";
import {hub} from "./floating";
import {frontSection,rigidSection,rearSection} from "./forkSection";
import {fluidSection} from "./fluidSection";
import {cableSection} from "./caliper";
import {linkSize,plateProfile} from "../garage/chainShape";
import {Drawing,gun,grey,silver,carbon,gold,sea,fire,tau,type Node,type XYZ} from "./art";
import {roller,type Reading,type Params} from "./mechanisms";
import {gearR,type Cut} from "./geometry";
import type {TestBike} from "../runtime";

export type Callout={name:string;node:Node;point:XYZ;x:number;y:number};
type Driver=(t:number,p:Params)=>{state:string;readings:Reading[]};
export class Section extends Drawing{
  labels:Callout[]=[];
  update:Driver;
  width=235;
  height=226;
  focus:XYZ=[0,0,0];
  yaw=-.27;
  elevation=.16;
  constructor(b:TestBike,key:Cut,p:Params,cogs:number[]){
    super(b);
    this.root.position.set(0,0,0);
    this.finishes();
    this.update=key==="hub"?hub(this):key==="brake"?(p.cable?cableSection(this):fluidSection(this)):key==="shock"?(p.fork==="rigid"?rigidSection(this,p):p.fork?frontSection(this,p.fork==="coil"):rearSection(this)):
      key==="bearing"?(p.headset?headSection(this,p.headset):p.pedal?pedalSection(this):race(this)):chain(this,p.cog,cogs);
  }
  tag(name:string,node:Node,point:XYZ,x:number,y:number){this.labels.push({name,node,point,x,y})}
}

function chain(m:Section,n:number,cogs:number[]):Driver{
  const speeds=cogs.length;
  const dim=linkSize(speeds),bushed=speeds===1;
  const r=gearR(n),root=m.root;
  m.width=Math.min(154,Math.max(109,2.45*r));m.height=Math.min(123,Math.max(83,r*2.35));
  m.yaw=-.18;m.elevation=.2;m.focus=[-1,Math.max(0,r-m.height*.29),2];
  const gear=m.group(root,0,0,0,"sprocket");
  const f=cassettePack(cogs);
  blade(m,gear,gun,n,f,f.trail&&cogs[0]===n);
  const end=13+Math.ceil(n/2);
  const pieces=Array.from({length:13+end},(_,k)=>{
    const pin=m.group(root),rollerMesh=m.washer(pin,grey,[0,0,0],3.76,2.57,dim.roller,26);
    const rivet=m.group(pin);
    m.disk(rivet,gold,[0,0,0],1.84,dim.pin,18);
    for(const sign of [-1,1])m.disk(rivet,gun,[0,0,sign*dim.pin*.5],1.05,.09,16);
    const bushing=bushed?m.washer(pin,carbon,[0,0,0],2.5,1.91,dim.inside+dim.wall,22):undefined;
    const plates=[-1,1].map(side=>{
      const item=m.group(pin);
      m.shape(item,silver,[6.35,0,0],plateProfile(),dim.wall,.055,[[-6.35,0,1.91],[6.35,0,1.91]]);
      const shoulder=m.group(item);shoulder.name="formedShoulders";
      const length=dim.inside/2-.09;
      if(!bushed)for(const x of [0,12.7])
        m.washer(shoulder,grey,[x,0,-side*(dim.wall+length)/2],2.48,1.91,length,22);
      return {item,shoulder};
    });
    return {pin,rollerMesh,rivet,bushing,plates};
  });
  const arrow=m.arrow(root,fire,-38,r+10,7,0,29,1.6);
  const contact=m.arrow(root,sea,0,0,7,0,15,1.3);
  m.tag("销轴",pieces[11].rivet,[0,0,dim.pin*.5],-.86,-.69);
  m.tag("滚子",pieces[13].pin,[0,0,dim.inside*.5],.83,-.76);
  m.tag("齿片",root,[0,r-5.25,f.width/2],.9,.62);
  m.tag(bushed?"内链板":"内板与凸肩",pieces[10].plates[1].item,[6.35,-2,0],-.86,.54);
  return (t,p)=>{
    const f=roller(t,p);
    gear.rotation.z=Math.PI/2-f.turn*tau/n;
    const alpha=p.split*.01;
    for(let k=0;k<pieces.length;k++){
      const {pin,rollerMesh,rivet,bushing,plates}=pieces[k],i=k-13;
      const pos=f.at(i),next=f.at(i+1);
      pin.position.set(...pos,0);pin.rotation.z=Math.atan2(next[1]-pos[1],next[0]-pos[0]);
      rollerMesh.rotation.z=-f.turn*1.53;
      rivet.position.z=alpha*27;
      if(bushing)bushing.position.z=alpha*4;
      const outer=!!((k+Math.floor(f.turn))%2);
      plates.forEach(({item:v,shoulder},j)=>{
        v.scale.x=f.elongated/12.7;
        const side=j?1:-1;
        v.position.z=side*((outer?dim.outer:dim.inner)+(outer?17:8)*alpha);
        shoulder.visible=!outer;
        v.visible=!j||alpha>.03||i< -3||i>2;
        if(!outer&&i>=-4&&i<=-2)m.labels[3].node=v;
      });
    }
    arrow.visible=contact.visible=p.arrows&&p.force>0;
    arrow.scale.x=.34+p.force*.00078;
    contact.position.set(...f.at(1),7);
    contact.rotation.z=f.angle-tau/n;
    return f;
  };
}
