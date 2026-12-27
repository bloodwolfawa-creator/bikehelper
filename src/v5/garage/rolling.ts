import {commitTravel,op,note,step,miss,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,type XYZ,grey,silver,ink,gun,bright,teal,aqua,black,red,amber,brass} from "./rig";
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
  wheel(m,spinner,188,false,false);
  const axle=m.group(m.root,288,261,23);axle.name="rim.axle";
  m.bolt(axle,[0,0,0],12);
  const section=m.group(spinner,0,0,0,"spoke");
  const flex=m.group(section);flex.name="spoke.contact";
  const foot:XYZ=[168,0,0],flange:XYZ=[25*Math.cos(.47),25*Math.sin(.47),14];
  const upper=m.stay(section,amber,flange,[100,5,7],3.6);
  const lower=m.stay(section,v.broken?red:amber,[100,5,7],foot,3.6);
  for(let i=1;i<28;i++){
    const a=angle(i,28),b=a+(i%2?-.47:.47);
    m.rod(spinner,i%2?gun:grey,[166*Math.cos(a),166*Math.sin(a),0],
      [25*Math.cos(b),25*Math.sin(b),i%2?-14:14],1.5);
  }
  function bend(q:number){
    const force=limit(q,-1,1);
    const mid:XYZ=v.broken?[95,6+force*21,7]:[104,5+force*5,7+force*4];
    upper(flange,mid);lower(v.broken?[117,-14-force*6,6]:mid,foot);
    flex.position.set(...mid);
  }
  bend(0);m.onDrag("spoke",bend);
  m.at("rim",spinner,[-173,-56,0],[-62,37],69);
  m.at("spoke",flex,[0,0,0],[26,-59]);
  const mount=m.group(m.root,731,277,0);
  const moving=m.group(mount,v.runout*12,0,0);moving.name="rim.crossSection";
  // Two adjacent spoke seats seen along the rim. Nipple flats turn at
  // the rim bed, while the opposite ends stay on their own hub flange.
  for(const dir of [-1,1]){
    m.box(moving,gun,[dir*46,92,0],[9,79,92],3);
    m.box(moving,grey,[dir*40,127,0],[16,13,92],3);
    m.box(moving,grey,[dir*34,44,0],[9,41,92],3,dir*-.54);
    m.box(moving,gun,[dir*10,64,0],[66,6,91],1);
    m.box(moving,brass,[dir*15,29,dir*22],[24,12,24],4);
  }
  m.box(moving,silver,[0,31,0],[53,8,91],2);
  m.rod(mount,grey,[-115,-128,-15],[115,-128,-15],14);
  for(const d of [-1,1]){
    const id=d<0?"left":"right",a=m.group(moving,d*17,15,22*d,id);
    const nipple=m.group(a);
    m.rod(nipple,brass,[0,-13,0],[0,14,0],10,4).rotation.y=Math.PI/4;
    m.rod(nipple,silver,[0,-19,0],[0,-11,0],7,18);
    m.rod(mount,gun,[d*93,-128,-15],[d*110,-128,-15],33,24);
    m.disk(mount,silver,[d*100,-109,7],7,16,12);
    const spoke=m.stay(mount,grey,[d*15,0,22*d],[d*100,-109,7],3.6);
    m.follow(()=>{
      const x=moving.position.x+d*17;
      spoke([x,15,22*d],[d*100,-109,7]);
      a.rotation.z=Math.atan2(100*d-x,124);
    });
    const turns=d<0?v.lN||0:v.rN||0;
    m.label(mount,d<0?"L":"R",[d*101,-165,24],35,21,ink);
    if(w.tool==="spoke"&&Math.sign(v.runout)===-d)keyTool(m,a,10,"spoke",.47);
    m.at(id,a,[0,0,12],[d*86,50],21);
    m.onDrag(id,q=>{
      const delta=limit(turns+limit(q/commitTravel,-1,1),-3,3)-turns;
      const travel=limit(v.runout+delta*d,-4,4)-v.runout;
      nipple.rotation.y=-travel*d*Math.PI*.5;
      moving.position.x=(v.runout+travel)*12;
    });
  }
  const gauge=m.group(mount,0,101,75,"gauge");
  for(const d of [-1,1])m.box(gauge,amber,[d*112,0,0],[53,11,12],4);
  m.box(gauge,aqua,[0,0,0],[2,86,3]);
  m.label(mount,"靠尺 · 正视",[0,196,0],207,24);
  m.label(mount,"相邻辐条 · 侧向放大",[0,-203,0],217,24);
  m.at("gauge",gauge,[0,0,0],[57,-67]);
  m.onDrag("rim",q=>{spinner.rotation.z=-q*Math.PI*2;moving.position.x=v.runout*12*Math.cos(q*Math.PI*2)});
  if(v.step===7)tag(m,m.root,752,284);
}

export function hub(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const tools:Tool[]=["hand","rag","spare","grease","ruler"];
  const drive=op("hub","塔基","hand","cw","从传动侧正转塔基，观察外壳标线是否跟随。",d=>{
    v.freeAngle=(v.freeAngle||0)-d;v.wheelAngle=(v.wheelAngle||0)-d*(v.slip?.14:1);
    if(n===0){step(w,v.slip?"塔基动了但外壳标线落后，存在空踩。":"驱动接合正常。");return}
    if(v.slip){miss(w,"接合仍不稳定，不能放行。");return}
    step(w,"驱动接合正常，检查反向空转。",8);
  });
  const free=op("hub","塔基","hand","ccw","逆向转动，观察内外圈能否相对空转。",d=>{
    v.freeAngle=(v.freeAngle||0)-d;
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
  const shell=m.group(base);shell.name="hub.shell";
  const tray=m.group(m.root,741,238,0);tray.name="hub.tray";
  const wheelAngle=v.wheelAngle||0,freeAngle=v.freeAngle||0;
  m.washer(shell,gun,[0,0,0],198,151,41);
  m.washer(shell,silver,[0,0,19],189,183,6);
  m.washer(shell,black,[0,0,-19],162,34,11);
  for(let i=0;i<27;i++){
    const a=angle(i,27);
    m.box(shell,silver,[147*Math.cos(a),147*Math.sin(a),0],[27,17,39],3,a-.36);
    m.disk(shell,black,[173*Math.cos(a),173*Math.sin(a),22],7,2,12);
  }
  m.box(shell,amber,[0,175,23],[10,41,4]);
  m.disk(base,silver,[0,0,18],29,104);
  m.washer(base,grey,[0,0,-15],43,28,11);
  const hub=m.group(base,0,0,0,"hub");
  m.washer(hub,grey,[0,0,0],111,42,19);
  m.washer(hub,gun,[0,0,9],67,38,18);
  m.washer(hub,silver,[0,0,8],43,29,34);
  m.washer(hub,black,[0,0,27],52,29,8);
  const springs=Array.from({length:3},(_,i)=>{
    const station=m.group(hub,0,0,10);station.rotation.z=angle(i,3);
    const pawl=m.group(station,91,8,6,!i?"pawl":undefined);
    pawl.name="hub.pawl";
    m.box(pawl,i?silver:amber,[23,0,0],[60,23,17],5);
    m.box(pawl,gun,[48,-2,1],[11,25,19],3,.16);
    m.bolt(station,[91,8,16],10);
    m.disk(station,grey,[69,41,5],8,14);
    const spring=m.stay(station,brass,[69,41,6],[95,26,6],3);
    const foot=m.pin(station,pawl,[22,9,3]);
    m.follow(()=>spring([69,41,6],foot().toArray()));
    if(!i){
      m.at("pawl",pawl,[27,0,17],[38,-70]);
      if(n===5&&w.tool==="rag"){
        const cloth=m.group(station,99,39,28);
        m.box(cloth,teal,[0,0,0],[55,40,9],4,-.31);
        m.box(cloth,aqua,[0,7,4],[54,7,2],1,-.31);
        m.onDrag("pawl",q=>cloth.position.x=99+limit(q,-1,1)*17);
      }
    }
    return pawl;
  });
  m.box(hub,aqua,[0,87,12],[9,32,5]);
  m.at("hub",hub,[-78,21,24],[-76,-59],63);
  const end=m.group(base,0,0,44,"end");
  m.washer(end,ink,[0,0,0],52,29,28);
  m.washer(end,silver,[0,0,16],45,28,13);
  m.washer(end,gun,[0,0,24],36,27,6);
  m.at("end",end,[0,0,22],[81,49]);
  // The tray also moves in portrait. Withdraw fully along the spindle
  // before a free module can translate sideways, in either layout.
  const hubSeat=m.pin(base,tray,[0,0,0]),capSeat=m.pin(base,tray,[155,155,19]);
  let lift=open?1:0,withdraw=cap?1:0;
  const slide=(node:typeof base,z:number,target:ReturnType<typeof hubSeat>,u:number)=>{
    const k=limit((u-.28)/.47,0,1),t=k*k*(3-2*k);
    const height=118*(u<.28?u/.28:u>.75?(1-u)/.25:1);
    node.position.set(target.x*t,target.y*t,z+(target.z-z)*t+height);
  };
  function balance(push=0){
    const tooth=(hub.rotation.z-shell.rotation.z)*27/(Math.PI*2);
    const phase=tooth-Math.floor(tooth);
    const click=Math.min(phase*1.24,(1-phase)*5);
    springs.forEach((pawl,i)=>{
      const spring=lift===0?click:lift<.4?Math.sin(lift*Math.PI/.4):0;
      const stuck=!!v.slip&&(!i||!open);
      const depressed=Math.max(stuck?n===5?1:.74:0,limit(spring,0,1),i?0:push);
      pawl.rotation.z=.41+depressed*.84;
    });
  }
  let push=0;
  m.before=()=>{
    slide(end,44,capSeat(),withdraw);
    slide(hub,0,hubSeat(),lift);
    balance(push);
  };
  if(n===4)m.onDrag("pawl",q=>push=limit(q,0,1));
  if(n===3||n===6&&!v.in)m.onDrag("hub",q=>lift=limit((open?1:0)+q/commitTravel,0,1));
  if(n===2||n===6&&v.in)m.onDrag("end",q=>withdraw=limit((cap?1:0)+q/commitTravel,0,1));
  shell.rotation.z=wheelAngle;hub.rotation.z=freeAngle;
  if(n<2||n>=7){
    const side=m.group(tray,0,0,0);side.rotation.y=.74;
    const body=m.group(side),driver=m.group(side);
    m.disk(body,gun,[0,0,-58],108,27);
    m.disk(body,amber,[0,92,-43],9,6);
    m.disk(driver,grey,[0,0,22],64,137);
    for(let i=0;i<12;i++){
      const a=angle(i,12);m.box(driver,silver,[64*Math.sin(a),64*Math.cos(a),20],[13,10,122],2,-a);
    }
    m.washer(driver,black,[0,0,95],62,32,10);
    m.washer(driver,grey,[0,0,101],36,19,6);
    m.disk(side,gun,[0,0,103],18,26);
    m.label(tray,"花鼓剖面 · 传动侧",[10,-185,0],246,22);
    m.onDrag("hub",q=>{
      driver.rotation.z=hub.rotation.z=freeAngle-q;
      body.rotation.z=shell.rotation.z=wheelAngle-Math.max(0,q)*(v.slip?.14:1);
    });
    m.drag("hub","cw",0);
  }
}
