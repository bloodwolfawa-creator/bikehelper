import {Hand} from "lucide-react";
import type {Tool} from "./model";
const steel="#a9bfc8",shine="#e0ebef",edge="#183848",grip="#12a399",gold="#ffb649";
export function ToolIcon({tool:t}:{tool:Tool}){
  if(t==="hand")return <Hand className="mc-icon"/>;
  const socket=t==="socket"||t==="free"||t==="cap";
  return <svg className="mc-icon" viewBox="0 0 80 40" stroke={edge} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" fill="none" aria-hidden="true">
    {socket?<g transform="translate(18 0)">
      <path fill={t==="free"?gold:steel} d="M5 10v15l3 8 14 5 14-5 3-8V10"/>
      <ellipse cx="22" cy="10" rx="17" ry="7" fill={shine}/>
      <ellipse cx="22" cy="10" rx="10" ry="4" fill={edge}/>
      <path d="M6 21q15 11 32 0M10 15v8m6-6v8m6-8v9m6-10v9m6-11v9"/>
    </g>:t==="hex"?<><path d="M11 9v18h57" stroke={steel} strokeWidth="7"/><rect x="34" y="21" width="36" height="12" rx="4" fill={grip}/></>:
    t==="whip"?<><path d="M15 11h54" stroke={steel} strokeWidth="6"/>
      <rect x="36" y="6" width="36" height="10" rx="3" fill={grip}/>
      <path d="M19 11C-2 23 15 44 40 27" stroke={shine} strokeWidth="6"/><path d="M19 11C-2 23 15 44 40 27" strokeDasharray="2 5" strokeWidth="3"/></>:
    t==="wrench"||t==="torque"?<g transform="rotate(-16 40 20)">
      <path d="M18 20h51" stroke={steel} strokeWidth="7"/>
      {t==="wrench"?<path d="m10 9 15 3v16l-15 3v-6h9V15h-9Z" fill={steel}/>:<><circle cx="15" cy="20" r="10" fill={steel}/><circle cx="15" cy="20" r="4" fill={edge}/></>}
      <rect x="39" y="14" width="32" height="12" rx="4" fill={t==="wrench"?gold:grip}/><path d="M44 16v8m4-8v8m4-8v8"/>
    </g>:t==="tweezer"||t==="link"||t==="cable"?<><path d="M16 11l17 10-17 9m0-19-5 2m5 17-5-2" stroke={steel} strokeWidth="5"/>
      <path d="m65 8-32 13 32 12" stroke={grip} strokeWidth="7"/><circle cx="33" cy="21" r="5" fill={steel}/></>:
    t==="air"||t==="pump"?<><path d="M8 20h62M9 11v18M65 20v12q9 7 10-9" stroke={steel} strokeWidth="4"/>
      <rect x="28" y="13" width="38" height="14" rx="5" fill={grip}/>{t==="air"&&<circle cx="55" cy="13" r="10" fill={shine}/>}</>:
    t==="cross"||t==="lever"||t==="spoke"?<g transform="rotate(-21 40 20)"><path d="M10 20h50" stroke={steel} strokeWidth="6"/>
      <rect x="42" y="13" width="30" height="14" rx="5" fill={t==="lever"?gold:grip}/><path d="M10 17v6" stroke={shine} strokeWidth="5"/></g>:
    t==="ruler"?<><rect x="8" y="12" width="64" height="18" rx="3" fill={steel}/><path d="M15 12v10m7-10v6m7-6v10m7-10v6m7-6v10m7-10v6m7-6v10m7-10v6"/></>:
    t==="tube"||t==="tape"||t==="strap"?<><ellipse cx="40" cy="21" rx="26" ry="13" stroke={t==="tube"?steel:gold} strokeWidth="8"/>
      <path d="M17 15v13"/></>:t==="newLink"||t==="pin"?<g transform="rotate(-20 40 20)"><rect x="13" y="11" width="54" height="18" rx="9" fill={gold}/><circle cx="23" cy="20" r="5" fill={edge}/><circle cx="57" cy="20" r="5" fill={edge}/></g>:
      <g transform="rotate(-12 40 20)"><rect x="16" y="8" width="48" height="25" rx="5" fill={t==="block"?"#ed6145":t==="patch"?gold:grip}/>
        <path d="M23 14h26M23 19h31" stroke={shine}/></g>}
  </svg>;
}
