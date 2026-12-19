import {useEffect,useState,type CSSProperties} from "react";
import {CloudFog,Focus,Maximize2,Minimize2,Sun,Sunset} from "lucide-react";
import {skies,type Light} from "./horizon";
import {routes,type Route} from "../physics";
import type {TestBike} from "../runtime";

export function fill(v:number,min=0,max=100){
  return {"--fill":Math.max(0,Math.min(100,(v-min)*100/(max-min)))+"%"} as CSSProperties;
}
const sceneKeys={morning:Sun,amber:Sunset,cloud:CloudFog};
export function Daylight({b}:{b:TestBike}){
  const road=b.road!;
  return <div className="v5-daylight" aria-label="沿途光线">
    {(Object.keys(skies) as Light[]).map(k=>{
      const Icon=sceneKeys[k];
      return <button key={k} disabled={b.s.wet} title={b.s.wet?"湿路采用阴天光线":skies[k]}
        aria-pressed={(b.s.wet?"cloud":road.light)===k} onClick={()=>{
          road.light=k;b.draw();b.publish();
        }}><Icon/>{skies[k]}</button>;
    })}
  </div>;
}
export function Scenic({b}:{b:TestBike}){
  const [active,set]=useState(false);
  const [photo,hide]=useState(false);
  useEffect(()=>{
    if(!active)return;
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){hide(false);set(false)}};
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[active]);
  return <div className={"v5-full"+(active?" expanded":"")+(photo?" clean":"")}>
    {active&&<button aria-label="隐藏仪表" title="隐藏仪表" aria-pressed={photo} onClick={()=>hide(!photo)}><Focus/></button>}
    <button title={active?"退出沉浸 · Esc":"沉浸骑行"} aria-label={active?"退出沉浸":"沉浸骑行"}
      onClick={()=>{set(!active);hide(false)}}>{active?<Minimize2/>:<Maximize2/>}</button>
    <span>{routes[b.s.route]} · {b.f.t.toFixed(1)} s</span>
  </div>;
}
export function Gauges({b}:{b:TestBike}){
  const {s,f}=b;
  const travel=(name:string,n:number,max:number)=><div>
    <span>{name}</span><strong>{n.toFixed(1)}</strong> mm<i style={fill(n,0,max)}/>
  </div>;
  return <div className="v5-numbers">
    <div className="v5-speed"><div><strong>{(f.v*3.6).toFixed(1)}</strong> km/h</div>
      <small>{f.x>=1000?(f.x/1000).toFixed(2)+" km":f.x.toFixed(1)+" m"}</small></div>
    <div className="v5-ratio">
      <div><b>{Math.round(f.rpm)}</b> rpm</div>
      <div><b>{b.gear?.ring??s.ring}/{b.gear?.teeth??s.cog}</b> 齿比</div>
    </div>
    {(!s.rigid||s.soft)&&<div className="v5-travel">
      {!s.rigid&&travel("前叉",f.front,60)}{s.soft&&travel("后轮",f.rear,120)}
    </div>}
  </div>;
}

const colors={
  plain:["#8cc7d5","#467d94","#efdb90","#548477"],
  hill:["#9fbcdd","#6e809f","#8eaf8d","#386e62"],
  gravel:["#9abbac","#456c67","#b59462","#255751"],
  bumps:["#f3d19b","#bf8666","#d4b374","#50816b"],
  stop:["#99bdd7","#4c7796","#9aaea2","#36675b"],
  down:["#f6c0a1","#96758a","#d59876","#4c5561"],
};
export function RouteArt({kind}:{kind:Route}){
  const [air,rock,grass,pine]=colors[kind];
  const hill=kind==="hill",grit=kind==="gravel",stop=kind==="stop",down=kind==="down";
  const trees=grit||hill?[0,5,8,13,32,37,43]:[4,9,40];
  return <svg className="v5-mini" aria-hidden="true" viewBox="0 0 46 36">
    <rect width="46" height="36" fill={air}/>
    <circle cx={down?28:33} cy={down?14:8} r={down?7:4} fill="#fff2c8"/>
    <path d={stop?"M0 14h7v-4h7v5h9v-3h6v4h17v16H0Z":"M0 14 9 8 14 12 21 5 32 15 38 11 46 17V30H0Z"} fill={rock}/>
    {!stop&&<path d="m16 10 5-5 6 5-5-2-1 2-2-2Z" fill="#fff" opacity=".86"/>}
    <path d="M0 13 12 15 23 19 46 12V36H0Z" fill={grass}/>
    {!stop&&trees.map(x=><path key={x} d="M-4 0 0-12 4 0Z" fill={pine} transform={"translate("+x+" "+(21+Math.sin(x)*3)+") scale("+(1+.3*Math.sin(x))+")"}/>)}
    <path d={hill?"M3 36Q20 27 23 12L26 12Q27 26 46 36Z":down?"M0 36 24 21H27L46 36Z":"M4 36 20 17H25L42 36Z"} fill={grit?"#d5be89":"#445b63"}/>
    {kind==="bumps"?<path d="M10 31H36M16 24H30M20 20H26" stroke="#ffbb56" strokeWidth="2"/>:
      grit?<path d="M15 30h4M26 27h3M20 22h2" stroke="#917858" strokeWidth="2"/>:
      stop?<><path d="M8 28H38" stroke="#fff" strokeWidth="2"/><path d="M8 22V7" stroke="#334c57" strokeWidth="2"/><path d="M8 7h10v6H8z" fill="#f06d3c"/></>:
      <path d={hill?"M22 36Q27 27 24 14":"M23 36 24 21"} stroke="#ffe5a2" strokeWidth="1.5" strokeDasharray="5 3"/>}
  </svg>;
}
