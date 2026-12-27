import {useEffect,useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import {Check,ChevronLeft,CircleHelp,Play,RotateCcw,Undo2,X,Settings2,Save,EyeOff} from "lucide-react";
import type {TestBike} from "../runtime";
import type {Plan} from "../equipment/plans";
import {Service,mismatch,interlock} from "./service";
import {bench} from "./jobs";
import {undo,note,gestures,titles,toolNames,type Job} from "./model";
import {setup} from "./board";
import {Inspection} from "./Inspection";
import {Reception} from "./Reception";
import {Canvas} from "./Canvas";
import {navigate,patch,useView} from "../../state";
import {cancelReplay} from "../../ui/guidePlayer/guideStepEngine";
import {adjust,Precision} from "./Precision";
import "./garage.css";
import "./workspace.css";

export type GarageProps={b:TestBike;design:import("../design/DesignLab").Open;source?:"诊断"|"装车";back?:(accept:boolean)=>void;plan:Plan;service:Service;
  move:(scene:"车库"|"试骑"|"配车"|"装车"|"诊断"|"骑手"|"悬架",part?:string)=>void;
  query:number;activate:(slots:Plan["slots"])=>boolean;aid:()=>void};
export function Garage(props:GarageProps){
  const {b,plan,service:s,move,back,source}=props;
  const precision=useView(state=>state.bench);
  useLayoutEffect(()=>()=>{
    cancelReplay();navigate(0);patch({selected:"",spin:false,pressure:0,workTarget:false,spread:0,detail:""});
  },[]);
  const [,redraw]=useState(0);
  const change=()=>redraw(i=>i+1);
  const begin=(job:Job,live=false,after:string[]=[])=>{s.start(b,plan,job,live,after);change()};
  const [reset,confirm]=useState(false);
  const w=s.work,call=s.call;
  const patrol=call&&!call.personal?call:undefined;
  const exit=()=>{if(back){back(false);return} s.close(!!call);confirm(false);change()};
  useLayoutEffect(()=>{
    if(!w)return;
    b.pause();b.fitting=true;
    return ()=>{b.fitting=false;if(b.body)b.draw()};
  },[!!w,b]);
  useEffect(()=>{
    if(!w||precision)return;
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){if(reset)confirm(false);else if(w.tool!=="hand"){w.tool="hand";change()}}
      if((e.metaKey||e.ctrlKey)&&e.key==="z"){e.preventDefault();undo(w);change()}
    };
    window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key);
  },[w,reset,precision]);
  if(call&&!w)return <Inspection {...props} call={call} change={change}/>;
  if(!w)return <Reception {...props} begin={begin} receive={ticket=>{s.receive(ticket);change()}}/>;
  if(precision)return <Precision {...props} change={change}/>;
  const board=setup(w),current=board.ops[0],job=w.job,station=job.station;
  const container=b.canvas.parentElement!.parentElement!;
  const where=mismatch(w),block=interlock(w);
  const commit=()=>{
    if(!s.commit(b,plan))return false;
    if(call?.personal){
      call.remember();
      call.line=(s.volatile?"存储受限，本次调校仅在当前窗口有效。":"本车调校已更新。")+"再次检查，可在检查记录对照前后。";
    }
    note(w,s.volatile?"调校已应用，存储受限，仅本次有效。":"本车已采用当前调校，可出库验证。");change();return true;
  };
  const ride=()=>{
    if(block)return;
    if(w.live){if(!commit())return}else s.preview(b);
    move("试骑");
  };
  const tool=w.hints&&current?.tool;
  const finished=w.done&&(w.answered||w.live);
  const canPreview=!source&&!patrol&&!block;
  return <>
    <Canvas b={b} w={w} board={board} change={change} container={container} hands={v=>{s.twoHands=v}}/>
    <div className="mc-head">
      <button onClick={exit} aria-label="返回维修车库"><ChevronLeft/>{source||(patrol?"接车":call?"上架":"车库")}</button>
      <div><b>{w.live?"本车 · "+(station==="tube"?"胎压":titles[station]):job.name}</b><small>{s.count>1?"接车 "+(s.count-s.queue.length)+"/"+s.count+" · ":""}{board.phase}　{board.reading}</small></div>
      <div className="mc-options">
        <button onClick={()=>{undo(w);change()}} aria-label="撤回一步" disabled={!w.history.length} title="撤回一步"><Undo2/></button>
        <button onClick={()=>confirm(true)} aria-label="重新练习" title="重新练习"><RotateCcw/></button>
        <button aria-label="操作引导" aria-pressed={w.hints} onClick={()=>{w.hints=s.guide=!w.hints;change()}}>
          {w.hints?<CircleHelp/>:<EyeOff/>}<span>引导</span></button>
        {w.live&&bench[station]&&<button aria-label="数值辅助" disabled={!!block} title={block||"精调参数"} onClick={()=>adjust(props,bench[station]!)}><Settings2/><span>精调</span></button>}
        {w.live&&!w.done&&<button aria-label="保存本车调校" disabled={!!block} title={block||"保存本车调校"} onClick={commit}><Save/></button>}
        {(canPreview||w.live)&&!w.done&&<button aria-label="试骑当前状态" disabled={!!block} title={block||(w.live?"保存本车调校并去试骑":"试骑练习车")} className="v5-cta" onClick={ride}><Play/><span>{w.live?"保存并试骑":"试骑"}</span></button>}
      </div>
    </div>
    {createPortal(<div className="mc-status" data-note={w.message.kind} aria-live="polite">
      <div className="mc-progress"><div style={{width:Math.min(100,Math.max(0,board.progress*100))+"%"}}/></div>
      <div><b>{w.done?"复查结束":tool?toolNames[tool]+" · "+gestures[current.gesture]:"自主操作"}</b>
        <span>{w.done?w.message.text:w.both&&board.support?
          "按住"+board.support.name+"或空格键，同时"+(board.support.id==="brace"?"逆时针松锁环。":"锁紧夹器螺栓。"):
          w.hints?current?.instruction:job.brief}</span></div>
      {!w.done&&<small>{w.message.text}{where&&w.counter===0?" · "+where+"，使用独立教具":w.live&&block?" · "+block:""}</small>}
    </div>,container)}
    {(w.done||reset)&&<div className="gr-scrim">
      <section className="mc-result" role="dialog" aria-label={reset?"重新开始":"维修复盘"}>
        {reset?<><b>从接车状态重新开始？</b><p>只重置当前教具和步骤。</p>
          <div><button onClick={()=>confirm(false)}>继续操作</button><button className="v5-cta" onClick={()=>{s.open(b,plan,job,w.live);if(w.live&&w.v.regulate)s.tyre(b,w.v.targetWheel===1?1:2);confirm(false);change()}}>重新开始</button></div></>:
        !finished?<><small>{job.name} · 复查理由</small><b>{job.why[0]}</b>
          {[0,1,2].map(i=>{
            const value=(i+w.cycle)%3;
            return <button key={value} aria-pressed={w.reasoning===value} onClick={()=>{
              w.reasoning=value;if(value===0){w.answered=true;s.credit()}else w.attempts++;change();
            }}>{job.why[value+1]}</button>;
          })}
          {w.reasoning!==undefined&&<p>再想想刚才实际观察到的现象。{job.because}</p>}
          <button onClick={exit}>先回{source||(call?"接车":"车库")}</button>
        </>:<>
          <div><Check/><b>{w.live&&block?"需要继续检修":w.live?"调校复查完成":job.stop?"已隔离 · 交专业检修":"本单复查完成"}</b></div>
          <p>{w.live?w.message.text:job.because}</p>
          <small>{w.counter} 次接触 · {w.attempts} 次纠正{!w.live&&s.temporary?" · 本次有效":""}</small>
          <div>
            {patrol?<button className="v5-cta" onClick={()=>{patrol.finishPart(job.id,w.counter,w.attempts,w.v.height);exit()}}>带回整车复查</button>:back?<button className="v5-cta" onClick={()=>back(true)}>{source==="诊断"?"带回报修单验收":job.transfer==="remove"?"放入零件箱":job.transfer==="install"?"装到当前车轮":"回到装车工位"}</button>:<button onClick={exit}>{call?.personal?"返回上架检查":"回到车库"}</button>}
            {s.queue.length>0?<button className="v5-cta" onClick={()=>{s.next(b,plan);change()}}>下一单</button>:<>
              {w.live&&!block&&w.v.regulate===1&&<button onClick={()=>{
                if(!commit())return;
                s.open(b,plan,job,true);s.tyre(b,w.v.targetWheel===1?2:1);change();
              }}>保存，换到{w.v.targetWheel===1?"后":"前"}轮</button>}
              {w.live&&!block&&<button onClick={()=>{if(commit())exit()}}>保存本车调校</button>}
              {canPreview&&<button className="v5-cta" onClick={ride}><Play/>{w.live?"保存并试骑":"试骑验证"}</button>}
            </>}
          </div>
        </>}
      </section>
    </div>}
  </>;
}
