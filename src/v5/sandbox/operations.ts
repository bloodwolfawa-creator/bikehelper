import {blankBolt,playAt,resistance,service,unit,wearGap} from "./life";
import {deposit} from "./age";
import {maintain} from "./care";
import {suspensionContact,supported} from "./response";
import {lockedOn,armBolts,stemBolts,limit,twistingLimit,mountingLimit} from "./constraints";
import {clamp} from "../physics";
import {cn,sideOf,type Grip,type Side} from "./kit";
import {fit,rotate,jointState} from "./joints";
import {uncoupled,connection,interchangeable,boltIn,gapAt,pedal,held,hostInTray,inPlace,parked,position,runsTrue,thread,type State,type World} from "./state";

import {fault,report,type Result,type Stroke} from "./contact";
export {fault,report,type Feel,type Result,type Stroke} from "./contact";
const contact=(message:string)=>fault(message,"接触形状、尺寸或施力方向不符，载荷没有传到目标零件。","slip");
const f=(n:number)=>Number(n.toFixed(2));
const adjust=(n:number,d:number,min:number,max:number)=>f(clamp(n+d,min,max));
export function consign(w:World,s:State,id:string){
  if(parked(s,id))return fault("这件零件已经离开安装位。");
  const p=position(Object.keys(s.tray).length);
  for(let i=0;i<85&&Object.values(s.tray).some(v=>Math.abs(v.x-p.x)<10&&Math.abs(v.y-p.y)<9);i++){
    p.x=8+(p.x+23)%84;p.y=10+(p.y+13)%80;
  }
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
    s.head=parked(s,"capBolt")||parked(s,"cap")?0:clamp((s.threads.capBolt??.17)/.17,0,4);
  }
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
      const stripped=!thread(w,s,id).held;
      service(l,stripped?"预紧失效":"螺纹屈服",w.parts.get(metal.id)!.name);
      return stripped?fault("力矩骤降，螺纹已无法保持夹紧。","继续紧固使承载牙形破坏。螺杆与安装孔的损伤分别保留。","slip"):
        fault(f(now.torque)+" N·m · 预紧过大","承压面已接触，继续加力使螺纹产生永久变形。","hit");
    }
    if(thread(w,s,id).threadLoss>=.7)return fault("螺纹滑脱，预紧力不足。","名义扭矩无法转化成可靠的夹持力。","slip");
  }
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
    if(id==="seatClamp"&&!parked(s,"post"))return fault("座管穿过了座管夹。");
  }else if(id==="chain"||id==="quickLink"){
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
  if(source==="saddle"&&held(w,s,"saddleBolt"))return fault("座弓夹口还没有张开。");
  if(source==="seatClamp"&&!parked(s,"post"))return fault("座管挡在夹环路径上。");
  if(source==="post"&&held(w,s,"postBolt"))return fault("座管夹没有张开。");
  if(source===side+"Tube"&&c.seat===1)return fault("胎唇封住了内胎入口。");
  if(source===side+"Tyre")c.seat=0;
  if(source===side+"Caliper"&&!parked(s,side+"Wheel")&&!parked(s,side+"Rotor")&&(c.travel>=1||c.block))
    return fault("碟片无法穿过夹器狭缝。");
  if(source===side+"Pads"&&c.block)return fault("排气垫块占着来令片槽。");
  if(source===side+"Pads"&&(c.travel>1||s.life[side].takeup-wearGap(s.life[side])>.72))return fault("活塞间隙不足。");
  if(source==="chain"){s.open=true;s.unshipped=false}
  if(source==="quickLink"){
    if(parked(s,"chain"))return fault("快扣两端都没有链节。");
    if(s.cut)return fault("链条上还有另一处断口。");
  }
  if(w.bolts.has(source))s.threads[source]=-w.bolts.get(source)!.threads+.75;
  delete s.tray[source];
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
      c.spokes[n]=adjust(c.spokes[n],t,-4,4);
    }
    const tension=Math.max(0,920+c.spokes[n]*286);
    const msg="第 "+(n+1)+" 根 · "+Math.round(tension)+" N";
    if(tension>1450||tension<300)return fault(msg+" · 张力异常","辐条朝对应法兰拉动圈床。局部张力不平衡会带来侧向偏摆。","loose");
    return report(msg+" · 偏摆 "+runsTrue(c).toFixed(1)+" mm",g.tool==="tension"?"measure":"turn");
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
    const noDisc=parked(s,side+"Wheel")||parked(s,side+"Rotor")||parked(s,side+"Pads");
    if(hydraulic&&noDisc&&!c.block){
      c.travel=adjust(c.travel,Math.abs(t)*1.35,0,3.8);
      return fault("无碟限位，活塞向内伸出 "+c.travel.toFixed(1)+" mm。","液体排量推动两只活塞。密封圈只能让活塞退回一小段，剩余位移会保留。","flow");
    }
    if(!noDisc&&t>0){
      const used=s.life[side];
      if(hydraulic)used.takeup=Math.max(used.takeup,wearGap(used));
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
  if((id==="chain"||id==="quickLink")&&(tool==="pliers"||tool==="breaker")){
    if(tool==="breaker"){
      if(t>0){s.cut=true;return fault("销轴被推出，链条断开。","此处按不可重复压入的链销模拟。原销退出后不再承担拉力。","hit")}
      return report("顶针后退","turn");
    }
    if(parked(s,"quickLink"))return fault("快扣已取下。");
    if(parked(s,"chain")&&t>0)return fault("链条不在传动路径上。");
    if(s.cut&&t>0)return fault("还有一处断口，快扣无法接合两处。");
    s.open=t<0;
    return s.open?report("快扣松开","loose"):report("快扣锁止","seat");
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
  if(id==="safetyPlate"){
    if(armBolts.some(k=>lockedOn(w,s,k)))return fault("两片夹口挤住了防脱片。");
    if(t>0&&parked(s,"crank"))return fault("没有可扣入的轴孔。");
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
  if(["saddle","seatClamp","post"].includes(id)){
    if(id==="saddle"&&stroke.action==="slide"){
      if(held(w,s,"saddleBolt"))return fault("座弓仍被夹紧。");
      s.pitch=adjust(s.pitch,t*5,-22,22);return report("坐垫倾角 "+s.pitch+"°");
    }
    if(held(w,s,"postBolt"))return fault("座管夹还在抱紧座管。","向上的拉力小于夹紧产生的静摩擦。");
    s.post=adjust(s.post,t*22,Math.max(w.d.seatTube+50-w.d.saddle,-180),Math.min(925-w.d.saddle,116));
    return report("座高 "+f(w.d.saddle+s.post)+" mm");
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
    return runsTrue(c)>.42?fault("轮圈左右摆动。","左右辐条拉力不对称。","spin"):report("滚动","spin");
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
    if(next===s.aim||next===0&&s.high>1||next===w.d.cogs.length-1&&s.low>1)return fault("拨体已抵到限位。");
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
