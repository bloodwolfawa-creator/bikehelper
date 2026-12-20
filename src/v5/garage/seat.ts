import {legGap} from "../practice";
import {mm} from "../../engine/frameDatums";
import {defaultFit,seatAxis,type RiderFit} from "../rider/fit";
import {op,step,miss,limit,note,finish,type Work,type Operation,type Board} from "./model";
import {Rig,ink,silver,amber,teal,bright} from "./rig";
import {keyTool} from "./parts";

function fit(w:Work,height:number,visible:boolean):RiderFit{
  return {...(w.live?w.bike.fit:defaultFit),saddle:height,pose:"seated",visible,joints:visible};
}
function reach(w:Work){return legGap(fit(w,w.v.height,true),w.bike.road)}
const adjust=(w:Work,d:number)=>limit(Math.round(w.v.height-55*d),675,830);
const gap=(v:number)=>v>1?"最大触及缺口 "+v.toFixed(1)+" mm":"整圈可触及";
export function seat(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const spin=op("crank","曲柄","hand","spin","模拟坐姿，转动曲柄。复核会完整采样一周。",()=>{
    const value=reach(w);
    if(!n){
      v.startGap=value;
      step(w,gap(value)+"。记下原位，先让骑手下车。",1,"ruler");
      return;
    }
    if(value>1&&!w.live){
      step(w,"仍需要调整座高。",2);
      miss(w,gap(value)+"，再卸载、松开座夹，小量降低座高。");return;
    }
    finish(w,gap(value)+"。"+(value>1?"本车座高仍影响踩踏。只供模拟试验。":"已检查完整一圈，触及结果不能替代实车适配。"));
  });
  switch(n){
    case 0:case 6:ops.push(spin);break;
    case 1:ops.push(op("seat","坐垫基准","ruler","tap","用量规从中轴中心沿座管轴线量到坐垫，记录原位。",()=>{
      v.mark=v.height;
      step(w,"记录 "+v.mark+" mm。练习夹具的可调区是 675–830 mm。实车还须核对座管和车架的插入限制。",2,"hex");
    }));break;
    case 2:ops.push(op("clamp","座夹螺栓","hex","ccw","托住坐垫，松开座夹，保留螺纹啮合。",()=>{
      v.open=1;step(w,"座管可以沿轴线移动。刻度只适用于这辆模拟车。");
    }));break;
    case 3:{
      const slide=op("seat","坐垫","hand","lift","直接拖动坐垫。上下小量调整，注意插入标记。",d=>{
        const at=adjust(w,d);
        if(v.height===at){miss(w,"达到模拟车调节边界，请勿继续拉出或压入。");return}
        v.height=at;
        const change=v.height-v.mark;
        note(w,v.height+" mm · "+(change?"比标记"+(change>0?"高":"低")+Math.abs(change)+" mm":"已回到原位")+"。先检查坐垫朝向。","info");
      },{minimum:.04});
      const align=op("nose","坐垫前端","hand","tap","对照车架中心线，扶正坐垫前端。",()=>{
        step(w,"方向已对正。锁紧时保持高度和方向。",4,"torque");
      });
      const done=w.live?v.mark!==v.height:v.height<736;
      ops.push(...(done?[align,{...slide,optional:true}]:[slide,{...align,optional:true}]));
      break;
    }
    case 4:ops.push(op("clamp","座夹螺栓","torque","cw","保持坐垫位置，按教具预设值锁紧座夹。",()=>{
      v.open=0;step(w,"座夹已固定。复核刻线和方向，检查坐垫有无滑动。");
    }));break;
    case 5:ops.push(op("seat","坐垫","hand","rock","轻轻左右推拉，核对座管与坐垫均固定，再让骑手上车。",()=>{
      step(w,"位置稳固，检查一圈踩踏中的最大触及缺口。");
    }));break;
  }
  const phase=["踩踏检查","记录原位","卸载与松开","设置座高","锁紧座夹","固定复查","整圈复查"][n];
  return {scene:"seat",phase,reading:v.height+" mm"+(v.mark&&n>=3?" · 起始 "+v.mark:""),ops,
    tools:["hand","ruler","hex","torque"],progress:w.done?1:n/7,
    extra:id=>{
      if(id==="seat"&&!v.open){miss(w,"座夹仍在固定座管，不要强拉。");return true}
      if(id==="clamp"&&n===3){miss(w,"先扶正坐垫前端并核对高度。");return true}
      return false;
    }};
}

// This station uses the fitted bicycle itself. Only the gauge and wrench
// are drawn over the projected contact points in a second render pass.
export function seatModel(m:Rig,w:Work){
  const {v}=w,n=v.step,whole=!n||n===6;
  const pin=m.group(m.root,0,0,0,"seat"),nose=m.group(m.root,0,0,0,"nose");
  const clamp=m.group(m.root,0,0,0,"clamp"),crank=m.group(m.root,0,0,0,"crank");
  const gauge=m.group(m.root),ruler=m.group(gauge);
  const reading=m.group(gauge),mark=m.group(gauge);
  const start=n===1?0:635,end=840;
  let height=v.height,turns=0,lean=0;
  m.fit(580,850);
  m.at("seat",pin,[0,0,0],n===3?[-172,v.height>v.mark?-79:54]:[-137,-34],66);
  m.at("nose",nose,[0,0,0],[114,-33],42);
  m.at("clamp",clamp,[0,0,1],[-133,56],42);
  m.at("crank",crank,[0,0,0],[123,67],68);
  if(n===1||n===3){
    // Scale the strip along the graduated axis. The two physical stops,
    // pointer and reference mark retain their shape when the view changes.
    m.box(ruler,ink,[0,.5,3],[18,1,3]);
    for(let j=start;j<=end;j+=n===1?10:5){
      const major=j%(n===1?50:25)===0;
      m.box(ruler,major?amber:bright,[major?1:4,(j-start)/(end-start),6],[major?15:8,n===1?.003:.005,2]);
    }
    m.disk(gauge,teal,[0,0,8],7,5);
    m.box(reading,teal,[11,0,10],[43,4,4],1);
    m.disk(reading,bright,[0,0,14],6,3);
    if(n===3){
      m.box(mark,amber,[-7,0,9],[26,4,3],1);
      m.label(mark,"原位",[-42,0,9],43,20,ink,"#ffce81");
    }
  }
  if(n>=2&&n<=5){
    m.disk(clamp,silver,[0,0,11],17,9);
    m.bolt(clamp,[0,0,18],12);
    if(n===2||n===4)keyTool(m,clamp,31,w.tool,1.15);
    if(v.open)m.ring(clamp,amber,[0,0,25],21,2);
  }
  if(whole)m.ring(crank,teal,[0,0,0],28,2);
  if(n===3)m.ring(nose,amber,[0,0,0],13,2);
  m.onDrag("seat",q=>{
    if(n===3){
      height=adjust(w,q);m.feedback=q?"座高 "+height+" mm":"";
    }else if(n===5)lean=q*.017;
  });
  m.onDrag("crank",q=>{turns=Math.abs(q)%1});
  m.mounted=()=>{
    const world=m.b.showSeat({...m.view,fit:fit(w,height,whole),turns,lean,measuring:n===1});
    if(whole&&turns)m.feedback=m.b.currentLegGap>1?"脚踏缺口 "+m.b.currentLegGap.toFixed(1)+" mm":"脚踏可触及";
    const a=world?.get("saddle"),post=world?.get("seatpost.collar"),bb=world?.get("frame.bottom_bracket_shell");
    if(!a||!post||!bb)return;
    pin.position.copy(m.projected(a,.07,.046));
    nose.position.copy(m.projected(a,.32,.035));
    clamp.position.copy(m.projected(post,-.025,0,.05));
    crank.position.copy(m.projected(bb,0,0,.17));
    if(n===1||n===3){
      const at=(value:number)=>m.projected(bb,seatAxis.x*mm(value),seatAxis.y*mm(value),0);
      const from=at(start),to=at(end);
      const dx=to.x-from.x,dy=to.y-from.y;
      gauge.rotation.z=-Math.atan2(dx,dy);
      gauge.position.copy(from);gauge.translateX(-43);
      ruler.scale.y=Math.max(1,to.distanceTo(from));
      reading.position.y=at(height).distanceTo(from);
      if(n===3)mark.position.y=at(v.mark).distanceTo(from);
    }
  };
}
