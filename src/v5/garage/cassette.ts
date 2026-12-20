import {splineTurn} from "./spline";
import {commitTravel,limit,op,step,note,miss,finish,type Board,type Job,type Work,type Operation,type Tool} from "./model";

// Carry wheel and chain phases across tool and operation changes. Both
// the live preview and the commit use the same one-way clutch.
export const repairPitch=11.45;
export function transmissionPose(w:Work,delta=0){
  const {v}=w,n=v.step;
  const small=v.family===1?40:38;
  const t=(n===0||n===23)&&!w.done?limit((n===0?delta:-delta)/commitTravel,0,1):0;
  const shift=n===0?t:w.done?0:1-t;
  const radius=62+(small-62)*shift;
  const from=n===0?62:small;
  // Integrate the changing gear radius through a shift instead of
  // jumping to the ratio at the end of the lever stroke.
  const driven=t?-5*repairPitch*Math.log(radius/from)/(n===0?small-62:62-small):0;
  const spin=n===21?-limit(delta,-2.5,2.5)*2.5:0;
  return {shift,radius,chainPhase:(v.chainPhase||0)-5*t+Math.max(0,spin)*small/repairPitch,
    drivePhase:(v.drivePhase||0)+driven+Math.max(0,spin),wheelPhase:(v.wheelPhase||0)+driven+spin};
}
function keepPhase(w:Work,delta:number){
  const {drivePhase,chainPhase,wheelPhase}=transmissionPose(w,delta);
  Object.assign(w.v,{drivePhase,chainPhase,wheelPhase});
}

// A wheel has to leave the dropouts, clear the frame and reach the mat.
export const wheelTravel=.86;
// The training stack combines some sprockets into carriers. Index zero
// is the FIRST item removed from outside.
export function sequence(w:Work){
  const v=w.v;
  if(v.family===1)return ["旋飞总成"];
  const parts=["锁环","自带间隔的小片","中齿片","片间垫","大齿组"];
  if(v.family===2)parts.push("底垫");
  return parts;
}
// A wheel handed over from assembly is already off the frame. The
// deposit and return actions must change the same workshop inventory.
export function benchJob(job:Job,transfer?:Job["transfer"]):Job{
  if(!transfer)return job;
  return transfer==="remove"?{...job,transfer,name:"装车 · 取下飞轮",brief:"后轮已脱离车架，卸下片组并按拆卸顺序归盘。"}:
    {...job,transfer,name:"装车 · 装上飞轮",brief:"从托盘拿取片组，装到后轮塔基上，检查游隙与单向接合。",
      why:["片组推不到位，该先查什么？","花键方向、片组顺序和配套垫片","加长扳手强行压入","多拧几圈后拨微调"],
      because:"宽窄花键规定方向，片组和垫片要按这只塔基的清单复位。锁环不能代替定位。"};
}
export function cassette(w:Work):Board{
  const {v,bike}=w,n=v.step,qr=!w.job.transfer&&(bike.qr||v.family===1),thread=v.family===1;
  const tools:Tool[]=["hand",qr?"wrench":"hex","torque",...!bike.mechanical?["block" as const]:[]];
  let phase="卸下后轮",reading=qr?"快拆杆 · QR":"贯穿轴 · TA";
  const ops:Operation[]=[];
  const add=(...o:Operation[])=>ops.push(...o);
  const pieces=sequence(w),len=pieces.length;
  const layer=pieces[v.out||0];
  const part=pieces[(v.out||0)-1];
  const scene=n<6||n>=16?"axle":n===10||n===11?"stack":"cassette";
  const optional={optional:true};
  const book=thread?"free":"socket";
  const pad=bike.mechanical?6:5;
  if(n>=6&&n<16){
    tools.splice(1,tools.length,"socket","free","whip","wrench","torque");
    if(thread&&n===11)tools.push("grease");
    phase=n<=7?"辨认接口":n<=9?"解除固定":n===10?"依次取下":n===11?"复装片组":"复装锁紧";
    reading=n===6?"观察中央刻线":thread?"螺纹旋飞 · 整体":n>=10&&n<=11?"零件盘 · "+(v.out||0)+" / "+len:"卡式飞轮 · 锁环";
  }
  if(n>=16){phase=n<20?"装回后轮":"复查";reading=n>=20?"检查固定与制动":reading}
  switch(n){
    case 0:
      add(op("shifter","后指拨","hand","down","轻转传动，把链条移到最小片。",d=>{keepPhase(w,d);step(w,"链条已到最小片，方便轮组退出。")}));
      break;
    case 1:
      add(qr?op("lever","快拆手柄","hand","up","掀开快拆手柄，释放夹紧。",()=>step(w,"凸轮已打开。快拆杆并不需要整个抽出来。",3)):
        op("axle","轴端内六角","hex","ccw","转动内六角，逆时针松开桶轴。",()=>step(w,"桶轴退出螺纹。")));
      break;
    case 2:
      add(op("axle","桶轴","hand","right","托住轮组，沿轴向抽出桶轴。",()=>step(w,"桶轴放入轴件盘，轮组仍托在架上。")));
      break;
    case 3:
      add(op("cage","后拨导板","hand","left","向后拉开后拨，给飞轮和链条让位。",()=>step(w,"链条已经离开齿尖。")));
      break;
    case 4:
      add(op("wheel","后轮","hand","down","沿叉口向下移出后轮，避开碟片。",()=>step(w,"后轮放上工作垫。"+(bike.mechanical?"":"此时不要捏刹车。"),pad),{minimum:wheelTravel}));
      break;
    case 5:
      add(op("caliper","夹器缝隙","block","tap","把运输垫块插入两片来令片之间。",()=>step(w,"垫块到位。观察飞轮的传力方向。")));
      break;
    case 6:
      if(qr&&!v.skewer){
        phase="取出快拆杆";reading="调节螺母 · 弹簧";
        add(op("nut","调节螺母","hand","ccw","从驱动侧旋下调节螺母，收好锥簧。",()=>{
          v.skewer=1;note(w,"螺母和外侧锥簧已放好，中央还有快拆杆。");
        }));break;
      }
      if(qr&&v.skewer===1){
        phase="取出快拆杆";reading="空心轴";
        add(op("skewer","快拆杆","hand","left","把杆从手柄一端抽出，留意另一只锥簧。",()=>{
          v.skewer=2;note(w,"快拆杆已抽出，拆卸套筒现在可以完全插入。");
        }));break;
      }
      add(op("sprocket","飞轮齿片","hand","ccw","倒转齿片，对比中央接口与外圈刻线。",d=>{
        v.angle=-d;
        step(w,thread?"外圈空转，中央拆卸接口没有跟着转。":"中央锁环跟着齿片一起转，花鼓壳不动。");
      }));
      break;
    case 7:
      add(op("ring","中央接口",book,"tap","按刚才的观察选匹配的套筒，让齿口完全坐到底。",()=>{
        v.socket=1;step(w,"套筒已完全咬合。"+(thread?"先防止拆卸工具滑出。":"先试试反力从哪里来。"),thread?9:8,thread?"hand":"whip");
      }));
      break;
    case 8:
      add(op("sprocket","外侧齿片","whip","tap","让链鞭咬住稳固的外侧齿片，抵住松环方向的空转。",()=>{
        v.held=1;step(w,"链鞭已反持，保持两件工具受力相反。",9,"wrench");
      }),op("ring","试转套筒","wrench","ccw","试一下会不会空转。",d=>{
        v.angle=(v.angle||0)-Math.max(-.69,d);miss(w,"锁环和齿片一起空转了。缺少反力，锁环没有松开。");
      },optional));
      break;
    case 9:
      if(thread&&!v.retainer&&!v.cracked){
        add(op("skewer","快拆杆","hand","right","把不带锥簧的快拆杆穿回轴心，轻带螺母压住套筒。",()=>{
          v.retainer=1;note(w,"杆只防止套筒滑脱。旋飞开始退牙后就要取下。");
        }));break;
      }
      if(thread&&v.retainer&&v.cracked){
        add(op("nut","临时固定杆","hand","ccw","停下扳手。松开螺母并移除临时固定杆。",()=>{
          v.retainer=0;note(w,"快拆杆已取出，旋飞可沿螺纹继续退出。");
        }));break;
      }
      if(thread&&v.cracked){
        add(op("ring","旋飞套筒","hand","ccw","用已松动的套筒把旋飞继续旋出，托住总成。",()=>{
          v.socket=0;v.out=0;step(w,"总成已脱开螺纹。保持同轴取下。");
        }));break;
      }
      add(op("ring",thread?"旋飞内芯":"锁环套筒","wrench","ccw","从传动侧看，逆时针平稳转动扳手。",()=>{
        if(thread){v.cracked=1;w.tool="hand";note(w,"螺纹刚松开，固定杆挡住了退出路径。");return}
        v.socket=0;v.held=0;v.out=0;step(w,"锁环松开了，工具已收回。按拆下顺序排入零件盘。");
      }));
      break;
    case 10:
      add(op("outer",layer,"hand","right","沿轴向抽出"+layer+"，向右移到零件盘。",()=>{
        v.out++;
        if(w.job.transfer==="remove"&&v.out===len){finish(w,"片组已经依次放入盘中。核对拆卸原理后，带回零件箱。");return}
        if(v.out===(v.family===2?len-1:len)){
          if(v.family===2){v.out++;v.found=1}
          step(w,v.found?"塔基根部没有底垫。核对本轮组配套清单，备件盒中有匹配底垫。":"零件已按拆下顺序排好。先装最靠花鼓的一件。");
        }else note(w,layer+" 已取下。注意下一件的厚度和方向。");
      }));
      break;
    case 11:{
      if(thread&&!v.greased){
        add(op("threads","花鼓螺纹","grease","tap","确认螺纹完整，按这只花鼓的要求给螺纹薄涂润滑剂。",()=>{
          v.greased=1;w.tool="hand";note(w,"只处理了配合螺纹，保持制动面清洁。现在拿起旋飞。");
        }));break;
      }
      const index=v.out-1;
      const keyed=!thread&&[1,2,4].includes(index);
      if(!v.selected){
        // Every removed item is pickable. Choosing the wrong spacer keeps
        // the stack open instead of silently inserting a correct piece.
        for(let i=index;i>=0;i--)add(op("tray"+i,pieces[i],"hand","tap","从托盘选取"+part+"。",()=>{
          if(i!==index){miss(w,"装配顺序不对。当前轴肩与这件的配合面不吻合。");return}
          v.selected=i+1;v.key=keyed?(i===2?-1:1):0;
          note(w,keyed?"观察中心孔较宽的凸齿，找塔基上对应的宽槽。":thread?"用手起牙，保持同轴。":"对正轴肩，沿轴向推入。");
        },{optional:i!==index}));
      }else if(v.key){
        add(op("loose",part,"hand","turn","转动齿片，让内孔宽齿对准塔基宽槽。",d=>{
          const before=v.key;
          v.key=splineTurn(before,d);
          if(v.key){
            if(Math.abs(v.key)>Math.abs(before))miss(w,"宽齿对不上窄槽。观察两条刻线，换方向试试。");
            else note(w,"还差 "+Math.round(Math.abs(v.key)*180/Math.PI)+"°，继续转动。","info");
            return;
          }
          note(w,"宽齿与宽槽已对齐，现在可以沿轴向推入。");
        },{minimum:.075,radians:true}));
      }else{
        add(op("loose",part,"hand",thread||index===0?"cw":"left",thread||index===0?"同轴用手顺时针旋入，确认没有错牙。":"把"+part+"向左压到配合面。",()=>{
          v.out--;v.selected=0;
          if(v.out===0)step(w,thread?"用手旋入顺畅。再从正面检查轴心。":"已用手起牙。按本套教具的规格完成锁紧。",12,thread?"hand":book);
          else note(w,part+" 已落座。按从内到外的顺序继续。");
        }));
      }
      break;
    }
    case 12:
      if(thread){
        add(op("ring","花鼓轴心","hand","tap","正视花鼓，检查轴心居中，排除错牙。",()=>{
          step(w,"轴心在中央，旋入顺畅。按这套练习件要求顺向带紧。");
        }));break;
      }
      add(op("ring","中央接口",book,"tap","重新装入适配的套筒。",()=>{v.socket=1;step(w,"使用已按教具要求预设的扭力扳手。",13,"torque")}));
      break;
    case 13:
      if(thread){
        add(op("sprocket","旋飞外圈","whip","cw","用链鞭顺时针转动外圈，驱动接合后将旋飞带紧。",()=>{
          step(w,"此方向单向机构接合，内芯已贴合花鼓。");
        }));break;
      }
      add(op("ring","定扭位置","torque","cw","顺时针平稳施力，听到定扭提示就停。",()=>{
        v.socket=0;step(w,"咔嗒，达到本套教具的预设值。")
      }));
      break;
    case 14:
      add(op("sprocket","飞轮外沿","hand","rock","来回轻推，检查整组有无轴向窜动。",()=>step(w,"片组已贴合，没有可感的轴向窜动。")));
      break;
    case 15:
      if(qr&&v.checked){
        phase="复装快拆杆";reading="锥簧小端向内";
        if(v.skewer===2)add(op("skewer","快拆杆","hand","right","手柄侧锥簧小端指向轴心，把杆穿回空心轴。",()=>{
          v.skewer=1;note(w,"快拆杆穿过空心轴，另一端也要安装锥簧和螺母。");
        }));
        else add(op("nut","调节螺母","hand","cw","锥簧小端朝向花鼓，带上螺母，保持手柄开启。",()=>{
          v.skewer=0;step(w,"两侧锥簧和螺母已复位，准备装轮。",bike.mechanical?17:16);
        }));
        break;
      }
      add(op("sprocket","齿片","hand","spin","用手拨转，核对驱动接合和反向空转。",d=>{
        v.angle=(v.angle||0)-d;v.rimPhase=(v.rimPhase||0)-Math.max(0,d);
        if(w.job.transfer==="install"){finish(w,"飞轮已装好，轴向定位与单向接合检查通过。带回装车工位继续。");return}
        if(qr){v.checked=1;note(w,"单向机构工作正常。装回快拆杆。");return}
        step(w,"单向机构工作正常，准备装轮。",bike.mechanical?17:16)
      }));
      break;
    case 16:
      add(op("caliper","运输垫块","hand","right","取出运输垫块，保持刹把释放。",()=>step(w,"夹器通道已腾空。")));
      break;
    case 17:
      add(op("wheel","后轮","hand","up","让链条回到小片，碟片穿入夹器，轮轴完全落座。",()=>step(w,"轮轴已在叉口内对正。"),{minimum:wheelTravel}));
      break;
    case 18:
      if(qr&&!v.adjusted){
        add(op("axle","调节螺母","hand","cw","保持手柄打开，手调螺母至本教具夹紧预调位。",()=>{
          v.adjusted=1;note(w,"预调到位。用凸轮闭合，不靠旋转手柄锁紧。");
        }));break;
      }
      add(qr?op("lever","快拆手柄","hand","down","避开碟片和车架，压合快拆凸轮。",()=>step(w,"手柄已闭合，仍需复查轮组固定。",20)):
        op("axle","桶轴","hand","left","把桶轴平直推入，对准螺纹并用手起牙。",()=>step(w,"轴肩贴合，按教具预设锁紧。",19,"torque")));
      break;
    case 19:
      add(op("axle","轴端","torque","cw","按当前轮轴规格完成锁紧。",()=>step(w,"轮轴锁紧，检查是否牢固。")));
      break;
    case 20:
      add(op("wheel","后轮","hand","rock","左右轻推轮圈，检查轮组是否稳固。",()=>step(w,"轮轴没有松动。")));
      break;
    case 21:
      add(op("wheel","后轮","hand","spin","转动轮组，确认全周没有摩擦。",d=>{keepPhase(w,d);step(w,"轮组转动平顺，碟片没有持续和间歇碰擦。")}));
      break;
    case 22:
      add(op("brake","后刹把","hand","down","捏放刹把，确认制动和释放。",()=>step(w,"制动和释放清晰。最后低负载试换挡。")));
      break;
    case 23:
      add(op("shifter","后指拨","hand","up","边转传动边换挡，确认链路和定位。",d=>{keepPhase(w,d);finish(w,"轮组固定、制动、空转和换挡复查完毕。")}));
      break;
  }
  return {scene,tools,phase,reading,ops,
    support:v.held&&!thread&&n===9?{id:"brace",name:"链鞭",
      failure:"反力松开，齿片和套筒一起空转。按住链鞭再松锁环。"}:undefined,
    progress:w.done?1:w.job.transfer==="remove"?(n-6+(v.out||0)/len)/5:
      w.job.transfer==="install"?(n===11?1-(v.out||0)/len:n-11)/5:(n===10?10+(v.out||0)/len:n===11?12-v.out/len:n)/24,
    extra:(id,tool)=>{
      if(id==="ring"&&(tool==="socket"||tool==="free")&&tool!==book){
        miss(w,"花齿规格不匹配，套筒悬在接口外。不要硬拧。");return true;
      }
      if(qr&&n===6&&v.skewer!==2&&["socket","free"].includes(tool)){miss(w,"快拆杆挡住了接口，工具无法坐到底。");return true}
      if(thread&&n===9&&v.cracked&&v.retainer&&tool==="wrench"){miss(w,"固定杆仍挡住旋飞，继续松会挤伤工具和螺纹。");return true}
      if(id==="brake"&&!bike.mechanical&&(n===5||n===17)){miss(w,"这里没有碟片或垫块支撑。先松手，避免活塞挤出。");return true}
      if(thread&&n<10&&tool==="whip"){miss(w,"链鞭只能抓住空转的外圈，无法固定这只旋飞的内芯。");return true}
      if(id==="ring"&&!v.socket&&tool==="wrench"){miss(w,"扳手没有平面可夹，先让合适的套筒完全入位。");return true}
      if(id==="wheel"&&n<4){miss(w,n<3?"轮轴仍在固定后轮。":"后拨和链条挡住了取轮路径。");return true}
      return false;
    }};
}
