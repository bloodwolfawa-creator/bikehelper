import {useState} from "react";
import {ArrowRightLeft,FlaskConical} from "lucide-react";
import {extraKey} from "./Equipment";
import {capacity,catalogue,load,type Loadout,type Mount} from "./catalog";
import {Stage} from "./Stage";
import type {Journey} from "../Diagnosis";

const pair:Mount[]=["left","right"],tour:Mount[]=["front","top","saddle"];

// Controlled transfers use the same meshes, mounting limits and mass model
// as the regular builder. Only the loan bike may be edited in this exercise.
export function Packing({b,p,move}:Journey){
  const plan=b.config.plan!,kit=plan.kit;
  const bags=p.order.goal==="balance"?pair:tour;
  const [source,setSource]=useState(bags[0]);
  const [size,step]=useState(.5);
  const [note,notify]=useState("");
  const [history,record]=useState<Loadout[]>([]);
  const mass=(k:Mount)=>kit.cargo[k]??0;
  const amount=(to:Mount)=>Math.min(size,mass(source),capacity(kit,to)-mass(to));
  const apply=(next:Loadout)=>{
    b.config.plan={...plan,kit:next};
    b.equipment!.sync(b.config.plan);
    b.reset();
  };
  function take(k:Mount){setSource(k);notify("点另一个包或选择「移入」。")}
  function transfer(k:Mount){
    if(k===source){take(k);return}
    if(!mass(source)){take(k);return}
    const kg=amount(k);
    if(kg<=0){notify(catalogue[k].title+"已经装满，换一个包试试。");return}
    const next=load(load(kit,source,mass(source)-kg),k,mass(k)+kg);
    if((next.cargo[source]??0)+(next.cargo[k]??0)!==mass(source)+mass(k))return;
    record([...history.slice(-29),kit]);
    notify(catalogue[source].title+" → "+catalogue[k].title+"　"+kg.toFixed(2)+" kg");
    apply(next);
  }
  const back=()=>move("诊断");
  return <div className="eq-editor eq-training">
    <Stage b={b} plan={plan} ride={back} bags={bags} source={source}
      select={id=>{const k=extraKey(id);if(k&&bags.includes(k))transfer(k)}}
      undo={history.length?()=>{apply(history.at(-1)!);record(history.slice(0,-1));notify("")}:undefined}/>
    <div className="eq-name"><b><ArrowRightLeft/> 分装行李</b><small>不改变原车</small></div>
    <p className="eq-intro">{p.order.text}</p>
    <div className="eq-pick">
      <div><b>从{catalogue[source].title}取出</b><small>每次最多</small></div>
      <div className="eq-choose">{[.25,.5,1].map(n=><button key={n} aria-pressed={size===n}
        onClick={()=>step(n)}>{n} kg</button>)}</div>
      <p role="status">{note||"点车上的目标包，或选下方「移入」。"}</p>
    </div>
    {bags.map((k,i)=><section className={"eq-pick"+(k===source?" eq-focused":"")} key={k}>
      <div><b>{i+1}　{catalogue[k].title}</b><small>{mass(k).toFixed(2)} / {capacity(kit,k)} kg</small></div>
      <progress aria-label={catalogue[k].title+"占用"} value={mass(k)} max={capacity(kit,k)}/>
      <div className="eq-choose">
        <button aria-pressed={k===source} disabled={!mass(k)} onClick={()=>take(k)}
          aria-label={"从"+catalogue[k].title+"取出"}>{k===source?"取出位置":"从这里取"}</button>
        {k!==source&&<button onClick={()=>transfer(k)} disabled={!amount(k)} aria-label={"移入"+catalogue[k].title}>
          {mass(k)===capacity(kit,k)?"已装满":"移入 "+amount(k).toFixed(2)+" kg"}</button>}
      </div>
    </section>)}
    {p.answer===0&&p.before&&<button className="v5-cta" onClick={()=>{back();p.start("verify")}}><FlaskConical/>带回并复跑</button>}
  </div>;
}
