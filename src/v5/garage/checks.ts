import {commitTravel,op,step,note,miss,finish,limit,type Work,type Board,type Operation} from "./model";
import {Rig,teal,gun,silver,ink,grey,black,aqua,red,amber,bright} from "./rig";
import {lever,wheel,rotor,sprockets,forkGap,valveStem,chuck} from "./parts";
import {tag} from "./disc";
export function tyreBar(w:Work){
  if(w.live)return w.v.bar/10;
  return w.bike.road?4.7+w.v.level*.95:1.9+w.v.level*.38;
}
export function pressure(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  const target=w.bike.road?4.7:1.9;
  const adjust=(d:number)=>{
    if(w.live){
      v.bar=limit(v.bar+d*(w.bike.road?2:1),w.bike.road?20:8,w.bike.road?80:38);
      v.level=limit((tyreBar(w)-target)/(w.bike.road?.95:.38),-3.9,3.9);
    }else v.level=limit(v.level+d,-3,3);
    note(w,"当前 "+tyreBar(w).toFixed(2)+" bar。","info");
  };
  switch(n){
    case 0:{
      if(!w.live){
        ops.push(op("valve","气门","pump","tap","将匹配的气筒接到气门，读压力表。",()=>step(w,"核对本教具参考值 "+target.toFixed(1)+" bar。",1,"pump")));
        break;
      }
      for(const side of [v.targetWheel,3-v.targetWheel]){
        const front=side===1,name=front?"前轮":"后轮",first=side===v.targetWheel;
        ops.push(op(first?"valve":"otherValve",name+"气门","pump","tap","把气筒接到要调整的气门，前后轮各自保压。",()=>{
          v.targetWheel=side;v.bar=front?v.frontBar:v.rearBar;
          v.level=limit((tyreBar(w)-target)/(w.bike.road?.95:.38),-3.9,3.9);
          step(w,"已接"+name+"，另一只轮胎的压力保持不变。",1,"pump");
        },{optional:!first}));
      }
      break;
    }
    case 1:{
      const pump=op("pump","打气筒","pump","pump",w.live?"上下压送增加胎压，按住红色按钮放气。":"上下压送气筒，把压力升到绿色标记。",()=>adjust(1));
      const bleed=op("release","放气钮","pump","press","按住微放气按钮，观察表针的变化。",()=>adjust(-1));
      const off=op("valve","气嘴接头","hand","right","拔下接头，检查气门和胎唇。",()=>{
        if(!w.live&&v.level){miss(w,"仍未进入教具参考区。观察表针和刻线。");return}
        step(w,"接头已取下。检查轮胎整圈。");
      });
      for(const item of w.live?[pump,bleed,off]:v.level>0?[bleed,pump,off]:v.level<0?[pump,bleed,off]:[off,bleed,pump])ops.push({...item,optional:!!ops.length});
      break;
    }
    case 2:ops.push(op("tread","轮胎","hand","spin","转轮观察胎唇线和胎侧。",()=>step(w,"胎唇均匀，模拟等待后再读一次压力。",3,"pump")));break;
    case 3:ops.push(op("valve","气门","pump","tap","重新接表，比较压力是否继续下降。",()=>finish(w,"压力没有继续下降，复核通过。")));break;
  }
  const targetTyre=w.live?(v.targetWheel===1?"前轮":"后轮")+" · ":"";
  return {phase:targetTyre+(n<2?"测量与调整":"保压复查"),reading:n?tyreBar(w).toFixed(2)+" bar"+(w.live?"":" · 教具 "+target.toFixed(1)):"尚未测量",scene:"tube",ops,tools:["hand","pump"],progress:w.done?1:n/4};
}
export function pressureModel(m:Rig,w:Work){
  const {v}=w,n=v.step;
  if(!n&&w.live){
    for(const side of [1,2]){
      const front=side===1,base=m.group(m.root,front?732:268,251,0);
      wheel(m,base,174,true,false,false);
      const hub=m.group(base,0,0,27);
      if(front)rotor(m,hub,83);
      else{hub.scale.setScalar(.52);sprockets(m,hub,1,false)}
      m.disk(base,gun,[0,0,42],15,59);
      m.bolt(base,[0,0,68],15);
      const chosen=side===v.targetWheel,id=chosen?"valve":"otherValve";
      const valve=valveStem(m,base,-130,id);
      m.ring(valve,chosen?teal:ink,[0,8,11],19,3);
      m.at(id,valve,[0,8,17],[front?109:-109,59],43);
      m.label(base,front?"前轮":"后轮",[0,216,0],122,28,chosen?teal:ink);
    }
    m.stack(268,732,225,500,515,935);return;
  }
  const base=m.group(m.root,322,251,0,"tread");wheel(m,base,182,true,false,false);
  const axle=m.group(m.root,322,251,26);m.bolt(axle,[0,0,0],12);
  m.at("tread",base,[-159,82,0],[-60,-48]);
  const valve=valveStem(m,base,-138);
  m.onDrag("tread",q=>base.rotation.z=-Math.PI*2*limit(q,-1,1));
  const g=m.group(m.root,796,140,0);
  m.box(g,gun,[0,0,0],[167,19,38],9);
  m.box(g,silver,[0,109,0],[54,238,42],12);
  m.box(g,teal,[0,129,17],[43,163,16],8);
  const handle=m.group(g,0,199,-8,"pump");
  m.box(handle,grey,[0,48,0],[22,113,20],6);
  m.box(handle,black,[0,110,0],[169,35,39],15);
  m.at("pump",handle,[0,109,2],[-82,-33]);
  m.rod(g,gun,[-107,139,0],[0,139,0],11);
  const gauge=m.group(g,-121,139,0);
  m.disk(gauge,ink,[0,0,0],93,31);m.disk(gauge,bright,[0,0,14],83,17);
  for(let i=-6;i<=6;i++)m.box(gauge,i?grey:teal,[68*Math.sin(i*.32),68*Math.cos(i*.32),27],[i?3:11,i?12:20,6],1,-i*.32);
  m.disk(gauge,gun,[0,0,30],5,20);
  const needle=m.group(gauge,0,0,38);needle.name="pressure.needle";
  needle.rotation.z=n?-v.level*.5:2.03;
  m.box(needle,red,[0,31,0],[5,60,5],1);m.disk(needle,gun,[0,0,3],7,10);
  m.label(gauge,n?tyreBar(w).toFixed(2)+" bar":"—",[0,-36,39],123,22);
  const off=m.group(g,-71,51,21,"release");m.disk(off,red,[0,0,0],22,19);
  m.at("release",off,[0,0,12],[-92,21]);
  if(n===1||w.done){
    const {tip,move}=chuck(m,valve,g,m.portrait?[24,7,6]:[-22,7,6]);
    m.at("valve",tip,[0,7,10],[87,52]);
    m.onDrag("valve",q=>move(q/commitTravel));
  }
  if(m.portrait)m.stack(322,739,220,535,550,925);
  // The piston cannot leave its bushing or bury the grip in the barrel.
  const step=w.live?(w.bike.road?.2/.95:.1/.38):1;
  m.onDrag("pump",q=>{
    const t=limit(q,0,1);
    handle.position.y=199-t*57;
    needle.rotation.z=-limit(v.level+t*step,-3.9,3.9)*.5;
  });
  m.onDrag("release",q=>{
    const t=limit(q,0,1);
    off.position.z=21-8*t;
    needle.rotation.z=-limit(v.level-t*step,-3.9,3.9)*.5;
  });
}
export function hydraulics(w:Work):Board{
  const {v}=w,n=v.step,ops:Operation[]=[];
  switch(n){
    case 0:ops.push(op("lever","刹把","hand","press","保持刹把压力，观察位置是否继续移动。",()=>step(w,"刹把缓慢触底，不能靠调夹器解决。")));break;
    case 1:ops.push(op("joint","管线接头","rag","tap","用干净检视布检查外部接头，不要触碰摩擦面。",()=>step(w,"接头有渗漏痕迹，停止使用。")));break;
    case 2:ops.push(op("tag","停用牌","hand","down","标记并送交专业检修。",()=>step(w,"专业工位已接收该总成，等待检修回件。")));break;
    case 3:ops.push(op("unit","检修回件","hand","tap","确认技师已完成密封、排气及污染检查，接回检修总成。",()=>{
      v.leaking=0;step(w,"检修返回。再次执行静态保压和复位检查。");
    }));break;
    case 4:ops.push(op("lever","刹把","hand","press","保持后释放，确认压力稳定、刹把回位。",()=>step(w,"保压稳定。复查外部接头。",5,"rag")));break;
    case 5:ops.push(op("joint","管线接头","rag","tap","复查外部有无渗漏。",()=>finish(w,"模型回路压力稳定。实车仍需专业人员确认完整制动性能。")));break;
  }
  return {scene:"disc",phase:n<2?"保压检查":n<4?"停止使用":"检修后复查",reading:n===0?"观察行程":v.leaking?"密封异常":"回路闭合",ops,
    tools:["hand","rag","hex","ruler"],progress:w.done?1:n/6,extra:(_,tool)=>{
      if(tool==="hex"){miss(w,"不要自行打开油路。先停用并交专业人员排查。");return true}return false;
    }};
}
export function hydraulicModel(m:Rig,w:Work){
  const v=w.v;
  const arm=m.group(m.root,224,335,0,"lever");arm.scale.setScalar(2.1);const squeeze=lever(m,arm);
  m.at("lever",arm,[99,-42,10],[-47,85],82);
  m.rod(m.root,gun,[132,420,-35],[553,420,-35],23);
  m.rod(m.root,black,[369,420,-35],[548,420,-35],30);
  m.rod(arm,gun,[0,10,-6],[0,39,-17],18);
  for(const x of [367,544])m.rod(m.root,grey,[x,420,-35],[x+6,420,-35],31);

  const unit=m.group(m.root,740,267,0,"unit");unit.scale.setScalar(2.24);forkGap(m,unit);
  m.at("unit",unit,[0,0,19],[61,81]);
  m.box(unit,silver,[0,-16,-12],[4,96,44],1);
  for(const side of [-1,1]){
    m.rod(unit,gun,[side*48,-3,-9],[side*34,-3,-9],17);
    m.rod(unit,grey,[side*45,-3,-9],[side*25,-3,-9],12);
  }
  const joint=m.group(m.root,626,252,4,"joint");m.box(joint,silver,[0,0,0],[48,64,39],9,-.19);m.bolt(joint,[0,0,22],16);
  m.at("joint",joint,[0,0,18],[43,70]);
  m.hose(m.root,black,8,arm,[-19,14,0],[-83,-12,0],joint,[0,-24,0],[-44,-221,0]);
  m.rod(joint,grey,[0,-11,0],[-4,-42,0],10,8);
  if(v.leaking&&v.step)for(let i=0;i<3;i++)m.disk(joint,amber,[6+9*i,-48-i*18,30],10-i*2,6);
  if(v.step===2)tag(m,m.root,543,359);
  if(v.step===3)m.label(m.root,"已检修 · 待复核",[735,91,0],231,29);
  m.onDrag("lever",q=>squeeze(limit(q,0,1)*(v.leaking?.51:.22)));
}
