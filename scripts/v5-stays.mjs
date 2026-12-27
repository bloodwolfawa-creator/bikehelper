import {assert,close,sample,sim,specimen} from "./sandbox-kit.mjs";
import {CatmullRomCurve3,Vector3,Line3} from "three";
const {datums,stays,length,along,linkage,linkSpacing,cogZ,tensioner,closedRoute}=sim;
const tube=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p))).getPoints(72);
const line=(a,b)=>Array.from({length:65},(_,i)=>new Vector3(...a).lerp(new Vector3(...b),i/64));
const near=new Vector3();
let count=0;
for(const d of [specimen(false,true),specimen(false,true,56,584),specimen(false,false),specimen(true,false,28)]){
  const soft=d.suspension==="full",g=datums(d),k=linkage(d,g);
  const xt=soft?k.home.joint:along(g.bb,g.tube,.86);
  const {lower,upper,strut}=stays(d,g,xt),z=linkSpacing(d);
  const rods={seat:[tube(upper),soft?11:10],stay:[tube(lower),12]};
  const closeTo={},min={};
  if(soft){
    const {w}=sample({},d);
    for(const id of ["rockerEye","swingEye","leftRockerEye","leftSwingEye"])
      assert.equal(w.bolts.get(id).length,z.bolt);
    rods.strut=[tube(strut),10];
  }
  function compare(key,n,...args){
    if(min[key]===undefined||n<min[key]){min[key]=n;closeTo[key]=args}
  }
  const root=new Vector3(...g.pivot,0),axis=new Vector3(0,0,1);
  for(let mm=0;mm<=(soft?120:0);mm+=5){
    const p=k.sample(mm),ctr=p.x;
    const turn=Math.atan2(g.pivot[1]-ctr[1],g.pivot[0]-ctr[0])-Math.atan2(g.pivot[1]-g.r,g.pivot[0]);
    const items=Object.entries(rods).map(([name,[points,r]])=>[name,points.map(q=>q.clone().sub(root).applyAxisAngle(axis,turn).add(root)),r]);
    if(soft){
      assert(length(g.foot,g.mountSeat)>27+15,"shock eye hidden inside down tube");
      assert(p.shock>k.home.shock*.49+22,"damper sleeve collides with bottom eye");
      close(length(p.joint,p.tip),k.link);
      compare("axles",Math.min(...[g.pivot,g.axis,g.foot,p.eye].map(q=>length(q,ctr)))-g.r-16,mm);
      for(const [pt,pos] of [[p.joint,z.joint],[p.tip,z.tip]]){
        const gap=pos+z.shoulder+5-z.bolt;
        compare("pins",gap-d.width*.5,mm);assert(gap>0);
      }
      items.push(["rocker",line([...p.tip,z.tip],[...g.axis,30]),5]);
      items.push(["link",line([...p.joint,z.joint+z.shoulder],[...p.tip,z.tip+z.shoulder]),5]);
    }
    for(const [name,points,r] of items)for(const q of points){
      const radial=Math.hypot(q.x-ctr[0],q.y-ctr[1]);
      const tube=Math.hypot(radial-(d.rim+d.width)/2,q.z)-d.width/2-r;
      compare("tyre "+name,tube,mm,Math.round(radial));
    }
    for(const [i,teeth] of d.cogs.entries()){
      const {path}=tensioner(d,g,ctr,teeth,cogZ(i,d.cogs.length));
      const route=closedRoute(path);
      const segments=route.slice(1).map((v,i)=>new Line3(new Vector3(...route[i]),new Vector3(...v)));
      for(const [name,points,r] of items)for(const q of points){
        let m=Infinity;
        for(const l of segments)m=Math.min(m,l.closestPointToPoint(q,true,near).distanceToSquared(q));
        compare("chain "+name,Math.sqrt(m)-r-5.2,mm,teeth,...q.toArray().map(Math.round));
      }
      count++;
    }
  }
  for(const [key,n] of Object.entries(min))assert(n>.5,[d.rim,d.suspension,key,n,...closeTo[key]].join(" "));
  console.log(d.rim,d.suspension,d.bars,"minimum modelled clearance (mm)",Math.min(...Object.values(min)).toFixed(2));
}
console.log(count,"poses tested");
