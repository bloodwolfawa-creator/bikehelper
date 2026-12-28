import {safeRead,safeWrite} from "../sandbox/storage";
import type {TestBike} from "../runtime";
import {offset} from "../equipment/catalog";
import {quick,stockRings,signature,type Plan} from "../equipment/plans";
import {autoSize,colors,datums,fields,parseCogs,presets,validValue,type Design,type Key} from "./geometry";

// A drawing inherits the selected build and fit once. Re-opening it must not
// silently overwrite dimensions when a ride changes gear or the post moves.
export function starting(b:TestBike):Design{
  const {s,fit,plan}=b.config,{kit,slots}=plan!;
  const travel=plan!.family==="长途旅行车",town=plan!.family==="城市通勤车",gravel=s.road&&s.width>=35;
  const load=kit.cargo;
  const front=(load.front??0)+(load.forkLeft??0)+(load.forkRight??0);
  const tail=(load.left??0)+(load.right??0)+(load.deck??0),bags=(load.left??0)+(load.right??0);
  const cogs=b.gear?.options.slice().sort((a,c)=>a-c)??(slots["slot.drivetrain_rear"].includes("single")?[18]:s.road?presets.公路:presets.林道);
  const d:Design={
    head:s.road?gravel?71.5:73.2:s.soft?66:town?71:68,
    seat:s.road?74:s.soft?76:74,reach:s.road?385:town?382:travel?416:450,
    stack:s.road?gravel?579:555:town?657:625,bb:s.road?gravel?286:274:s.soft?341:town?296:321,
    seatTube:s.road?515:452,saddle:fit.saddle,wheelbase:0,
    rim:slots["slot.wheelset"].includes("275")?584:622,depth:s.rim,width:s.width,
    spokes:s.road?24:32,cross:s.road?2:3,bar:s.bar,stem:fit.stem,rise:fit.rise,
    offset:s.road?45:49,crank:fit.crank,ring:s.ring,cogs,links:114,auto:true,
    suspension:s.soft?"full":s.road||s.rigid?"rigid":"front",bars:s.road?"drop":"flat",
    pivotX:-4,pivotY:64,rocker:80,eye:69,mount:75,
    rack:!kit.parts.rack?"none":kit.parts.rack==="beam"?"post":"stay",
    rackX:-25+offset(kit,"deck"),rackY:(s.soft?160:60)+offset(kit,"rack"),
    rackLength:342,anchor:9,load:front+tail,frontLoad:front+tail?100*front/(front+tail):0,
    balance:bags?100*(load.right??0)/bags:50,paint:s.road?colors[1]:town?colors[2]:colors[0],
  };
  const stay=s.road?gravel?430:411:s.soft?454:travel?462:443;
  d.wheelbase=Math.round(stay-datums(d).bb[0]);
  for(const key of Object.keys(fields) as Key[])d[key]=validValue(key,d[key]);
  return autoSize(d,slots["slot.wheelset"]===quick,b.gear?.rings??stockRings(slots));
}

type Copy={name:string;drawing:Design};
export type Project={draft:Design;copies:Copy[]};
export function projectKey(b:TestBike){
  return planKey(b.config.plan!);
}
export function planKey({family,slots,kit}:Plan){
  return "BikeHelper/draw/v1/"+family+"/"+signature(slots)+"/"+JSON.stringify(kit);
}
export function checked(raw:unknown,qr?:boolean,rings?:number[]){
  if(!raw||typeof raw!=="object")return;
  const d=raw as Design;
  if(!["full","front","rigid"].includes(d.suspension)||!["flat","drop"].includes(d.bars)||
    !["none","post","stay"].includes(d.rack)||!colors.includes(d.paint)||typeof d.auto!=="boolean"||
    !Array.isArray(d.cogs)||!d.cogs.every(v=>Number.isInteger(v))||!parseCogs(d.cogs.join(",")))return;
  for(const k of Object.keys(fields) as Key[])if(d[k]!==validValue(k,d[k]))return;
  const values=Object.fromEntries(Object.keys(fields).map(k=>[k,d[k as Key]])) as Record<Key,number>;
  return autoSize({...values,paint:d.paint,auto:d.auto,cogs:d.cogs.slice(),rack:d.rack,bars:d.bars,suspension:d.suspension},qr,rings);
}
export function openProject(key:string,stock:Design,qr?:boolean,rings?:number[]):Project{
  try{
    const data=JSON.parse(safeRead(key)??"null") as Partial<Project>|null;
    const copies:Copy[]=[];
    if(Array.isArray(data?.copies))for(const item of data.copies.slice(0,12)){
      const drawing=checked(item?.drawing,qr,rings);
      if(drawing&&typeof item.name==="string")copies.push({name:item.name.slice(0,26),drawing});
    }
    return {draft:checked(data?.draft,qr,rings)??stock,copies};
  }catch{return {draft:stock,copies:[]}}
}
export function saveProject(key:string,p:Project){
  try{return safeWrite(key,JSON.stringify(p))}catch{return false}
}
