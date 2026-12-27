import {commitTravel,op,note,step,miss,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {dampers,staticFork} from "../physics";
import {Rig,Rebound,type Node,type XYZ,gun,black,teal,bright,grey,silver,ink,amber,aqua,red,brass} from "./rig";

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
// Travel is scaled once per cutaway. The witness ring remembers the
// largest deflection on the shaft until the mechanic explicitly resets it.
function slider(m:Rig,w:Work,crown:Node,seal:Node,zero:number,maximum:number){
  const {v}=w,back=rear(w),factor=maximum/(back?120/2.1:60);
  const mark=limit((v.sag||0)*factor,0,maximum);
  let reset=v.step===0&&!v.sag?maximum*.36:mark;
  const duration=90+720*Math.pow(reboundValue(w)/100,1.85);
  const joint=m.spring=new Rebound(maximum,duration,(travel,peak)=>{
    crown.position.y=-travel;
    const witness=Math.max(reset,peak);
    seal.position.y=zero+witness-travel;
  });
  m.onDrag("seal",q=>reset=(v.sag?mark:maximum*.36)*(1-limit(q/commitTravel,0,1)));
  const load=w.live?w.bike.values[back?"rearLoad":"frontLoad"]:back?470:340;
  m.onDrag("crown",q=>{
    const amount=limit(q/commitTravel,0,1);
    const force=(v.step===1?load:back?1180:900)*amount;
    const travel=force?staticFork(force,{...dampers,psi:psi(w),locked:!!v.lock},back):0;
    joint.load(travel*maximum/(back?120:60));
  });
  joint.advance();
}
function gauge(m:Rig,w:Work,stem:Node){
  const {v}=w,back=rear(w),level=psi(w),max=back?280:145;
  const dial=m.group(m.root,755,278);
  m.disk(dial,ink,[0,0,0],103,29);m.disk(dial,grey,[0,0,14],96,9);
  m.disk(dial,bright,[0,0,18],87,17);
  for(let i=-6;i<=6;i++){
    m.box(dial,i>4?amber:i===0?teal:gun,[Math.sin(i*.35)*71,Math.cos(i*.35)*71,33],
      [4,i%3?10:17,5],1,-i*.35);
  }
  m.disk(dial,gun,[0,0,33],5,18);
  const pointer=m.group(dial,0,0,41);pointer.name="air.needle";
  const angle=(fraction:number)=>2.1-4.2*limit(fraction,0,1);
  pointer.rotation.z=angle(v.pump?level/max:(v.sag||0)/(back?120/2.1:60));
  m.box(pointer,red,[0,28,0],[6,60,4],2);m.disk(pointer,gun,[0,0,0],10,9);
  m.label(dial,v.pump?level+" psi":v.sag?v.sag.toFixed(1)+" mm":"SAG",[0,-37,42],131,25);
  if(v.pump){
    m.rod(dial,gun,[-63,-135,0],[-63,-66,0],12);
    m.rod(dial,grey,[-109,-130,0],[42,-130,0],18,24);
    m.rod(dial,gun,[-108,-130,0],[31,-130,0],18.5,24);
    m.rod(dial,black,[36,-130,0],[48,-130,0],16,20);
    const piston=m.group(dial,62,-130,0,"pump");
    m.rod(piston,silver,[-103,0,0],[43,0,0],7,16);
    m.box(piston,teal,[43,0,0],[25,85,28],8);
    for(const d of [-1,1])m.box(piston,ink,[43,34*d,0],[25,9,27],4);
    m.at("pump",piston,[43,0,10],[-53,53]);
    const bleed=m.group(dial,-63,-102,14,"bleed");
    m.disk(bleed,red,[0,0,0],15,19);m.at("bleed",bleed,[0,0,7],[-72,-9]);
    const inc=back?30:15;
    m.onDrag("pump",q=>{
      const t=limit(q,0,1);
      piston.position.x=62+40*t;
      pointer.rotation.z=angle((level+inc*t*.28)/max);
    });
    m.onDrag("bleed",q=>{
      const t=limit(q,0,1);
      bleed.position.z=14-8*t;
      pointer.rotation.z=angle((level-inc*t)/max);
    });
    const chuck=m.group(stem,0,10,0);chuck.name="air.chuck";
    m.rod(chuck,grey,[0,-12,0],[0,14,0],16,12);
    m.rod(chuck,gun,[0,6,0],[0,19,0],11,14);
    m.box(chuck,teal,[0,0,15],[7,15,3],1);
    m.at("air",chuck,[0,4,14],[-89,-5]);
    const inlet:XYZ=m.portrait?[-90,17,0]:[-58,82,0];
    m.disk(dial,gun,inlet,13,21);
    m.hose(m.root,black,5.5,chuck,[0,16,0],
      m.portrait?[-229,109,0]:back?[-123,174,-39]:[48,92,-23],dial,inlet,
      m.portrait?[-298,1,0]:[-83,112,-22]);
    m.onDrag("air",q=>{
      const t=limit(-q/commitTravel,0,1);
      chuck.rotation.y=Math.min(1,t*1.7)*Math.PI*2;
      chuck.position.y=10+t*8+limit((t-.62)/.38,0,1)*22;
    });
  }else m.label(dial,back?"后胆行程圈":"前叉行程圈",[0,-134,0],208,25);
  m.stack(back?389:407,755,210,575,603,1000);
}
function dialControl(m:Rig,w:Work,dial:Node){
  m.disk(dial,red,[0,0,0],22,28,14);
  m.box(dial,bright,[0,0,17],[5,25,5],1);
  const ratio=w.live?8:24;
  const start=reboundValue(w);
  dial.rotation.z=-(start-44)*.026;
  m.onDrag("dial",q=>{
    const target=limit(start+ratio*limit(q/commitTravel,-1,1),0,100);
    dial.rotation.z=-(target-44)*.026;
  });
  m.at("dial",dial,[0,0,17],[80,16]);
}
export function suspensionModel(m:Rig,w:Work){
  if(rear(w))return shockModel(m,w);
  const {v}=w;
  const base=m.group(m.root,407,40,0);
  const ground=m.box(base,grey,[0,-20,0],[420,8,85],3);ground.name="fork.floor";
  // Front view: tyre and the through-axle belong to the lower casting.
  // Both crown bores slide on the same pair of axes.
  const rim=m.group(base,0,105);rim.name="fork.wheel";
  m.ring(rim,black,[0,0,0],94,27,80).rotation.y=Math.PI/2;
  m.washer(rim,gun,[0,0,0],73,60,37).rotation.y=Math.PI/2;
  m.rod(rim,grey,[-41,0,0],[41,0,0],17);
  m.rod(rim,silver,[-103,0,0],[103,0,0],10);
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14,d=i%2?1:-1;
    m.rod(rim,silver,[d*27,0,0],[d*8,65*Math.cos(a),65*Math.sin(a)],1.5,8);
    const lug=m.group(rim);lug.rotation.x=a;
    for(const side of [-1,1])m.box(lug,gun,[side*12,0,116],[20,9,7],2,side*.38);
  }
  const crown=m.group(base,0,0,0,"crown");
  const shoulder=m.box(crown,ink,[0,370,2],[248,54,64],17);shoulder.name="fork.crown";
  m.rod(crown,gun,[0,386,0],[0,448,0],21,24);
  m.rod(crown,teal,[0,401,0],[0,439,0],27,24);
  m.rod(crown,black,[0,392,0],[0,402,0],30,24);
  m.rod(crown,grey,[0,395,0],[0,402,0],27);
  for(const s of [-1,1]){
    m.rod(crown,ink,[s*94,344,0],[s*94,396,0],30,24);
    m.rod(base,black,[s*94,213,0],[s*94,223,0],29,24);
    m.rod(base,grey,[s*94,207,0],[s*94,211,0],27,24);
  }
  for(const side of [-1,1]){
    const x=side*94;
    const shaft=m.rod(crown,brass,[x,187,0],[x,381,0],18,28);shaft.name="fork.shaft";
    m.rod(crown,amber,[x-8,196,15],[x-8,368,15],2.2);
    m.rod(base,ink,[x,62,0],[x,213,0],29,28);
    m.rod(base,grey,[x,192,0],[x,211,0],31,28);
    m.rod(base,black,[x,209,0],[x,222,0],30,28);
    m.rod(base,teal,[x,159,0],[x,169,0],30,28);
    m.rod(base,gun,[x,44,0],[x,68,0],22,22);
    m.box(base,teal,[x,120,28],[28,68,6],2);
    m.label(base,side===1?"R":"L",[x,124,33],26,24,bright);
    m.rod(base,gun,[x,105,0],[x,105,31],13);
    m.bolt(base,[x,105,32],10);
    m.rod(crown,grey,[x,391,0],[x,403,0],23,16);
  }
  const arch=m.path(base,gun,14,[-94,199,0],[-76,230,0],[-48,246,0],[0,251,0],[48,246,0],[76,230,0],[94,199,0]);
  arch.name="fork.arch";
  const O=m.group(base,-94,228,0,"seal");
  m.ring(O,red,[0,0,0],19,4,32).rotation.x=Math.PI/2;
  m.at("seal",O,[0,0,19],[-90,6]);
  const stem=m.group(crown,-94,408,0,"air");
  m.rod(stem,brass,[0,-9,0],[0,10,0],9,12);
  m.rod(stem,black,[0,4,0],[0,11,0],10,12);
  m.at("air",stem,[0,5,8],[-84,11]);
  const lock=m.group(crown,94,406,3,"lock");
  m.disk(lock,teal,[0,0,0],24,27);
  m.box(lock,aqua,[13,0,17],[39,13,6],5,v.lock?1.37:0);
  m.at("lock",lock,[0,0,16],[80,-12]);
  dialControl(m,w,m.group(base,94,39,16,"dial"));
  m.label(base,"快    慢",[94,4,26],93,20);
  const scale=m.group(base,-150,228,15,"scale");
  for(let i=0;i<=12;i++)m.box(scale,i%2?grey:ink,[0,i*6,0],[i%2?16:32,2,4]);
  m.at("scale",scale,[0,40,0],[-91,-13]);
  m.at("crown",crown,[0,370,38],[-31,-73]);
  slider(m,w,crown,O,228,72);
  gauge(m,w,stem);
}

function shockModel(m:Rig,w:Work){
  const {v}=w,base=m.group(m.root,389,55,0);
  const eye=(o:Node,y:number)=>{
    m.rod(o,teal,[-88,y+16,-22],[85,y-17,-22],17);
    m.disk(o,gun,[0,y,0],32,27);
    m.washer(o,silver,[0,y,17],24,12,16);m.bolt(o,[0,y,24],12);
  };
  eye(base,12);
  const head=m.group(base,0,0,0,"crown");eye(head,395);
  m.at("crown",head,[0,395,23],[-91,-31]);
  m.rod(head,grey,[0,159,0],[0,380,0],25,28).name="shock.shaft";
  m.rod(head,silver,[-12,175,21],[-12,373,21],2.4);
  m.rod(head,gun,[0,351,0],[0,374,0],31,28);
  m.rod(base,gun,[0,29,0],[0,66,0],38,28);
  m.rod(base,black,[0,48,0],[0,226,0],55,28);
  m.rod(base,gun,[0,67,0],[0,205,0],61,28);
  m.rod(base,teal,[0,96,0],[0,157,0],62,28);
  for(const y of [73,81,182,190])m.ring(base,black,[0,y,0],61,2.6,44).rotation.x=Math.PI/2;
  for(const y of [154,162])m.ring(base,brass,[0,y,0],62,1.2,44).rotation.x=Math.PI/2;
  m.label(base,"AIR / R",[0,124,64],101,23,bright);
  m.rod(base,grey,[0,206,0],[0,224,0],59,28);
  m.rod(base,black,[0,221,0],[0,237,0],38,28);
  const seal=m.group(base,0,244,0,"seal");
  m.ring(seal,red,[0,0,0],26,5,36).rotation.x=Math.PI/2;
  m.at("seal",seal,[0,0,27],[84,36]);
  const scale=m.group(base,-75,244,0,"scale");
  for(let i=0;i<=12;i++)m.box(scale,i%2?grey:gun,[0,i*6,0],[i%2?13:29,2,7]);
  m.at("scale",scale,[0,40,0],[-79,27]);
  const valve=m.group(base,-85,181,0,"air");
  m.rod(valve,gun,[0,-18,0],[42,-18,0],14,14);
  m.rod(valve,brass,[0,-21,0],[0,9,0],10,12);
  m.at("air",valve,[0,3,10],[-85,-15]);
  const lock=m.group(base,58,183,31,"lock");
  m.rod(base,gun,[30,183,25],[61,183,25],15);
  m.disk(lock,teal,[0,0,0],24,26);
  m.box(lock,aqua,[12,0,17],[54,12,11],4,v.lock?1.18:0);
  m.at("lock",lock,[0,0,17],[84,-22]);
  m.rod(base,gun,[29,75,29],[61,75,29],15);
  dialControl(m,w,m.group(base,58,75,31,"dial"));
  m.label(base,"快  /  慢",[139,74,46],94,22);
  slider(m,w,head,seal,244,72);
  gauge(m,w,valve);
}
