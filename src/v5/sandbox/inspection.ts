import {budget,dragAt,leads} from "./routing";
import {Trial,review} from "../design/analysis";
import {tyrePressure} from "../physics";
import {RoadWear} from "./age";
import {cn,sides} from "./kit";
import {minPad,minRotor,stretchLimit,thickness} from "./life";
import {boltIn,effects,gapAt,parked,ridingSetup,wheelShape,thread,type State,type World} from "./state";

export type Finding={id:string;text:string;reason:string};
const pct=(n:number)=>Math.round(100*n)+"%";
const f=(v:number)=>Number(v.toFixed(2));
const off=(n:number,tol:number)=>Math.abs(n)>tol;
// Inspect the whole current bike. The player's actions and the original
// fault list are deliberately not inputs. New faults also count, and a
// different sequence or a compatible replacement can solve the same job.
export function inspect(w:World,s:State){
  const list:Finding[]=[];
  const add=(id:string,text:string,reason:string)=>{
    if(w.parts.has(id))list.push({id,text,reason});
  };
  const l=s.life,q=effects(w,s);
  for(const id of Object.keys(s.tray))add(id,"还在零件盘","总成或接合面仍未就位。");
  for(const [id,j] of w.bolts){
    if(parked(s,id))continue;
    const metal=boltIn(s,id),wear=l.bolts[metal],v=thread(w,s,id),at=v.torque/j.target;
    if(wear?.socket>.8)add(id,"工具孔已磨圆","内孔无法正常传递扭矩。");
    if((l.holes[id]??0)>.42)add(id,"安装孔螺纹受损","孔壁承载牙形有缺损，单换螺杆不能恢复夹持。");
    if(wear?.thread>.42)add(id,"螺杆变形","外螺纹的承载面已损伤。");
    if(!v.held||at<.72||v.engagement<.75)add(id,"预紧不足","当前 "+f(v.torque)+" N·m，模型目标 "+j.target+" N·m，啮合 "+pct(v.engagement)+"。");
    if(at>1.3)add(id,"预紧过大","当前 "+f(v.torque)+" N·m，模型目标 "+j.target+" N·m。");
  }
  for(const id of leads){
    if(!w.parts.has(id)||parked(s,id))continue;
    const c=s.lines[id],r=budget(w.d,id,c),u=dragAt(w,s,id);
    if(!c.fitted)add(id,"油管端口未成形","接头没有衬芯支撑，夹紧后也不能密封。");
    if(r.reserve<0)add(id,"线长限制转向","车把摆到一侧还差 "+Math.ceil(-r.reserve)+" mm 余量，线管先绷紧。");
    if(u>.25)add(id,"线管弯折过急",w.build.mechanical||id.endsWith("Cable")?"线芯滑动阻力增大，回程变慢。":"过小的回弯会压迫管壁。模型没有据此推算液压损失。");
  }
  if(!s.tab)add("safetyPlate","防脱片抬起","定位销需要与曲柄轴孔重合。");
  if(s.head<.45||s.head>1.55)add("headset","转向预紧异常","把立夹口合拢时，顶盖无法改变已有的轴向间隙。");
  if(off(s.pitch,6))add("saddle","座面俯仰偏大","本题的中性坐姿以接近水平的座面为参照。");
  if(w.d.saddle+s.post<w.d.seatTube+49)add("post","座高过低","座弓夹头与座管端部重叠。");
  if(s.open||s.cut||s.unshipped)add("chain","链路中断",s.cut?"销轴被顶出，另有一处断口。":s.open?"快扣未锁止。":"链条没有落回盘片。");
  if(s.whip)add("cassette","链鞭还在咬合","反向转动仍然受到约束。");
  if(w.outer.some((v,i)=>v!==s.stack[i]&&!(v.startsWith("spacer")&&s.stack[i]?.startsWith("spacer"))))
    add("cassette","片组顺序异常","齿片与垫圈共同确定各齿面的轴向位置。");
  if(l.driver>.62)add("driver","棘轮啮合不稳","驱动面磨耗，受力时可能打滑。");
  if(l.sprockets.some(v=>v>.55))add("cassette","齿片磨损","最高磨耗 "+pct(Math.max(...l.sprockets))+"，某些挡位的滚子不能同时落入齿谷。");
  l.rings.forEach((v,i)=>{if(v>.6)add(i?"innerRing":"chainring","盘片磨损","齿面磨耗 "+pct(v)+"。")});
  if(l.stretch>=stretchLimit(w.d.cogs.length))add("chain","节距增大","链条伸长 "+f(l.stretch)+"%，达到本车模型的磨耗参照线。");
  if(l.film<.15||l.dirt>.56)add("chain","润滑状态不佳","油膜 "+pct(l.film)+"，附着物 "+pct(l.dirt)+"。");
  for(const id of ["leftCup","rightCup","lowerRace","upperRace"] as const)if(l[id]>.61)add(id,"滚道发涩","轴承磨耗 "+pct(l[id])+"。");
  if(off(s.hanger,.43))add("hanger","后拨基准偏斜","相对后轮轴线的误差会随齿位而变。");
  if(off(s.index,.64))add("barrel","变速定位偏移","钢索有效长度改变，相邻齿位都受影响。");
  if(l.cable>.5)add("shiftCable","变速线阻力偏大","线芯阻滞 "+pct(l.cable)+"。");
  if(off(s.gap,1.6))add("B","导轮间距异常","导向轮离齿尖过近或过远会改变链条横移。");
  for(const [id,value] of [["L",s.low],["H",s.high],["fdLow",s.fdLow],["fdHigh",s.fdHigh]] as const)
    if(off(value,.88))add(id,"拨链端点偏移","限位位置偏离中性基准 "+f(value)+" 圈。");
  for(const side of sides){
    const a=s[side],v=l[side],label=cn(side),front=side==="front";
    const p=tyrePressure(w.base,!front),gas=w.base[front?"frontDamper":"rearDamper"].psi;
    if(w.build.quick&&(!a.qr||a.nut>.28))add(side+"Axle","快拆未夹持","螺母位置与凸轮行程一起决定夹持。");
    if(a.seat<1)add(side+"Tyre","胎唇未就位","两侧胎唇需要同时由圈床支承。");
    if(a.leak>.001)add(side+(w.build.sealed?"Tyre":"Tube"),"气密性异常","胎压仍会随时间下降。");
    if(v.tear>.24||v.tread<.14)add(side+"Tyre","胎体或胎面损坏","轮胎支承或抓地能力降低。");
    if(a.bar<.72*p||a.bar>1.33*p)add(side+"Valve","胎压偏离设定","实测 "+f(a.bar)+" bar，本题基准 "+f(p)+" bar。");
    const i=a.spokes.reduce((k,v,i)=>Math.abs(v)>Math.abs(a.spokes[k])?i:k,0);
    const shape=wheelShape(w,side,a);
    if(shape.wobble>.3||shape.tension.some((t,k)=>off(t/shape.reference[k%2]-1,.22)))
      add(side+"Spoke"+i,"侧摆或辐条张力异常","最大侧摆 "+f(shape.wobble)+" mm，左右两侧按各自的基准张力比较。");
    for(const k of ["bearingL","bearingR"] as const)if(v[k]>.61)
      add(side+(k==="bearingL"?"BearingL":"BearingR"),"滚道磨损","夹紧轮轴后内部游隙仍然存在。");
    if(gas>15&&off(a.gas/gas-1,.27))add(front?"airValve":"shockValve","气室压力偏离设定","实测 "+f(a.gas)+" psi，本题基准 "+f(gas)+" psi。");
    if(v.seal>.61&&(front?w.d.suspension!=="rigid":w.d.suspension==="full"))
      add(front?"lowers":"shock","密封件发涩","悬架滑动时阻力增大。");
    const brake=side+"Caliper",pads=side+"Pads",rotor=side+"Rotor";
    if(a.block||a.funnel)add(brake,"排气或运输附件未撤","夹器垫块和油杯不参与正常制动。");
    if(a.air>.09)add(brake,"液压回路含气","压缩气体会消耗刹把行程。");
    if(a.travel>.33)add(brake,"活塞过伸","越过碟片正常工作位置，剩余净距不足。");
    if(gapAt(s,side)<.018)add(brake,"碟片余隙不足","较窄侧净距 "+f(gapAt(s,side))+" mm。");
    if(w.build.mechanical&&q.baseLoss[side]>.14)add(side+"InPad","拉线行程不足","固定片间隙过大或夹器支承不完整。");
    if(w.build.mechanical&&v.cable>.4)add(side+"Hose","钢索阻滞","线芯摩擦损失拉力。");
    if(thickness(v)<=minPad)add(pads,"摩擦材料余量不足","较薄一侧 "+f(thickness(v))+" mm。");
    if(v.padOil>.12)add(pads,"摩擦材料吸油","表面清洁后，孔隙里的油依旧影响摩擦。");
    if(v.rotorOil>.12)add(rotor,"碟面沾油","碟面上的油会随接触转移到来令片。");
    if(v.rotor<=minRotor)add(rotor,"摩擦环过薄","厚度 "+f(v.rotor)+" mm，低于本车模型的使用参照。");
    if(v.temperature>260)add(rotor,"制动热衰减","碟温仍高达 "+Math.round(v.temperature)+" °C。");
    if(q.losses[side]>.16&&!list.some(x=>[brake,pads,rotor,side+"InPad",side+"Hose"].includes(x.id)))
      add(brake,label+"制动力损失","当前综合衰减 "+pct(q.losses[side])+"。");
  }
  if(!list.length&&q.stop.length)add("frame","支承检查未通过",q.stop.join(" · "));
  return list;
}

export function verify(w:World,s:State){
  const faults=inspect(w,s),q=effects(w,s),geometry=review(w.d,w.build.coil,w.build.quick,w.build.dropper,w.rings);
  const blocked=[...q.stop,...geometry.issues.filter(v=>v.stop).map(v=>v.message)];
  if(blocked.length)return {faults,blocked,passed:false};
  // A non-destructive repeatable run on copies of the same road solver.
  // Measure both the uphill and downhill cassette directions, then check
  // each brake independently on the same dry level road.
  const run=(speed:number,power:number)=>{
    const k=structuredClone(s);
    const a={...ridingSetup(w,k),route:"plain" as const,wind:0,sideWind:0,wet:false,cog:w.d.cogs[s.gear],start:speed,power};
    const t=new Trial(w.d,a,new RoadWear(w,k));
    t.seat(s.guide,s.aim,0,0,0,0);return t;
  };
  const trial=run(15,205),n=w.d.cogs.length;
  let count=0,slips=0,steps=0,driving=0;
  const spin=(t:number)=>{
    for(let i=0;i<t;i++){
      trial.tick(1/60);steps++;if(trial.f.slipping)slips++;if(trial.f.push>0)driving++;
    }
  };
  for(const k of [...w.d.cogs.keys(),...Array.from({length:n-1},(_,i)=>n-2-i)]){
    trial.target(k);spin(12);
    const limit=Math.ceil(Math.max(1,Math.abs(trial.position-k))*172);
    for(let i=0;i<limit&&trial.position!==k;i++)spin(1);
    if(trial.position===k)count++;
  }
  let front=true;
  if(w.rings.length===2){
    for(const target of [0,1,0]){
      if(trial.innerTarget!==target)trial.front();spin(100);
      if(trial.inner!==target)front=false;
    }
  }
  const braking=sides.map(side=>{
    const t=run(20,0);
    t.s[side]=.54;
    for(let i=0;i<600&&t.f.v>0;i++)t.tick(1/60);
    return t.f.v>0?null:t.f.x;
  });
  const total=n*2-1;
  const test={count,total,front,slips,steps,driving,braking};
  const passed=driving>0&&!faults.length&&count===total&&front&&!q.lost&&braking.every(x=>x!==null)&&!trial.upkeep?.halted;
  return {faults,blocked,passed,test};
}
