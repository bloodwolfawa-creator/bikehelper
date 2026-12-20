import {Component,lazy,Suspense,type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {defaultSelection} from "./data/assembly";
import {restoreGarageBike,activateGarageBike} from "./v4/integration/garage";
import {loadGarage} from "./utils/garageStorage";
import {useView} from "./state";
import {useState} from "react";
import {registerSw} from "./pwa";
import {resumeBuild} from "./v5/equipment/plans";
import "./styles/workshop.css";
import "./styles/recovery.css";
const SafetyHubPanel=lazy(()=>import("./ui/safety").then(m=>({default:m.SafetyHubPanel})));
const Lab=lazy(()=>import("./v5/Lab"));

// A missing model chunk must not take down the independently cached emergency reader.
// A fresh document retries the module graph even when the browser remembers an import failure.
class LoadBoundary extends Component<{children:ReactNode; fallback:ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}
function Recovery(){
  const [aid,showAid]=useState(false);
  return <main className="i-recovery">
    <nav aria-label="整车功能">
      <strong>BikeHelper</strong>
      <button onClick={()=>showAid(!aid)}>{aid?"关闭面板":"急救"}</button>
      <button onClick={()=>location.reload()}>重试</button>
    </nav>
    <p role="alert">页面未能完整加载。请检查网络连接后重试。</p>
    {aid && <LoadBoundary fallback={<p role="alert">急救资料未能加载。请联网后重试。</p>}>
      <Suspense fallback={<p role="status">正在加载安全急救…</p>}><SafetyHubPanel/></Suspense>
    </LoadBoundary>}
  </main>;
}

const restored=restoreGarageBike();
const lastBuild=resumeBuild();
if(lastBuild)activateGarageBike(lastBuild);
else if(!loadGarage().activeBikeId&&Object.entries(defaultSelection).every(([k,v])=>useView.getState().slotSelection[k]===v))
  activateGarageBike({...defaultSelection,"slot.rear_frame":"full_sus_horst_29"});

if(location.protocol!=="file:")void registerSw();
if(new URLSearchParams(location.search).has("test"))Object.assign(window,{state:useView});
function Entry(){
  const slots=useView(s=>s.slotSelection);
  return <div className="v5-shell">
    <Suspense fallback={<p role="status">正在准备车库…</p>}>
      <Lab slots={slots} restored={restored}/>
    </Suspense>
  </div>;
}
createRoot(document.getElementById("root")!).render(<LoadBoundary fallback={<Recovery/>}><Entry/></LoadBoundary>);
