import {isLead,neutral} from "./routing";
import {blankBolt,service,type Spare} from "./life";
import {sideOf} from "./kit";
import {boltIn,checkedState,fresh,parked,type State,type World} from "./state";
import {report,fault} from "./contact";

// A part in the bin is a piece of hardware with its own condition.
// Position, hose pressure, preload and alignment belong to the seat.
// Installed screws are keyed by metal identity even after switching holes.
function piece(w:World,s:State,key:string){
  const id=boltIn(s,key),p=w.parts.get(id),side=sideOf(id);
  if(!p)return;
  const l=s.life,c=l[side],q=s[side];
  const values:number[]=[],write:((n:number)=>void)[]=[];
  const take=(value:number,change:(n:number)=>void)=>{values.push(value);write.push(change)};
  const bolt=w.bolts.get(id);
  let spec=p.size??"";
  if(bolt){
    const v=l.bolts[id]??blankBolt();
    for(const k of ["thread","socket","lubed"] as const)take(v[k],n=>{v[k]=n;l.bolts[id]=v});
    spec=bolt.diameter+" × "+bolt.pitch.toFixed(2)+" · "+bolt.length+" mm";
  }
  if(id==="chain"){
    for(const k of ["film","dirt","stretch"] as const)take(l[k],n=>{l[k]=n});
    take(+s.cut,n=>{s.cut=!!n});
    spec=w.d.links+" 节 · "+w.d.cogs.length+" 速";
  }
  if(id==="hanger")take(s.hanger+12,n=>{s.hanger=n-12});
  if(id==="cassette"||id==="carrier"||/^cog\d+$/.test(id)){
    const loose=w.outer.filter(k=>k.startsWith("cog")).length;
    const match=(i:number)=>id==="cassette"||id==="carrier"&&i>=loose||id==="cog"+i;
    l.sprockets.forEach((v,i)=>{if(match(i))take(v,n=>{l.sprockets[i]=n})});
    spec=w.d.cogs.filter((_,i)=>match(i)).join("/")+" T · "+w.d.cogs.length+" 速";
  }
  if(id==="chainring"||id==="innerRing"){
    const k=Number(id==="innerRing");take(l.rings[k],n=>{l.rings[k]=n});
  }
  if(id==="upperRace"||id==="lowerRace"||id==="leftCup"||id==="rightCup"||id==="driver")
    take(l[id],n=>{l[id]=n});
  if(isLead(id)){
    const q=s.lines[id];
    take(q.trim,n=>{q.trim=n;q.feed=-n||0;q.cross=neutral()[id].cross});
    take(+q.fitted,n=>{q.fitted=!!n});
    spec=id.endsWith("Hose")?(w.build.mechanical?"机械制动外管":"液压油管"):"变速线组";
  }
  if(id==="shiftCable")take(l.cable,n=>{l.cable=n});
  if(id===side+"Tube"){
    take(c.patches,n=>{c.patches=n});take(q.leak,n=>{q.leak=n});
    spec=w.d.width+"–"+w.d.rim;
  }
  if(id===side+"Tyre"){
    take(c.tread,n=>{c.tread=n});take(c.tear,n=>{c.tear=n});
    if(w.build.sealed)take(q.leak,n=>{q.leak=n});
    spec+=" · "+(w.build.sealed?"真空":"有内胎");
  }
  if(id===side+"Hose"&&w.build.mechanical)take(c.cable,n=>{c.cable=n});
  if(id===side+"Rotor"){
    for(const k of ["rotor","rotorOil","temperature","heatMark"] as const)take(c[k],n=>{c[k]=n});
  }
  if(id===side+"Pads"){
    spec=w.build.mechanical?"机械片组":"液压片组";
    for(const k of ["inboard","outboard","padOil"] as const)take(c[k],n=>{c[k]=n});
  }
  if(id===side+"BearingL")take(c.bearingL,n=>{c.bearingL=n});
  if(id===side+"BearingR")take(c.bearingR,n=>{c.bearingR=n});
  if(id==="lowers"||id==="shock"){
    const wear=id==="lowers"?l.front:l.rear;
    take(wear.seal,n=>{wear.seal=n});
  }
  if(!values.length)return;
  const item:Spare={id,spec,values};
  return {item,read:(source:Spare)=>{
    if(source.values.length!==values.length||!compatible(item,source))return false;
    write.forEach((fn,i)=>fn(source.values[i]));
    return true;
  }};
}
export const describe=(w:World,s:State,key:string)=>piece(w,s,key)?.item;
export function compatible(a:Spare,b:Spare){
  const family=(id:string)=>id.replace(/^(front|rear)(Tyre|Tube|Pads|Rotor)$/,"$2");
  return a.spec===b.spec&&family(a.id)===family(b.id)&&a.values.length===b.values.length;
}
export function inspectSpare(w:World,item:Spare){
  const state=fresh(w);
  return piece(w,state,item.id)?.read(item)&&checkedState(w,state)?state:undefined;
}
export function replacePart(w:World,s:State,key:string,index=-1){
  if(!parked(s,key))return fault("受力接口仍在车上，不能交换这件零件。");
  const slot=piece(w,s,key);
  if(!slot)return fault("这件总成没有可交换的易损件。");
  const l=s.life,{item}=slot,side=sideOf(item.id);
  if(item.id==="cassette"&&w.outer.some(i=>parked(s,i)))return fault("片组有散件还在盘里。");
  if(item.id===side+"Pads"&&["Inboard","Outboard","PadSpring"].some(id=>parked(s,side+id)))
    return fault("片簧和两块来令片还没有组成一副。");
  const next=index<0?describe(w,fresh(w),item.id):l.bin[index];
  if(!next||!compatible(item,next))return fault("备件规格或接合面不匹配。");
  if(index<0&&l.bin.length>=32)return fault("旧件盒已满，零件仍在盘中。");
  if(index<0&&item.values.every((v,i)=>v===next.values[i]))return report("盘中零件与同规格新件的状态一致。","measure");
  const copy=structuredClone(s);
  if(!piece(w,copy,key)!.read(next)||!checkedState(w,copy))return fault("备件记录异常，零件保持原状。");
  slot.read(next);
  if(index>=0)l.bin.splice(index,1);
  l.bin.unshift(item);
  const name=w.parts.get(item.id)!.name;
  service(l,index<0?"取用新件":"取回旧件",name);
  return report(name+(index<0?" · 新件在盘中":" · 旧件在盘中"),"seat");
}
