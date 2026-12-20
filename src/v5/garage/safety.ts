import {op,note,step,miss,finish,limit,type Work,type Board,type Operation} from "./model";
import {Rig,gun,ink,black,silver,bright,teal,aqua,grey,amber,red,rubber} from "./rig";
import {chain,wheel} from "./parts";

export function link(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const run=op("pulley","导轮","hand","spin","缓慢转动传动，观察连接扣经过导轮时是否抬起。",()=>{
    if(!n)step(w,"每次经过标记链节都会抬起。用手检查它能否弯曲。");
    else finish(w,"连接扣两端都已就位，回转平顺，卡节不再出现。");
  });
  switch(n){
    case 0:case 7:ops.push(run);break;
    case 1:case 6:
      ops.push(op("link","标记链节","hand","rock","解除链条张力，轻轻弯折这一节并与邻节比较。",()=>{
        if(n===6)step(w,"两端销钉都已进入定位槽，关节活动正常。");
        else step(w,"这枚连接扣损伤卡滞。链条已卸载，更换指定新扣。",2,"link");
      }));break;
    case 2:ops.push(op("link","旧连接扣","link","left","用连接扣钳收拢两销，拆下旧扣。",()=>step(w,"旧扣不能再用。对照新扣方向标识。",3,"newLink")));break;
    case 3:ops.push(op("spare","新连接扣","newLink","tap","选用匹配链宽的指定新扣。",()=>step(w,"按箭头指示比对本段链条运转方向。")));break;
    case 4:
      ops.push(op("spare","方向箭头","hand","spin","转过新扣，让箭头与上方的运转方向一致。",()=>{
        v.orient=v.orient?0:1;note(w,"两片方向已翻转，对照箭头。","info");
      }),op("link","安装位置","hand","down","将两片销钉插入对侧大孔。",()=>{
        if(!v.orient){miss(w,"新扣箭头与本段运行方向相反。先转动新扣。");return}
        step(w,"两片已搭接，销钉还没到定位槽。",5,"link");
      },{optional:!v.orient}));
      if(v.orient)ops.reverse();
      break;
    case 5:ops.push(op("link","新连接扣","link","right","用连接扣钳向两侧撑开，确认两销到位。",()=>{
      v.stiff=0;step(w,"两端就位。再次检查方向与关节活动。");
    }));break;
  }
  return {scene:"chain",phase:n<2?"定位卡节":n<6?"更换连接扣":"复查",ops,tools:["hand","link","newLink","ruler"],
    reading:n===0?"低速回转":n===5?"尚未锁住":v.stiff?"卡滞":"灵活",progress:w.done?1:n/8,
    extra:id=>{if(id==="pulley"&&n>=2&&n<=5){miss(w,"连接扣尚未可靠闭合，不能带动传动。");return true}return false}};
}
export function linkModel(m:Rig,w:Work){
  const {v}=w,n=v.step,open=n===3||n===4;
  const cage=m.group(m.root,269,286,0);
  m.box(cage,gun,[24,-26,-34],[79,316,36],18,-.27);
  m.gear(cage,ink,[49,-143,-6],64,12,18,13);
  m.bolt(cage,[49,-143,5],15);
  const wheel=m.group(cage,-4,51,0,"pulley");
  m.gear(wheel,ink,[0,0,0],99,17,19,12);m.bolt(wheel,[0,0,11],19);
  m.at("pulley",wheel,[-28,-14,10],[-87,56],78);
  chain(m,cage,[-100,41,15],[-7,-185,6],25,10);
  chain(m,cage,[2,-193,9],[147,-215,4],25,10);
  chain(m,cage,[-8,147,14],[152,147,9],25,10);
  const marked=m.group(cage,-4,51,12);
  for(let i=0;i<7;i++){
    const a=Math.PI/2+i*.232,rad=v.stiff&&i===4?120:100;
    m.box(marked,i===4?amber:grey,[Math.cos(a)*rad,Math.sin(a)*rad,0],[27,17,9],5,a+Math.PI/2);
    m.disk(marked,silver,[Math.cos(a)*rad,Math.sin(a)*rad,5],6,4,16);
  }
  const g=m.group(m.root,709,293,0);
  m.label(g,"此段运行方向   →",[0,132,0],263,27);
  for(const i of [-1,1]){
    m.box(g,grey,[i*110,0,-18],[145,51,25],22);
    for(const k of [57,160]){
      m.disk(g,silver,[i*k,0,0],31,21);
      m.disk(g,gun,[i*k,0,10],16,9);
    }
  }
  function make(id:string,x:number,y:number,flip=false){
    const p=m.group(g,x,y,21,id);p.rotation.z=flip?Math.PI:0;
    m.box(p,amber,[0,0,0],[165,59,9],28);
    for(const i of [-1,1]){
      m.box(p,gun,[i*43,0,6],[41,19,4],8);
      m.disk(p,gun,[i*30,0,7],15,5);
      m.disk(p,silver,[i*(n===5?32:57),0,12],11,7);
    }
    m.label(p,"→",[0,0,17],31,27,ink);
    m.at(id,p,[0,0,19],[69,-66],63);
    return p;
  }
  const active=open?m.group(g,0,0,0,"link"):make("link",0,0);
  if(open){m.at("link",active,[0,0,10],[56,-59]);make("spare",0,-151,!v.orient)}
  if(w.tool==="link"){
    for(const s of [-1,1]){
      m.rod(active,gun,[s*61,-28,28],[-s*62,-183,28],8);
      m.rod(active,teal,[-s*9,-117,29],[-s*66,-189,29],14);
    }
    m.bolt(active,[0,-104,39],15);
  }
  m.onDrag("pulley",q=>{wheel.rotation.z=-q;marked.rotation.z=-q});
  if(n===1||n===6)m.onDrag("link",q=>active.rotation.z=q*(v.stiff?.035:.34));
}

export function baggage(w:Work):Board{
  const v=w.v,n=v.step,ops:Operation[]=[];
  const test=op("bag","驮包","hand","rock","上提和侧推驮包，观察下端挂钩与余带。",()=>{
    if(!n)step(w,"底钩松开，余带朝轮内摆动。先稳住包体。");
    else step(w,"包体固定可靠，手动转轮再查一圈。");
  });
  switch(n){
    case 0:case 5:ops.push(test);break;
    case 1:ops.push(op("hook","下挂钩","hand","up","让下挂钩重新扣住货架下轨。",()=>{v.hook=1;step(w,"下端已有支撑。收紧余带。")}));break;
    case 2:ops.push(op("end","松带末端","hand","up","把带尾从轮组一侧收回并向上折起。",()=>step(w,"带尾离开轮组，还要防止它再掉下来。",3,"strap")));break;
    case 3:ops.push(op("loop","固定环","strap","tap","把折回的余带固定到包体外侧。",()=>{v.strap=0;step(w,"余带已经收起。模拟载荷挤压和摇晃。")}));break;
    case 4:ops.push(op("bag","驮包","hand","down","压下包体，检查受载时与轮组的距离。",()=>step(w,"受压间隙正常。")));break;
    case 6:ops.push(op("wheel","后轮","hand","spin","缓慢手转后轮，确认没有带尾卷入风险。",()=>finish(w,"挂点、载荷间隙和余带已复查。")));break;
  }
  return {scene:"rack",phase:n<2?"检查挂点":n<4?"收束":"复查",ops,tools:["hand","strap","ruler"],
    reading:n<1?"观察下挂钩":v.strap?"余带未固定":"余带已固定",progress:w.done?1:n/7,
    extra:id=>{if(id==="wheel"&&v.strap){miss(w,"松带可能卷入，先固定它，再转轮。");return true}return false}};
}
export function baggageModel(m:Rig,w:Work){
  const {v}=w;
  const spin=m.group(m.root,378,221,-52,"wheel");
  wheel(m,spin,173);m.at("wheel",spin,[-152,0,0],[-69,51]);
  const rails=m.group(m.root,471,245,0);
  for(const p of [-179,119])m.rod(rails,gun,[-93,-24,0],[p,181,0],9);
  m.rod(rails,ink,[-259,181,0],[146,181,0],10);
  m.rod(rails,grey,[-119,26,0],[148,26,0],9);
  m.bolt(rails,[-93,-24,12],12);
  const bag=m.group(rails,106,58,76,"bag");
  m.box(bag,teal,[0,0,0],[254,243,67],24);
  m.box(bag,gun,[0,-87,2],[256,67,72],17);
  m.box(bag,ink,[0,115,3],[267,35,80],15);
  for(const i of [-1,1]){
    m.box(bag,ink,[i*71,23,45],[23,197,12],6);
    m.box(bag,grey,[i*71,51,56],[39,30,12],6);
    m.box(bag,black,[i*71,51,66],[22,16,11],3);
  }
  m.box(bag,bright,[0,-88,43],[191,12,8],2);
  m.label(bag,"BH / 20",[0,8,42],84,26,bright);
  m.at("bag",bag,[0,28,27],[21,-80],88);
  const hook=m.group(bag,-148,v.hook?-33:-76,-45,"hook");
  m.box(hook,amber,[11,0,0],[72,23,15],6);
  m.box(hook,gun,[-21,13,0],[17,51,24],6);
  m.at("hook",hook,[-19,0,13],[-83,33]);
  const end=m.group(bag,71,41,76,"end");
  if(v.step<3)m.path(end,black,9,[0,0,0],[-14,-146,1],[-137,-216,1],[-272,-173,4]);
  else m.box(end,black,[0,-44,0],[25,95,16],7);
  m.at("end",end,[-263,-186,5],[-89,31]);
  const loop=m.group(bag,71,-5,97,"loop");
  m.box(loop,v.strap?silver:amber,[0,0,0],[35,15,8],5);m.at("loop",loop,[0,0,0],[103,36]);
  m.onDrag("bag",q=>{
    bag.rotation.z=q*(v.hook?.025:.19);
    if(v.step===4)bag.position.y=58-limit(q,0,1)*14;
    if(v.strap)end.rotation.z=q*.18;
  });
  m.onDrag("end",q=>end.rotation.z=q*.38);
}
