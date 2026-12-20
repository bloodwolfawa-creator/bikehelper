import {op,note,step,miss,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {dampers,staticFork} from "../physics";
import {Rig,gun,black,teal,bright,grey,silver,ink,amber,aqua,red,brass} from "./rig";

const rear=(w:Work)=>w.job.station==="shock";
export const psi=(w:Work)=>w.live?w.v.psi:rear(w)?172+w.v.air*30:76+w.v.air*15;
export const reboundValue=(w:Work)=>w.live?w.v.rebound:limit(44+w.v.slow*24,0,100);
const reading=(w:Work)=>staticFork(w.live?w.bike.values[rear(w)?"rearLoad":"frontLoad"]:rear(w)?470:340,{...dampers,psi:psi(w),locked:!!w.v.lock},rear(w))/(rear(w)?2.1:1);
export function suspension(w:Work):Board{
  const {v}=w,n=v.step,tools:Tool[]=["hand","air","ruler"];
  const ops:Operation[]=[],add=(...a:Operation[])=>ops.push(...a);
  const unlock=op("lock","锁止拨杆","hand","tap","让前叉处于开放状态。",()=>{
    v.cycles=0;v.lock=Number(!v.lock);note(w,v.lock?"锁止开启，先解除再测下沉量。":"已打开压缩通道。","info");
  });
  const sag=reading(w);
  const reset=op("seal","行程圈","hand","down","把行程圈推至防尘圈处。",()=>{
    if(v.lock){miss(w,"锁止中，无法读取正常下沉量。");return}
    v.sag=0;v.cycles=0;step(w,"零点对好，按骑行姿势加载。",1);
  });
  const changeAir=op("air","气阀","air","tap","用高压气筒连接气阀，读取压力。",()=>{
    v.pump=1;step(w,"当前示值 "+psi(w)+" psi，教具气压只用于本次模拟。",4,"air");
  });
  const pump=op("pump","气筒活塞","air","plunge","抽拉气筒，增加正气室压力。",()=>{
    if(w.live){v.psi=Math.min(rear(w)?280:145,v.psi+(rear(w)?30:15));v.air=Math.sign(v.psi-(rear(w)?172:76))}
    else v.air=limit(v.air+1,-2,3);
    note(w,"压力表 "+psi(w)+" psi。卸下气筒后重新测量。","info");
  });
  const bleed=op("bleed","微放气按钮","air","press","按住放气按钮，降低正气室压力。",()=>{
    if(w.live){v.psi=Math.max(rear(w)?85:35,v.psi-(rear(w)?30:15));v.air=Math.sign(v.psi-(rear(w)?172:76))}
    else v.air=limit(v.air-1,-2,3);
    note(w,"压力表 "+psi(w)+" psi。","info");
  });
  const rebound=op("dial","回弹旋钮","hand","turn","按旋钮的快慢刻度微调回弹。",d=>{
    v.cycles=0;
    if(w.live){v.rebound=limit(v.rebound+Math.sign(d)*8,0,100);v.slow=limit(Math.round((v.rebound-44)/20),-1,2)}
    else v.slow=limit(v.slow+Math.sign(d),-1,2);
    note(w,v.slow>0?"回弹较慢，观察连续冲击。":v.slow<0?"回弹较快，注意伸展冲击。":"回弹居中，连续压缩再试。","info");
  });
  const bounce=op("crown","叉肩","hand","pump","向下加载再释放，连续两次观察复位。",()=>{
    if(v.lock){miss(w,"锁止中，先解除再测。");return}
    if(!w.live&&v.air){step(w,"还需要调整气压。",3);miss(w,"下沉量仍偏离教学基准，先调整气压。");return}
    if(!w.live&&v.slow){
      v.packed=v.slow>0?1:0;v.checked=1;
      note(w,v.slow>0?"第一次没完全弹回，第二次剩余行程不足。往快的一侧调。":"回弹触顶。往慢的一侧调。","info");return;
    }
    v.packed=0;v.checked=1;v.cycles=(v.cycles||0)+1;
    if(v.cycles>1)finish(w,v.slow?"复测发现回弹"+(v.slow>0?"偏慢":"偏快")+"，试骑可以观察连续颠簸下的表现。":"下沉量已复测，连续两次压缩后均能恢复。");
    else note(w,v.slow?"回位速度有变化，再压一次比较。":"第一次回位正常，再压一次检查。");
  });
  switch(n){
    case 0:add(...v.lock?[unlock,reset]:[reset,{...unlock,optional:true}]);break;
    case 1:
      add(op("crown","叉肩","hand","down","保持轮胎接地，压下叉肩模拟骑手重量，再卸载。",()=>{
        v.sag=sag;step(w,"行程圈记录了加载时的位置。",2,"ruler");
      }));break;
    case 2:
      add(op("scale","行程刻度","ruler","tap","用量规读行程圈与防尘圈的距离。",()=>{
        step(w,"静态下沉 "+v.sag.toFixed(1)+" mm · "+(w.live?"本车当前加载":v.air<0?"偏深":v.air>0?"偏浅":"与本次教具基准吻合"),
          !w.live&&!v.air?5:3,v.air?"air":"hand");
      }));break;
    case 3:add(...w.live&&v.retest?[bounce,{...changeAir,optional:true}]:[changeAir,{...bounce,optional:true}] as Operation[],{...rebound,optional:true},{...unlock,optional:true});break;
    case 4:{
      const remove=op("air","气阀接头","hand","up","卸下高压气筒，重新对零、加载、读数。",()=>{
        v.pump=0;v.retest=1;step(w,"接头已拆下，复测行程。",0);
      });
      for(const o of v.air<0?[pump,bleed,remove]:v.air>0?[bleed,pump,remove]:[remove,pump,bleed])add({...o,optional:!!ops.length});
      break;
    }
    case 5:
      if(v.checked&&v.slow)add(rebound,{...bounce,optional:true});
      else add(bounce,{...rebound,optional:true});
      break;
  }
  if(rear(w))for(const a of ops){
    a.name=a.name.replace("叉肩","上眼座");
    a.instruction=a.instruction.replace("前叉","后胆").replace("叉肩","上眼座");
  }
  return {scene:w.job.station,phase:n<3?"测量下沉量":n===5?"复查回弹":"气室与回弹",
    reading:(v.lock?"已锁止":psi(w)+" psi")+" · "+(w.live?"回弹 "+reboundValue(w):v.slow>0?"回弹慢":v.slow<0?"回弹快":"回弹中"),
    tools,ops,progress:w.done?1:n===5?.86:Math.min(.76,n*.14+(v.retest?.29:0)),
    extra:(_id,t)=>{if(t==="air"&&n===1){miss(w,"不要在连接气筒时加载。先测量，再调整。");return true}return false}};
}
export function suspensionModel(m:Rig,w:Work){
  const {v}=w;
  const base=m.group(m.root,407,40,0);
  if(rear(w))return shockModel(m,w);
  // The unladen tyre contact stays at ground level. Only the crown and
  // attached stanchions move into the lowers in this front view.
  m.box(base,grey,[0,-20,0],[421,7,47],3);
  m.box(base,black,[0,118,0],[84,273,83],30);
  for(let i=0;i<12;i++)for(const d of [-1,1])m.box(base,gun,[d*17,i*22+3,41],[24,11,9],2,d*.41);
  m.rod(base,grey,[-107,72,0],[107,72,0],13);
  const shift=v.packed?48:0;
  const crown=m.group(base,0,-shift,0,"crown");
  m.box(crown,ink,[0,362,14],[251,55,68],18);
  m.box(crown,teal,[0,415,0],[66,85,49],14);
  m.bolt(crown,[0,361,48],14);
  for(const side of [-1,1]){
    const x=side*97;
    m.box(crown,brass,[x,261,5],[36,194,38],11);
    m.box(crown,amber,[x-9,266,24],[6,178,3],1);
    m.box(base,ink,[x,137,10],[59,205,63],19);
    m.box(base,grey,[x,218,13],[62,27,63],8);
    m.box(base,black,[x,231,16],[61,14,65],3);
    m.box(base,teal,[x,119,42],[32,96,5],1);
    m.label(base,side===1?"R":"L",[x,125,46],29,28,bright);
    m.bolt(base,[x,68,43]);
  }
  m.path(base,gun,16,[-96,213,5],[-79,251,0],[-53,272,0],[0,277,0],[53,272,0],[79,251,0],[96,213,5]);
  const O=m.group(base,-97,239+Math.max(0,(v.sag||0)*2.2-shift),26,"seal");
  m.box(O,red,[0,0,0],[53,8,34],3);m.at("seal",O,[0,0,12],[-90,6]);
  const stem=m.group(crown,-97,401,20,"air");
  m.disk(stem,silver,[0,0,0],20,18);m.disk(stem,black,[0,0,11],13,16);
  m.at("air",stem,[0,0,6],[-84,11]);
  const lock=m.group(crown,97,398,23,"lock");
  m.disk(lock,teal,[0,0,0],26,23);m.box(lock,aqua,[13,0,17],[39,13,6],5,v.lock?1.37:0);
  m.at("lock",lock,[0,0,16],[80,-12]);
  const dial=m.group(base,97,26,27,"dial");
  m.disk(dial,red,[0,0,0],21,28,14);m.box(dial,bright,[0,0,16],[6,21,3],1,-v.slow*.55);
  m.at("dial",dial,[0,0,14],[83,17]);
  m.label(base,"快    慢",[97,-6,26],93,20);
  const scale=m.group(base,-159,242,15,"scale");
  for(let i=0;i<12;i++)m.box(scale,i%2?grey:ink,[0,i*8,0],[i%2?16:32,2,4]);
  m.at("scale",scale,[0,42,0],[-91,-13]);
  m.at("crown",crown,[0,362,12],[-31,-73]);
  const gauge=m.group(m.root,760,287,0);
  m.disk(gauge,ink,[0,0,0],98,29);m.disk(gauge,bright,[0,0,18],85,17);
  for(let i=-6;i<=6;i++)m.box(gauge,i>4?amber:gun,[Math.sin(i*.35)*68,Math.cos(i*.35)*68,33],[4,13,6],1,-i*.35);
  const pointer=m.group(gauge,0,0,41);pointer.rotation.z= -v.air*.6;
  m.box(pointer,red,[0,28,0],[6,60,4],2);m.disk(pointer,gun,[0,0,0],10,9);
  m.label(gauge,v.pump?psi(w)+" psi":v.sag?v.sag.toFixed(1)+" mm":"SAG",[0,-37,44],118,25);
  if(v.pump){
    m.path(m.root,black,6,[310,451,22],[443,483,0],[650,473,0],[721,354,0]);
    m.box(gauge,gun,[-41,-134,1],[158,29,33],9);
    const pump=m.group(gauge,61,-134,0,"pump");
    m.box(pump,silver,[0,0,0],[81,14,22],3);
    m.box(pump,teal,[43,0,0],[25,83,27],7);
    m.at("pump",pump,[43,0,10],[-54,54]);
    const bleed=m.group(gauge,-104,-103,0,"bleed");m.disk(bleed,red,[0,0,8],14,20);m.at("bleed",bleed,[0,0,25],[-66,-32]);
    m.onDrag("pump",q=>pump.position.x=61+q*37);
  }else m.label(gauge,"行程圈读数",[0,-139,0],196,25);
  m.onDrag("crown",q=>{
    const travel=limit(q,0,1)*(v.step===1?reading(w)*2.2:v.lock?4:85);
    crown.position.y=-Math.min(96,shift+travel);
    O.position.y=239+Math.max(0,(v.sag||0)*2.2-shift-travel);
  });
}
function shockModel(m:Rig,w:Work){
  const v=w.v,shift=v.packed?42:0;
  const base=m.group(m.root,389,55,0);
  const eye=(o:typeof base,y:number)=>{
    m.rod(o,teal,[-88,y+16,-25],[85,y-17,-25],17);
    m.disk(o,gun,[0,y,0],32,27);
    m.washer(o,silver,[0,y,22],24,12,16);
    m.bolt(o,[0,y,24],12);
  };
  eye(base,8);
  m.box(base,grey,[0,113,0],[52,194,44],12);
  m.box(base,silver,[-13,106,23],[8,168,4],2);
  const head=m.group(base,0,-shift,0,"crown");eye(head,382);m.at("crown",head,[0,381,23],[-91,-31]);
  m.box(head,black,[0,237,0],[118,251,102],26);
  m.box(head,gun,[0,247,0],[122,189,105],22);
  m.box(head,teal,[0,208,54],[110,66,8],4);
  m.label(head,"AIR / R",[0,209,60],105,22,bright);
  m.box(head,grey,[0,138,0],[119,23,99],11);
  const seal=m.group(base,0,121-shift-Math.max(0,v.sag||0)*2.4,26,"seal");
  m.box(seal,red,[0,0,0],[67,9,31],4);m.at("seal",seal,[0,0,0],[87,41]);
  const scale=m.group(base,-81,37,0,"scale");
  for(let i=0;i<11;i++)m.box(scale,i%2?grey:gun,[0,i*9,0],[i%2?13:29,2,7]);
  m.at("scale",scale,[0,50,0],[-76,27]);
  const valve=m.group(head,-79,279,28,"air");
  m.box(valve,brass,[0,0,0],[58,22,24],5);
  m.bolt(valve,[-17,0,10],11);m.at("air",valve,[-22,0,14],[-81,0]);
  const lock=m.group(head,64,327,51,"lock");
  m.disk(lock,teal,[0,0,0],24,26);
  m.box(lock,aqua,[12,0,17],[54,12,11],4,v.lock?1.18:0);
  m.at("lock",lock,[0,0,17],[84,-22]);
  const dial=m.group(head,61,264,55,"dial");
  m.disk(dial,red,[0,0,0],22,28,14);m.box(dial,bright,[0,0,17],[5,25,5],1,-v.slow*.61);
  m.label(head,"快  /  慢",[107,227,46],95,22);m.at("dial",dial,[0,0,7],[74,-5]);
  const gauge=m.group(m.root,740,293,0);
  m.disk(gauge,ink,[0,0,0],102,24);
  for(let i=-6;i<=6;i++)m.box(gauge,i?grey:aqua,[79*Math.sin(i*.34),79*Math.cos(i*.34),17],[5,12,6],1,-i*.34);
  const needle=m.group(gauge,0,0,27);needle.rotation.z=-v.air*.49;
  m.box(needle,red,[0,30,0],[5,60,6],1);m.disk(needle,silver,[0,0,0],11,9);
  m.label(gauge,v.pump?psi(w)+" psi":v.sag?v.sag.toFixed(1)+" mm":"SAG",[0,-39,19],146,28,bright);
  if(v.pump){
    m.path(m.root,black,5,[288,334,26],[238,443,2],[612,474,0],[729,397,0]);
    m.box(gauge,gun,[0,-143,1],[164,33,31],9);
    const handle=m.group(gauge,87,-143,0,"pump");
    m.box(handle,silver,[0,0,0],[91,14,16],5);
    m.box(handle,teal,[49,0,0],[25,89,27],7);m.at("pump",handle,[37,0,0],[0,53]);
    const bleed=m.group(gauge,-71,-110,0,"bleed");m.disk(bleed,red,[0,0,0],16,19);m.at("bleed",bleed,[0,0,0],[-73,9]);
    m.onDrag("pump",q=>handle.position.x=87+q*49);
  }else m.label(gauge,"参考杠杆比 2.1",[0,-143,0],232,23);
  m.onDrag("crown",q=>{
    const t=limit(q,0,1)*(v.step===1?reading(w)*2.4:v.lock?3:65);
    head.position.y=-Math.min(82,shift+t);
    seal.position.y=121-shift-Math.max(t,(v.sag||0)*2.4);
  });
}
