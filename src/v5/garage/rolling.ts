import {op,note,step,miss,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,type Node,grey,silver,ink,gun,bright,teal,aqua,black,red,amber,brass} from "./rig";
import {wheel,angle,keyTool} from "./parts";
import {tag} from "./disc";

export function truing(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const tools:Tool[]=["hand","ruler","spoke"];
  const stop=!!(v.broken||v.deformed);
  const read=v.runout?"向"+(v.runout>0?"右":"左")+"偏 · "+Math.abs(v.runout)+" 格":"指针居中";
  const spin=op("rim","轮圈","hand","spin","慢转车轮一圈，观察靠尺距离最小的地方。",()=>{
    if(!n){step(w,"已标出偏摆区，先检查辐条和轮圈。");return}
    if(n===5){
      if(!v.runout)finish(w,v.radial?"侧向已居中。仍有径向跳动，需另行检查，可在数值辅助中查看。":"整圈偏摆、教具张力基准和居中复核通过。");
      else{step(w,"回到局部调整。",3,"spoke");miss(w,"整圈读数仍有偏差，请小量调整后复测。")}
      return;
    }
    note(w,read,"info");
  });
  switch(n){
    case 0:ops.push(spin);break;
    case 1:ops.push(op("spoke","标记处辐条","hand","rock","轻压标记区域，比较相邻辐条的支撑。",()=>{
      step(w,v.broken?"一根辐条断开，承载已经改变。":v.deformed?"轮圈严重变形。停止校正，交专业人员判断。":"辐条完整。测量偏摆方向和相对张力。",stop?7:2,stop?"hand":"ruler");
    }));break;
    case 2:ops.push(op("gauge","靠尺","ruler","tap","看正面测量口，记录偏摆方向。",()=>step(w,read+"。此教具从轮圈外侧看辐条帽，顺时针收紧。",3,"spoke")));break;
    case 3:{
      const check=op("gauge","张力检查","ruler","tap","检查张力和居中，再转轮复验。",()=>{
        if(Math.abs(v.lN||0)>2||Math.abs(v.rN||0)>2||Math.abs((v.lN||0)+(v.rN||0))>2){
          miss(w,"张力已超出教具标记。不能只看偏摆，请退回多余调整。");return
        }
        step(w,"张力在教具标记区，复测整圈。",5);
      });
      const adjust=(side:number)=>op(side===1?"left":"right",(side===1?"左":"右")+"辐条帽","spoke","turn","从轮圈外侧观察。小量转动对侧辐条帽，让偏摆区回到中间。",d=>{
        const id=side===1?"lN":"rN",before=v[id]||0;
        const shift=limit(before+Math.sign(d),-3,3)-before;
        if(!shift||Math.abs(v.runout-side*shift)>4){miss(w,"到达练习上限，请往回调。");return}
        v[id]=before+shift;v.runout-=side*shift;
        note(w,v.runout?"指针向"+(v.runout>0?"右":"左")+"偏 "+Math.abs(v.runout)+" 格。":"指针居中，复查张力和整圈。","info");
      });
      const first=v.runout<0?-1:1;
      if(!v.runout)ops.push(check);
      ops.push({...adjust(first),optional:!v.runout},{...adjust(-first),optional:true},{...spin,optional:true});
      if(v.runout)ops.push({...check,optional:true});break;
    }
    case 5:ops.push(spin);break;
    case 7:ops.push(op("tag","停用牌","hand","down","挂停用牌，记录损伤位置并隔离车轮。",()=>finish(w,"损坏轮组已隔离。需更换并复核整轮。")));break;
  }
  return {scene:"rim",phase:n<3?"寻找偏摆":n>3?"复核":"局部校正",tools,ops,reading:n?read:"对正靠尺",progress:w.done?1:n/8,
    extra:(_,t)=>{if(stop&&t==="spoke"){miss(w,"轮组有结构损伤，不能仅靠相邻辐条拉直。");return true}return false}};
}
export function truingModel(m:Rig,w:Work){
  const {v}=w;
  const spinner=m.group(m.root,288,261,0,"rim");
  wheel(m,spinner,188,false);
  for(let i=0;i<28;i++){
    const a=angle(i,28),b=a+(i%2?-.47:.47);
    const t=i===0?m.group(spinner,0,0,10,"spoke"):spinner;
    const dx=v.broken&&!i?94:168;
    m.rod(t,i===0?amber:i%2?gun:grey,[dx*Math.cos(a),dx*Math.sin(a),0],[25*Math.cos(b),25*Math.sin(b),0],i?1.5:4);
    if(i===0&&v.broken)m.rod(t,red,[168,0,0],[117,-14,0],4);
  }
  m.at("rim",spinner,[-173,-56,0],[-62,37],69);
  m.at("spoke",spinner,[104,0,0],[26,-59]);
  const mount=m.group(m.root,731,277,0);
  m.box(mount,ink,[0,0,-55],[325,338,20],16);
  const moving=m.group(mount,v.runout*12,0,0);
  m.box(moving,grey,[0,64,0],[61,89,53],8);
  for(const d of [-1,1]){
    m.box(moving,silver,[d*29,100,0],[9,68,52],2);
    m.rod(moving,bright,[d*14,39,29],[d*81-v.runout*12,-124,30],4);
    const id=d<0?"left":"right",a=m.group(mount,d*94,-96,63,id);
    m.disk(a,brass,[0,0,0],28,12,6);m.box(a,ink,[0,0,9],[33,7,5],1,((d<0?v.lN:v.rN)||0)*.41);
    m.label(a,d<0?"L":"R",[0,-48,0],33,24,bright);
    if(w.tool==="spoke"&&Math.sign(v.runout)===-d)keyTool(m,a,15,"spoke",.66);
    m.at(id,a,[0,0,16],[d*44,56]);
    m.onDrag(id,q=>{a.rotation.z=-q;moving.position.x=(v.runout+q*d)*12});
  }
  const gauge=m.group(mount,0,101,75,"gauge");
  for(const d of [-1,1])m.box(gauge,amber,[d*97,0,0],[57,11,12],4);
  m.box(gauge,aqua,[0,0,0],[2,86,3]);
  m.label(mount,"靠尺 · 正视",[0,196,0],207,24);
  m.label(mount,"辐条帽 · 轮圈外侧",[0,-203,0],217,24);
  m.at("gauge",gauge,[0,0,0],[57,-67]);
  m.onDrag("rim",q=>{spinner.rotation.z=q*Math.PI*2;moving.position.x=v.runout*12*Math.cos(q*Math.PI*2)});
  if(v.step===7)tag(m,m.root,752,284);
}

export function hub(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const tools:Tool[]=["hand","rag","spare","grease","ruler"];
  const drive=op("hub","塔基","hand","cw","从传动侧正转塔基，观察外壳标线是否跟随。",()=>{
    if(n===0){step(w,v.slip?"塔基动了但外壳标线落后，存在空踩。":"驱动接合正常。");return}
    if(v.slip){miss(w,"接合仍不稳定，不能放行。");return}
    step(w,"驱动接合正常，检查反向空转。",8);
  });
  const free=op("hub","塔基","hand","ccw","逆向转动，观察内外圈能否相对空转。",()=>{
    if(n===8)finish(w,"正向接合、反向空转和端盖位置均已复查。");
    else step(w,"逆向能空转。当前为已卸飞轮的独立教学花鼓，端盖采用拔出式。");
  });
  switch(n){
    case 0:case 7:ops.push(drive);break;
    case 1:case 8:ops.push(free);break;
    case 2:ops.push(op("end","端盖","hand","right","沿轴向取下这套花鼓的端盖。",()=>step(w,"端盖已单独放好，注意密封和垫圈。")));break;
    case 3:ops.push(op("hub","塔基","hand","right","沿轴向移出塔基，托住棘爪和弹簧。",()=>step(w,"观察棘爪是否能独立回位。")));break;
    case 4:ops.push(op("pawl","棘爪","hand","press","按压棘爪再松手，比较弹回状态。",()=>step(w,v.slip?"一个棘爪未能回位。检查工作面。":"工作面完整，可回装。",v.slip?5:6,v.slip?"rag":"hand")));break;
    case 5:
      if(!v.clean)ops.push(op("pawl","工作面","rag","scrub","清洁工作面，检查棘爪与弹簧。",()=>{v.clean=1;w.tool="hand";note(w,"清洁后仍卡住。练习件需换用匹配的完整模块。")}));
      else if(v.slip)ops.push(op("hub","匹配模块","spare","tap","更换配套的完整棘爪模块。",()=>{v.slip=0;w.tool="hand";note(w,"新模块回位正常。按该模块说明使用指定润滑剂。")}));
      else ops.push(op("pawl","润滑位","grease","tap","使用这套教具的专用润滑剂，检查密封位置。",()=>step(w,"准备保持棘爪收拢并装回。")));
      break;
    case 6:
      if(!v.in)ops.push(op("hub","塔基","hand","left","轻转并推入配合面，避免挤压密封。",()=>{v.in=1;note(w,"塔基已回到轴肩。")}));
      else ops.push(op("end","端盖","hand","left","将原端盖压回配合面。",()=>step(w,"端盖已就位，检查驱动与空转。")));
      break;
  }
  return {scene:"hub",phase:n<2?"区分空踩":n<6?"检修模块":"复查接合",reading:n<2?"塔基 / 花鼓壳":v.slip?"接合异常":"工作面已复核",ops,tools,progress:w.done?1:n/9};
}
export function hubModel(m:Rig,w:Work){
  const {v}=w,n=v.step,open=n>=4&&n<=6&&!v.in,cap=n>=3&&n<=6;
  const base=m.group(m.root,337,258,-25);
  const shell=m.group(base);
  m.washer(shell,gun,[0,0,0],198,151,41);
  for(let i=0;i<27;i++){
    const a=angle(i,27);
    m.box(shell,silver,[147*Math.cos(a),147*Math.sin(a),0],[27,17,39],3,a-.36);
    m.disk(shell,black,[179*Math.cos(a),179*Math.sin(a),22],7,2,12);
  }
  m.box(shell,amber,[0,175,23],[10,41,4]);
  m.disk(base,black,[0,0,-19],139,11);
  m.rod(base,silver,[0,0,0],[0,0,106],29,32);
  const hub=open&&m.portrait?m.group(m.root,720,245,0,"hub"):m.group(base,open?382:0,0,21,"hub");
  m.washer(hub,grey,[0,0,0],111,43,38);
  m.washer(hub,gun,[0,0,15],67,38,9);
  for(let i=0;i<4;i++){
    const p=m.group(hub,0,0,21);
    p.rotation.z=angle(i,4);
    const pawl=m.group(p,91,26,11,!i?"pawl":undefined);
    const d=!i&&v.slip?1.18:.47;pawl.rotation.z=d;
    m.box(pawl,i?silver:amber,[25,-9,0],[65,28,24],6);
    m.bolt(pawl,[0,0,13],10);
    if(!i){
      m.at("pawl",pawl,[27,0,17],[38,-70]);
      m.onDrag("pawl",q=>pawl.rotation.z=d+limit(q,0,1)*.52);
    }
  }
  m.box(hub,aqua,[0,87,23],[9,32,5]);
  m.at("hub",hub,[-78,21,38],[-76,-59],63);
  const end=cap&&m.portrait?m.group(m.root,923,380,32,"end"):m.group(base,cap?412:0,cap?148:0,67,"end");
  m.disk(end,ink,[0,0,0],52,21);
  m.washer(end,silver,[0,0,15],45,28,13);
  m.at("end",end,[0,0,22],[81,49]);
  if(!open){
    const side=m.group(m.root,771,226,0);side.rotation.y=.74;
    m.disk(side,gun,[0,0,-58],108,27);
    m.disk(side,grey,[0,0,22],64,137);
    for(let i=0;i<12;i++){
      const a=angle(i,12);m.box(side,silver,[64*Math.sin(a),64*Math.cos(a),20],[13,10,122],2,-a);
    }
    m.label(m.root,"花鼓剖面 · 传动侧",[750,65,0],246,22);
  }
  if(n!==3&&n!==6)m.onDrag("hub",q=>{
    const k=v.slip?.14:1;
    hub.rotation.z=-q;
    shell.rotation.z=q>0?-q*k:0;
  });
}
