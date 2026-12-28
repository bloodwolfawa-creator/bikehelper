import {budget,curveReading,followLine,isLead} from "./routing";
import {clamp} from "../physics";
import {fault,report,type Result} from "./contact";
import {cn,sideOf,tools,type Grip,type Tool} from "./kit";
import {blankBolt,playAt,reservoir,service,stretchLimit,supplies,supply,unit,type Supply} from "./life";
import {boltIn,held,inPlace,parked,runsTrue,type State,type World} from "./state";

const pct=(v:number)=>Math.round(100*v)+"%";
const pad=/(Pads|Inboard|Outboard)$/;
export function readings(w:World,s:State,id:string){
  const l=s.life,side=sideOf(id),c=l[side],j=w.bolts.get(boltIn(s,id));
  const rows:[string,string][]=[];
  const row=(k:string,v:string)=>rows.push([k,v]);
  if(j){
    const d=l.bolts[j.id];
    row("螺头",!d||d.socket<.25?"完好":d.socket<.85?"磨圆":"滑牙");
    row("外螺纹",!d||d.thread<.22?"正常":d.thread<.7?"变形":"失效");
    row("安装孔",(l.holes[id]??0)<.3?"正常":"螺纹受损");
    if(d?.lubed)row("装配脂","已涂覆");
  }
  if(id==="chain"||id==="quickLink"){
    row("节距变化",l.stretch.toFixed(2)+"%");row("油膜",pct(l.film));row("附着物",pct(l.dirt));
    row("仿真参照",stretchLimit(w.d.cogs.length).toFixed(2)+"%");
  }
  if(id==="cassette"||id==="carrier"||/^cog\d+$/.test(id)){
    const n=w.outer.filter(k=>k.startsWith("cog")).length;
    w.d.cogs.forEach((v,i)=>{if(id==="cassette"||id==="carrier"&&i>=n||id==="cog"+i)row(v+" T · 齿面磨耗",pct(l.sprockets[i]))});
  }
  if(id==="chainring"||id==="innerRing")row("齿面磨耗",pct(l.rings[+(id==="innerRing")]));
  if(id==="upperRace"||id==="lowerRace"||id==="leftCup"||id==="rightCup"||id==="driver")row("磨耗",pct(l[id]));
  if(isLead(id)){
    const choice=s.lines[id],r=budget(w.d,id,choice);
    const {radius}=curveReading(followLine(w.d,id,choice,s.steer,0));
    row("车把至首夹点",r.length+" mm");row("全转向余量",Math.floor(r.reserve)+" mm");
    row("最小弯曲半径",Math.round(radius)+" mm");
    if(choice.trim)row("已剪短",choice.trim+" mm");
    if(!choice.fitted)row("管端","缺衬芯");
  }
  if(id==="shiftCable"||id===side+"Hose"&&w.build.mechanical)row("线芯阻滞",pct(id==="shiftCable"?l.cable:c.cable));
  if(id===side+"Rotor"){
    row("厚度",c.rotor.toFixed(3)+" mm");row("表面油污",pct(c.rotorOil));row("碟温",c.temperature.toFixed(1)+" °C");
  }
  if(pad.test(id)){
    if(!id.endsWith("Outboard"))row("内侧摩擦层",c.inboard.toFixed(2)+" mm");
    if(!id.endsWith("Inboard"))row("外侧摩擦层",c.outboard.toFixed(2)+" mm");
    row("渗油",pct(c.padOil));
  }
  if(id===side+"Tyre"){
    row("胎面余量",pct(c.tread));row("胎体",c.tear>.55?"割伤":c.tear>.1?"受损":"完整");
    if(w.build.sealed)row("补胎液",Math.round(c.latex)+" mL");
  }
  if(id===side+"Tube")row("补片",c.patches+" 枚");
  if(id===side+"Tube"||id===side+"Tyre"&&w.build.sealed)row("气密性",s[side].leak?"漏气":"正常");
  if(/(Bearing[LR]|Hub)$/.test(id)){
    const state=id.endsWith("L")?c.bearingL:id.endsWith("R")?c.bearingR:playAt(c);
    row("轴承磨耗",pct(state));row("轴心游隙",(10+30*state).toFixed(0)+" µm");
  }
  if(id==="lowers"||id==="shock")row("密封件磨耗",pct((id==="lowers"?l.front:l.rear).seal));
  return rows;
}
function examine(w:World,s:State,id:string,tool:Tool):Result|undefined{
  const l=s.life,side=sideOf(id),c=l[side];
  if(tool==="caliper"){
    if(id===side+"Rotor")return report(cn(side)+"碟 · "+c.rotor.toFixed(2)+" mm","measure");
    if(pad.test(id)){
      if(!parked(s,id)&&!parked(s,side+"Pads"))return fault("夹器槽挡住了测爪。","夹器外侧只露出背板和挂耳，不能从这里取得摩擦层厚度。");
      const left="内 "+c.inboard.toFixed(2),right="外 "+c.outboard.toFixed(2);
      return report((id.endsWith("Inboard")?left:id.endsWith("Outboard")?right:left+" / "+right)+" mm · 不含背板","measure");
    }
  }
  if(tool==="chainGauge"&&(id==="chain"||id==="quickLink")){
    const span=152.4*(1+l.stretch/100);
    return {...report("12 个节距 · "+span.toFixed(2)+" mm · +"+l.stretch.toFixed(2)+"%","measure"),
      detail:"以 12.7 mm 节距折算销轴中心距。当前 "+w.d.cogs.length+" 速模型的磨耗参照为 "+stretchLimit(w.d.cogs.length)+"%。"};
  }
  if(tool==="leakTest"&&/(Tyre|Tube|Valve)$/.test(id)&&/^(front|rear)/.test(id)){
    if(!w.build.sealed&&id.endsWith("Tyre"))return fault("充气腔在外胎里面，无法定位内胎漏点。");
    if(id.endsWith("Tube")&&!parked(s,id))return fault("内胎表面被胎壳覆盖。");
    if(s[side].bar<.025)return fault("内外没有明显压差。");
    if(!s[side].leak||id.endsWith("Valve"))return report("未见持续气泡","measure");
    return {...report(s[side].leak>.48?"裂口连续冒泡":"针孔处有气泡","measure"),detail:"检漏液在压差作用下形成连续气泡。漏点位于气门对侧的胎冠。"};
  }
  if(tool==="thermometer"&&id===side+"Rotor")return report(cn(side)+"碟 · "+c.temperature.toFixed(1)+" °C","measure");
}
export function maintain(w:World,s:State,id:string,g:Grip,t:number):Result|undefined{
  const tool=g.tool,side=sideOf(id),l=s.life,c=l[side],q=s[side];
  const reading=examine(w,s,id,tool);
  if(reading)return reading;
  if(tool==="hangerGauge"&&id==="hanger"){
    if(!inPlace(w,s,"hanger")||!held(w,s,"hangerBolt"))return fault("尾钩没有固定基准。");
    if(!parked(s,"mountBolt"))return fault("拨体安装孔已被占用。","校正仪要与尾钩上安装后拨的同一个孔同轴。");
    if(!parked(s,"derailleur"))return fault("拨体仍挡着校正仪的轴肩。","后拨安装座与校正仪共用尾钩外侧的接触面。");
    if(!inPlace(w,s,"rearWheel")||!(w.build.quick?q.qr&&!parked(s,"rearAxle"):held(w,s,"rearAxle")))return fault("后轮没有固定在叉端，缺少轮圈基准。");
    if(runsTrue(w,side,q)>.65)return fault("轮圈摆动使基准读数不稳定。");
    const k=w.d.rim/70;
    const before=s.hanger;
    if(t!==0)s.hanger=+clamp(before+t*.35,-4,4).toFixed(3);
    const delta=s.hanger*k;
    return {...report("轮圈对边读差 "+(delta>0?"+":"")+delta.toFixed(1)+" mm",!t?"measure":"turn"),
      detail:"用轮圈同一点比较两个相对方向。仿真以导轮位置横向误差折算尾钩偏角，未模拟材料疲劳。"};
  }
  if(!supply(tool))return;
  if(t<=0)return report("收回"+tools[tool].name);
  const stock=l.stock;
  const name=w.parts.get(id)!.name;
  const use=(k:Supply,amount:number,change:()=>Result):Result=>{
    if(stock[k]+.0001<amount)return fault(supplies[k][0]+"余量不足。");
    stock[k]=Math.max(0,+(stock[k]-amount).toFixed(2));
    const r=change();
    service(l,supplies[k][0]+" "+amount.toFixed(2).replace(/\.?0+$/,"")+" "+supplies[k][1],name);
    return r;
  };
  const dose=clamp(t,.1,2);
  if(tool==="insert"){
    const key=[...w.bolts.keys()].find(k=>w.bolts.get(k)!.host===id&&parked(s,k)&&(l.holes[k]??0)>.2);
    if(!key)return fault("没有可触及的受损空螺孔。","这里的衬套只模拟已拆出螺杆、留有加工空间的金属安装孔。");
    return use(tool,1,()=>{delete l.holes[key];return report(w.parts.get(key)!.name+" · 孔内衬套就位","seat")});
  }
  if(tool==="oil"||tool==="grease"){
    if(id===side+"Rotor"||pad.test(id)){
      return use(tool,.4,()=>{
        if(pad.test(id))c.padOil=unit(c.padOil+dose*.87);
        else c.rotorOil=unit(c.rotorOil+dose*.95);
        return fault("摩擦面沾油。","接触面摩擦下降。碟片上的油能转移到摩擦层，清洁碟片无法逆转已渗入片材的油污。","slip");
      });
    }
    if((id==="chain"||id==="quickLink")&&tool==="oil"){
      return use(tool,+(.92*dose).toFixed(2),()=>{
        l.film=unit(l.film+.78*dose);
        return l.dirt>.56?fault("沙粒仍附在链节上。","新油只恢复润滑膜，磨粒仍会进入铰接面。","flow"):report("链节油膜 "+pct(l.film),"flow");
      });
    }
    if(tool==="grease"&&w.bolts.has(id)){
      if(!parked(s,id))return fault("配合螺纹仍在孔内。");
      return use(tool,.25,()=>{
        const k=boltIn(s,id),part=l.bolts[k]??=blankBolt();part.lubed=1;
        return {...report("螺纹表面已涂脂","flow"),detail:"本模型中螺纹摩擦降低，相同扭矩会产生更大的预紧力。"};
      });
    }
    if(tool==="grease"&&id===side+"Hub"){
      if(!parked(s,side+"EndR")&&!parked(s,side+"EndL"))return fault("端盖挡住了防尘密封唇。");
      return use(tool,1,()=>{c.grease=1;return report("端盖密封处已涂脂","flow")});
    }
    if(/Bearing[LR]$/.test(id))return fault("密封圈隔开了滚道。","这是封装轴承，外部涂油无法修复滚道损伤。");
  }
  if(tool==="wash"){
    if(id==="chain"||id==="quickLink"){
      return use(tool,Math.ceil(14*dose),()=>{
        l.dirt=unit(l.dirt-.87*dose);l.film=unit(l.film-.96*dose);
        return report("链节附着物 "+pct(l.dirt)+" · 油膜 "+pct(l.film),"flow");
      });
    }
    if(id===side+"Rotor"){
      if(c.temperature>50)return fault("碟片还在发热，液体迅速挥发。");
      return use(tool,Math.ceil(6*dose),()=>{
        c.rotorOil=unit(c.rotorOil-dose);
        return report("碟片油膜 "+pct(c.rotorOil),"flow");
      });
    }
    if(pad.test(id)&&c.padOil)return fault("摩擦层仍有油污。","片材已吸油，清洁外表面不能恢复制动摩擦。");
  }
  if(tool==="patch"&&(id.endsWith("Tyre")||id.endsWith("Tube"))){
    if(!id.endsWith("Tube"))return fault("补片无法承受外胎胎体载荷。");
    if(!parked(s,id))return fault("内胎表面仍压在胎壳和圈床之间。");
    if(q.bar>.024)return fault("橡胶仍然受拉，无法贴平。");
    if(q.leak>.48)return fault("裂口超出了补片覆盖范围。","大裂口和针孔的受力不同，贴合面积不足。");
    if(!q.leak)return fault("这条内胎上没有漏点。");
    return use(tool,1,()=>{
      q.leak=0;c.patches=Math.min(99,c.patches+1);
      return report("补片压实 · 第 "+c.patches+" 枚","seat");
    });
  }
  if(tool==="sealant"&&(id===side+"Tyre"||id===side+"Valve")){
    if(!w.build.sealed)return fault("这里有一条独立的内胎，补胎液接触不到外胎内壁。");
    if(q.bar>.025)return fault("胎腔仍带压。");
    if(parked(s,side+"Tyre")||q.seat!==.5||id.endsWith("Valve"))return fault("瓶口接触不到外胎内侧。","此瓶按从未就位的一侧胎唇注入建模，不能穿过气门芯或整条胎壁。");
    const ml=Math.min(Math.ceil(reservoir(w.d.width)*dose),Math.max(0,Math.floor(200-c.latex)));
    if(!ml)return fault("胎腔内液量已达到模型上限。");
    return use(tool,ml,()=>{c.latex+=ml;return report("胎腔 "+Math.round(c.latex)+" mL","flow")});
  }
  return fault("这处表面无法使用"+supplies[tool][0]+"。","耗材没有消耗。");
}
