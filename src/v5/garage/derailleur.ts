import {op,note,step,finish,miss,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,gun,black,teal,bright,grey,silver,ink,amber,aqua,red} from "./rig";
import {tag} from "./disc";
import {keyTool,lever} from "./parts";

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
      add(op("clamp","夹线螺栓","hex","ccw","退到最小飞轮侧，松开夹线螺栓。",()=>step(w,"线头已释放。导向槽要对正。",3,"cable")));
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
  const x=289,y=327,i=v.pos??(w.live?w.bike.at:Math.floor(last/2));
  const rack=m.group(m.root,x,y,0);
  m.box(rack,grey,[0,44,-21],[365,36,31],8);
  m.label(rack,"大飞",[ -151,127,0],85,22);m.label(rack,"小飞",[154,127,0],85,22);
  const tooth=(gear:number)=>(.5-gear/last)*280;
  const base=(g:number)=>-34-64*(teeth[g]-teeth[0])/(teeth[last]-teeth[0]);
  for(let j=0;j<=last;j++){
    const dx=tooth(j),dy=base(j),h=76-dy;
    const cog=m.group(rack,dx,dy,3);
    m.box(cog,j===i?teal:j%2?grey:gun,[0,h*.5,0],[13,h,29],3);
    m.box(cog,j===i?aqua:silver,[0,-4,12],[10,18,14],3);
    for(let k=0;k<4;k++)m.box(cog,j===i?aqua:silver,[0,dy*.025+16+k*17,17],[10,7,5],1);
    m.label(rack,String(teeth[j]),[dx,94,20],26,18,j===i?teal:ink);
  }
  const target=tooth(i);
  const delta=(i===0?v.high||0:i===last?v.low||0:v.index||0)*-10;
  const at=v.cable&&!v.pulled?tooth(0):target+delta;
  const h=base(i)-71-(v.gap||0)*13;
  const guide=m.group(rack,at,h,18,"gauge");guide.rotation.z=v.hanger?.22:0;
  m.box(guide,gun,[0,-32,0],[27,144,28],9);
  m.box(guide,black,[0,-3,19],[42,71,27],12);
  m.box(guide,grey,[0,2,34],[14,57,13],5);
  for(let j=-1;j<=1;j++)m.box(guide,silver,[0,j*18,41],[21,11,6],1);
  m.ring(guide,grey,[0,-68,15],11,4);
  m.at("gauge",guide,[0,0,27],[-111,56]);
  m.rod(rack,amber,[target,79,69],[target,-245,69],1.2);
  const line=m.group(rack,0,0,48);
  const start=base(i)+29;
  const rollers=Array.from({length:9},()=>m.group(line));
  for(const [k,r] of rollers.entries()){
    m.box(r,k%2?gun:grey,[0,0,0],[23,12,8],3);
    m.box(r,k%2?silver:bright,[0,1,5],[12,7,4],1);
  }
  function follow(){
    const end=guide.position.y-14;
    for(const [j,roller] of rollers.entries()){
      const q=j/8;
      roller.position.set(target+(guide.position.x-target)*q,start+(end-start)*q,0);
      roller.rotation.z=Math.atan2(guide.position.x-target,start-end);
    }
  }
  m.before=follow;
  m.rod(guide,v.hanger||delta?red:aqua,[0,37,54],[0,-81,54],2);
  m.label(rack,"后视 · "+teeth[i]+"T",[0,127,0],183,24);
  const box=m.group(m.root,691,235,0);
  m.box(box,gun,[0,0,0],[237,139,52],26);
  m.box(box,ink,[0,6,23],[215,102,31],16);
  const controls=([[ "H",-70,v.high||0],["L",0,-(v.low||0)],["B",70,v.gap]] as const);
  for(const [id,p,val] of controls){
    const screw=m.group(box,p,5,40,id);
    m.disk(screw,grey,[0,0,0],22,11);m.disk(screw,silver,[0,0,7],16,10);
    for(const a of [0,Math.PI/2])m.box(screw,black,[0,0,13],[22,5,4],1,a-val*.35);
    if(w.tool==="cross"&&fault(w)===id)keyTool(m,screw,15,w.tool,.6);
    m.label(box,id,[p,41,52],33,24,bright);
    m.at(id,screw,[0,0,15],[p*1.8,-72]);
  }
  const knob=m.group(box,-132,-87,10,"barrel");
  m.path(box,black,7,[-84,-40,0],[-99,-89,0],[-175,-89,0],[-193,-23,0],[-172,158,0]);
  m.disk(knob,teal,[0,0,7],31,26,16);
  m.ring(knob,aqua,[0,0,21],22,2);
  m.bolt(knob,[0,0,20],13);
  m.box(knob,amber,[24*Math.sin(v.index*.44),24*Math.cos(v.index*.44),28],[6,11,7],1,-v.index*.44);
  m.at("barrel",knob,[0,0,23],[-62,63]);
  const shifter=m.group(m.root,674,409,5);
  // A continuous handlebar, cable housing and two pivoted thumb levers.
  m.rod(shifter,gun,[-174,29,-21],[146,29,-21],12);
  m.rod(shifter,black,[45,29,-19],[140,29,-19],18);
  for(let j=0;j<9;j++)m.rod(shifter,grey,[51+j*10,29,-19],[53+j*10,29,-19],18.5);
  m.box(shifter,gun,[-79,12,1],[137,53,41],15);
  m.path(shifter,black,7,[-155,-16,-5],[-150,6,0],[-136,14,0]);
  lever(m,shifter);
  const paddle=m.group(shifter,35,-28,23,"paddle");
  m.box(paddle,teal,[11,-14,0],[49,23,16],7,-.35);
  m.at("paddle",paddle,[9,-14,0],[113,4]);
  if(w.live&&n===2){
    for(const [id,dx,d] of [["upOne",-64,1],["downOne",-106,-1]] as const){
      const thumb=m.group(shifter,dx,12,22,id);
      m.disk(thumb,ink,[0,0,0],21,13);
      m.bolt(thumb,[0,0,10],9);
      m.rod(thumb,gun,[d*4,-8,0],[d*19,-39,0],10);
      const pad=m.group(thumb,d*20,-43,7);
      pad.rotation.z=d*.21;
      m.box(pad,teal,[0,0,0],[56,31,14],8);
      m.box(pad,bright,[0,0,8],[17,3,2],.8);
      if(d<0)m.box(pad,bright,[0,0,8],[3,17,2],.8);
      for(const n of [-1,1])m.box(pad,aqua,[n*18,0,7],[2,15,3],1);
      m.at(id,pad,[0,0,10],d>0?[48,-78]:[-26,-99],30);
      m.onDrag(id,q=>{thumb.rotation.z=d*q*.29;guide.position.x=tooth(limit(i+d*q,0,last))+delta});
    }
  }
  const bolt=m.group(box,67,-92,17,"clamp");
  m.disk(bolt,ink,[0,0,0],33,14);m.bolt(bolt,[0,0,9],19);m.at("clamp",bolt,[0,0,19],[73,51]);
  if(n===2||n===4)keyTool(m,bolt,26,w.tool,.7);
  const cable=m.group(box,13,-117,17,"cable");
  m.path(cable,silver,3,[-60,31,0],[-15,6,0],[32,1,0],[81,0,0],[145,v.cable&&!v.pulled?-57:-7,0]);
  m.at("cable",cable,[122,-13,0],[47,45]);
  m.onDrag("paddle",d=>{
    paddle.position.y=-28-d*24;
    guide.position.x=v.cable?at:tooth(limit(i+d*3,0,last))+delta;
  });
  m.onDrag("barrel",d=>{knob.rotation.z=-d;guide.position.x=at+d*12});
  if(n===9)tag(m,m.root,752,133);
}
