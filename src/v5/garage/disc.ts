import {op,step,miss,note,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,type Node,grey,silver,ink,gun,bright,teal,aqua,black,red,amber,brass} from "./rig";
import {wheel,rotor,lever,keyTool} from "./parts";

export function disc(w:Work):Board{
  const {v,bike}=w,n=v.step,qr=bike.qr,mech=bike.mechanical,missing=!v.keeper;
  const tools:Tool[]=["hand","hex","torque","ruler",...v.disc===3?["pin" as const]:[]];
  const ops:Operation[]=[],add=(...a:Operation[])=>ops.push(...a);
  const seat=v.seat,warp=!!v.bent;
  const rub=warp||!seat||v.offset!==0;
  const result=warp?"固定角度 · 每圈 1 次":!seat?"轴肩未贴合":missing?"防脱件缺失":v.offset<0?"靠右 · 擦片":v.offset>0?"靠左 · 擦片":"两侧有间隙";
  const spin=op("disk","碟片","hand","spin","拨动轮圈转一周，同时看右侧两片之间的间隙。",()=>{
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
  const t=m.group(parent,x,y,110,"tag");m.box(t,red,[0,0,0],[136,68,9],9);
  m.ring(t,gun,[0,43,0],18,3);m.label(t,"停用",[0,0,9],110,37,bright);m.at("tag",t,[0,0,0],[-81,36]);
}
export function discModel(m:Rig,w:Work){
  const {v,bike}=w,qr=bike.qr,n=v.step;
  const r=m.group(m.root,316,v.seat?253:240,-27,"disk");
  wheel(m,r,194);rotor(m,m.group(r,0,0,41),137);
  const a=v.bent?.61:(v.spin||0)*1.3;
  r.rotation.z=a;
  m.at("disk",r,[-131,-85,0],[-47,64],64);m.at("warp",r,[129,0,40],[99,-36]);
  const hub=m.group(r,0,0,54,"axle");m.bolt(hub,[0,0,0],26);
  if(qr)m.box(hub,ink,[47,0,22],[111,21,14],7,n===11?.87:0);
  if(n===10||n===12)keyTool(m,hub,20,w.tool);
  m.at("axle",hub,[0,0,19],[-103,0]);
  const fixed=m.group(m.root,421,309,45);
  m.box(fixed,teal,[0,34,11],[72,138,38],16,-.44);
  m.box(fixed,gun,[12,31,30],[89,77,28],12,-.44);
  for(const i of [0,1]){
    const name="mount"+i,x=i?33:-18,y=i?-23:83;
    const bolt=m.group(fixed,x,y,50,name);
    m.bolt(bolt,[0,0,0],15);
    const loose=(v.looseBolt||0)&(1<<i)&&!((v.fixed||0)&(1<<i));
    if(loose)m.ring(bolt,amber,[0,0,0],20,2);
    if((n===2&&!loose||n===5&&loose)&&(!i||((n===2?v.looseBolt:v.fixed)||0)&1))
      keyTool(m,bolt,14,w.tool,.79);
    m.at(name,bolt,[0,0,8],[93,i?17:-39]);
  }
  const inspect=m.group(m.root,737,289,0);
  m.label(inspect,"夹器横截面",[0,169,0],208,24);
  m.box(inspect,gun,[0,0,-17],[316,275,17],21);
  const cal=m.group(inspect,17*v.offset,0,1,"caliper");
  m.box(cal,teal,[0,81,0],[196,63,40],12);
  const pistons:Node[]=[];
  for(const d of [-1,1]){
    m.box(cal,teal,[d*80,-8,0],[48,171,43],12);
    const piston=m.group(cal);pistons.push(piston);
    m.box(piston,grey,[d*60,-21,7],[34,91,37],8);
    m.box(piston,brass,[d*41,-21,16],[14,98,23],4);
    m.box(piston,black,[d*30,-21,23],[12,88,28],3);
  }
  m.at("caliper",cal,[0,89,10],[84,-48],88);
  const keeper=m.group(cal,47,85,43,"keeper");
  m.box(keeper,silver,[-42,0,0],[164,12,12],3);
  m.disk(keeper,black,[21,0,6],4,3);
  if(v.keeper){m.ring(keeper,amber,[21,23,9],8,3);m.box(keeper,amber,[21,-2,9],[5,35,4],1)}
  m.at("keeper",keeper,[21,0,8],[74,-33]);
  const blade=m.group(inspect,v.seat?0:20,-43,40);
  m.box(blade,silver,[0,0,0],[14,177,12],3);
  m.box(blade,bright,[0,0,7],[3,170,3],1);
  const bent=(q:number)=>{blade.position.x=(v.seat?0:20)+(v.bent?25*Math.pow(Math.max(0,Math.cos(q*2*Math.PI)),16):0)};
  bent(0);
  const handle=m.group(m.root,692,91,4,"brake");
  lever(m,handle);m.at("brake",handle,[83,-41,0],[60,-43]);
  if(n===15)tag(m,m.root,750,115);
  m.onDrag("disk",q=>{r.rotation.z=a-q*Math.PI*2;bent(q)});
  m.onDrag("axle",q=>{if(n===11){r.position.y=240-limit(q,-1,0)*13;blade.position.x=20*(1+limit(q,-1,0))}
    else if(n===1||n===13){blade.position.x=(v.seat?0:20)+q*(v.seat?1:19);r.rotation.y=q*(v.seat?.015:.18)}
    else hub.rotation.z=-q});
  m.onDrag("caliper",q=>cal.position.x=17*limit(v.offset+q,-3,3));
  const squeeze=(stroke:number)=>{
    const pressure=limit(stroke,0,1);
    handle.rotation.z=pressure*.37;
    const offset=n===3&&!bike.mechanical?17*v.offset*(1-pressure):17*v.offset;
    cal.position.x=offset;
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      pistons[i].position.x=-side*pressure*limit(17+offset*side,0,34);
    }
  };
  if(n===5&&v.held)m.brace=holding=>squeeze(Number(holding));
  m.onDrag("brake",squeeze);
}
