import {useLayoutEffect,useMemo,useReducer,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Vector3} from "three";
import {Wrench,PenTool,Microscope,ArrowLeft,Calculator,ChevronRight,Check,ScanSearch,Focus,Rotate3D,MapPin,Search,X,Dices,ClipboardList,Activity,Settings2,Play,BookOpen,Layers,Palette,RotateCcw,ListFilter} from "lucide-react";
import {OfflineStatusBadge} from "../../pwa";
import {locate,navigate,openGuide,patch,useView} from "../../state";
import {condition,stand} from "./stand";
import {casesPassed,type Call} from "./calls";
import {arrange,marker,type Markers,type Occupied} from "../equipment/markers";
import {bench,jobs,lookup} from "./jobs";
import {titles,type Job,type Station} from "./model";
import type {GarageProps} from "./Garage";
import {Scope} from "./scope";
import {bikeIndex,targets,type Picked} from "./catalog";
import {PartCard,Finish,Adjustments,JobList,SearchResults,type Actions} from "./PartCard";
import {Reference,type ToolTab} from "./Reference";
import {adjust,Precision} from "./Precision";
import {Feel,onBike,type Projection} from "./Feel";
import {Roller} from "./Roller";

type Pin={id:Station;label:string;x:number;y:number;anchor:string};
const headings={part:"零件操作",calls:"押后接车",all:"全部维修",live:"调校本车",search:"零件与故障",reference:"检修手册",tools:"实用工具",finish:"整车配色"};
type Page=keyof typeof headings;
type Props=GarageProps&{receive:(ticket:Call)=>void;begin:Actions["begin"]};
export function Reception(props:Props){
  const {b,service,move,plan,begin,receive,query}=props;
  const [page,view]=useState<Page>();
  const [part,select]=useState<Picked>();
  const [parent,remember]=useState<Page>();
  const [tab,openTab]=useState<ToolTab>("tyre");
  const [search,input]=useState("");
  const [message,say]=useState("");
  const [,change]=useReducer(n=>n+1,0);
  const [tags,show]=useState(true),[side,swap]=useState(b.otherSide);
  const [spread,separate]=useState(false);
  const precision=useView(v=>v.bench),guide=useView(v=>v.guide);
  const index=useMemo(()=>bikeIndex(b),[b,b.body]);
  const signs=condition(b);
  const searchRef=useRef<HTMLInputElement>(null);
  const grip=useRef<Projection|undefined>(undefined);
  const edges=useRef<Occupied[]>([]);
  const pins=useRef<HTMLDivElement>(null),stage=b.canvas.parentElement!;
  const aimed=useRef<(raw:string)=>void>(()=>{});
  const body=b.body!,rear=body.ground.rear.id,front=body.ground.front.id;
  function reset(){
    navigate(0);patch({selected:"",workTarget:false});separate(false);
    b.scope?.home();say("");
  }
  function open(next?:Page,from?:Page){
    reset();remember(from);view(next);if(next!=="part")input("");
    if(next==="reference")navigate(1);
    if(next==="tools")navigate(5);
  }
  function pick(next:Picked){
    if(!next.id&&!next.key)return;
    const keep=spread&&page!=="reference";
    if(!keep&&page&&page!=="part")reset();
    if(page!=="part")remember(page==="search"?"search":undefined);
    select(next);view("part");say("");
    locate(next.id?[next.id]:[],keep?undefined:0);
  }
  const ctx:Actions={...props,redraw:change,index,pick,tune:id=>adjust(props,id),
    tools:tool=>{openTab(tool);open("tools","part")},
    guide:id=>{open("reference",page==="search"?"search":"part");openGuide(id)},
    begin:(job,live,after)=>{
      const wheel=part?.key==="frontTyre"&&page==="part"?1:2;
      b.scope?.restoreDrive();begin(job,live,after);
      if(job.station==="tube"&&live)service.tyre(b,wheel);
    }};
  aimed.current=raw=>{
    if(useView.getState().bench)return;
    const found=index.resolve(raw);if(found)pick(found);
  };
  function back(){
    if(parent==="part"&&part){remember(undefined);pick(part)}
    else if(parent==="search"){
      reset();view("search");remember(undefined);
    }else open();
  }
  const locations:Pin[]=[
    {id:"cassette",label:index.inv.single?"齿片":"飞轮",anchor:rear,x:-.137,y:-.105},
    {id:"shift",label:index.inv.single?"张紧器":"后拨",anchor:rear,x:-.07,y:.186},
    {id:"crank",label:"曲柄 · 链条",anchor:"frame.bottom_bracket_shell",x:.04,y:.165},
    {id:"headset",label:"碗组",anchor:"handlebar_grips",x:-.077,y:-.133},
    {id:"fork",label:"前叉",anchor:front,x:.103,y:-.192},
    {id:"disc",label:"碟刹",anchor:front,x:.107,y:.10},
    {id:"tube",label:"轮胎",anchor:rear,x:-.176,y:.061},
    {id:"rack",label:"装载",anchor:rear,x:-.18,y:-.238},
    {id:"seat",label:"座高",anchor:"saddle",x:-.098,y:-.148},
  ];
  useLayoutEffect(()=>{
    if(page||precision||spread||!tags)return;
    const controls=Array.from(stage.querySelectorAll<HTMLElement>(".gb-rail,.gb-roller,.eq-orbit,.gr-title,.gr-offline"));
    const reserve=()=>{
      const parent=stage.getBoundingClientRect();
      edges.current=controls.map(el=>{
        const r=el.getBoundingClientRect();
        return {left:r.left-parent.left-3,top:r.top-parent.top-3,right:r.right-parent.left+3,bottom:r.bottom-parent.top+3};
      });
      if(b.scope)b.render();
    };
    const size=new ResizeObserver(reserve);
    controls.forEach(c=>size.observe(c));size.observe(stage);reserve();
    return ()=>size.disconnect();
  },[page,precision,spread,tags,stage,b]);
  useLayoutEffect(()=>{
    patch({selected:"",highlight:[]});
    const scope=new Scope(b),p=new Vector3(),q=new Vector3();
    b.onMount=id=>aimed.current(id);
    b.onPlace=world=>{
      grip.current?.(world);
      if(!pins.current||pins.current.hidden)return;
      const width=b.canvas.clientWidth,height=b.canvas.clientHeight,compact=width<770||height<385;
      const placed:Markers=[];
      pins.current.classList.toggle("eq-compact",compact);
      if(!world.has(front)||!world.has(rear))return;
      const dir=p.setFromMatrixPosition(world.get(front)!).project(b.camera).x<q.setFromMatrixPosition(world.get(rear)!).project(b.camera).x?-1:1;
      locations.forEach((pin,i)=>{
        const node=pins.current!.children[i] as HTMLElement,m=world.get(pin.anchor);
        if(!node||!m)return;
        p.setFromMatrixPosition(m);
        if(pin.id==="shift")p.add(q.set(-.055,-.278,.18));
        if(pin.id==="tube")p.add(q.set(-body.ground.rear.radius*.89,-body.ground.rear.radius*.38,0));
        if(pin.id==="fork"){
          const bar=world.get("handlebar_grips");if(bar)p.lerp(q.setFromMatrixPosition(bar),.47);
        }
        if(pin.id==="rack"&&!b.additional.has("gear.rack"))p.add(q.set(0,body.ground.rear.radius,0));
        if(pin.id==="rack"&&b.additional.has("gear.rack")){
          const o=b.additional.get("gear.rack")!;o.box.getCenter(p).applyMatrix4(o.mesh.matrix);
        }
        p.project(b.camera);
        marker(node,p,width,height,placed,dir*pin.x*width,pin.y*height,compact?(pin.id==="crank"?41:26):57,compact?20:23,
          x=>width<=610?110:height<=400?78:compact?68:x<294||x>width-222?93:26);
      });
      arrange(placed,edges.current);
    };
    b.viewAt("侧面");
    if(service.focus){aimed.current(service.focus);service.focus=undefined}
    else if(service.startExploded){separate(true);patch({explosion:1});service.startExploded=false}
    return ()=>{
      b.onPlace=b.onMount=undefined;
      scope.dispose();navigate(0);patch({selected:"",workTarget:false});
    };
  },[b]);
  useLayoutEffect(()=>{
    service.goHome=()=>open();
    return ()=>{service.goHome=undefined};
  });
  useLayoutEffect(()=>{
    if(query>service.lastSearch){service.lastSearch=query;open("search");searchRef.current?.select()}
  },[query]);
  useLayoutEffect(()=>{
    if(page==="search")searchRef.current?.focus({preventScroll:true});
    if(!precision)b.draw();
  },[page,precision,tags,spread,b]);
  useLayoutEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(precision||e.key!=="Escape"||e.defaultPrevented)return;
      if(spread){separate(false);patch({explosion:0});b.scope?.frame("assembly")}
      else if(page)back();
    };
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  });
  const menu=page==="calls"?service.calls(b,plan):[],passed=casesPassed();
  function random(){
    const first=jobs.filter(j=>!j.stop&&!service.results.has(j.id));
    const pool=first.length?first:jobs.filter(j=>!j.stop);
    const a=pool[Math.floor(Math.random()*pool.length)];
    const others=jobs.filter(j=>j.station!==a.station);
    const second=others[Math.floor(Math.random()*others.length)];
    begin(a,false,[second.id]);
  }
  const home=!page&&!precision;
  const action=page==="part"&&part&&!b.inspect.get(part.id).hidden?onBike(b,part):undefined;
  const drive=page==="part"&&["chain","crank","shift","cassette"].includes(part?.station??"");
  const canTurn=drive&&b.frame.level!=="part"&&!b.frame.progress;
  const benchPages=page==="part"||page==="live"||page==="search";
  const showSide=page&&(!precision||guide);
  const rail=[
    ["search","零件",ListFilter],["reference","检修",BookOpen],["tools","工具",Calculator],["finish","配色",Palette],
  ] as const;
  const applied=()=>say(service.volatile?"调校已应用 · 本次窗口有效":"已应用到本车");
  return <>
    {precision?<Precision {...props} change={change} applied={applied}/>:<>
      <div className="gr-title"><b>{spread?"整车分解":page==="part"?part?.name:"整车工作台"}</b>
        <span>{plan.family} · {service.results.size} / {jobs.length} 已复查{service.volatile?" · 调校未写入存储":""}</span></div>
      <div className="eq-orbit">
        <button aria-label="翻到另一侧" title="翻到另一侧" onClick={()=>{
          b.otherSide=!side;swap(!side);
          if(b.scope?.separate)b.scope.frame(b.frame.level,side?"auto":"left");
          else b.viewAt("侧面");
        }}><Rotate3D/> <span>{side?"看右侧":"看左侧"}</span></button>
        <button aria-label="定位全车" title="定位全车" onClick={()=>{
          if(page==="reference"||page==="tools"){open();b.viewAt("侧面")}
          else{patch({explosion:0,cameraPreset:undefined});separate(false);b.scope?.home();b.viewAt("侧面");change()}
        }}><Focus/></button>
        {home&&<button aria-label="车库挂点" title="零件标记" disabled={spread} aria-pressed={tags&&!spread} onClick={()=>show(!tags)}><MapPin/></button>}
      </div>
      <div className="eq-pins gr-pins" ref={pins} hidden={!home||!tags||spread}>
        {locations.map((p,i)=><button key={p.id} data-station={p.id} aria-label={"检查"+p.label} title={p.label}
          onClick={()=>{const item=index.resolve(targets[p.id]);if(item)pick({...item,station:p.id})}}>
          <span>{i+1}</span><b>{p.label}</b></button>)}
      </div>
      {home&&location.protocol!=="file:"&&<div className="gr-offline"><OfflineStatusBadge/></div>}
      {home&&<div className="gb-rail">
        <button aria-label="分解整车" aria-pressed={spread} onClick={()=>{separate(!spread);patch({explosion:spread?0:1})}}>
          <Layers/>分解</button>
        <button aria-label="自由维修" title="自由维修" onClick={()=>props.design({mode:"free"})}><Wrench/>维修</button>
        <button aria-label="自由设计" title="自由设计" onClick={()=>props.design({mode:"design"})}><PenTool/>设计</button>
        <button aria-label="零件内部" title="零件内部" onClick={()=>props.design({mode:"inside"})}><Microscope/>内部</button>
        {rail.map(([mode,title,Icon])=><button key={mode} title={headings[mode]} aria-label={headings[mode]}
          onClick={()=>{openTab("tyre");open(mode)}}><Icon/>{title}</button>)}
      </div>}
      {page==="part"&&!spread&&<button className="gb-explode" aria-label="分解整车"
        onClick={()=>{separate(true);patch({explosion:1})}}><Layers/>分解</button>}
      {spread?<Explode b={b} inspect={()=>{patch({explosion:0});separate(false);props.design({mode:"free",exploded:true})}} close={()=>{patch({explosion:0});separate(false);b.scope?.frame("assembly")}}/>:
        (home||page==="part"&&!b.inspect.detached&&(!b.scope?.separate||canTurn))&&
          (action?<Feel key={action} b={b} action={action} projection={grip}/>:<Roller b={b} projection={canTurn?grip:undefined}/>)}
    </>}
    {page&&createPortal(
      <aside hidden={!showSide} className={"gb-side gb-panel gb-"+page} aria-label={page==="calls"?"押后接车":benchPages||page==="all"?"车库项目":headings[page]}>
        <header>
          <button aria-label={parent?"上一级":"返回整车"} onClick={back}><ArrowLeft/></button>
          <b>{headings[page]}</b>
          <button aria-label="关闭项目" onClick={()=>open()}><X/></button>
        </header>
        {message&&<div className="gb-saved" role="status"><Check/>{message}
          <button onClick={()=>move("试骑")}>去试骑</button></div>}
        {(page==="all"||page==="search")&&<label className="gb-find"><Search/>
          <input ref={searchRef} type="search" value={search} aria-label={page==="all"?"找维修项目":"查找零件与故障"}
            placeholder={page==="all"?"查症状或部件":"名称、英文、症状…"} onChange={e=>input(e.target.value)}/></label>}
        <div key={page+(part?.id??"")} className="gb-scroll">
          {page==="part"&&part?<PartCard p={part} ctx={ctx}/>:
            page==="search"?<SearchResults ctx={ctx} query={search}/>:
            page==="finish"?<Finish b={b}/>:
            page==="reference"||page==="tools"?<Reference b={b} index={index} pick={pick} start={tab} activate={props.activate}/>:
            page==="live"?<>
              <small>{plan.family} · 按本车配置显示</small>
              <Adjustments ctx={ctx} group={[...Object.keys(bench),"shock","tube","seat"] as Station[]}/>
            </>:page==="all"?<>
              {!search&&<div className="gb-row gb-shortcuts">
                <button onClick={()=>begin(lookup("hg"))}>拆装飞轮</button>
                <button onClick={()=>begin(lookup("thorn"))}>补胎查漏</button>
                <button onClick={random} title="连续处理两单"><Dices/>随机接车</button>
              </div>}
              <small>独立故障练习 · 保留本车设置</small>
              <JobList ctx={ctx} list={jobs.filter(j=>(j.name+j.brief+titles[j.station]).includes(search.trim()))}/>
            </>:page==="calls"?<>
              <small>整车盲检 · {menu.filter(c=>passed.has(c.id)).length} / {menu.length} 已交接</small>
              <div className="gb-list">{menu.map(c=><button key={c.id} aria-label={"接车"+c.name} onClick={()=>receive(c)}>
                <span><b>{c.name}</b><small>{c.line}</small></span>{passed.has(c.id)?<Check/>:<ChevronRight/>}</button>)}</div>
            </>:null}
        </div>
      </aside>,stage.parentElement!)}
    {home&&createPortal(<div className="gr-dock">
      <button className="gr-feature" onClick={()=>open("live")}><Settings2/><span><b>调校本车</b><small>动手或精调</small></span></button>
      <button aria-label="本车上架" className={signs.size?"gr-check":""} onClick={()=>receive(stand)}>
        <Activity/><span><b>本车上架</b><small>{signs.size?signs.size+" 项变化":"原车检查"}</small></span>
      </button>
      <button onClick={()=>open("all")}><ClipboardList/><span><b>全部维修</b><small>{jobs.length} 个情境</small></span></button>
      <button onClick={()=>open("calls")}><ScanSearch/><span><b>押后接车</b><small>整车盲检</small></span></button>
      <button className="v5-cta" onClick={()=>move("试骑")}><Play/><span><b>出库试骑</b><small>验证调校</small></span></button>
    </div>,stage.parentElement!)}
  </>;
}

function Explode({b,close,inspect}:{b:GarageProps["b"];close:()=>void;inspect:()=>void}){
  const fraction=useView(v=>v.explosion);
  const [,update]=useReducer(n=>n+1,0);
  return <div className="gb-roller gb-spread">
    <button aria-label="合拢整车" className="gb-start" onClick={close}><RotateCcw/>合拢</button>
    <input type="range" aria-label="整车分解" min={0} max={100} value={Math.round(fraction*100)}
      onChange={e=>patch({explosion:+e.target.value/100})}/>
    <output>{Math.round(fraction*100)}%</output>
    <button aria-pressed={b.inspect.labelled} onClick={()=>{b.inspect.labelled=!b.inspect.labelled;b.draw();update()}}>标注</button>
    <button aria-pressed={b.hoses.shown} onClick={()=>{b.hoses.shown=!b.hoses.shown;b.draw();update()}}>管线</button>
    <button aria-label="多级分解" className="gb-start" onClick={inspect}>逐件查看</button>
  </div>;
}
