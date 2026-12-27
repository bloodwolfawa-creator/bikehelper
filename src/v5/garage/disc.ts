import {commitTravel,op,step,miss,note,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,type Node,grey,silver,ink,gun,bright,teal,aqua,black,red,amber,brass} from "./rig";
import {hubSection,rotor,lever,keyTool} from "./parts";

export function disc(w:Work):Board{
  const {v,bike}=w,n=v.step,qr=bike.qr,mech=bike.mechanical,missing=!v.keeper;
  const tools:Tool[]=["hand","hex","torque","ruler",...v.disc===3?["pin" as const]:[]];
  const ops:Operation[]=[],add=(...a:Operation[])=>ops.push(...a);
  const seat=v.seat,warp=!!v.bent;
  const rub=warp||!seat||v.offset!==0;
  const result=warp?"固定角度 · 每圈 1 次":!seat?"轴肩未贴合":missing?"防脱件缺失":v.offset<0?"靠右 · 擦片":v.offset>0?"靠左 · 擦片":"两侧有间隙";
  const spin=op("disk","碟片","hand","spin","拨动轮圈转一周，同时看右侧两片之间的间隙。",d=>{
    v.phase=((v.phase??(v.bent?.61:0))-d*Math.PI*2)%(2*Math.PI);
    v.spin=(v.spin||0)+1;
    if(n===0)step(w,warp?"左侧只在黄色标记经过时碰擦。":rub?"整周都在擦同一侧。先看轮轴落座。":missing?"轮组正常转动，但来令片会窜动。":"轮组转动正常。");
    else if(n===7){
      if(rub){step(w,"锁紧后仍有碰擦，重新检查位置。",2);miss(w,"这次没有对中。松开固定点再移位。");return}
      finish(w,"轮轴稳固，制动和释放正常，整圈没有碰擦。");
    }else note(w,result,"info");
  });
  switch(n){
    case 0:add(spin);break;
    case 1:
      add(op("axle","轮轴","hand","rock","握稳轮圈左右摇，确认轮轴和两侧接触面。",()=>{
        if(!seat){step(w,"轮轴没有完全落座。先重装，不能移动夹器迁就它。",10,qr?"hand":"hex");return}
        if(warp){step(w,"轮轴基准正常。测量同一点经过卡钳时的变化。",14,"ruler");return}
        if(missing){step(w,"轮轴正常。检查来令片固定销的末端。",16);return}
        step(w,"轮轴已经稳固。可以检查夹器两颗安装螺栓。",2,"hex");
      }),{...spin,optional:true});
      break;
    case 2:case 5:{
      const lock=n===5,all=lock?"接触面已锁紧，再测制动与释放。":"夹器可横移。观察右侧放大的碟片间隙。";
      const flag=lock?"fixed":"looseBolt";
      for(const i of [0,1]){
        if((v[flag]||0)&(1<<i))continue;
        add(op("mount"+i,(i?"下":"上")+"安装螺栓",lock?"torque":"hex",lock?"cw":"ccw",lock?
          "保持夹器位置，交替按教具规格锁紧两颗安装螺栓。":"逐个松开安装螺栓，让夹器能移动，保留螺纹啮合。",()=>{
            v[flag]=(v[flag]||0)|(1<<i);
            if(v[flag]===3){v[lock?"looseBolt":"fixed"]=0;step(w,all,lock?6:3)}
            else note(w,lock?"这一端已定位。保持对中，紧固另一端。":"一端已松，另一端仍在限制横移。");
          }));
      }break;
    }
    case 3:
      add(op("caliper","夹器本体","hand","slide","左右移动夹器，让碟片左右都有间隙。",d=>{
        v.offset=limit(v.offset+Math.sign(d),-3,3);
        note(w,v.offset?"侧隙有偏差，可继续移动。":"两侧已留出间隙。继续移位会偏向另一侧。","info");
      }));
      if(!mech)add(op("brake","刹把","hand","down","捏住刹把，让这套双活塞夹器在碟片上找正。",()=>{
        v.offset=0;v.held=1;step(w,"双侧活塞已夹住碟片。保持刹把，交替紧固。",5,"torque");
      },{optional:true}));
      add(op("mount0","锁紧位置","torque","cw","定位后逐个锁紧。",()=>{
        v.fixed=1;step(w,"已固定一端，另一端也要按规格锁紧。",5,"torque");
      },{optional:true}));
      break;
    case 6:
      add(op("brake","刹把","hand","down","压下再松开刹把，检查制动和回位。",()=>{
        v.held=0;step(w,"刹把回位正常。再慢转一圈确认两侧间隙。");
      }));break;
    case 7:add(spin);break;
    case 10:
      add(op("axle",qr?"快拆杆":"桶轴",qr?"hand":"hex",qr?"up":"ccw","托住轮组，释放轮轴固定。",()=>step(w,"现在可以把轴端正确放回定位面。")));break;
    case 11:
      add(op("axle","轴端","hand","up","托起轮组，令两侧端面同时贴紧叉口。",()=>{v.seat=1;step(w,"碟片回到正确的位置，先锁轮轴。",12,qr?"hand":"torque")}));break;
    case 12:
      add(op("axle",qr?"快拆杆":"桶轴",qr?"hand":"torque",qr?"down":"cw","按本套轮轴的固定方式闭合或锁紧。",()=>step(w,"轴端已固定，复查横向游隙。")));break;
    case 13:
      add(op("axle","轮组","hand","rock","左右摇轮，复核两侧均已固定。",()=>step(w,"固定正常，夹器没有移动。",6)));break;
    case 14:
      add(op("warp","标记处","ruler","tap","核对标记处与其余圆周的间隙差异。",()=>step(w,"该教具局部偏摆超出检修标记。停止使用，请专业人员更换复验。")));break;
    case 15:
      add(op("tag","停用牌","hand","down","挂停用牌，保留标记位置供技师复查。",()=>finish(w,"已隔离受损碟片。未把夹器调歪来掩盖异常。")));break;
    case 16:
      add(op("keeper","固定销尾部","hand","rock","轻摇检查防脱件和销轴。",()=>step(w,"销轴在位，但销轴尾端缺少这套夹器的保险销。",17,"pin")));break;
    case 17:
      add(op("keeper","防脱孔","pin","tap","装入与本夹器匹配的保险销。",()=>{v.keeper=1;step(w,"保险销已就位，复查两块来令片的固定。")}));break;
    case 18:
      add(op("keeper","固定销","hand","rock","轻推固定销，检查防脱是否可靠。",()=>step(w,"固定可靠，检查制动。",6)));break;
  }
  return {scene:"disc",phase:n<=1?"定位异响":n>=10?"处理根因":n>=6?"复查":"调整夹器",
    reading:n===0?"轻转检查":result,ops,tools,
    support:n===5&&v.held?{id:"brake",name:"刹把",
      failure:"刹把已松开，来令片不再夹住碟片。先保持压力，再紧固夹器。"}:undefined,
    progress:w.done?1:n<2?n*.12:n>=10?.31+(n%2)*.17:n/8,
    extra:(id,tool)=>{
      if(id==="caliper"&&n!==3){miss(w,!v.seat?"轮组基准没找对，先解决轮轴落座。":"安装螺栓仍锁着夹器，不能强行横移。");return true}
      if(tool==="hex"&&warp){miss(w,"固定角度的局部偏摆不能靠夹器整体移位消除。");return true}
      return false;
    }};
}

export function tag(m:Rig,parent:Node,x:number,y:number){
  const clip=m.group(parent,x,y+76,110);
  m.box(clip,gun,[0,0,-4],[45,14,14],4);m.bolt(clip,[0,0,5],6);
  const t=m.group(clip,0,-76,0,"tag");m.box(t,red,[0,0,0],[136,68,9],9);
  m.ring(t,gun,[0,43,0],18,3);m.label(t,"停用",[0,0,9],110,37,bright);m.at("tag",t,[0,0,0],[-81,36]);
  m.hose(clip,gun,2.4,clip,[0,0,2],[0,-14,6],t,[0,57,0],[12,11,6]);
  m.onDrag("tag",q=>{t.position.y=-76-63*limit(q,0,1)});
}
export function discModel(m:Rig,w:Work){
  const {v,bike}=w,qr=bike.qr,n=v.step;
  const support=m.group(m.root,316,v.seat?253:240,-27);
  const r=m.group(support,0,0,0,"disk");
  hubSection(m,r,183);
  m.label(m.root,"花鼓局部 · 制动侧",[306,31,2],195,21);
  m.washer(r,gun,[0,0,30],25,11,28);rotor(m,m.group(r,0,0,41),137);
  const a=v.phase??(v.bent?.61:0);
  r.rotation.z=a;
  m.at("disk",r,[-100,-65,41],[-47,64],64);m.at("warp",r,[129,0,40],[99,-36]);
  const hub=m.group(support,0,0,54,"axle");m.bolt(hub,[0,0,0],26);
  m.disk(hub,silver,[0,0,-35],11,74);
  const skewer=m.group(hub,0,0,22);
  const open=qr&&(n===11||n===12);
  if(qr){
    m.disk(hub,gun,[0,0,20],14,27);
    m.box(skewer,ink,[47,0,0],[111,21,14],7);
    m.box(skewer,teal,[85,0,0],[39,23,16],6);
    m.bolt(hub,[0,0,33],11);
    skewer.rotation.z=open?1.25:-.52;
  }
  if(n===10||n===12)keyTool(m,hub,20,w.tool);
  m.at("axle",hub,[0,0,19],[-103,0]);
  const fixed=m.group(m.root,421,309,45);
  // The bolts fasten to a fixed adapter, not to the rotating disc.
  m.rod(fixed,gun,[-105,-56,-38],[-19,79,-17],16);
  m.rod(fixed,gun,[-105,-56,-38],[33,-23,-17],14);
  m.disk(fixed,gun,[-105,-56,-35],33,22);
  const housing=m.group(fixed);housing.name="disc.body";
  const shoes=[-1,1].map(side=>{
    const shoe=m.group(housing);
    m.box(shoe,brass,[0,6,-31+side*10],[40,48,6],2,-.44);
    m.box(housing,gun,[0,6,-31+side*20],[49,57,14],5,-.44);
    m.rod(housing,gun,[0,6,-31+side*20],[16,41,-31+side*20],11);
    return shoe;
  });
  m.rod(housing,gun,[16,41,-53],[16,41,16],14);
  m.box(housing,teal,[0,34,11],[72,138,38],16,-.44);
  m.box(housing,gun,[12,31,30],[89,77,28],12,-.44);
  for(const i of [0,1]){
    const name="mount"+i,x=i?33:-18,y=i?-23:83;
    const bolt=m.group(fixed,x,y,50,name);
    m.rod(fixed,gun,[x,y,-20],[x,y,44],11);
    m.bolt(bolt,[0,0,0],15);
    const loose=(v.looseBolt||0)&(1<<i)&&!((v.fixed||0)&(1<<i));
    if(loose)m.ring(bolt,amber,[0,0,0],20,2);
    if((n===2&&!loose||n===5&&loose)&&(!i||((n===2?v.looseBolt:v.fixed)||0)&1))
      keyTool(m,bolt,14,w.tool,.79);
    m.at(name,bolt,[0,0,8],[93,i?17:-39]);
  }
  const inspect=m.group(m.root,737,289,0);
  m.label(inspect,"夹器横截面",[0,169,0],208,24);
  // The section is a second view of the same caliper. Its two bores
  // share a bridge and the retaining pin passes through both pad ears.
  m.rod(inspect,grey,[-150,131,-19],[150,131,-19],2);
  const cal=m.group(inspect,17*v.offset,0,1,"caliper");
  m.box(cal,gun,[0,89,-8],[204,55,44],16);
  m.box(cal,ink,[0,108,13],[86,26,23],9);
  const pistons:Node[]=[];
  for(const d of [-1,1]){
    m.box(cal,gun,[d*90,-8,-6],[46,177,55],11);
    m.rod(cal,ink,[d*94,-21,-2],[d*115,-21,-2],47);
    m.rod(cal,grey,[d*115,-21,-2],[d*121,-21,-2],35);
    m.bolt(cal,[d*90,-69,26],9);
    m.rod(cal,gun,[d*80,-81,0],[d*55,-79,0],8);
    const piston=m.group(cal);piston.name=d===1?"pad.right":"pad.left";pistons.push(piston);
    m.rod(piston,silver,[d*77,-21,7],[d*47,-21,7],36);
    m.rod(piston,grey,[d*58,-21,7],[d*52,-21,7],36.4);
    m.rod(piston,brass,[d*40,20,15],[d*54,84,17],7);
    m.box(piston,brass,[d*41,-21,16],[14,98,23],4);
    m.box(piston,black,[d*30,-21,23],[12,88,28],3);
  }
  m.at("caliper",cal,[0,89,10],[84,-48],88);
  for(const side of [-1,1]){
    m.box(cal,gun,[side*54,85,29],[14,26,33],5);
    m.box(cal,grey,[side*54,85,49],[16,23,6],3);
  }
  const keeper=m.group(cal,47,85,43,"keeper");
  m.rod(keeper,silver,[-124,0,0],[40,0,0],6);
  m.disk(keeper,black,[21,0,6],4,3);
  if(v.keeper){m.ring(keeper,amber,[21,23,9],8,3);m.box(keeper,amber,[21,-2,9],[5,35,4],1)}
  m.at("keeper",keeper,[21,0,8],[74,-33]);
  m.onDrag("keeper",q=>keeper.position.x=47+limit(q,-1,1)*(v.keeper?1:8));
  const blade=m.group(inspect,v.seat?0:20,-43,40);blade.name="disc.edge";
  m.box(blade,silver,[0,0,0],[14,177,12],3);
  m.box(blade,bright,[0,0,7],[3,170,3],1);
  // Signed free travel to first contact. At a rub the rotor pushes the
  // approaching pad back into its bore, it can never pass through it.
  const settle=(raw:number,bx:number,pressure=0)=>{
    const offset=limit(raw,-32,32);
    cal.position.x=offset;blade.position.x=bx;
    const dz=limit((offset-bx)*5/17,-5,5);
    housing.position.z=dz;
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      const free=17+side*(offset-bx);
      const travel=Math.min(0,free)+pressure*limit(free,0,34);
      pistons[i].position.x=-side*travel;
      shoes[i].position.z=-side*pressure*(5+side*dz);
    }
  };
  const bent=(angle:number)=>{
    const warp=v.bent?25*Math.max(0,Math.cos(angle-.61))**16:0;
    settle(17*v.offset,(v.seat?0:20)+warp);
  };
  bent(a);
  const handle=m.group(m.root,692,91,4,"brake");
  const pull=lever(m,handle);m.at("brake",handle,[83,-41,0],[60,-43]);
  if(n===15)tag(m,m.root,750,115);
  m.rod(handle,grey,[-8,35,-13],[145,35,-13],13);
  m.rod(handle,ink,[79,35,-10],[151,35,-10],17);
  // In portrait the close-up sits directly between the two fittings.
  // Route behind its left edge, clear of the pad/rotor contact area.
  m.hose(m.root,black,4.4,handle,[-20,14,0],m.portrait?[-287,-36,-96]:[-94,12,-4],
    housing,[0,-9,16],m.portrait?[-431,-293,-95]:[64,-86,0]);
  m.rod(housing,silver,[-5,5,16],m.portrait?[-8,-14,14]:[10,-19,16],7,8);
  m.onDrag("disk",q=>{r.rotation.z=a-q*Math.PI*2;bent(r.rotation.z)});
  m.onDrag("axle",q=>{if(n===11){const t=limit(-q/commitTravel,0,1);support.position.y=240+t*13;settle(17*v.offset,20*(1-t))}
    else if(n===1||n===13){const t=limit(q,-1,1);settle(17*v.offset,(v.seat?0:20)+t*(v.seat?1:9)+(v.bent?25*Math.max(0,Math.cos(a-.61))**16:0));r.rotation.y=t*(v.seat?.005:.042)}
    else if(qr)skewer.rotation.z=(open?1.25:-.52)-limit(q/commitTravel,-1,1)*1.77;
    else hub.rotation.z=-q});
  m.onDrag("caliper",q=>{
    const x=limit(v.offset+limit(q/commitTravel,-1,1),-3,3);
    settle(17*x,0);
  });
  const squeeze=(stroke:number)=>{
    const pressure=limit(stroke,0,1);
    pull(pressure*.37);
    const offset=n===3&&!bike.mechanical?17*v.offset*(1-pressure):17*v.offset;
    settle(offset,0,pressure);
  };
  if(n===5&&v.held)m.brace=holding=>squeeze(Number(holding));
  m.onDrag("brake",squeeze);
}
