import {useState} from "react";
import {ArrowLeft,ArrowRight,CalendarDays,Check,ChevronRight,MapPin,Mountain,TriangleAlert} from "lucide-react";
import {circuits,daily,routines,season,type Itinerary,type Routine,type Span} from "./season";
import type {FreeBench} from "./bench";
import "./calendar.css";

type Probe=keyof Span["old"];
const scales:Record<Probe,[string,string,number]>={
  wear:["链条伸长","%",3],lining:["最薄摩擦层"," mm",2],rotor:["最薄碟片"," mm",3],
  film:["润滑膜","%",0],dirt:["附着物","%",0],rubber:["胎面剩余","%",1],
  pressure:["较低胎压"," bar",2],hub:["轴承磨耗","%",1],km:["里程"," km",1],
};
const metric=(k:Probe,n:number)=>{
  const [,unit,digits]=scales[k];
  return ((unit==="%"&&k!=="wear"?100:1)*n).toFixed(digits)+unit;
};
function Curves({traces,other}:{traces:Span[];other:Routine}){
  const [k,set]=useState<Probe>("wear"),[index,at]=useState(999);
  const length=Math.max(...traces.map(t=>t.history.length-1));
  const values=traces.flatMap(t=>t.history.map(p=>p[k]));
  const min=Math.min(...values),max=Math.max(...values);
  const x=(i:number)=>6+278*i/Math.max(1,length);
  const y=(n:number)=>max-min<1e-7?56:96-85*(n-min)/(max-min);
  const cur=Math.min(index,length);
  return <section className="period-graph">
    <div className="fw-line"><select aria-label="磨耗指标" value={k} onChange={e=>set(e.target.value as Probe)}>
      {(Object.keys(scales) as Probe[]).map(key=><option value={key} key={key}>{scales[key][0]}</option>)}
    </select><small>{cur?"第 "+cur+" 天":"出发前"}</small></div>
    <svg viewBox="0 0 290 108" role="img" aria-label={scales[k][0]+"趋势"}>
      {[12,40,68,96].map(n=><path key={n} d={"M 6 "+n+" h 278"} stroke="#cadeda" strokeDasharray="2 3"/>)}
      <path d={"M "+x(cur)+" 0 V 105"} stroke="#426b6f" strokeOpacity=".56"/>
      {traces.map((d,i)=>{
        const points=d.history.map((p,j)=>x(j)+","+y(p[k])).join(" ");
        const color=i?"#007e70":"#db642c",n=Math.min(cur,d.history.length-1);
        return <g key={i}><polyline points={points} stroke={color} fill="none" strokeDasharray={i?undefined:"4 3"} strokeWidth="2.3"/>
          <circle cx={x(n)} cy={y(d.history[n][k])} r={4} fill={color} stroke="white"/></g>;
      })}
    </svg>
    <input type="range" min={0} max={length} step={1} value={cur} aria-label="对照日期" onChange={e=>at(+e.target.value)}/>
    {traces.map((d,i)=><div className="fw-line" key={i}><span className={i?"period-b":"period-a"}>{i?routines[other]:routines.self}</span>
      <strong>{cur<d.history.length?metric(k,d.history[cur][k]):"已中断"}</strong></div>)}
  </section>;
}
const warn=(s:string)=>s?<div className="fw-warning"><TriangleAlert/>{s}</div>:null;
export function Calendar({b}:{b:FreeBench}){
  const [plan,set]=useState(daily),[other,compare]=useState<Routine>("both"),[pick,choose]=useState(1);
  const [data,show]=useState<{traces:Span[];before:string}>(),[message,tell]=useState("");
  const [pending,wait]=useState(false);
  const slider=(key:"power"|"days"|"distance",title:string,lo:number,hi:number,unit:string)=>
    <label className="period-field"><span className="fw-line"><span>{title}</span><b>{plan[key]} {unit}</b></span>
      <input type="range" aria-label={title} min={lo} max={hi} value={plan[key]} onChange={e=>set({...plan,[key]:e.target.valueAsNumber})}/></label>;
  const run=()=>{
    wait(true);tell("");
    const before=JSON.stringify(b.current);
    requestAnimationFrame(()=>setTimeout(()=>{
      try{show({before,traces:[season(b.w,b.s,plan,"self"),season(b.w,b.s,plan,other)]});choose(1)}
      finally{wait(false)}
    },0));
  };
  const intervals=b.s.life.intervals;
  const active=data?.traces[pick];
  return <div className="period">
    <div className="fw-line"><b><CalendarDays/> 长期养护</b>{active&&<button onClick={()=>show(undefined)}><ArrowLeft/>改行程</button>}</div>
    {message&&<div className="period-ok" role="status"><Check/>{message}</div>}
    {data&&active?<><small>{circuits[plan.circuit].title} · {plan.days} 天 · 计划 {plan.days*plan.distance} km</small>
      <Curves traces={data.traces} other={other}/>
      <nav className="fw-tabs">{[routines.self,routines[other]].map((name,i)=>
        <button key={name} aria-pressed={pick===i} onClick={()=>choose(i)}>{name}</button>)}</nav>
      <div className="period-totals">
        <span><b>{active.run.toFixed(1)}</b> km</span><span><b>{(active.seconds/3600).toFixed(1)}</b> h</span>
        <span><b>{Math.round(active.climb)}</b> m 爬升</span><span><b>{active.top.toFixed(1)}</b> °C 峰温</span>
      </div>
      <small>传动输入 {(active.energy/1e6).toFixed(2)} MJ · 制动热 {(active.heat/1e6).toFixed(2)} MJ</small>
      <div className="period-values">
        {(["wear","lining","rubber","film","pressure"] as Probe[]).map(k=><div className="fw-line" key={k}>
          <span>{scales[k][0]}</span><small>{metric(k,active.old[k])}</small><ChevronRight/><b>{metric(k,active.last[k])}</b>
        </div>)}
      </div>
      <small>{active.days} 个行程日 · 例行养护 {active.scheduled} 次 · 耗油 {(b.s.life.stock.oil-active.s.life.stock.oil).toFixed(2)} mL · 清洗液 {(b.s.life.stock.wash-active.s.life.stock.wash).toFixed(0)} mL</small>
      {warn(active.shortage)}{warn(active.stop?"行程中断 · "+active.stop:"")}
      {active.run>0&&<button className="fw-primary" disabled={data.before!==JSON.stringify(b.current)} onClick={()=>{
        if(data.before===JSON.stringify(b.current)&&b.applyPeriod(active)){
          tell(routines[pick?other:"self"]+" · 已累积 "+active.run.toFixed(1)+" km，可撤销");show(undefined);
        }
      }}>将{active.stop?"已完成路段":"这个方案"}写入本车 <ArrowRight/></button>}
      {data.before!==JSON.stringify(b.current)&&<small>整车状态已变化，请重新计算。</small>}
    </>:<>
      <div className="period-courses">{(Object.keys(circuits) as Itinerary["circuit"][]).map(k=>
        <button key={k} aria-pressed={plan.circuit===k} onClick={()=>set({...plan,circuit:k})}>
          {k==="descent"||k==="hills"?<Mountain/>:<MapPin/>}{circuits[k].title}
        </button>)}</div>
      {slider("days","行程天数",1,60,"天")}{slider("distance","每日里程",1,160,"km")}
      {slider("power","可用功率",60,420,"W")}
      <div className="fw-line"><span>环境</span><select aria-label="行程天气" value={plan.weather} onChange={e=>set({...plan,weather:e.target.value as Itinerary["weather"]})}>
        <option value="dry">干燥</option><option value="wet">雨天</option><option value="mixed">晴雨交替</option>
      </select></div>
      {b.w.d.cogs.length>1&&<div className="fw-line"><span>选挡</span><select aria-label="行程挡位" value={+plan.shift} onChange={e=>set({...plan,shift:!!+e.target.value})}>
        <option value={1}>随坡度和踏频</option><option value={0}>维持当前挡</option>
      </select></div>}
      <div className="fw-line"><span>与只骑行对照</span><select aria-label="养护方案" value={other} onChange={e=>compare(e.target.value as Routine)}>
        <option value="both">{routines.both}</option><option value="air">{routines.air}</option>
      </select></div>
      <button disabled={pending} className="fw-primary" onClick={run} aria-label="对照模拟">{pending?"计算中…":"对照模拟 · "+plan.days*plan.distance+" km"}<ArrowRight/></button>
      <small>按当前载重与车况分段估算。每周从第一个行程日开始，养护会使用车库库存。里程和寿命仅作模拟对照。</small>
      {!!intervals.length&&<div className="life-log">{intervals.map((r,i)=><div key={i} className="life-entry">
        <small>第 {r.day} 天<br/>{r.km.toFixed(1)} km</small><div><strong>{r.name}</strong>
          <small>+{r.run.toFixed(1)} km · 链条 {r.wear.toFixed(2)}% · 最薄片 {r.lining.toFixed(2)} mm</small></div>
      </div>)}</div>}
    </>}
  </div>;
}
