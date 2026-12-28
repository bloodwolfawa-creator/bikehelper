import {Axis3D,Bandage,Droplet,Gauge,Hand,Milk,ScanLine,SlidersHorizontal,SprayCan,Syringe,Thermometer,Nut,Wind} from "lucide-react";
import {tools,type Tool} from "./kit";

export function ToolIcon({id}:{id:Tool}){
  const {shape}=tools[id];
  if(id==="hand")return <Hand/>;
  if(id==="gauge")return <Gauge/>;
  if(id==="oil")return <Droplet/>;
  if(id==="wash")return <SprayCan/>;
  if(id==="sealant")return <Milk/>;
  if(id==="leakTest")return <Wind/>;
  if(id==="grease")return <Syringe/>;
  if(id==="thermometer")return <Thermometer/>;
  if(id==="patch")return <Bandage/>;
  if(id==="hangerGauge")return <Axis3D/>;
  if(id==="insert")return <Nut/>;
  if(id==="tension")return <SlidersHorizontal/>;
  if(id==="chainGauge")return <ScanLine/>;
  const path=({
    hex:"M5 11v25h30M5 31h29",
    star:"M5 18v17h30M1 9l3 2 3-2v4l3 2-3 2v3l-3-2-3 2v-4l-2-1 2-2z",
    wrench:"M4 2l6 6 5-5-4-3m4 3c4 4 3 8 2 10l18 18q1 6-5 5L12 18Q1 19 2 5l2-3z",
    torque:"M9 10l11 10M5 7a5 5 0 1 0 1-1M21 17l16 16-5 5-16-16z",
    driver:"M3 3l16 16m-4 2 7-6 13 13q5 5 0 8t-8-1zM20 20l11 11",
    nipple:"M6 8h9v9h8V8h10v23H6zM17 31v-6h7v6",
    socket:"M7 4h23l3 8-2 19q-12 6-24 0L5 12zM6 12h26M7 7h24M11 15v8m5-8v8m6-8v8m5-8v8",
    whip:"M7 31c-8-16 5-30 15-26m2 0q6 1 8 5M6 31h29v6H7zM4 24l5-2m-5-6 5 1m-2-8 4 3m3-8 2 5",
    cutters:"M13 3q-7 0-5 9l18 21q5 5 7 1L19 15Q17 9 23 4Q27 1 29 7L13 30Q9 38 5 34l12-20Q12 11 13 3zm5 8h1",
    hoseTool:"M4 9h13V5h9v5l10 1v7H4zM13 19l-4 16h5l5-16m6 0l7 15M24 6v11",
    pliers:"M12 4l-2 8 21 24M26 4l3 8L7 36m13-16h-1M4 34l7-11m23 11-7-11",
    breaker:"M5 7h28v27h-23V21h11v5h6V13H6zM2 20h16M4 14v13",
    caliper:"M3 9h34v6H3zM6 3v28l5-8v-9m9-11v28l-4-8V11m7 0v3m5-3v3m5-3v3",
    bb:"M4 17h31l-2 17H6L4 17zM4 17V8h31v9M6 10v6m5-6v6m5-6v6m6-6v6m6-6v6m5-6v6",
    preload:"M5 21a14 14 0 1 0 28 0a14 14 0 1 0-28 0M13 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0M6 21h7m6-14v8m6 6h8m-14 6v7",
    puller:"M19 4v31M10 6h18M4 27h30m-25 0v8h4m17-8v8h-4M7 16h25v4H7z",
    pullBolt:"M7 7h25m-13-4v30l6-9-10-4 10-4-10-4",
    press:"M19 4v33M3 13h32v5H3zM3 28h32v5H3zM10 5h18",
    bleed:"M6 34L27 13m-19 12 16-16 6 6-16 17zM24 4l11 11m-4-5 5-5m-4-2 6 6"
  } as Partial<Record<Tool,string>>)[id]??(shape==="pump"?"M4 3h19M14 4v9M9 13h10v20H9zM5 35h18M18 30C37 48 36 23 33 17l-3-2v-4h5":"M6 3l9 3 21 26-4 4-26-23zM11 9l4 5");
  const accent=shape==="pump"?"M14 18v10":id==="wrench"||id==="driver"||id==="torque"?"M22 22l9 9":id==="hex"||id==="whip"?"M15 33h17":id==="socket"?"M10 29h18":"";
  return <svg viewBox="-3 -3 46 46" fill="none" stroke="currentColor" strokeWidth={2.35} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={path}/>{accent&&<path d={accent} stroke="var(--accent,#42dec9)" strokeWidth={3}/>}
  </svg>;
}
