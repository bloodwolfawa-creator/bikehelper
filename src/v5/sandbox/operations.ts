import {engagedTurns} from "../design/spokes";
import {liftResponse,seatSpec,dropLimit} from "../design/seat";
import {forkStroke} from "../design/geometry";
import {camDrive,oilDrive} from "../design/actuation";
import {linkSize} from "../garage/chainShape";
import {budget,connected,curveReading,followLine,isLead,maxFeed,routeRange,steering,steeringHand,turnRoom,type Lead} from "./routing";
import {limits} from "../design/selector";
import {blankBolt,playAt,resistance,service,unit,wearGap} from "./life";
import {deposit} from "./age";
import {maintain} from "./care";
import {suspensionContact,supported} from "./response";
import {lockedOn,armBolts,stemBolts,limit,twistingLimit,mountingLimit} from "./constraints";
import {clamp} from "../physics";
import {cn,sideOf,type Grip,type Side} from "./kit";
import {fit,rotate,jointState} from "./joints";
import {preloadPosition,capPosition,headSupport,cableSpec,fluidSpec,uncoupled,connection,interchangeable,boltIn,gapAt,pedal,held,hostInTray,inPlace,parked,position,runsTrue,wheelShape,thread,type State,type World} from "./state";

import {fault,report,type Result,type Stroke} from "./contact";
export {fault,report,type Feel,type Result,type Stroke} from "./contact";
function saddleRemoval(w:World,s:State){
  if(w.build.dropper){
    if(!parked(s,"upperCradle"))return "座弓上压板挡住了圆弓。";
  }else if(!parked(s,"saddleBolt")&&thread(w,s,"saddleBolt").clearance<6.45)return "侧夹片之间的开口还不能让圆弓穿过。";
}
const contact=(message:string)=>fault(message,"接触形状、尺寸或施力方向不符，载荷没有传到目标零件。","slip");
const f=(n:number)=>Number(n.toFixed(2));
const adjust=(n:number,d:number,min:number,max:number)=>f(clamp(n+d,min,max));
export function consign(w:World,s:State,id:string){
  if(parked(s,id))return fault("这件零件已经离开安装位。");
  const p=position(Object.keys(s.tray).length);
  for(let i=0;i<85&&Object.values(s.tray).some(v=>Math.abs(v.x-p.x)<10&&Math.abs(v.y-p.y)<9);i++){
    p.x=8+(p.x+23)%84;p.y=10+(p.y+13)%80;
  }
  if(id==="quickLink"||id==="chain")s.staged=false;
  s.tray[id]=p;
  return report(w.parts.get(id)!.name+" · 已放入零件盘","loose",id);
}
function twist(w:World,s:State,id:string,g:Grip,turns:number){
  const {j,metal,short,bottom,delta}=connection(w,s,id);
  const conflict=twistingLimit(w,s,id,turns);
  if(conflict)return fault(conflict);
  const l=s.life,tip=l.bolts[metal.id],pull=g.tool==="pullBolt";
  const socket=metal.drive==="hex"||metal.drive==="star";
  if(pull){
    if(!socket||!tip||tip.socket<.42)return fault("反向刃没有抓到变形内孔。");
    if(turns*j.hand>=0)return fault("刃口退出了受力面。");
  }else{
    const mismatch=fit(g,metal.drive,metal.size);
    if(mismatch){
      // An oversize key never enters. Only a close undersize bit can
      // bear on the corners and round the recess when forced repeatedly.
      if(socket&&(g.tool===metal.drive||g.tool==="torque"&&metal.drive==="hex")&&g.size<metal.size&&
          g.size>=.68*metal.size&&Math.abs(turns)>1.15&&thread(w,s,id).held){
        const d=l.bolts[metal.id]??=blankBolt();
        d.socket=unit(d.socket+Math.min(.52,(Math.abs(turns)-1)*.28));
        if(d.socket>.8)service(l,"工具孔磨圆",w.parts.get(metal.id)!.name);
        return fault(d.socket>.8?"工具孔已磨圆，扳手空转。":"扳手滑脱，孔角留下压痕。","小一号的工具只能顶住少量材料，继续用力会挤坏受力棱角。","slip");
      }
      return contact(mismatch);
    }
    if(socket&&tip&&tip.socket>.8&&(turns*j.hand>0||thread(w,s,id).held))return fault("套入后仍然打滑。","螺头棱角已被磨圆，无法传递松脱扭矩。","slip");
  }
  if(id==="lockring"){
    if(!parked(s,"rearWheel"))return fault("右后叉端挡住了套筒。","在这个车架上，后叉和轴头占据了套筒需要的轴向空间。");
    if(turns<0&&!s.whip&&thread(w,s,id).held){
      s.spin+=turns*.24;
      return fault("飞轮跟转，锁环没有松动。","塔基在这个方向上自由转动。工具和飞轮同速，锁环两侧缺少反向力矩。","spin");
    }
  }
  const before=s.threads[id]??.17;
  if(id.endsWith("Union")&&!w.build.mechanical&&turns<-.12&&before>0)
    s[sideOf(id)].air=Math.max(s[sideOf(id)].air,.69);
  const q=s.threads[id]=rotate(j,before,turns,g),now=jointState(j,q);
  if((id==="capBolt"||stemBolts.includes(id))&&!stemBolts.some(k=>held(w,s,k))){
    s.head=capPosition(w,s);
  }
  if((id==="preload"||armBolts.includes(id))&&!armBolts.some(k=>held(w,s,k)))
    s.bbDraw=preloadPosition(w,s,"preload");
  if(pull&&tip)tip.socket=1;
  if(q<=-j.threads){
    if(id==="lockring")s.whip=false;
    return consign(w,s,id);
  }
  if(short&&q>=0)return fault("螺杆短了 "+f(-delta)+" mm，啮合深度不足。","槽口相合，但承载牙数不足。","loose");
  if(bottom&&q>=0)return fault("孔底顶住螺杆，承压面还有 "+f(bottom)+" mm 间隙。","力矩来自孔底，夹紧面没有得到预紧。","hit");
  if(turns*j.hand>0&&q>0){
    const overload=now.torque*(1+.22*(tip?.lubed??0))/j.yieldAt;
    if(overload>1){
      const d=l.bolts[metal.id]??=blankBolt();
      const effort=Math.min(1,Math.abs(turns)*1.8);
      if(d.thread>.33&&socket&&j.diameter<=6&&/stemPinch|faceBolt|Caliper\d|DiscBolt|postBolt|hangerBolt/.test(id))
        l.holes[id]=unit((l.holes[id]??0)+effort*Math.min(.92,.38+1.42*(overload-1)));
      d.thread=unit(d.thread+effort*Math.min(.52,.15+1.04*(overload-1)));
      if(id==="capBolt"&&!stemBolts.some(k=>held(w,s,k)))s.head=capPosition(w,s);
      if(id==="preload"&&!armBolts.some(k=>held(w,s,k)))s.bbDraw=preloadPosition(w,s,"preload");
      const stripped=!thread(w,s,id).held;
      service(l,stripped?"预紧失效":"螺纹屈服",w.parts.get(metal.id)!.name);
      return stripped?fault("力矩骤降，螺纹已无法保持夹紧。","继续紧固使承载牙形破坏。螺杆与安装孔的损伤分别保留。","slip"):
        fault(f(now.torque)+" N·m · 预紧过大","承压面已接触，继续加力使螺纹产生永久变形。","hit");
    }
    if(thread(w,s,id).threadLoss>=.7)return fault("螺纹滑脱，预紧力不足。","名义扭矩无法转化成可靠的夹持力。","slip");
  }
  if(id==="capBolt"&&turns>0&&q>0&&stemBolts.some(k=>held(w,s,k))&&Math.abs(s.head-capPosition(w,s))>.1)
    return fault("把立仍夹紧 · 预紧未变","夹口锁住了把立与舵管的相对位置。顶盖螺栓在转，但轴承间距没有改变。","hit");
  if(now.clearance)return report("退出 "+f(now.clearance)+" mm · 啮合 "+Math.round(100*now.engagement)+"%","turn");
  const click=g.tool==="torque"&&Math.abs(now.torque-g.limit)<.05;
  return report((click?"咔哒 · ":"")+f(now.torque)+" N·m · "+Math.round(thread(w,s,id).load)+" N",click?"hit":"seat");
}
export function lift(w:World,s:State,id:string){
  const side=sideOf(id),c=s[side];
  if(parked(s,id))return fault("零件已经在盘里。");
  if(/Bearing[LR]$/.test(id))return fault("过盈配合抵住了外圈，徒手拉力不足。");
  if(w.bolts.has(id)){
    const j=w.bolts.get(id)!;
    if(thread(w,s,id).q>-j.threads)return fault("螺纹仍在啮合。","只有螺纹完全退出后，轴向自由度才会释放。");
    if(j.id==="lockring")s.whip=false;
    return consign(w,s,id);
  }
  if(w.outer.includes(id)||id==="cassette"){
    if(!parked(s,"lockring"))return fault("锁环压住了齿片。","锁环覆盖最外层齿片，整个片组沿塔基轴向受限。");
    if(s.whip)return fault("链鞭仍包在片组上。");
    if(id==="cassette")return consign(w,s,id);
    if(s.stack[0]!==id)return fault("外层零件挡住了退出路径。","花键约束旋转，叠放的零件只能沿同一根轴滑出。铆接片组作为一件移动。");
    s.stack.shift();
    return consign(w,s,id);
  }
  if(id===side+"Wheel"){
    if(!parked(s,side+"Axle")){
      if(!w.build.quick)return fault("桶轴仍穿过叉端。","轴穿过花鼓和两边的叉端，车轮只能绕轴转动。");
      if(c.qr)return fault("快拆凸轮仍然夹紧。");
      if(c.nut<(side==="front"?1.4:.6))return fault("调节螺母仍卡在叉端外缘。","凸轮已松开，但快拆两端的净开口还不够越过叉端。");
    }
    if(side==="rear"&&s.whip)return fault("链鞭牵住了飞轮。");
    c.wheel=0;
  }else if(id===side+"Axle"&&w.build.quick){
    if(c.qr)return fault("快拆偏心凸轮处于闭合位置。");
    if(!parked(s,side+"Nut"))return fault("调节螺母仍咬合在杆端。");
  }else if(id===side+"Caliper"){
    if([0,1].some(i=>!parked(s,id+i)))return fault("固定螺栓还没有退出安装耳。","即使预紧力为零，螺杆仍然穿过安装槽。");
    if(!parked(s,side+"Union"))return fault("制动管线仍连接着手柄。","夹器已经能移动。管线另一端仍固定，不能把带管的夹器直接放进盘里。");
  }else if(id===side+"Pads"){
    if(!parked(s,side+"Caliper")&&!parked(s,side+"Wheel")&&!parked(s,side+"Rotor"))return fault("碟片占用了拔出空间。");
    if(c.block)return fault("运输垫块卡在两片之间。");
    if(!parked(s,side+"PadPin"))return fault("固定销仍穿过来令片的耳孔。");
  }else if(id===side+"Tube"){
    if(c.seat>=1)return fault("胎唇仍包在圈钩下。");
    if(!parked(s,side+"Wheel"))return fault("内胎仍环绕叉腿，无法完整移出。");
    if(c.bar>.25)return fault("内胎还在撑紧外胎。");
    c.bar=0;
  }else if(id===side+"Tyre"){
    if(c.bar>.25)return fault("胎压把胎唇顶在圈钩上。");
    if(c.seat>0)return fault("胎唇仍在轮圈内。","两侧胎唇分别位于圈床中，抬起外胎需要释放它们。");
    if(!parked(s,side+"Wheel"))return fault("胎圈仍环绕叉腿，无法完整移出。");
    if(w.parts.has(side+"Tube")&&!parked(s,side+"Tube"))return fault("气门仍把内胎固定在轮圈上。");
    if(w.build.sealed){s.life[side].latex=0;c.bar=0}
  }else if(["post","seatClamp","saddle"].includes(id)){
    const key=id==="saddle"?"saddleBolt":"postBolt";
    if(held(w,s,key))return fault("夹具仍有预紧力。","夹紧正压力形成静摩擦，阻止座管滑动或座弓移位。");
    if(id==="saddle"){
      const block=saddleRemoval(w,s);
      if(block)return fault(block);
    }
    if(id==="post"&&w.build.dropper&&!parked(s,"dropWire"))return fault("底部执行器还挂着内走线。","控制线另一端接在手柄上，连着线无法把整根座管移到盘中。");
    if(id==="seatClamp"&&!parked(s,"post"))return fault("座管穿过了座管夹。");
  }else if(id==="chain"||id==="quickLink"){
    if(id==="quickLink"&&!s.open&&s.cut)return fault("链销断口在另一节，快扣仍锁着。");
    if(!s.open&&!s.cut)return fault("链条还是闭环。","两端由销轴和内外片连接，闭合的链环穿过后拨导板。");
  }else{
    const conflict=limit(w,s,id);
    if(conflict)return fault(conflict);
    if(id==="shiftCable")s.aim=0;
    if(id==="fdCable")s.small=true;
    if(id===side+"Valve")c.bar=0;
  }
  return consign(w,s,id);
}
export function install(w:World,s:State,source:string,target=source){
  if(!parked(s,source))return fault("盘上没有这件零件。");
  const side=sideOf(source),c=s[side];
  const a=w.parts.get(source),b=w.parts.get(target);
  if(!a||!b)return fault("安装位置与这台车不匹配。");
  if(/Bearing[LR]$/.test(source))return fault("轴承与座孔之间有过盈，推力没有作用在外圈。");
  if(source!==target&&w.bolts.has(source)&&w.bolts.has(target)){
    if(!parked(s,target))return fault("螺纹孔里已有一颗螺栓。");
    const from=boltIn(s,source),other=boltIn(s,target);
    if(!interchangeable(w.bolts.get(from),w.bolts.get(target)))
      return fault("螺距、直径或螺纹类型不同，不能旋入。");
    const conflict=mountingLimit(w,s,target);if(conflict)return fault(conflict);
    if(from===target)delete s.exchange[target];else s.exchange[target]=from;
    if(other===source)delete s.exchange[source];else s.exchange[source]=other;
    s.tray[source]=s.tray[target];delete s.tray[target];
    s.threads[target]=-w.bolts.get(target)!.threads+.75;
    return report(w.parts.get(from)!.name+" → "+b.name+"孔位","seat",target);
  }
  if(source!==target&&target!==a.host&&!(w.outer.includes(source)&&["driver","cassette","rearWheel",...w.outer].includes(target)))
    return fault("这两个接口不匹配。","安装孔、轴径或连接方式不同。零件仍然留在盘里。");
  const line=source===side+"Union"?(side==="front"?"frontHose":"rearHose"):source==="fdAnchor"?"fdCable":source==="clamp"?"shiftCable":isLead(source)?source:undefined;
  if(line){
    const choice=s.lines[line];
    if(!choice.fitted&&!isLead(source))return fault("软管端口没有衬芯，接头压不住。");
    if(turnRoom(w.d,line,choice,s.steer)<0)return fault("长度够不到当前的车把角度。");
  }
  const conflict=mountingLimit(w,s,source);
  if(conflict)return fault(conflict);
  if(w.outer.includes(source)){
    if(!parked(s,"lockring"))return fault("锁环封住了塔基。");
    if(source==="carrier"&&s.stack.length)return fault("片组的深槽未到达塔基内肩。");
    s.stack.unshift(source);
  }
  if(source===side+"Wheel"){
    if(!parked(s,side+"Axle")){
      if(!w.build.quick)return fault("轮轴占据了花鼓的空间。");
      if(c.qr||c.nut<(side==="front"?1.4:.6))return fault("快拆开口小于叉端宽度。");
    }
    if(c.block&&!parked(s,side+"Caliper")&&!parked(s,side+"Rotor"))return fault("运输垫块占着碟片通道。");
    if(c.travel>=1&&!parked(s,side+"Caliper")&&!parked(s,side+"Rotor")&&!parked(s,side+"Pads"))return fault("碟片抵住了内移的活塞。","轮子离开时捏闸，活塞越过了原来的工作位置。两片之间的净距已小于碟片厚度。");
    if(side==="rear"&&s.whip)return fault("工具与后叉干涉。");
  }
  if(source==="saddle"){
    const block=saddleRemoval(w,s);if(block)return fault(block);
    if(w.build.dropper&&parked(s,"lowerCradle"))return fault("夹头上缺少承托圆弓的下托。");
  }
  if(source==="seatClamp"&&!parked(s,"post"))return fault("座管挡在夹环路径上。");
  if(source==="post"&&held(w,s,"postBolt"))return fault("座管夹没有张开。");
  if(source.endsWith("Hood"))s.hood[+(side==="rear")]=true;
  if(source===side+"Tube"&&c.seat===1)return fault("胎唇封住了内胎入口。");
  if(source===side+"Tyre")c.seat=0;
  if(source===side+"Caliper"&&!parked(s,side+"Wheel")&&!parked(s,side+"Rotor")&&(c.travel>=1||c.block))
    return fault("碟片无法穿过夹器狭缝。");
  if(source===side+"Pads"&&c.block)return fault("排气垫块占着来令片槽。");
  if(source===side+"Pads"&&(c.travel>1||s.life[side].takeup-wearGap(s.life[side])>.72))return fault("活塞间隙不足。");
  if(source==="chain"){if(!s.cut)s.open=true;s.unshipped=false}
  if(source==="quickLink"){
    if(parked(s,"chain"))return fault("快扣两端都没有链节。");
    if(s.cut)return fault("链条上还有另一处断口。");
  }
  if(w.bolts.has(source))s.threads[source]=-w.bolts.get(source)!.threads+.75;
  delete s.tray[source];
  if((source==="quickLink"||source==="chain")&&s.open&&!s.cut&&!parked(s,"quickLink")){
    s.staged=true;s.joinAt=s.travel;
  }
  if(w.outer.includes(source)&&s.stack.some((id,i)=>w.outer[w.outer.length-s.stack.length+i]!==id))
    return fault("片组间距与齿序发生变化。","花键相同的散片可以套上，但齿序或间距与变速定位不再一致。","loose");
  return report(a.name+" · 就位","seat",source);
}

function tyre(w:World,s:State,side:Side,id:string,g:Grip,t:number,spoke:number){
  const c=s[side],label=cn(side);
  if(parked(s,side+"Tube")&&(id===side+"Tube"||id===side+"Valve")&&["pump","gauge","hand"].includes(g.tool)){
    if(g.tool==="pump")c.bar=adjust(c.bar,t*.07,0,.14);
    if(g.tool==="hand")c.bar=adjust(c.bar,-Math.abs(t)*.1,0,.14);
    return report(label+"内胎 "+c.bar.toFixed(2)+" bar",g.tool==="gauge"?"measure":"flow");
  }
  if((id.endsWith("Valve")||id.endsWith("Tyre"))&&["pump","gauge"].includes(g.tool)){
    if(g.tool==="gauge")return report(label+"胎 "+c.bar.toFixed(2)+" bar","measure");
    if(parked(s,side+"Tyre")||parked(s,side+"Valve")||parked(s,side+"Rim")||c.seat<1||(w.parts.has(side+"Tube")&&parked(s,side+"Tube")))
      return fault("轮胎没有形成封闭气腔。");
    if(parked(s,side+"Tape")){
      if(w.build.sealed){c.bar=0;return fault("空气从辐条孔逸出。","密封胎垫没有覆盖圈床。")}
      c.leak=Math.max(c.leak,.16);c.bar=Math.min(c.bar,.3);
      return fault("内胎被压入裸露的辐条孔。","缺少胎垫隔离，圈床锐边擦破了内胎。");
    }
    const chamber=2*Math.PI*(w.d.rim/2+w.d.width*.5)*Math.PI*(w.d.width/2)**2/1e6;
    c.bar=adjust(c.bar,.64*t/Math.max(.35,chamber),0,12);
    return report(label+"胎 "+c.bar.toFixed(2)+" bar","flow");
  }
  if(id.endsWith("Valve")&&g.tool==="hand"){
    c.bar=adjust(c.bar,-Math.abs(t)*.68,0,12);
    return report(c.bar.toFixed(2)+" bar","flow");
  }
  if(g.tool==="lever"&&/(Rim|Tyre)$/.test(id)){
    if(parked(s,side+"Tyre")||parked(s,side+"Rim"))return fault("外胎和圈床没有接触。");
    if(c.bar>.25)return fault("高压下胎唇不会离开圈钩。","胎腔的压力把两边胎唇压在轮圈侧壁上。");
    if(t<0&&c.seat===.5&&w.parts.has(side+"Tube")&&!parked(s,side+"Tube"))return fault("内胎夹在胎唇下方。");
    c.seat=adjust(c.seat,Math.sign(t)*.5,0,1);
    if(w.build.sealed&&c.seat<1)c.bar=0;
    return report(c.seat===0?"两侧脱开":c.seat===1?"胎唇就位":"一侧脱开","seat");
  }
  if(/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)&&["nipple","tension"].includes(g.tool)){
    const n=clamp(Math.round(+(id.match(/\d+$/)?.[0]??spoke)),0,c.spokes.length-1);
    if(parked(s,side+"Spoke"+n)||parked(s,side+"Nipple"+n))return fault("辐条没有在圈床和法兰间闭合。");
    if(g.tool==="nipple"){
      const mismatch=fit(g,"nipple",3.23);if(mismatch)return contact(mismatch);
      c.spokes[n]=adjust(c.spokes[n],t,-engagedTurns,4);
    }
    const {tension,reference,wobble}=wheelShape(w,side,c),force=tension[n];
    const prefix="第 "+(n+1)+" 根 · "+Math.round(force)+" N";
    const read=g.tool==="tension",nominal=reference[n%2];
    const turns=+(c.spokes[n]+engagedTurns).toFixed(2);
    const status=read?" · 同侧基准 "+Math.round(nominal)+" N":turns>0?" · 咬合 "+turns+" 圈":" · 已旋出";
    if(Math.abs(force/nominal-1)>.22)
      return fault(prefix+status,turns===0?"辐条与辐条帽已经分离。":!force?"辐条已松弛，继续旋松只会减少螺纹咬合。":
        "法兰离轮心的距离不同。该侧基准为 "+Math.round(nominal)+" N，当前侧摆 "+wobble.toFixed(2)+" mm。",read?"measure":"loose");
    return report(prefix+(read?status:"")+" · 侧摆 "+wobble.toFixed(2)+" mm",read?"measure":"turn");
  }
}
function brake(w:World,s:State,side:Side,id:string,g:Grip,t:number){
  const c=s[side],root=side+"Caliper",hydraulic=!w.build.mechanical;
  if(id===side+"InPad"&&g.tool==="hex"){
    if(g.size!==5)return contact("调节盘内孔与工具不合。");
    c.fixed=adjust(c.fixed,t*.49,-1.5,1.5);
    return gapAt(s,side)<0?fault("固定片已抵到碟片。"):report("固定片偏移 "+c.fixed+" mm","turn");
  }
  if(id===side+"Lever"&&g.tool==="hand"){
    if(!held(w,s,side+"Union")||parked(s,side+"Hose")||parked(s,side+"Caliper"))return fault(hydraulic?"油路不能保压。":"钢索没有拉动摇臂。");
    if(hydraulic&&c.funnel)return fault("刹把上的排气口开着，回路未封闭。");
    const input=fluidSpec(w,s,side);
    const noDisc=!input.rotor||!input.inPad||!input.outPad;
    const drive=hydraulic?oilDrive(input,85,c.air*470,Math.abs(t)):undefined;
    if(hydraulic&&!input.attached)return fault("油管接头没有密封，主缸无法建立压力。");
    if(hydraulic&&noDisc&&!c.block){
      c.travel=adjust(c.travel,Math.max(0,drive!.inner+drive!.outer-.12),0,3.8);
      return fault("无碟限位，活塞向内伸出 "+c.travel.toFixed(1)+" mm。","液体排量推动两只活塞。密封圈只能让活塞退回一小段，剩余位移会保留。","flow");
    }
    if(!hydraulic&&t>0){
      const cam=camDrive(cableSpec(w,s,side),85,t);
      if(noDisc)return report("摇臂空行程 · 松手复位","turn");
      if(cam.force<1)return fault(cam.state+" · 没有夹紧","摇臂拉线行程需要先补完活动片间隙，再把碟片推向固定片。","resist");
    }
    if(!noDisc&&t>0){
      const used=s.life[side];
      if(drive&&!c.block){
        const excess=Math.max(0,wearGap(used)-used.takeup);
        used.takeup+=Math.min(excess,Math.max(0,drive.inner+drive.outer-.12));
        if(drive.remaining>.01&&excess>.01)return fault("刹把行程用尽，来令片仍有间隙。","本次排出的油量只能推动部分行程。松开刹把后，储油腔会向主缸补油。","flow");
      }
      deposit(used);
    }
    if(hydraulic&&!noDisc&&!held(w,s,root+0)&&!held(w,s,root+1)){c.offset=0;c.tilt=0}
    if(!noDisc&&t>0&&s.life[side].padOil>.25&&c.wheel!==0)
      return fault("有夹持感，碟片仍然打滑。","压紧力已经建立，摩擦界面没有传递足够的切向力。","slip");
    return c.air>.3?fault("手感绵软，刹把行程变长。","气泡被压缩，主缸排出的部分液量没有转化成夹紧力。","flow"):
      report(c.block?"垫块接触":"来令片夹紧","hit");
  }
  if(!/(Caliper|Pads|Block|Lever)$/.test(id))return;
  if(g.tool==="hand"&&id===root){
    const a=held(w,s,root+0),b=held(w,s,root+1);
    if(a&&b)return fault("夹器紧固在两处安装耳上。");
    if(a||b){c.tilt=adjust(c.tilt,t*(a?1:-1),-1.6,1.6);return fault("夹器绕单侧固定点偏转。","另一只安装耳没有释放，平移受到限制。","loose")}
    c.offset=adjust(c.offset,t*.5,-2.4,2.4);
    return gapAt(s,side)<0?fault("来令片贴住碟片。","轴向偏移超过了单侧可用间隙，转动车轮会产生持续摩擦。","hit"):report("侧移 "+c.offset+" mm");
  }
  if(!["spreader","block","bleed"].includes(g.tool))return;
  if(!hydraulic)return fault("这台车使用拉线夹器，没有液压活塞。");
  if(g.tool==="bleed"){
    if(id===side+"Lever"){
      c.funnel=t>0;
      return report(c.funnel?"油杯接通上端排气口":"油杯取下，排气口封闭","seat");
    }
    if(id!==root)return fault("没有接到夹器排气嘴。");
    if(parked(s,side+"Hose")||!held(w,s,side+"Union")||!inPlace(w,s,side+"Lever"))return fault("油路断开，无法排气。");
    if(t>0){
      if(!parked(s,side+"Pads"))return fault("来令片仍裸露在油路开口旁。","油液一旦渗入摩擦材料，夹紧时制动力也会衰减。");
      if(!c.block)return fault("两侧活塞缺少排气垫块的支撑。","推动油液会挤出活塞，改变缸内容积。");
      if(!c.funnel)return fault("刹把端封闭，气泡没有出口。","排气套件的油杯接在同一回路的刹把端。");
    }
    c.air=adjust(c.air,-t*.26,0,1);
    return t>0?report("管路中气泡占比 "+Math.round(100*c.air)+"%","flow"):fault("回路吸入空气。","气体可压缩，容积损失会增加手柄行程。","flow");
  }
  if(!parked(s,side+"Caliper")&&!parked(s,side+"Wheel")&&!parked(s,side+"Rotor"))return fault("碟片仍在两片之间。");
  if(g.tool==="block"){
    const bleed=parked(s,side+"Pads");
    if(c.travel+(bleed?s.life[side].takeup:0)>.45&&!c.block)return fault("活塞已向内伸出，垫块宽于现有净距。");
    c.block=!c.block;return report(c.block?bleed?"排气垫块抵住两侧活塞":"运输垫块就位":"垫块已取出","seat");
  }
  if(c.block)return fault("垫块挡住了工具。");
  let distance=Math.abs(t)*1.8;
  const used=s.life[side];
  const open=Math.min(c.travel,distance);distance-=open;
  c.travel=adjust(c.travel,-open,0,4);
  used.takeup=adjust(used.takeup,-distance,0,6);
  return report("活塞伸出 "+(c.travel+used.takeup).toFixed(1)+" mm","seat");
}

function lines(w:World,s:State,id:Lead,g:Grip,t:number,action:Stroke["action"]){
  const side=sideOf(id),choice=s.lines[id],pipe=id.endsWith("Hose"),fluid=pipe&&!w.build.mechanical;
  const a=pipe?side+"Union":id==="fdCable"?"fdAnchor":"clamp";
  const free=parked(s,id)||parked(s,a)||!pipe&&!held(w,s,a);
  const r=budget(w.d,id,choice);
  if(g.tool==="cutters"||g.tool==="hoseTool"){
    if(fluid!==(g.tool==="hoseTool"))return fault(fluid?"钢索剪会压扁油管。":"切刀不适用于钢丝增强线管。");
    if(t<0){
      if(fluid&&!choice.fitted){
        if(!free)return fault("管端仍夹在接头里。");
        choice.fitted=true;service(s.life,"压入新衬芯",w.parts.get(id)!.name);
        return report("衬芯肩部贴合管口","seat");
      }
      return report("外露 "+r.length+" mm · 全转向余量 "+Math.floor(r.reserve)+" mm","measure");
    }
    if(!free)return fault("线端仍然固定。",pipe?"接头压住了管端，切口没有独立的支撑。":"钢索仍受牵拉，无法单独裁切外管。");
    if(t<.55)return report("刀口接触外管","press");
    const n=g.size||10;
    if(n<=0||!Number.isInteger(n)||choice.trim+n>maxFeed||choice.feed-n<routeRange(w.d,id,choice).min)
      return fault("剩下的长度连直行位置也够不到。","裁切范围限于这副车架能接上两端的规格。");
    choice.trim+=n;choice.feed-=n;
    if(fluid){choice.fitted=false;s[side].air=Math.max(s[side].air,.69)}
    service(s.life,"裁短 "+n+" mm",w.parts.get(id)!.name);
    return report("剪去 "+n+" mm"+(fluid?" · 管口敞开":""),"hit");
  }
  if(g.tool!=="hand")return;
  if(action==="slide"&&id!=="frontHose"){
    if(!free)return fault("管端没有退出走线孔。",pipe?"管端仍由夹器固定，不能穿到另一侧。":"钢索夹在拨链器上，不能抽过车架。");
    const next={...choice,cross:!choice.cross};
    if(budget(w.d,id,next).centre>r.length)return fault("换侧后长度不够，两端无法连接。");
    choice.cross=next.cross;
    return report(choice.cross?"穿至对侧入口":"穿至同侧入口","seat");
  }
  if(parked(s,id))return;
  if(id==="frontHose"){
    const ok=t>0&&supported(w,s,"front")&&!s.front.locked;
    const total=ok?forkStroke(w.d,w.build.coil):0;
    let radius=1e6;
    for(let q=0;q<=total;q+=10)radius=Math.min(radius,curveReading(followLine(w.d,id,choice,s.steer,q)).radius);
    if(t>0&&!ok&&w.d.suspension!=="rigid")return fault(s.front.locked?"前叉压缩拨杆处于锁定位置。":"前叉不能承受完整压缩行程。");
    return report((ok?"全行程最小弯曲半径 ":"原位弯曲半径 ")+Math.round(radius)+" mm",ok?"press":"measure");
  }
  const {min,max}=routeRange(w.d,id,choice);
  if(min>max)return fault("余线已用完，未能到达走线孔。");
  const next=Math.round(clamp(choice.feed+t*15,min,max));
  if(next===choice.feed&&Math.abs(t)>.25)return fault(t<0?"线管已绷紧。":"车架内的余线已放完。");
  if(connected(w,s,id)&&turnRoom(w.d,id,{...choice,feed:next},s.steer)<0)return fault("当前转角已经拉紧线管。");
  choice.feed=next||0;
  const {length,reserve}=budget(w.d,id,choice);
  return reserve<0?fault("外露 "+length+" mm · 转向余量不足","车把转到一侧时，外管会先于转向限位绷紧。"):
    report("外露 "+length+" mm · 余量 "+Math.floor(reserve)+" mm","flow");
}
export function operate(w:World,s:State,id:string,g:Grip,stroke:Stroke):Result{
  const {tool}=g,t=clamp(stroke.amount,-20,20);
  const p=w.parts.get(id);
  if(!p||!Number.isFinite(t))return fault("没有接触到实体。");
  if(stroke.action==="install"&&stroke.source)return install(w,s,stroke.source,id);
  const side=sideOf(id),c=s[side],tray=hostInTray(w,s,id);
  if(stroke.action!=="lift"){
    const result=maintain(w,s,id,g,t);if(result)return result;
  }
  if(/Bearing[LR]$/.test(id)&&["puller","press"].includes(tool)){
    if(tool==="puller"){
      if(parked(s,id))return fault("轴承已经离开座孔。");
      const conflict=limit(w,s,id);if(conflict)return fault(conflict);
      return consign(w,s,id);
    }
    if(!parked(s,id))return fault("轴承已经抵住孔肩。");
    const conflict=mountingLimit(w,s,id);if(conflict)return fault(conflict);
    delete s.tray[id];return report("外圈压到座肩","seat");
  }
  if(tool==="caliper"){
    const bolt=w.bolts.get(boltIn(s,id));
    const dimension=bolt&&bolt.diameter<=6?"M"+bolt.diameter+" × "+f(bolt.pitch)+" · "+bolt.length+" mm":p.size??(bolt?"Ø "+bolt.diameter+" × "+bolt.length+" mm":
      id.endsWith("Caliper")?("单侧余隙 "+gapAt(s,side).toFixed(2)+" mm"):"");
    return dimension?report(p.name+" · "+dimension,"measure"):fault("测爪没有夹到一对相对表面。");
  }
  if(stroke.action==="lift")return tool==="hand"?lift(w,s,id):contact("工具没有抓住整个零件。");
  if(isLead(id)&&Math.abs(t)>.0001){
    const result=lines(w,s,id,g,t,stroke.action);if(result)return result;
  }
  if(tray===id&&tool==="hand"){
    const v=s.tray[id];v.angle=(v.angle+45*t)%360;return report(p.name+" · "+Math.round(v.angle)+"°");
  }
  if(Math.abs(t)<.0001)return report("");
  if(tool==="whip"&&(w.outer.includes(id)||id==="cassette"||id==="lockring")){
    if(!s.stack.length||tray===id)return fault("没有可包绕的齿片。");
    s.whip=!s.whip;return report(s.whip?"链鞭咬合":"解除反持","seat");
  }
  if(w.bolts.has(id)&&!(tool==="hand"&&id.endsWith("Pedal")&&held(w,s,id))){
    if(parked(s,id))return fault("零件已经退出螺纹孔。");
    if(tool==="hand"&&id==="lockring"&&thread(w,s,id).held)return fault("锁环预紧力超过徒手力矩。");
    if(tool==="hand"&&!thread(w,s,id).held&&t*w.bolts.get(id)!.hand<0){
      const spec=w.bolts.get(boltIn(s,id))!;
      return twist(w,s,id,{...g,tool:spec.drive,size:spec.size},t);
    }
    return twist(w,s,id,g,t);
  }
  if(tool==="hand"&&(id==="forkRebound"||id==="shockRebound")){
    const v=id==="forkRebound"?s.front:s.rear;
    v.rebound=Math.round(adjust(v.rebound,t*8,0,100));
    return report(p.name+" · 阻尼 "+v.rebound+"%","turn");
  }
  if(id==="forkLock"&&tool==="hand"){
    s.front.locked=t>0;
    return report(s.front.locked?"压缩油路关闭 · 前叉平台变硬":"打开压缩油路","seat");
  }
  if(id==="forkPreload"&&tool==="hand"){
    s.front.preload=adjust(s.front.preload,t,0,10);
    return report("预压量 "+s.front.preload+" mm","turn");
  }
  if(id==="airValve"||id==="shockValve"||tool==="shockPump"&&(id==="fork"||id==="shock")){
    const front=id==="airValve"||id==="fork",v=front?s.front:s.rear;
    if(!w.parts.has(front?"airValve":"shockValve"))return fault("这处没有气室接口。");
    if(tool==="shockPump"||tool==="hand")v.gas=adjust(v.gas,tool==="hand"?-10*Math.abs(t):t*(front?8:13),0,340);
    else if(tool!=="gauge")return contact("气嘴不能密封。");
    return report((front?"前叉 ":"后胆 ")+v.gas+" psi",tool==="gauge"?"measure":"flow");
  }
  if(id.startsWith("front")||id.startsWith("rear")){
    const outcome=tyre(w,s,side,id,g,t,stroke.spoke??0)??brake(w,s,side,id,g,t);
    if(outcome)return outcome;
  }
  if(id===side+"Nut"&&w.build.quick&&tool==="hand"){
    if(c.qr)return fault("凸轮还在压紧调节螺母。");
    c.nut=adjust(c.nut,-t*.8,0,6);
    if(c.nut>=6)return consign(w,s,id);
    return report("开口增量 "+c.nut.toFixed(1)+" mm","turn");
  }
  if(id===side+"Axle"&&w.build.quick&&tool==="hand"){
    if(t>0&&(parked(s,side+"Nut")||c.nut>.28))return fault("凸轮合到底仍有空程。","调节螺母退让太多，凸轮行程不足以夹住叉端。","loose");
    c.qr=t>0;
    return report(c.qr?"偏心凸轮闭合":"解除夹紧","hit");
  }
  if((id==="chain"||id==="quickLink")&&tool==="hand"&&s.open&&(stroke.action==="shake"||id==="quickLink")){
    if(s.cut)return fault("还有普通链销断口。");
    if(parked(s,"quickLink")||parked(s,"chain"))return fault("两半快扣和链条没有放在一起。");
    s.staged=t>0;
    if(s.staged)s.joinAt=s.travel;
    return s.staged?report("两销套入大孔 · 尚未锁止","seat"):report("两端分开","loose");
  }
  if((id==="chain"||id==="quickLink")&&(tool==="pliers"||tool==="breaker")){
    if(tool==="breaker"){
      if(id==="quickLink")return fault("截链器的顶针没有对准普通链销。","快扣的锁槽由两块板相向滑动解锁。");
      if(t>0&&s.cut)return fault("断口处已没有销轴。","这段残链需要更换。");
      if(t>0){s.staged=false;s.cut=true;return fault("销轴被推出，链条断开。","此处按不可重复压入的链销模拟。原销退出后不再承担拉力。","hit")}
      return report("顶针后退","turn");
    }
    if(parked(s,"quickLink"))return fault("快扣已取下。");
    if(Math.abs(t)<.36)return report("钳口抵住滚子","press");
    if(parked(s,"chain")&&t>0)return fault("链条不在传动路径上。");
    if(s.cut&&t>0)return fault("还有一处断口，快扣无法接合两处。");
    if(t<0){
      if(parked(s,"chain")&&!s.cut)return fault("链条已经在盘中。");
      s.open=true;s.staged=false;return report("快扣松开","loose");
    }
    if(!s.open)return report("快扣已锁止","seat");
    if(!s.staged)return fault("钳口够不到两端。","松开的链端垂下，两片快扣的销头还没有穿过对侧锁槽的大孔。");
    // Service life belongs to the fitted lock, not to all chains of a speed.
    // A fresh matched pair comes from the bin on reconnecting.
    const fresh=linkSize(w.d.cogs.length).oneUse||s.life.cycles>=3;
    if(fresh&&!s.life.clips)return fault("备用快扣用完了。","这副已拆快扣达到模型规定的使用次数，锁槽不能保证保持力。");
    if(fresh){
      s.life.clips--;s.life.cycles=0;service(s.life,"装入新快扣",w.d.cogs.length+" 速链条");
    }else s.life.cycles++;
    s.open=false;s.staged=false;
    return report(fresh?"新快扣锁止 · 余 "+s.life.clips+" 对":"快扣锁止","seat");
  }
  if(tool==="hand"&&id==="barrel"){
    s.index=adjust(s.index,-t,-6,6);
    return report("线管止挡 "+s.index+" 圈","turn");
  }
  if(["H","L","B","fdLow","fdHigh"].includes(id)){
    const mismatch=fit(g,"driver",2);if(mismatch)return contact(mismatch);
    const key=id==="B"?"gap":id==="H"?"high":id==="fdLow"?"fdLow":id==="fdHigh"?"fdHigh":"low";
    s[key]=adjust(s[key],t,-6,6);
    return report(p.name+" · "+s[key]+" 圈","turn");
  }
  if(tool!=="hand")return contact("工具没有咬合。");
  if(w.d.bars==="drop"&&id.endsWith("Grip")){
    const i=+(id==="rightGrip"),end=i?"rightPlug":"leftPlug";
    const min=parked(s,end)?0:.055;
    if(!s.wrap[i]&&min)return fault("把堵已封住带头的折入位置。");
    const value=adjust(s.wrap[i],t*.27,0,1);
    s.wrap[i]=Math.max(min,value);
    if(value<min)return fault("最后一圈被膨胀把堵压住。","把带头部被折进管口。");
    return report(s.wrap[i]===1?"把带收口":s.wrap[i]?"缠绕 "+Math.round(100*s.wrap[i])+"%":"把带已卷起","seat");
  }
  if(id.endsWith("Hood")){
    const i=+(side==="rear");
    s.hood[i]=t>0;
    return report(t>0?"胶套翻起":"胶套扣回","seat");
  }
  if(steeringHand(id)){
    if(!["stem","bar","fork"].every(k=>inPlace(w,s,k))||!stemBolts.some(k=>held(w,s,k)))
      return fault("把立没有夹住舵管，扭矩不能传到前叉。","车把和前轮之间还没有刚性连接。","loose");
    if(!["faceBolt0","faceBolt1","faceBolt2","faceBolt3"].some(k=>held(w,s,k)))return fault("面盖没有夹紧车把。");
    const drag=headSupport(s).bind+Math.max(s.life.upperRace,s.life.lowerRace)*.72;
    const result=steering(w,s,stroke.action==="slide"?0:s.steer+t*22/(1+drag));
    s.steer=result.angle;
    const turn=(s.steer>0?"左转 ":s.steer<0?"右转 ":"回正 ")+Math.abs(s.steer)+"°";
    if(result.caught)return fault(turn+" · "+w.parts.get(result.caught)!.name+"绷紧","外露段不够绕过头管或前叉，继续转向会拉扯接口。","hit");
    if(drag>.45)return fault(turn+" · 发涩","碗组的预紧或滚道磨耗增加了转动阻力。");
    return report(turn,"turn");
  }
  if(id==="safetyPlate"){
    if(armBolts.some(k=>lockedOn(w,s,k)))return fault("两片夹口挤住了防脱片。");
    if(t>0&&(parked(s,"crank")||parked(s,"leftArm")||parked(s,"safetyPlate")))return fault("没有可扣入的轴孔。");
    s.tab=t>0;return report(s.tab?"防脱片扣入":"防脱片抬起","seat");
  }
  if(id==="chain"&&stroke.action==="slide"){
    if(!s.unshipped&&s.aim!==0&&w.d.cogs.length>1&&!s.open&&!s.cut)return fault("上链边仍被拉紧，链条无法越过齿尖。");
    if(s.unshipped&&(parked(s,"crank")||parked(s,s.inner>.5?"innerRing":"chainring")))return fault("没有齿面可以承接链条。");
    s.unshipped=!s.unshipped;return report(s.unshipped?"链条移到盘片内侧":"链条回到齿面","seat");
  }
  if(["fd","fdGuard","leftShift"].includes(id)){
    if(!held(w,s,"fdAnchor")||!inPlace(w,s,"fdCable"))return fault("变速线没有牵住前拨。");
    s.small=t<0;
    if(s.small?s.fdLow>2.1:s.fdHigh>2.1)return fault("导板抵到限位，横移不足。");
    return report("前拨 · "+w.rings[+s.small]+" T","turn");
  }
  if(w.build.dropper&&(id==="dropRemote"||id==="saddle"&&stroke.action==="remote")){
    if(!inPlace(w,s,"post")||!inPlace(w,s,"saddle"))return fault("座管或坐垫没有装到车架上。");
    if(!inPlace(w,s,"dropRemote")||!inPlace(w,s,"dropWire")||!held(w,s,"dropAnchor"))
      return fault("线控扳手空行程。","控制线没有把拉力传给座管底部的执行器。");
    if(!held(w,s,"remoteBolt"))return fault("线控支座绕车把打滑。");
    if(!held(w,s,"postBolt"))return fault("外管随坐垫滑动，无法单独测量升降行程。");
    const post=seatSpec(w.d,true);
    const force=t>0?377:0;
    const r=dropLimit(w.d,s,post.stroke,inPlace(w,s,"seatBag"),inPlace(w,s,"rack"));
    const next=liftResponse(s.drop,force,post.stroke,Math.min(2,Math.abs(t)*.42));
    s.drop=Math.min(next,r.mm);
    if(next>r.mm)return fault(r.cause+"间隙不足","轮胎压缩行程或载物平台占据了下降空间。本模型在接触前停止。");
    return report("下沉 "+s.drop+" / "+post.stroke+" mm · 释放后锁止","press");
  }
  if(["saddle","seatClamp","post"].includes(id)){
    const loose=!held(w,s,"saddleBolt")&&(!w.build.dropper||!held(w,s,"saddleFrontBolt"));
    if(id==="saddle"&&(stroke.action==="slide"||stroke.action==="rail")){
      if(!loose)return fault("座弓仍被夹紧。");
      if(w.build.dropper&&parked(s,"lowerCradle"))return fault("下托没有承住圆弓。");
      if(stroke.action==="rail"){
        s.slide=adjust(s.slide,t*10,-19,19);
        return report("座弓偏移 "+s.slide+" mm"+(Math.abs(s.slide)>=19?" · 已到夹持标记":""),"turn");
      }
      s.pitch=adjust(s.pitch,t*5,-16,16);return report("坐垫倾角 "+s.pitch+"°","turn");
    }
    if(held(w,s,"postBolt"))return fault("座管夹还在抱紧座管。","向上的拉力小于夹紧产生的静摩擦。");
    const spec=seatSpec(w.d,w.build.dropper);
    const min=Math.max(-180,spec.minHeight,
      !w.build.dropper&&inPlace(w,s,"postAdapter")?122+w.d.seatTube-w.d.saddle:-180);
    if(min>spec.maxHeight)return fault("这根座管的长度和车架不匹配。");
    s.post=adjust(s.post,t*22,min,spec.maxHeight);
    const depth=f(spec.length-spec.end-spec.exposed-s.post);
    if(depth<spec.min)return fault("最低插入线已露出","有效插入 "+depth+" mm · 此规格下限 "+spec.min+" mm。");
    return report("座高 "+f(w.d.saddle+s.post-s.drop)+" mm · 插入 "+depth+" mm");
  }
  if(/(Wheel|Tyre|Hub|Rim|Spokes|Rotor)$/.test(id)){
    if(stroke.action==="shake"){
      const play=w.build.quick?!c.qr:!held(w,s,side+"Axle");
      if(!play&&!parked(s,side+"Axle")&&playAt(s.life[side])>.62)return fault("夹紧后仍可感到侧向旷量。","轴端固定，游隙来自花鼓内部支承。","loose");
      return play||parked(s,side+"Axle")?fault("轮轴横向松旷。","轴端缺少夹持，胎面会放大轴向间隙。","loose"):report("无明显游隙","hit");
    }
    const drag=gapAt(s,side)<0&&!tray&&["Caliper","Rotor","Pads"].every(k=>inPlace(w,s,side+k));
    c.wheel+=t*(drag?.48:1.72)/(1+2.6*resistance(s.life[side]));
    if(!drag&&playAt(s.life[side])>.61)return fault("空转很快停下，轴心有颗粒感。","滚道不平顺，摩擦阻力增加。","loose");
    if(drag)return fault("碟片擦过来令片。","轮子能转动，但每一圈都要克服额外摩擦。","hit");
    return runsTrue(w,side,c)>.42?fault("轮圈左右摆动。","左右辐条拉力不对称。","spin"):report("滚动","spin");
  }
  if(w.outer.includes(id)||id==="cassette"||id==="driver"){
    if(s.whip)return fault("反向力矩抵消了转动。");
    if(t>0)s.rear.wheel+=t;
    s.spin+=t;
    return report(t>0?"棘爪啮合":"单向空转","spin");
  }
  if(["shifter","derailleur","cage","upperPulley","lowerPulley"].includes(id)){
    if(w.d.cogs.length===1)return report("张链弹簧回位","resist");
    if(!held(w,s,"clamp")||!inPlace(w,s,"shiftCable"))return fault("钢索在夹线板下滑动。","固定点无法传递拉力，复位弹簧把导轮带回小齿片。","slip");
    const next=clamp(s.aim+Math.sign(t),0,w.d.cogs.length-1);
    const {min,max}=limits(s,w.d.cogs.length-1);
    if(next===s.aim||next<min||next>max)return fault("拨体已抵到限位。");
    s.aim=next;
    return report("拨链位置 "+w.d.cogs[next]+" T","turn");
  }
  if(["chain","crank","rightArm","leftArm","rightPedal","leftPedal","chainring"].includes(id)){
    pedal(w,s,t*.35);
    if(uncoupled(w,s))return fault("传动没有形成闭环。","曲柄能转，扭矩传不到后轮。","spin");
    if(s.life.film<.12||s.life.dirt>.85)return fault("链节经过导轮时发涩。","滚子和销轴铰接的摩擦增加。","spin");
    return report("曲柄 "+Math.round(s.turns*360)+"°","spin");
  }
  const location=suspensionContact(id);
  if(location){
    if(!supported(w,s,location))return fault("这个位置没有可受压的完整悬架。");
    return report((location==="front"?"前叉":"后轮")+"行程","press");
  }
  return fault("接触处没有沿这个方向运动。","装配关系和支点限制了当前自由度。");
}
