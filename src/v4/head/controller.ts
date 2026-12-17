import { locate, patch, useView } from "../../state";
import { replaceHead } from "../../engine/explode";
import type { U1LayoutReport } from "../../ui/shell";
import type { Interaction } from "../foundation/contracts";
import { catalog, initial, openSlot, type Choice, type Slot } from "./model";
import { Stage, gestures } from "./view";

type Level=Interaction["level"];
const params=new URLSearchParams(location.search);
const plate=params.get("plate") || "";
export class Head {
  stage!:Stage;
  fork=initial;
  list?:ReturnType<typeof catalog>;
  detail:Choice["detail"]="low";
  slot?:Slot;
  playing=0;
  backwards=false;
  error="";
  failures:string[]=[];
  change=()=>{};
  private ticket=0;
  private pending?:Slot;
  private stopListening?:()=>void;
  constructor(public canvas:HTMLCanvasElement) {
    this.stage=new Stage(canvas,plate);
    gestures(this.stage,id=>this.select(id),()=>this.change());
    patch({selected:"",highlight:[],explosion:0});
    this.stopListening=useView.subscribe((s,prev)=>{
      const f=this.stage.frame;
      if(!f)return;
      if(s.focus!==prev.focus && !s.cameraId && !s.highlight.length) {
        this.stop();
        this.stage.setView("assembly");
        if(s.selected)patch({selected:""});
      } else {
        f.progress=s.explosion;
        f.selectedId=f.order.includes(s.selected)?s.selected:null;
      }
      this.stage.draw();
      this.change();
    });
  }
  layout=(r:U1LayoutReport)=>{
    this.stage.resize(r);
    if(!this.ticket) void this.load(initial);
  };
  async load(fork:string) {
    const stage=this.stage, ticket=++this.ticket;
    this.stop();
    this.pending?.clear();
    const slot=openSlot(fork,stage.layout.safeArea,params.has("test")?params.get("fail") || "":"");
    this.pending=slot;
    try {
      const first=await slot.select(plate==="A"?"builtin":"low");
      if(ticket!==this.ticket) return;
      const old=stage.frame;
      const frame=old?replaceHead(old,first.model.frame.anchors):{accepted:true,frame:{...first.model.frame,level:"local" as const}};
      if(!frame.accepted)throw Error("换件锚点不完整");
      if(!old) stage.facing="rear";
      stage.detach();
      this.slot?.clear();
      this.fork=fork;
      this.slot=slot;
      this.pending=undefined;
      this.error="";
      this.install(first,frame.frame);
      if(first.detail!=="low")return;
      // First paint is the light model. Promote once on entering a close view.
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      if(ticket===this.ticket && stage.frame.level!=="assembly")await this.promote();
    }catch(e){
      if(ticket!==this.ticket)return;
      if(slot!==this.slot) slot.clear();
      this.pending=undefined;
      this.error="载入失败，请重新选择前叉";
      console.error(e);
      this.change();
    }
  }
  private promoting?:Slot;
  async promote() {
    const slot=this.slot,stage=this.stage;
    if(!slot || slot===this.promoting || this.detail!=="low" || this.failures.length) return;
    this.promoting=slot;
    stage.detach();
    try{
      const next=await slot.select("high");
      if(this.slot!==slot)return;
      const refreshed=replaceHead(stage.frame,next.model.frame.anchors);
      if(!refreshed.accepted)throw Error("精度切换失败");
      this.install(next,refreshed.frame);
    }finally{if(this.promoting===slot)this.promoting=undefined}
  }
  private install(choice:Choice,frame:Interaction) {
    this.detail=choice.detail;
    this.failures=choice.failures;
    this.list=catalog(choice.model,this.fork);
    this.stage.attach(choice.model,frame);
    const id=frame.selectedId || "";
    patch({selected:id,highlight:id?[id]:[],cameraId:id,
      slotSelection:{...useView.getState().slotSelection,"slot.fork":this.fork}});
  }
  select(id?:string) {
    if(id)locate([id]);
    else patch({selected:"",highlight:[],cameraId:""});
  }
  level(level:Level) {
    const s=this.stage;
    if(!s.frame)return;
    s.frame.level=level;
    if(s.frame.camera==="auto")s.facing=level==="assembly"?"front":"joint";
    s.draw();
    this.change();
    if(level!=="assembly")void this.promote();
  }
  view(name?:string) {
    if(!this.stage.frame)return;
    this.stage.setView("view");
    if(name)this.stage.facing=name;
    this.stage.draw();
    this.change();
  }
  stop() {
    cancelAnimationFrame(this.playing);
    this.playing=0;
    this.change();
  }
  play(reverse=false) {
    const progress=useView.getState().explosion;
    if(this.playing&&!reverse){this.stop();return}
    this.stop();
    this.backwards=reverse?!this.backwards:progress===1 || (progress!==0 && this.backwards);
    let time=performance.now();
    const tick=(now:number)=>{
      const step=Math.min(80,Math.max(0,now-time))/2800;
      time=now;
      const next=Math.min(1,Math.max(0,useView.getState().explosion+step*(this.backwards?-1:1)));
      this.playing=(this.backwards?next>0:next<1)?requestAnimationFrame(tick):0;
      patch({explosion:next});
    };
    this.playing=requestAnimationFrame(tick);
    this.change();
  }
  destroy() {
    ++this.ticket;
    this.stopListening?.();
    this.stop();
    this.stage.detach();
    this.pending?.clear();
    this.slot?.clear();
    this.stage.renderer.dispose();
  }
}
