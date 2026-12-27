import {commitTravel,op,note,step,miss,finish,limit,type Work,type Board,type Operation} from "./model";
import {Rig,gun,ink,black,silver,bright,teal,aqua,grey,amber,red,rubber} from "./rig";
import {wheel} from "./parts";
import {closedRoute,runningChain} from "./train";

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
  // Upper guide and tension pulley must turn in opposite directions. Keep
  // the chain on both the sprocket and the front ring during the check.
  const top=m.group(cage,-118,-15,0,"pulley"),bottom=m.group(cage,-52,-141);
  const rear=m.group(cage,-100,101),front=m.group(cage,129,2);
  for(const [gear,n,r] of [[rear,18,53],[front,28,78],[top,12,37],[bottom,12,37]] as const){
    m.gear(gear,gear===rear?grey:ink,[0,0,0],r,n,r*.57,10);
    m.disk(gear,gun,[0,0,0],13,14);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      m.rod(gear,grey,[0,0,0],[r*.63*Math.cos(a),r*.63*Math.sin(a),0],4.4);
    }
    const axle=m.group(cage,gear.position.x,gear.position.y);
    m.disk(axle,gun,[0,0,-9],9,44);
    m.bolt(axle,[0,0,17],8);
  }
  for(const z of [-16,16]){
    m.rod(cage,gun,[-118,-15,z],[-52,-141,z],7);
    m.path(cage,gun,3.5,[-118,-15,z],[-93,-34,z],[-55,-101,z],[-52,-141,z]);
  }
  m.disk(cage,ink,[-143,-7,-12],17,29);
  m.rod(cage,gun,[-100,101,-21],[-57,44,-21],9);
  m.rod(cage,gun,[-57,44,-21],[-143,-7,-21],10);
  m.rod(cage,gun,[-143,-7,-21],[-118,-15,-21],10);
  m.rod(cage,teal,[-100,101,-29],[129,2,-29],12);
  m.at("pulley",top,[0,0,16],[-78,43],42);
  const pitch=17.4,loop=closedRoute([[129,2,0,28*pitch/(2*Math.PI)],[-100,101,0,18*pitch/(2*Math.PI)],
    [-118,-15,0,-12*pitch/(2*Math.PI)],[-52,-141,0,12*pitch/(2*Math.PI)]]);
  const links=runningChain(m,cage,pitch,6.2);
  function turn(q:number){
    const travel=-q*12/(Math.PI*2);
    top.rotation.z=q;bottom.rotation.z=-q;
    front.rotation.z=-q*12/28;rear.rotation.z=-q*12/18;
    links(loop,travel,12,!!v.stiff&&!open,open);
  }
  turn(0);if(n===0||n===7)m.onDrag("pulley",turn);

  const g=m.group(m.root,709,273,0);
  m.label(g,"上链段放大   →",[0,170,0],263,27);
  // Each half has one captive stud. The other stud slides from the
  // wide mouth of the slot into the narrow locking seat.
  const joint=m.group(g,0,0,0,"link");
  const clasp=m.group(joint);clasp.name="link.clasp";clasp.visible=!open;
  const sides=[-1,1].map(side=>{
    const inner=m.group(joint);inner.name=side===1?"link.right":"link.left";
    m.box(inner,grey,[side*54,0,0],[156,46,17],21);
    m.disk(inner,gun,[0,0,0],25,29);
    m.washer(inner,silver,[0,0,0],22,10,32);
    m.disk(inner,silver,[side*105,0,2],25,26);
    m.disk(inner,gun,[side*105,0,15],12,5);
    const half=m.group(clasp);half.name=side===1?"stud.right":"stud.left";
    m.linkPlate(half,amber,side);
    m.disk(half,gun,[0,0,0],9,55);
    m.disk(half,silver,[0,0,28],12,6);
    m.disk(half,bright,[0,0,32],6,3);
    return {inner,half,side};
  });
  m.label(clasp,"→",[0,0,31],31,27,ink);
  m.at("link",joint,[0,0,28],[64,open?69:-80],57);
  const pivot=m.group(g,0,-106,44);pivot.name="link.pivot";
  const jaws=[-1,1].map(side=>{
    const jaw=m.group(pivot);
    m.rod(jaw,gun,[0,0,0],[0,116,0],8);
    m.rod(jaw,gun,[0,116,0],[0,116,-17],7);
    m.rod(jaw,gun,[0,0,0],[0,-129,0],9);
    m.rod(jaw,teal,[0,-47,0],[0,-129,0],14);
    m.rod(jaw,ink,[0,-111,0],[0,-119,0],14.5);
    return {jaw,side};
  });
  m.bolt(pivot,[0,0,10],16);
  pivot.visible=w.tool==="link"&&(n===2||n===5);
  function seat(halfGap:number,flex=0){
    joint.rotation.z=flex;
    for(const {inner,half,side} of sides){
      half.position.x=inner.position.x=side*halfGap;
      inner.rotation.z=-flex*1.45;
    }
    const x=halfGap+(n===2?12:-12);
    pivot.position.y=-Math.sqrt(116*116-x*x);
    for(const {jaw,side} of jaws)jaw.rotation.z=-side*Math.asin(x/116);
  }
  seat(open||n===5?40:54);
  if(n===1||n===6)m.onDrag("link",q=>seat(54,limit(q,-1,1)*(v.stiff?.035:.31)));
  if(n===2||n===5)m.onDrag("link",q=>{
    const t=n===2?1-limit(-q/commitTravel,0,1):limit(q/commitTravel,0,1);
    seat(40+14*t);
  });
  if(open){
    const spare=m.group(g,0,94,54,"spare");
    const angle=v.orient?0:Math.PI;
    spare.rotation.z=angle;
    for(const side of [-1,1]){
      const half=m.group(spare,40*side);
      m.linkPlate(half,amber,side);
      m.disk(half,gun,[0,0,0],9,55);
      m.disk(half,silver,[0,0,28],12,6);
    }
    m.label(spare,"→",[0,0,31],32,28,ink);
    m.at("spare",spare,[0,0,26],[94,-36],53);
    m.onDrag("spare",q=>spare.rotation.z=angle-limit(q/commitTravel,-1,1)*Math.PI);
    m.onDrag("link",q=>{
      const t=limit(q/commitTravel,0,1);
      spare.position.y=94*(1-limit(t/.72,0,1));
      spare.position.z=54*(1-(v.orient?limit((t-.72)/.28,0,1):0));
      m.feedback=t>.5&&!v.orient?"箭头相反 · 暂不入槽":"";
    });
  }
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
  wheel(m,spin,173,true,false);m.at("wheel",spin,[-152,0,0],[-69,51]);
  const rails=m.group(m.root,471,245,0);
  m.disk(rails,gun,[-93,-24,-27],14,57);
  for(const p of [-179,119])m.rod(rails,gun,[-93,-24,0],[p,181,0],9);
  m.rod(rails,ink,[-259,181,0],[201,181,0],10);
  m.rod(rails,grey,[-119,26,0],[148,26,0],9);
  m.rod(rails,gun,[148,26,0],[196,181,0],7);
  m.bolt(rails,[-93,-24,12],12);
  m.rod(rails,ink,[-259,181,-110],[201,181,-110],10);
  for(const x of [-250,-174,-53,40,118,194])m.rod(rails,gun,[x,181,-112],[x,181,0],7);
  for(const x of [-179,119])m.rod(rails,gun,[-93,-24,-110],[x,181,-110],9);
  for(const z of [-110,0]){
    m.rod(rails,grey,[189,181,z],[292,157,z],7);
    m.disk(rails,gun,[292,157,z],14,8);
    m.bolt(rails,[292,157,z+6],8);
  }
  // The two hooks share a rail axis. The lower catch limits the swing
  // while the soft shell can deflect independently of all three mounts.
  const hanger=m.group(rails,106,181,0,"bag");
  for(const side of [-1,1]){
    const clip=m.group(hanger,side*71);clip.name="rack.clip";
    m.washer(clip,black,[0,0,0],20,10.5,26).rotation.y=Math.PI/2;
    m.box(clip,gun,[0,0,34],[26,27,48],5);
    m.bolt(clip,[0,0,58],8);
  }
  const shell=m.group(hanger,0,0,76),bag=m.group(shell,0,-123);
  m.box(bag,teal,[0,0,0],[254,243,67],24);
  m.box(bag,gun,[0,-87,2],[256,67,72],17);
  m.box(bag,ink,[0,115,3],[267,35,80],15);
  for(const i of [-1,1]){
    m.box(bag,ink,[i*71,23,39],[23,197,12],6);
    m.box(bag,grey,[i*71,51,52],[39,30,16],6);
    m.box(bag,black,[i*71,51,63],[22,16,11],3);
  }
  m.box(bag,bright,[0,-88,39],[191,12,8],2);
  m.label(bag,"BH / 20",[0,8,37],84,26,bright);
  m.at("bag",bag,[0,28,35],[21,-80],88);
  m.box(hanger,gun,[-116,-179,39],[33,88,22],6);
  m.box(hanger,silver,[-125,-179,25],[12,67,11],4);
  const hook=m.group(hanger,-148,-214,0,"hook");
  m.box(hook,amber,[14,0,9],[78,19,25],6);
  m.box(hook,gun,[-19,13,-14],[21,44,15],5);
  m.box(hook,gun,[-19,0,0],[21,18,31],5);
  m.bolt(hook,[22,0,25],9);
  m.at("hook",hook,[-19,0,13],[-83,33]);
  function latch(t:number){hook.position.y=-214+40*t}
  latch(v.hook?1:0);
  m.onDrag("hook",q=>latch(limit(-q/commitTravel,0,1)));
  // A single length of webbing, folded twice through articulated ends.
  // Its first knot is captive inside the buckle, even on a loose bag.
  const buckle=m.group(bag,71,46,66);buckle.name="strap.anchor";
  const first=m.group(buckle),second=m.group(first,0,-102,6);
  const end=m.group(second,0,-102,6,"end");
  for(const part of [first,second,end]){
    m.box(part,black,[0,-51,0],[20,103,6],3);
    m.box(part,gun,[5,-51,3],[2,92,1]);
    m.disk(part,black,[0,-102,3],10,10,18);
  }
  m.box(end,grey,[0,-93,4],[21,9,4],2);
  m.at("end",end,[0,-98,6],[-89,31]);
  const loop=m.group(bag,71,-5,82,"loop");
  for(const s of [-1,1])m.box(loop,gun,[s*15,0,-22],[8,14,44],2);
  m.box(loop,v.strap?silver:amber,[0,0,0],[38,15,8],4);m.at("loop",loop,[0,0,2],[103,36]);
  function fold(t:number,sway=0){
    const a=(-.18+sway)*(1-t),b=(-1.19+sway)*(1-t)-Math.PI*t,c=(-1.76+sway)*(1-t);
    first.rotation.z=a;second.rotation.z=b-a;end.rotation.z=c-b;
  }
  fold(v.step>=3?1:0);
  m.onDrag("bag",q=>{
    const push=limit(q,-1,1);
    if(v.step===4)shell.scale.y=1+.026*Math.max(0,push);
    else hanger.rotation.x=v.hook?-push*.009:limit(-push*.2,-.23,.073);
    if(v.strap)fold(0,push*.18);
  });
  m.onDrag("end",q=>fold(limit(-q/commitTravel,0,1)));
  m.onDrag("wheel",q=>{if(!v.strap)spin.rotation.z=-q*2.5});
}
