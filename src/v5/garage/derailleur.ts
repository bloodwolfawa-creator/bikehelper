import {commitTravel,op,note,step,finish,miss,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,gun,black,teal,bright,grey,silver,ink,amber,aqua,red} from "./rig";
import {tag} from "./disc";
import {hubSection,keyTool} from "./parts";
import {rearMech,trigger} from "./shiftingParts";
import {closedRoute,runningChain} from "./train";
import {cogZ,gearR,pitch,plus,ray,upperCentre,type XY} from "../design/geometry";

function fault(w:Work){
  const v=w.v;
  return v.hanger?"hanger":v.cable?"clamp":v.high?"H":v.low?"L":v.gap?"B":v.index?"barrel":"";
}
const partNames:Record<string,string>={H:"H 限位",L:"L 限位",B:"B 螺钉",barrel:"微调旋钮",clamp:"夹线螺栓"};
const symptom=(w:Work)=>{
  const v=w.v;
  return v.hanger?"导轮平面倾斜":v.cable?"指拨动作，线头空滑":v.high>0?"小飞够不到":v.high<0?"小飞侧越界":
    v.low>0?"大飞侧越界":v.low<0?"大飞够不到":v.gap>0?"导轮间隙过大":v.gap<0?"导轮过近":
    v.index<0?"导轮偏小飞侧":v.index>0?"导轮偏大飞侧":"索引与间隙正常";
};
export function shifting(w:Work):Board{
  const {v}=w,n=v.step;
  const tools:Tool[]=["hand","cross","ruler","hex","torque","cable"];
  const ops:Operation[]=[],add=(...a:Operation[])=>ops.push(...a);
  const {teeth}=w.bike,last=teeth.length-1,mid=Math.floor(last/2);
  const issue=fault(w),out=v.high<0||v.low>0;
  const go=op("paddle","换挡拨片","hand","down","手转传动，压动指拨，比较导轮和目标齿片。",()=>{
    v.pos=issue==="H"?0:issue==="L"||issue==="B"?last:w.live?w.bike.at:mid;
    step(w,symptom(w)+"。检查吊耳平面和定位基准。",1,"ruler");
  });
  if(n===0)add(go);
  if(n===1)add(op("gauge","导轮平面","ruler","tap","对照导轮与飞轮的平面，区分整体偏斜和可调偏差。",()=>{
    step(w,v.hanger?"校验线不平行，继续调线会让另一端更偏。":symptom(w)+"。"+(!issue?"可以自由微调，按指拨测试。":"观察调节后的变化。"),v.hanger?9:2);
  }));
  if(n===9)add(op("tag","停用牌","hand","down","标记吊耳异常，隔离送修。",()=>finish(w,"已停止继续换挡，避免后拨与辐条干涉。")));
  if(n===2){
    const turn=(id:string,key:string,sign:number,hint:string)=>op(id,partNames[id],id==="barrel"?"hand":"cross","turn",hint,d=>{
      const value=limit((v[key]||0)+sign*Math.sign(d),-3,3);
      v[key]=value;
      if(key==="high")v.pos=0;
      if(key==="low"||key==="gap")v.pos=last;
      if(key==="index"&&(!w.live||v.pos===0||v.pos===last))v.pos=mid;
      if(w.live)v.testCog=teeth[v.pos];
      note(w,symptom(w)+(fault(w)?"。继续观察，不要强推过限位。":"。双向试换挡复查。"),fault(w)?"info":"ok");
    },{optional:issue!==id});
    if(v.cable){
      add(op("clamp","夹线螺栓","hex","ccw","退到最小飞轮侧，松开夹线螺栓。",()=>{v.pos=0;step(w,"线头已释放。导向槽要对正。",3,"cable")}));
    }else{
      add(turn("barrel","index",-1,v.index<0?"逆时针旋出微调旋钮增加线张力。":"顺时针旋入微调旋钮减小线张力。"),
        turn("B","gap",1,v.gap<0?"顺时针转 B 螺钉，让导轮远离大飞。":"逆时针转 B 螺钉，缩小过大的间隙。"),
        turn("H","high",1,v.high>0?"逆时针释放 H 限位，复核小飞一端。":"顺时针收紧 H 限位，避免向小飞外侧越界。"),
        turn("L","low",-1,v.low<0?"逆时针释放 L 限位，复核大飞一端。":"顺时针收紧 L 限位，避免向辐条侧越界。"));
      add(op("paddle","换挡拨片","hand","down","低负载向大齿片方向逐级试换挡。",()=>{
        if(fault(w)){miss(w,symptom(w)+(out?"，触发保护，不能继续换挡。":"，换挡未通过。"));return}
        v.pos=last;step(w,"上行顺畅，检查回程。",5);
      },{optional:!!issue}));
      if(w.live){
        const shift=(d:number)=>{
          const next=limit(v.pos+d,0,last);
          if(next===v.pos){note(w,"已到"+(d>0?"最大":"最小")+"齿片，没有更多档位。","info");return}
          if(next===0&&v.high||next===last&&v.low){
            miss(w,next===0?"H 限位异常，停止向小飞换挡。":"L 限位异常，停止向大飞换挡。");return;
          }
          v.pos=next;v.testCog=teeth[next];
          const trouble=next===last&&v.gap<0?"顶到大飞，检查导轮间隙。":
            Math.abs(v.index)>1?(Math.sign(v.index)===d?"导轮越过目标，链条有跳动。":"拨片已动，换挡迟滞。"):"手转传动，观察导轮和链线。";
          note(w,v.testCog+"T · "+trouble,"info");
        };
        add(op("upOne","轻一挡","hand","tap","拨向大齿片，观察链条。",()=>shift(1),{optional:true}),
          op("downOne","重一挡","hand","tap","释放一挡，观察回程。",()=>shift(-1),{optional:true}));
      }
      ops.sort((a,b)=>Number(!!a.optional)-Number(!!b.optional));
    }
  }
  if(n===3)add(op("cable","线头","cable","right","沿夹线槽把线头理直，去掉松弛。",()=>{v.pulled=1;step(w,"线头回到导槽。保持轻张力。",4,"torque")}));
  if(n===4)add(op("clamp","夹线螺栓","torque","cw","按本夹线座的规格固定。",()=>{v.cable=0;step(w,"线头已锁住，再检查指拨行程。",2)}));
  if(n===5)add(op("paddle","释放拨片","hand","up","逐级回到小齿片，确认两端没有越界。",()=>{
    v.pos=0;finish(w,"双向索引、导轮间隙和两端限位复查完成。");
  }));
  return {scene:"shift",phase:n<=1?"定位":n===9?"隔离":n===5?"复查":"微调",tools,ops,
    reading:teeth.length+" 速 · "+teeth[v.pos??(w.live?w.bike.at:mid)]+"T · "+(n?symptom(w):"观察指拨与导轮"),progress:w.done?1:(n===9?.8:n/6),
    extra:(id)=>{
      if(v.hanger&&Object.hasOwn(partNames,id)){miss(w,"吊耳平面异常。旋钮改变的是拉线量，不能纠正倾斜。");return true}
      if(v.cable&&id==="barrel"){miss(w,"线头没有被固定，旋钮改变不了导轮位置。");return true}
      return false;
    }};
}
export function shiftingModel(m:Rig,w:Work){
  const {v}=w,n=v.step;
  const {teeth}=w.bike,last=teeth.length-1;
  const defect=fault(w),mid=Math.floor(last/2);
  const position=limit(v.pos??(w.live?w.bike.at:mid),0,last);
  const inspect=defect==="H"?0:defect==="L"||defect==="B"?last:position;
  const i=n?position:inspect?inspect-1:Math.min(1,last);
  const rear=m.group(m.root,195,303,0),bar=m.group(m.root,847,m.portrait?346:399,0);
  rear.scale.setScalar(m.portrait?.95:1.17);
  rear.rotation.y=.48;rear.rotation.x=-.12;
  bar.scale.setScalar(m.portrait?2.1:1.80);bar.rotation.y=-.84;
  const axle:XY=[0,0];
  m.disk(rear,gun,[0,0,0],16,150);
  hubSection(m,rear,139,true);
  m.disk(rear,black,[0,0,78],15,16);m.bolt(rear,[0,0,86],7);
  m.rod(rear,teal,[0,0,76],[160,69,54],11);
  const ring:XY=[417,-48];
  m.path(rear,teal,11,[0,0,76],[220,-44,62],[339,-52,46],[...ring,31]);
  m.disk(rear,teal,[...ring,0],28,78);
  m.rod(rear,teal,[...ring,0],[ring[0]-24,ring[1]+91,0],17);
  m.disk(rear,grey,[...ring,21],19,83);
  const gears=m.group(rear);
  for(const [j,t] of teeth.entries()){
    const z=cogZ(j,teeth.length);
    m.gear(gears,j===i?teal:j%2?silver:grey,[0,0,z],gearR(t)+3.3,t,14,1.9);
    if(j<last)m.washer(gears,gun,[0,0,z-2],17,14,2.2,24);
  }
  const mech=rearMech(m,rear);
  const r=m.group(rear,...ring,54);
  m.gear(r,gun,[0,0,0],gearR(32)+3,32,46,4);
  m.disk(r,ink,[0,0,0],16,15);
  m.bolt(r,[0,0,11],9);
  for(let k=0;k<4;k++)m.rod(r,ink,[0,0,0],[51*Math.cos(k*Math.PI/2),51*Math.sin(k*Math.PI/2),0],6);
  const run=runningChain(m,rear,pitch,4.9);
  const reference=m.group(rear);reference.visible=n===1||w.tool==="ruler";
  m.rod(reference,amber,[0,-6,0],[0,-209,0],1.1);
  m.at("gauge",mech.lead,[0,0,9],[-104,58],25);
  const tailPiece=m.group(mech.moving,36,15,14,"cable");
  const {paddle,barrel,up,down,shifter}=trigger(m,bar);
  shifter.rotation.y=1.47;shifter.rotation.z=.19;
  m.rod(bar,gun,[-88,6,-9],[86,-6,6],11.5);
  m.rod(bar,black,[-99,7,-10],[-18,1,-5],15.1);
  for(let j=0;j<12;j++)m.rod(bar,gun,[-94+6*j,7-j*.49,-10+j*.4],[-92+6*j,7-j*.49,-10+j*.4],15.4,12);
  m.at("barrel",barrel,[0,0,8],[46,50],23);
  m.at("paddle",paddle,[-38,-8,15],[58,64],28);
  m.at("upOne",up,[-44,-9,15],[-111,17],19);
  m.at("downOne",down,[-42,23,3],[-54,-55],19);
  const port=m.group(rear,360,-45,28);
  m.hose(m.root,black,3.25,barrel,[0,0,6],[73,-117,-94],port,[0,0,0],[135,-94,-73]);
  m.hose(m.root,black,3.25,port,[0,0,0],[-218,29,-16],mech.ferrule,[0,0,0],[-191,-124,19]);
  m.hose(rear,silver,1.3,mech.clamp,[0,0,2],[13,2,0],tailPiece,[0,0,0],[-12,0,0]);
  m.rod(tailPiece,grey,[-4,0,0],[6,0,0],2.3);
  m.at("cable",tailPiece,[0,0,1],[100,26],18);
  m.at("clamp",mech.clamp,[0,0,7],[105,-36],21);
  const tail=(t:number)=>tailPiece.position.set(20+32*t,-4+24*t,16);
  tail(v.cable&&!v.pulled?0:1);
  if(n===3||n===4||v.cable)keyTool(m,mech.clamp,11,w.tool,.28);
  const articulations=["B","H","L"] as const;
  const read=(key:string)=>v[key]||0;
  function show(value:number,key="",delta=0,q=0){
    const target=limit(value,0,last),actual=v.cable?0:target;
    const j=Math.floor(actual),k=Math.min(j+1,last),u=actual-j;
    const error=(id:string)=>limit(read(id)+(key===id?delta:0),-3,3);
    const off=(j:number)=>error(j===0?"high":j===last?"low":"index");
    const correction=off(j)+(off(k)-off(j))*u;
    const cog=teeth[j]+(teeth[k]-teeth[j])*u;
    const z=cogZ(actual,teeth.length),gz=z+2.1*correction;
    const G=upperCentre(axle,cog,10+error("gap")*2.1);
    const J=ray(G,(-149+104*(last?actual/last:.5))*Math.PI/180,114);
    mech.set(axle,G,J,gz,q,v.hanger?.23:0);
    reference.position.set(G[0],G[1]+47,cogZ(target,teeth.length));
    gears.rotation.z=-q*Math.PI*2/cog;r.rotation.z=-q*Math.PI/16;
    run(closedRoute([[...ring,54,gearR(32)],[...axle,z,gearR(cog)],[...G,gz,-gearR(12)],[...J,gz,gearR(12)]]),-q,1);
  }
  for(const [j,id] of articulations.entries()){
    const screw=mech.screws[j],key=id==="H"?"high":id==="L"?"low":"gap";
    screw.rotation.z=read(key)*(id==="L"?.35:-.35);
    if(w.tool==="cross"&&fault(w)===id)keyTool(m,screw,11,w.tool,.23);
    m.at(id,screw,[0,0,10],j===0?[-111,-45]:j===1?[-92,74]:[106,64],17);
    m.onDrag(id,q=>{
      const step=limit(q/commitTravel,-1,1),target=id==="H"?0:last;
      screw.rotation.z=read(key)*(id==="L"?.35:-.35)-step*.35;
      show(i+(target-i)*Math.abs(step),key,id==="L"?-step:step,step*7);
    });
  }
  for(const [id,part,d] of [["upOne",up,1],["downOne",down,-1]] as const){
    m.onDrag(id,q=>{
      const t=limit(q,0,1),next=limit(i+d,0,last);
      part.rotation.z=d*t*.29;
      show(next===0&&v.high||next===last&&v.low?i:i+(next-i)*t,"",0,t*6);
    });
  }
  m.onDrag("cable",q=>tail(limit(q/commitTravel,0,1)));
  m.onDrag("paddle",d=>{
    const t=limit(Math.abs(d)/commitTravel,0,1);
    paddle.rotation.z=limit(-d*.47,-.42,.42);
    if(v.cable)tail(.35*t);
    const goal=n===0?inspect:n===5?0:defect?i:last;
    show(i+(goal-i)*t,"",0,t*12);
  });
  m.onDrag("barrel",d=>{
    const step=limit(d/commitTravel,-1,1);
    barrel.rotation.z=-step*.44;
    const target=!w.live||i===0||i===last?mid:i;
    show(i+(target-i)*Math.abs(step),"index",-step,step*5);
  });
  show(i);
  if(n===9)tag(m,m.root,752,133);
}
