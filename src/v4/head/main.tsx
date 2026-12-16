import "../../styles/workshop.css";
import { useEffect,useLayoutEffect,useRef,useReducer,useState } from "react";
import { createRoot } from "react-dom/client";
import { U1Shell, measureLayout } from "../../ui/shell";
import { SafetyHubPanel } from "../../ui/safety";
import { patch, useView } from "../../state";
import { Head } from "./controller";
import { note } from "./notes";
import { forks,initial } from "./model";
import "./sample.css";

const empty:never[]=[];
const modes=[["assembly","总成"],["local","局部"],["part","单件"]] as const;
const poses=[["front","斜前"],["side","正侧"],["rear","侧后"],["joint","接合处"]];
function App(){
  const canvas=useRef<HTMLCanvasElement>(null);
  const modal=useRef<HTMLDialogElement>(null);
  const [head,setHead]=useState<Head>();
  const [error,setError]=useState("");
  const [,refresh]=useReducer(n=>n+1,0);
  const urgent=useView(s=>s.mode===4);
  useLayoutEffect(()=>{
    let h:Head;
    try{ h=new Head(canvas.current!) }
    catch{setError("无法启动 3D。请用启用 WebGL 2 的浏览器打开。");return}
    h.change=refresh;
    setHead(h);
    const root=canvas.current!.closest<HTMLElement>(".u1")!;
    // Re-measure content changes inside search, even without a window resize.
    const measure=()=>h.layout(measureLayout(root));
    const observer=new ResizeObserver(measure);
    const watch=()=>root.querySelectorAll("[data-u1-occlusion],[data-u1-canvas]").forEach(n=>observer.observe(n));
    watch();
    const mutation=new MutationObserver(()=>{observer.disconnect();watch();measure()});
    mutation.observe(root.querySelector(".u1-top")!.parentNode!,{childList:true});
    if(new URLSearchParams(location.search).has("test")) Object.assign(window,{h1:{h,state:useView,patch}});
    return ()=>{mutation.disconnect();observer.disconnect();h.destroy()};
  },[]);
  useEffect(()=>{if(urgent)modal.current?.showModal()},[urgent]);
  const stage=head?.stage, f=stage?.frame;
  const id=f?.selectedId, name=id?head?.list?.labels[id]:"";
  const selection=f?.anchors.find(p=>p.partId===id);
  const status= head?.detail==="builtin"?"原版旧件":head?.detail==="low"?"轻模":"精细";
  const targets=<div className="h-controls">{poses.map(([v,label])=>
    <button key={v} aria-pressed={stage?.facing===v&&f?.camera==="auto"} onClick={()=>head?.view(v)}>{label}</button>)}</div>;
  const toolbar=<div className="h-controls h-bar">
    {modes.map(([k,label])=><button key={k} aria-pressed={f?.level===k} onClick={()=>head?.level(k)}>{label}</button>)}
    <button className="h-play" onClick={()=>head?.play()}>{head?.playing?"暂停":f?.progress===1?"回装":"播放"}</button>
    <button onClick={()=>head?.play(true)} disabled={!f || f.progress===0 || f.progress===1}>反向</button>
    <button onClick={()=>head?.view()}>复位视角</button>
  </div>;
  const quick=<div className="h-controls h-quick">
    {["g1.bottom","g1.middle","g1.top","stem","g1.cap","g1.preload"].filter(p=>f?.order.includes(p)).map(p=>
      <button key={p} aria-pressed={p===id} onClick={()=>head?.select(p)}>{p==="stem"?"把立":head?.list?.labels[p]}</button>)}
  </div>;
  const guide=<div className="h-guide">
    <h3>观察角度</h3>{targets}
    <p>拖动旋转，滚轮或双指缩放。右键或双指平移。复位视角保留展开进度，合拢回到总成。</p>
    <h3>模型范围</h3>
    <p>气叉按同族外形示意。把立、面盖、车把和另两款前叉沿用旧造型。碗组非比例，下方间隙和材质未经实车标定。静态走线隐藏。</p>
  </div>;
  return <main onPointerDownCapture={e=>{
      const target=e.target as Element;
      if(target.closest(".u1-slider"))head?.stop();
      if(target.closest(".u1-find__results button"))e.preventDefault();
    }}
    onKeyDownCapture={e=>{if((e.target as HTMLElement).closest(".u1-slider"))head?.stop()}}>
    <U1Shell parts={head?.list?.parts ?? empty} onLayout={head?.layout}
      offline={<div className="h-config"><span>硬尾车头 · H1</span>
        <select aria-label="前叉" value={head?.fork || initial} onChange={e=>void head?.load(e.target.value)}>
          {forks.map((v,i)=><option key={v.variantId} value={v.variantId}>{["气压避震叉","弹簧叉 · 旧","硬叉 · 旧"][i]}</option>)}
        </select></div>}
      notice={<div className="h-notice"><b>结构示意 · 非维修步骤</b>
        <span>把立、车把及另两叉沿用旧件。碗组非比例，间隙与材质未标定。走线隐藏。</span>
        <small>{status}{head?.failures.length?" · 已降级":""}　{f?.camera==="manual"?"手动取景":"自动取景"}</small></div>}
      canvas={<><canvas ref={canvas} aria-label="可交互硬尾车头"></canvas>
        {(error||head?.error||!f)&&<p className="h-start">{error||head?.error||"正在装入车头…"}</p>}</>}
      title={<div className="h-title">
        <h1>{name || "硬尾车头"}<small>{selection?.source.difference || "拖动旋转 · 滚轮或双指缩放"}</small></h1>
        <p>{f && note(f)}</p>
      </div>} cameraTools={<div className="h-wide">{toolbar}</div>}
      panel={()=> <>{quick}{guide}</>} slotsPanel={guide}
      dock={<>{quick}{guide}</>} />
    <div className="h-mobile">{toolbar}</div>
    <dialog ref={modal} onClose={()=>patch({mode:0})}>
      <button className="h-close" onClick={()=>modal.current?.close()}>返回车头</button>
      {urgent && <SafetyHubPanel/>}
    </dialog>
  </main>;
}
createRoot(document.getElementById("h1")!).render(<App/>);
