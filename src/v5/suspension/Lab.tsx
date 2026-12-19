import React, { useMemo, useRef, useState } from "react";
import { BB, mm } from "../../engine/frameDatums";
import { axle, fixedEye, maxTravel, pivotRange, rearPose, stockDesign, type Design } from "./kinematics";
import "./suspension.css";

type Props={
  design:Design;
  onChange:(design:Design)=>void;
  travelMm:number;
  onTravel?:(mm:number)=>void;
  ring?:number;
  cog?:number;
  cogHeightMm?:number;
};
const metrics={
  leverage:["杠杆比","∶1",2],
  chainGrowthMm:["链长增量"," mm",1],
  kickbackDeg:["踏板反冲","°",1],
  antiSquat:["抗蹲","%",0]
} as const;
type Metric=keyof typeof metrics;
const pivotNames = {mainMm:"主轴",rockerMm:"摇臂轴"};
const keys=Object.keys(pivotNames) as (keyof Design)[];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const signed=(n:number)=>(n>0?"+":"")+n;
const x=(n:number)=>30+(n-axle.x)*173,y=(n:number)=>110-(n-.79)*173;
const xy=(p:{x:number;y:number})=>x(p.x)+","+y(p.y);

export function SuspensionLab({design,onChange,travelMm,onTravel,ring=32,cog=24,cogHeightMm=920}:Props){
  const [metric,setMetric]=useState<Metric>("leverage");
  const [preview,setPreview]=useState<number|null>(null);
  const cursor=preview??clamp(travelMm,0,maxTravel);
  const p=rearPose(cursor,design,ring,cog,cogHeightMm);
  const [label,suffix,decimals]=metrics[metric];
  const plot=useMemo(()=>{
    const values=(d:Design)=>Array.from({length:61},(_,i)=>rearPose(i*2,d,ring,cog,cogHeightMm)[metric]);
    const a=values(stockDesign),b=values(design);
    const high=Math.max(...a,...b),low=Math.min(...a,...b),span=Math.max(.0001,high-low);
    const point=(t:number,v:number)=>[36+t/maxTravel*218,11+(high-v)/span*54];
    const line=(data:number[])=>data.map((v,i)=>point(i*2,v).join(",")).join(" ");
    return {a:line(a),b:line(b),low,high,point};
  },[ring,cog,cogHeightMm,design.mainMm,design.rockerMm,metric]);
  const [cx,cy]=plot.point(cursor,p[metric]);
  const moveTravel=(n:number)=>{
    const mm=clamp(Math.round(n),0,maxTravel);
    if(onTravel)onTravel(mm);
    else setPreview(mm);
  };
  const seek=(event:React.PointerEvent<SVGSVGElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();
    moveTravel(((event.clientX-rect.left)/rect.width*272-36)*maxTravel/218);
  };
  const drag=useRef({origin:0,value:0});
  function adjust(key:keyof Design,value:number){
    onChange({...design,[key]:clamp(Math.round(value),-pivotRange,pivotRange)});
  }
  const changed=keys.some(k=>design[k]!==stockDesign[k]);
  const atRear={x:p.x,y:p.y};
  const main={x:BB[0],y:BB[1]};
  return <section className="v5-links" aria-label="悬架设计实验室">
    <header><b>四连杆设计</b><button type="button" disabled={!changed} onClick={()=>onChange({...stockDesign})}>恢复原厂</button></header>
    <svg viewBox="0 0 272 134" aria-label="软尾连杆，拖动橙色转轴调节高度" role="group">
      <path d="M0 124H272 M0 93H272 M0 62H272 M0 31H272" stroke="#d8e8e7" strokeDasharray="2 3"/>
      <polyline points={[main,p.main,p.rocker,fixedEye,main].map(xy).join(" ")} stroke="#bed2d4" fill="none" strokeWidth="5" strokeLinejoin="round"/>
      <polyline points={[p.main,p.horst,p.seatStay,p.rocker].map(xy).join(" ")} fill="none" stroke="#007d73" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
      <polygon points={[p.seatStay,p.eye,p.rocker].map(xy).join(" ")} fill="#b2ddd7" stroke="#007d73" strokeWidth="2.6"/>
      <line x1={x(fixedEye.x)} x2={x(p.eye.x)} y1={y(fixedEye.y)} y2={y(p.eye.y)} stroke="#203f4a" strokeWidth="4"/>
      <line x1={x(fixedEye.x)} x2={x(fixedEye.x+(p.eye.x-fixedEye.x)*.6)} y1={y(fixedEye.y)} y2={y(fixedEye.y+(p.eye.y-fixedEye.y)*.6)} stroke="#203f4a" strokeWidth="10"/>
      {[p.horst,p.seatStay,p.eye,fixedEye].map((q,i)=><circle key={i} cx={x(q.x)} cy={y(q.y)} r="3.3" fill="white" stroke="#007d73" strokeWidth="1.5"/>)}
      <path d={'M'+xy(axle)+' Q'+xy({x:axle.x,y:axle.y+mm(60)})+' '+xy(rearPose(maxTravel,design))} stroke="#647d88" fill="none" strokeDasharray="3 3"/>
      <line x1={x(atRear.x)} y1={y(atRear.y)} x2={x(p.horst.x)} y2={y(p.horst.y)} stroke="#203f4a" strokeWidth="3"/>
      <circle cx={x(atRear.x)} cy={y(atRear.y)} r="5" fill="white" stroke="#203f4a" strokeWidth="2.5"/>
      <text x="8" y="17">后胆 {p.shockMm.toFixed(1)} mm</text>
      {keys.map(key=>{
        const pivot=key==="mainMm"?p.main:p.rocker;
        return <g key={key} transform={`translate(${x(pivot.x)} ${y(pivot.y)})`} className="v5-link-drag"
          onPointerDown={e=>{
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={origin:e.clientY,value:design[key]};
          }}
          onPointerMove={e=>{
            if(e.currentTarget.hasPointerCapture(e.pointerId))adjust(key,drag.current.value+(drag.current.origin-e.clientY)/2);
          }}>
          <circle r="16" fill="transparent"/>
          <circle r="6.8" fill="#f58d3c" stroke="#fff" strokeWidth="2"/>
          <path d="M-3 -9L0 -12L3 -9 M-3 9L0 12L3 9" fill="none" stroke="#bc611b" strokeWidth="1.7"/>
        </g>
      })}
    </svg>
    {keys.map(key=><label key={key}><span>{pivotNames[key]}</span>
      <input type="range" aria-label={pivotNames[key]+"高度"} min={-pivotRange} max={pivotRange} step={1}
        value={design[key]} onChange={e=>adjust(key,+e.target.value)}/>
      <output>{signed(design[key])} mm</output>
    </label>)}
    <div className="v5-link-metrics">{(Object.keys(metrics) as Metric[]).map(key=>
      <button key={key} type="button" aria-pressed={metric===key} onClick={()=>setMetric(key)}>
        {metrics[key][0]}<b>{p[key].toFixed(metrics[key][2])}{metrics[key][1]}</b>
      </button>)}</div>
    <div className="v5-link-key"><b>{label} · {p[metric].toFixed(decimals)}{suffix}</b><span>┄ 原厂</span></div>
    <svg className="v5-link-plot" viewBox="0 0 272 86" role="img" aria-label={label+"随后轮行程变化"}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);seek(e)}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))seek(e)}}>
      <path d="M36 10V66H254" fill="none" stroke="#bed2d4"/>
      <text x="31" y="15" textAnchor="end">{plot.high.toFixed(decimals)}</text>
      <text x="31" y="66" textAnchor="end">{plot.low.toFixed(decimals)}</text>
      <polyline points={plot.a} fill="none" stroke="#839aa1" strokeDasharray="4 3" strokeWidth="2"/>
      <polyline points={plot.b} fill="none" stroke="#007d73" strokeWidth="2.2"/>
      <line x1={cx} x2={cx} y1="8" y2="66" stroke="#d37029" strokeDasharray="3 2"/>
      <circle cx={cx} cy={cy} r="4" stroke="white" fill="#d37029"/>
      <text x="36" y="80">0</text>
      <text x="254" y="80" textAnchor="end">120 mm</text>
      <text x="145" y="80" textAnchor="middle">后轮行程</text>
    </svg>
    <label><span>{onTravel?"压车":preview!==null?"读图":"实况"}</span>
      <input type="range" min={0} max={maxTravel} step={1} aria-label="查看后轮行程" value={Math.round(cursor)} onChange={e=>moveTravel(+e.target.value)}/>
      <output>{cursor.toFixed(0)} mm</output>
    </label>
    {preview!==null&&!onTravel&&<button type="button" onClick={()=>setPreview(null)}>跟随试骑</button>}
    <details><summary>计算条件 · {ring} / {cog}T</summary>
      拖动橙色转轴改变车架几何。杠杆比为后轮竖直位移与后胆行程之比。链长增量取后轴到中轴的距离变化。踏板反冲假设塔基咬合、车轮不转。抗蹲按链条上切线和悬架瞬心估算，采用 360 mm 轮半径、{Math.round(cogHeightMm)} mm 重心高度。负值表示蹬踏加剧下沉。以上仅供模型比较。
    </details>
  </section>;
}
