import {commitTravel,op,note,step,miss,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,gun,ink,black,silver,bright,teal,aqua,grey,amber,red,rubber} from "./rig";
import {keyTool,lever} from "./parts";

// Both training units use a pair of pinch bolts and a separate preload cap.
// Tightening one end all the way cannot count as alternating the two bolts.
export function bearing(w:Work):Board{
  const {v}=w,head=w.job.station==="headset",n=v.step,tools:Tool[]=head?["hand","hex","torque"]:["hand","hex","cap","torque"];
  const piece=head?"把立":"左曲柄",cap=head?"顶盖":"预紧盖",value=head?v.preload:-v.loose;
  const result=value<0?"有轴向游隙":value>0?"转动发涩":"无旷量 · 转动顺畅";
  const ops:Operation[]=[];
  const add=(...a:Operation[])=>ops.push(...a);
  const feel=op("arm",head?"车把":"左曲柄","hand","rock",head?"捏住前刹，前后推拉车把，观察间隙。":"握住左曲柄向两侧来回推拉，检查轴向窜动。",()=>{
    if(n===0){step(w,value<0?"能感觉到敲击和窜动。":"没有明显游隙，还要看转动阻力。");return}
    if(n===7&&value<0){
      step(w,"仍有游隙。重新释放夹紧力。",2,"hex");miss(w,"仍有游隙。重新释放两端，少量增加预紧。");return;
    }
    note(w,value<0?"有松旷，继续微调。":"无明显轴向旷量，仍需检查转动。","info");
    if(n===7)step(w,"夹紧后没有游隙，检查转动。",8);
  });
  const rotate=op("motion",head?"把横":"曲柄端","hand","spin",head?"左右转向，检查是否发卡。":"拨动曲柄，检查转动是否平顺。",()=>{
    if(n===1){step(w,value>0?"转动阻力大，不能靠继续拧紧解决。":"完成初检。松开两颗夹紧螺栓才能调整预紧。",2,"hex");return}
    if(n===8){
      if(value>0){step(w,"预紧过大。",2,"hex");miss(w,"转动仍然发涩。释放两端后，减小预紧。");return}
      finish(w,"夹紧后无轴向旷量，转动平顺。");return;
    }
    note(w,value>0?"转动发涩，预紧过大。":"转动平顺。","info");
  });
  switch(n){
    case 0:add(feel);break;
    case 1:add(rotate);break;
    case 2:case 6:{
      const tightening=n===6;
      for(const i of [0,1]){
        const id="bolt"+i,k="tight"+i;
        if(!tightening&&(v.open||0)&(1<<i))continue;
        if(tightening&&(v[k]||0)>=2)continue;
        add(op(id,(i?"B":"A")+" 夹紧螺栓",tightening?"torque":"hex",tightening?"cw":"ccw",tightening?
          "按 A、B 交替分两轮紧固，使用本教具的定扭设置。":"释放"+piece+"两颗侧向螺栓，保留螺纹。",()=>{
          if(!tightening){
            v.open=(v.open||0)|(1<<i);
            if(v.open===3)step(w,"夹紧力已释放。现在预紧盖可以移动配合面。",head?4:3,head?"hex":"hand");
            else note(w,"另一颗螺栓仍在夹紧。");
          }else{
            const other="tight"+(1-i);
            if((v[k]||0)>(v[other]||0)){miss(w,"这一侧比另一侧先紧，换到另一端交替施力。");return}
            v[k]=(v[k]||0)+1;
            if(v.tight0===2&&v.tight1===2){
              v.open=0;v.tight0=v.tight1=0;
              step(w,"两颗螺栓都到达预设值。复查游隙和转动。",7);
            }else note(w,"第 "+v[k]+" 轮完成一端，换到另一端。");
          }
        }));
      }break;
    }
    case 3:
      add(op("pin","止动片","hand","up","抬起止动片，检查定位销。",()=>{v.pin=1;step(w,"确认曲柄花键方向与安装深度。",4,"cap")}));break;
    case 4:
      add(op("cap",cap,head?"hex":"cap","turn","顺时针增加预紧，逆时针减小。看间隙表，再用手摇动和旋转。",d=>{
        const q=limit(value+Math.sign(d),-3,3);
        if(head)v.preload=q;else v.loose=-q;
        note(w,q>0?"接触过紧。试着转动感觉阻力。":q<0?"还有游隙。试着轻摇。":"已到教具基准。检查活动，再准备紧固。","info");
      }),{...feel,optional:true},{...rotate,optional:true},
      op(head?"align":"pin",head?"把立对正":"止动片","hand",head?"slide":"down",head?"让把立中心线与前轮方向对齐。":"按回止动片，确认定位销进入轴孔。",()=>{
        v.aligned=1;v.pin=0;step(w,head?"方向已经对正。":"止动片已复位。",6,"torque");
      },{optional:true}));break;
    case 7:add(feel);break;
    case 8:add(rotate);break;
  }
  if(n===4&&value===0)ops.unshift(ops.pop()!);
  return {phase:n<2?"初检":n<4?"释放夹紧":n===4?"预紧与定位":n<7?"交替锁紧":"复查",
    scene:w.job.station,tools,ops,reading:n<=1?"摇动 / 转动":n===6?"A "+(v.tight0||0)+"/2 · B "+(v.tight1||0)+"/2":result,progress:w.done?1:n/9,
    extra:(id,tool)=>{
      if(id==="cap"&&n!==4){
        miss(w,piece+"仍然夹紧。继续拧"+cap+"不能正确调整轴向预紧。");return true;
      }
      if(tool==="torque"&&n<6){miss(w,"先完成预紧和定位，再交替锁紧夹紧螺栓。");return true}
      return false;
    }};
}

export function bearingModel(m:Rig,w:Work){
  const {v}=w,head=w.job.station==="headset",q=head?v.preload:-v.loose,open=v.open||0;
  const base=m.group(m.root,329,249,0,"arm");
  const arm=m.group(base,0,0,0,"motion");
  const color=q?amber:aqua;
  if(head){
    arm.rotation.z=v.aligned?0:-.095;
    m.box(base,gun,[0,0,-29],[31,406,32],13);
    m.box(base,amber,[0,152,-9],[4,75,6]);
    m.rod(base,teal,[0,-192,-4],[0,-8,-4],40);
    m.disk(base,black,[0,0,9],69,22);m.disk(base,grey,[0,0,27],58,17);
    m.box(arm,gun,[0,61,43],[92,169,46],20);
    m.box(arm,ink,[0,131,49],[493,39,28],12);
    for(const side of [-1,1]){
      m.box(arm,rubber,[side*210,131,57],[117,49,35],14);
      for(let i=0;i<12;i++)m.box(arm,gun,[side*(165+i*8),131,75],[3,39,3],.6,.1*side);
      m.box(arm,teal,[side*148,131,50],[13,48,44],5);
    }
    lever(m,m.group(arm,-121,124,58),true);
    const guide=m.group(arm,0,161,38,"align");
    m.box(guide,amber,[0,0,33],[5,55,5]);
    m.at("align",guide,[0,4,36],[73,-15]);
    m.onDrag("align",d=>arm.rotation.z=-.095*(1-limit(Math.abs(d)/.72,0,1)));
    m.at("motion",arm,[224,125,72],[52,-33]);
    m.at("arm",arm,[-225,123,72],[-56,-54]);
  }else{
    m.rod(base,teal,[-13,34,-35],[-75,189,-35],29);
    m.rod(base,teal,[20,8,-44],[169,141,-44],22);
    // The cup is fixed to the frame. The spindle passes through both
    // races even at maximum end play, and spins with the crank.
    m.washer(base,ink,[0,0,-41],48,27,23).name="crank.cup";
    m.washer(base,silver,[0,0,-30],37,23,12);
    m.washer(base,black,[0,0,-24],34,22,5);
    m.disk(arm,silver,[0,0,-29],22,72).name="crank.spindle";
    m.washer(arm,grey,[0,0,-12],36,22,9);
    m.gear(arm,gun,[0,0,-15],161,42,74,9);
    m.washer(arm,black,[0,0,-3],86,42,22);
    m.disk(arm,gun,[0,0,14],47,49);
    for(let j=0;j<4;j++){
      const spider=m.group(arm);spider.rotation.z=j*Math.PI/2+.28;
      m.box(spider,gun,[69,0,-7],[70,19,16],6);
      m.bolt(spider,[95,0,1],8);
    }
    m.box(arm,gun,[0,-78,48],[69,202,35],14,.19);
    m.box(arm,black,[0,-105,67],[31,67,3],1,.19);
    m.disk(arm,grey,[14,-169,50],29,21);
    m.disk(arm,silver,[14,-169,63],13,35).name="pedal.spindle";
    const pedal=m.group(arm,14,-169,72);pedal.name="pedal.platform";
    m.box(pedal,silver,[38,0,0],[113,38,19],7);
    m.box(pedal,ink,[59,0,14],[74,45,15],8);
    m.bolt(pedal,[0,0,11],9);
    for(const side of [-1,1])for(let x=31;x<95;x+=15)m.disk(pedal,grey,[x,side*16,22],2,5,8);
    m.follow(()=>pedal.rotation.z=-arm.rotation.z);
    const pin=m.group(arm,-46,-1,56,"pin");
    pin.rotation.z=v.pin?-1.03:0;
    m.onDrag("pin",d=>pin.rotation.z=-limit((v.pin||0)-d/commitTravel,0,1)*1.03);
    m.box(pin,silver,[-19,0,0],[51,16,12],5);m.bolt(arm,[-46,-1,65],7);
    m.at("pin",pin,[-33,0,0],[-76,-35]);
    m.at("arm",arm,[10,-121,80],[-77,30]);
    m.at("motion",arm,[75,-173,76],[86,-12]);
  }
  const cap=m.group(arm,0,0,67,"cap");
  m.disk(cap,ink,[0,0,0],53,31);
  m.disk(cap,grey,[0,0,14],40,10);
  m.ring(cap,teal,[0,0,20],32,3);
  m.box(cap,amber,[Math.sin(q*.45)*34,Math.cos(q*.45)*34,24],[5,12,4],0,-q*.45);
  m.bolt(cap,[0,0,21],15);m.at("cap",cap,[0,0,31],[-64,70]);
  if(v.step===4)keyTool(m,cap,39,w.tool,.9);
  for(const i of [0,1]){
    const id="bolt"+i;
    const bolt=m.group(arm,55,i?-21:21,66,id);
    m.box(arm,gun,[55,i?-21:21,66],[52,39,31],7);
    m.bolt(bolt,[0,0,18],13);
    const loose=(open&(1<<i))&&!((v["tight"+i]||0)===2);
    m.ring(bolt,loose?amber:aqua,[0,0,21],16,2);
    if((v.step===2||v.step===6)&&(!i?(v.step===2?!(open&1):(v.tight0||0)<=(v.tight1||0)):(v.step===2?open&1:(v.tight0||0)>(v.tight1||0))))
      keyTool(m,bolt,29,w.tool,.85);
    m.at(id,bolt,[0,0,27],[111,i?43:-45]);
  }
  const cut=m.group(m.root,783,270,0);
  m.label(cut,head?"上碗组 · 轴向剖视":"左中轴 · 轴向剖视",[0,176,0],271,25);
  const slide=m.group(cut,0,-Math.min(q,0)*10,0);
  // A longitudinally cut ring leaves the spindle and rolling contacts
  // visible without suggesting that the bearing separates into two blocks.
  const section=m.half.bind(m);
  const tube=(p:typeof cut,c:string,y:number,h:number,r:number)=>m.rod(p,c,[0,y-h/2,0],[0,y+h/2,0],r,40);
  tube(slide,grey,-7,191,25);
  tube(slide,gun,79,36,61);
  tube(slide,ink,101,12,66);
  tube(slide,silver,110,6,43);
  tube(slide,black,117,9,16);
  section(slide,head?black:grey,53,62,25,13);
  section(slide,silver,43,52,25,8);
  section(cut,head?teal:gun,-55,82,55,107);
  section(cut,ink,7,83,68,35);
  section(cut,grey,14,68,56,22);
  section(cut,silver,5,60,33,12);
  section(slide,gun,25,37,25,32);
  for(let i=0;i<=9;i++){
    const a=i*Math.PI/9;
    m.sphere(cut,q>0?red:silver,[48*Math.cos(a),25,-48*Math.sin(a)],12);
  }
  m.label(cut,q>0?"过紧":q<0?"游隙（放大）":"贴合",[0,-139,24],153,22,color);
  m.onDrag("arm",d=>{
    const t=limit(d,-1,1),play=Math.max(0,-q);
    if(head)arm.rotation.x=play*t*.018;
    else arm.position.z=play*t*2.7;
    slide.position.y=play*(10+t*7);
  });
  m.onDrag("motion",v=>arm.rotation.z=(head&&!w.v.aligned?-.095:0)-(head?limit(v,-1,1):v)*(q>0?.038:head?.44:1.7));
  m.onDrag("cap",v=>{cap.rotation.z=-v;slide.position.y=-limit(q+limit(v,-1,1),-3,0)*10});
}
