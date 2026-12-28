import {checked,openProject,planKey,starting,saveProject} from "../design/project";
import {autoSize,type Design} from "../design/geometry";
import {nearest} from "../design/analysis";
import {quick,stockRings,type Plan} from "../equipment/plans";
import type {TestBike} from "../runtime";
import {refit} from "./rebuild";
import {bikeSetup,mountedWorld,planOf} from "./portable";
import {checkedState,type State} from "./state";
import {remove,safeRead,safeWrite} from "./storage";

type Work={from:Plan;to:Plan;stock:Design};
type Card={name:string;time:number;drawing:Design;state:State};
const ticket=(p:Plan)=>"BikeHelper/refit/v1/"+p.family;
const bench=(p:Plan)=>planKey(p).replace("/draw/v1/","/bench/v1/");
const qr=(p:Plan)=>p.slots["slot.wheelset"]===quick;
function read(plan:Plan){
  try{
    const v=JSON.parse(safeRead(ticket(plan))??"null") as Work|null;
    if(!v||!planOf(v.from)||!planOf(v.to)||v.from.family!==plan.family||planKey(v.to)!==planKey(plan))return;
    if(!checked(v.stock,qr(v.from),stockRings(v.from.slots)))return;
    return v;
  }catch{return}
}
// A fitting session can emit hundreds of slider updates. Only the last
// one is applied to the machine, with its original snapshot as the base.
export function changing(b:TestBike,next:Plan){
  const current=b.config.plan!;
  if(b.config.scoped||current.family!==next.family||planKey(current)===planKey(next))return;
  const pending=read(current);
  const from=pending?.from??current,stock=pending?.stock??starting(b);
  if(planKey(from)===planKey(next)){remove(ticket(next));return}
  if(!safeRead(bench(from))&&!safeRead(planKey(from)))return;
  safeWrite(ticket(next),JSON.stringify({from,to:next,stock}));
}

function update(d:Design,stock:Design,previous:Design,changed:Set<string>,plan:Plan){
  const draft={...d,cogs:d.cogs.slice()};
  if(changed.has("slot.wheelset")){
    draft.rim=stock.rim;draft.width=stock.width;draft.depth=stock.depth;
  }
  if(changed.has("slot.fork"))draft.suspension=stock.suspension;
  if(changed.has("slot.drivetrain_rear"))draft.cogs=stock.cogs.slice();
  if(changed.has("slot.drivetrain_front"))draft.ring=stock.ring;
  if(stock.rack!==previous.rack)draft.rack=stock.rack;
  for(const k of ["rackX","rackY","load","balance","frontLoad"] as const)
    if(stock[k]!==previous[k])draft[k]=stock[k];
  return autoSize(draft,qr(plan),stockRings(plan.slots));
}
function saved(plan:Plan){
  try{return JSON.parse(safeRead(bench(plan))??"null") as {current?:Card;cards?:Card[]}|null}
  catch{return null}
}
export function finishRefit(b:TestBike,stock:Design){
  if(b.config.scoped)return;
  const plan=b.config.plan!,work=read(plan);
  if(!work)return;
  const {from,stock:previous}=work;
  const edits=new Set(Object.keys(plan.slots).filter(k=>from.slots[k]!==plan.slots[k]));
  const source=openProject(planKey(from),previous,qr(from),stockRings(from.slots)),target=openProject(planKey(plan),stock,qr(plan),stockRings(plan.slots));
  const original=saved(from),other=saved(plan);
  const drawing=update(source.draft,stock,previous,edits,plan);
  const before=mountedWorld(from,source.draft,bikeSetup(from));
  const w=mountedWorld(plan,drawing,b.config.s);
  const old=checkedState(before,original?.current?.state);
  if(original?.current&&!old)return;
  const recover=old&&checkedState(w,refit(before,w,old,nearest(drawing,source.draft.cogs[old.gear]),edits));
  if(old&&!recover)return;
  if(recover){
    const cards:Card[]=[];
    const add=(v:Card,prior:boolean)=>{
      const d=checked(v?.drawing,qr(prior?from:plan),stockRings((prior?from:plan).slots));
      if(!d||typeof v.name!=="string"||!Number.isFinite(v.time)||cards.length>=10)return;
      const a=prior?mountedWorld(from,d,bikeSetup(from)):mountedWorld(plan,d,b.config.s);
      const s=checkedState(a,v.state);
      if(!s)return;
      const next=prior?update(d,stock,previous,edits,plan):d;
      const z=mountedWorld(plan,next,b.config.s);
      const value=prior?checkedState(z,refit(a,z,s,nearest(next,d.cogs[s.gear]),edits)):s;
      if(!value||cards.some(c=>c.name===v.name&&c.time===v.time))return;
      cards.push({name:v.name.slice(0,26),time:v.time,drawing:next,state:value});
    };
    if(Array.isArray(other?.cards))for(const c of other.cards)add(c,false);
    if(other?.current&&JSON.stringify(other.current.state)!==JSON.stringify(recover))
      add({...other.current,name:"换装前的配置",time:Date.now()},false);
    if(Array.isArray(original?.cards))for(const c of original.cards)add(c,true);
    safeWrite(bench(plan),JSON.stringify({current:{drawing,state:recover},cards}));
  }
  const copies=target.copies.slice();
  for(const item of source.copies){
    const next={name:item.name,drawing:update(item.drawing,stock,previous,edits,plan)};
    if(!copies.some(v=>v.name===next.name&&JSON.stringify(v.drawing)===JSON.stringify(next.drawing)))copies.push(next);
  }
  saveProject(planKey(plan),{draft:drawing,copies:copies.slice(0,12)});
  remove(ticket(plan));
}
