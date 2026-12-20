import {commitTravel,op,note,miss,step,finish,limit,type Work,type Board,type Operation,type Tool} from "./model";
import {Rig,type Node,amber,aqua,black,blue,bright,grey,gun,ink,red,rubber,silver,teal} from "./rig";
import {wheel,angle,valveStem,chuck} from "./parts";
import {tag} from "./disc";

export function tube(w:Work):Board{
  const {v}=w,n=v.step,cut=v.injury===3,pinch=v.injury===2,tape=v.injury===1;
  const tools:Tool[]=["hand","lever","pump","probe",tape?"tape":"tweezer",pinch||cut?"tube":"patch"];
  const ops:Operation[]=[];
  const add=(...a:Operation[])=>ops.push(...a);
  const locate=()=>step(w,"先看漏点在靠轮圈一面还是外胎一面。保留气门方向。",4);
  const repair=()=>{v.sealed=1;step(w,pinch?"已装入对应该轮径的备用内胎。":"补片已按教具的固化条件完成贴合。",8)};
  const fast=op("valve","直接换内胎","tube","tap","换一条内胎。",()=>{v.sealed=1;step(w,"内胎已更换。另一面的致因还没核实。",8)}, {optional:true});
  const phase=cut?"胎体检查":n<3?"拆胎":n<7?"追查损伤":n<10?"复装":"复查";
  let reading=n<3?"对齐气门":n<6?"气门朝下":v.found?"已发现损伤":"已定位";
  if(n===0){
    add(op("tread","胎面","hand","spin","慢转一圈检查胎侧和胎面，记住气门方向。",()=>{
      v.rot=.01;step(w,cut?"发现鼓包和断裂的帘线，继续检查胎体。":"胎体外观完整，在气门处做好定位记号。");
    }));
  }else if(cut){
    if(n===1)add(op("injury","胎侧鼓包","ruler","tap","用量规检查胎侧损伤。",()=>step(w,"帘线已经破损，内胎修补不能恢复承载。")));
    if(n===2)add(op("tag","停用牌","hand","down","将停用牌挂到轮组，禁止继续骑行。",()=>finish(w,"轮胎隔离完成。需更换并检查轮圈。")));
    tools.splice(1,tools.length,"ruler","tube","pump");
  }else switch(n){
    case 1:
      add(op("valve","气门芯","hand","press","按住气门芯泄压，再动胎唇。",()=>step(w,"气压已释放。沿圆周将胎唇推到轮圈中槽。")));break;
    case 2:
      add(!v.bead?op("bead","胎唇","hand","down","把胎唇向中槽推，给撬胎留出余量。",()=>{v.bead=1;note(w,"胎唇已落入中槽。")}):
        op("bead","胎唇","lever","up","从远离气门处撬起一边胎唇，避开内胎。",()=>step(w,"一侧胎唇已离开轮圈。")));
      break;
    case 3:
      add(op("tube","内胎","hand","right","向右抽出内胎，保持气门和外胎的位置关系。",locate));break;
    case 4:
      add(op("valve","气门","pump","pump","给拆下的内胎稍充气，观察漏气位置。",()=>step(w,pinch?"两处相邻气泡，符合冲击挤夹痕迹。":tape?"气泡在内圆，面对轮圈。":"气泡在外圆，面对胎体。")));break;
    case 5:
      if(!tools.includes("tube"))tools.push("tube");
      for(let i=0;i<4;i++){
        const key=[1,3,0][v.injury],q=["上","右","下","左"][i];
        add(op("sector"+i,"检查"+q+"方","probe","scrub","把漏点与气门对照，在相应区域用检胎布来回探查。",()=>{
          if(i!==key){v.checked=(v.checked||0)|(1<<i);miss(w,"这个区域平整。保持气门朝向，重新对应漏点。");return}
          v.found=1;
          step(w,pinch?"发现挤夹印，胎体和轮圈无其他损伤。":tape?"衬带偏移，露出辐条孔的边缘。":"检胎布被细小异物勾住了。",pinch?7:6);
          if(pinch)v.cleared=1;
        },{optional:true}));
      }
      // Do not indicate the correct sector. It must be inferred from the
      // leaking tube and the relation to its valve.
      add(fast);break;
    case 6:
      if(!tools.includes("tube"))tools.push("tube");
      add(tape?op("injury","露出的孔","tape","tap","换上配套衬带，检查孔边是否被完整覆盖。",()=>{
        v.cleared=1;step(w,"孔边已被衬带完整覆盖。");
      }):op("injury","嵌入的异物","tweezer","right","用尖嘴钳夹住并拔出异物。",()=>{
        v.cleared=1;step(w,"异物已取出，复查没有第二处尖物。");
      }),fast);break;
    case 7:
      if(!tools.includes("tube"))tools.push("tube");
      if(!pinch&&!v.clean)add(op("hole","内胎破口","probe","scrub","放气后清洁并准备补片接触面。",()=>{
        v.clean=1;note(w,"表面已经干净、干燥。使用本套配套自粘补片。");
      }),fast);
      else if(!pinch)add(op("hole","内胎破口","patch","press","将补片覆盖破口，按住压实，模拟等待固化。",repair),fast);
      else add(op("valve","气门孔","tube","tap","换用匹配的内胎，先让气门对准孔位。",repair));
      break;
    case 8:
      add(op("tube","内胎","hand","left","从气门起将略充气的内胎放入外胎，理顺褶皱。",()=>step(w,"内胎已入位。沿周边检查是否被胎唇夹住。")));break;
    case 9:
      add(op("bead","复装胎唇","hand","down","手压胎唇回槽，检查两侧没有露出的内胎。",()=>step(w,"气门正直，胎唇两侧已初步就位。",10,"pump")));break;
    case 10:
      add(op("valve","气门","pump","pump","分段充气，在教具刻线处停下，检查胎唇。",()=>{
        if(!v.cleared){
          v.step=4;v.sealed=0;v.found=0;v.again=1;
          miss(w,pinch?"复检没通过，尚未排除冲击损伤。":"又漏了！新内胎仍然接触原来的损伤点。重新定位根因。");return;
        }
        v.leak=0;step(w,"压力保持稳定，检查胎唇线整周是否均匀。");
      }));break;
    case 11:
      add(op("tread","胎面","hand","spin","缓慢转一整圈，检查两侧胎唇线、气门与保压。",()=>finish(w,"整周均匀，气门正直，保压复核通过。")));break;
  }
  if(n>=10)reading=v.leak?"等待保压":"保压正常";
  if(cut)reading=n?"胎侧异常":"外观";
  return {phase,scene:"tube",tools,reading,ops,progress:w.done?1:n/(cut?3:12),extra:(id,tool)=>{
    if(cut&&(tool==="tube"||tool==="pump")){miss(w,"胎体已经损伤。立即停止充气和使用，换内胎解决不了问题。");return true}
    if(id==="bead"&&tool==="lever"){miss(w,n<3?"胎唇仍绷紧。先放气、挤进中槽，别硬撬。":"工具可能夹伤内胎。教具可用手复装。");return true}
    return false;
  }};
}
function pump(m:Rig,o:Node,stem:Node,inside=false){
  m.box(o,gun,[0,-73,0],[117,15,19],5);
  m.box(o,silver,[0,18,0],[39,181,29],9);m.box(o,teal,[0,25,16],[27,106,4],2);
  m.label(o,"AIR",[0,19,20],26,15,bright);
  const handle=m.group(o,0,114,1);handle.name="pump.grip";handle.userData.part="valve";
  m.box(handle,grey,[0,5,0],[15,118,15],6);
  m.box(handle,black,[0,59,0],[113,28,21],9);
  m.disk(o,gun,[0,-38,18],34,10);m.disk(o,bright,[0,-38,24],28,5);
  for(let i=-3;i<=3;i++)m.box(o,i===3?red:gun,[Math.sin(i*.58)*22,-38+Math.cos(i*.58)*22,29],[2,6,2],0,-i*.58);
  m.disk(o,gun,[0,-38,29],3,9);
  const needle=m.group(o,0,-38,31);needle.name="pump.needle";needle.rotation.z=1.17;
  m.box(needle,red,[0,10,0],[3,24,4],1);m.disk(needle,gun,[0,0,2],4,5);
  m.at("valve",handle,[0,59,12],[-70,-47]);
  chuck(m,stem,o,inside?[15,-68,6]:[-14,-68,6],inside);
  m.onDrag("valve",q=>{
    const d=limit(q,0,1);handle.position.y=114-45*d;
    needle.rotation.z=1.17-1.35*d;
  });
}
function lip(m:Rig,r:Node,w:Work){
  const {v}=w,n=v.step;
  const bead=m.group(r,0,179,12);
  const centre=m.group(bead,0,0,0,"bead");
  const lever=m.group(bead,0,-14,11);
  if(w.tool==="lever"&&n===2&&v.bead){
    lever.userData.part="bead";
    m.box(lever,amber,[0,43,5],[21,115,12],7);
    m.box(lever,gun,[0,-10,4],[23,22,11],4);
    m.box(lever,ink,[0,86,12],[12,4,3],1);
  }
  for(const side of [-1,1]){
    m.hose(bead,n>=10?aqua:grey,5,bead,[side*77,-19,-3],[-side*24,12,0],
      centre,[0,0,0],[side*30,0,0]);
  }
  m.at("bead",centre,[0,0,7],[83,-26]);
  const move=(value:number)=>{
    centre.position.y=value;centre.position.z=value*.39+2;
    lever.rotation.z=-.68*(value+12)/45;
  };
  const lifted=n>=3&&n<=9;
  move(lifted?32:n===2&&v.bead?-12:0);
  m.onDrag("bead",q=>{
    const t=limit(Math.abs(q)/commitTravel,0,1);
    move(n===9?32*(1-t):v.bead?-12+44*t:-12*t);
  });
}
function cloth(m:Rig,target:Node,id:string,w:Work){
  if(w.tool!=="probe")return;
  const rag=m.group(target,0,0,14);rag.name="tube.cloth";
  m.box(rag,teal,[0,0,0],[56,37,7],3,.29);
  m.box(rag,aqua,[0,-8,4],[48,5,2],1,.29);
  rag.visible=id==="hole";
  m.onDrag(id,q=>{
    rag.position.x=limit(q,-1,1)*29;rag.visible=id==="hole"||Math.abs(q)>.01;
  });
}
export function tubeModel(m:Rig,w:Work){
  const {v}=w,n=v.step,tape=v.injury===1,cut=v.injury===3,open=n>=3&&n<=8&&!cut;
  const r=m.group(m.root,open?271:401,255,-14,"tread");
  wheel(m,r,182,true,true,false);
  m.at("tread",r,[-168,50,16],[-56,-47],65);
  m.onDrag("tread",q=>r.rotation.z=-Math.PI*2*limit(q/commitTravel,-1,1));
  m.ring(r,amber,[0,-161,5],7,2,20);
  const valve=!open?valveStem(m,r,-138):undefined;
  if(cut){
    const wound=m.group(r,172,65,19,"injury");wound.rotation.z=.37;
    m.disk(wound,rubber,[0,0,0],25,18);
    for(let i=0;i<5;i++)m.box(wound,i===2?red:amber,[i*5-9,0,11],[2,23,3],0,.32);
    m.at("injury",wound,[0,0,0],[85,-32]);
    if(n===2)tag(m,m.root,762,263);
    return;
  }
  lip(m,r,w);
  if(!open){
    if(n===10){
      pump(m,m.group(m.root,756,202,0),valve!);
    }else{
      m.label(m.root,n===1?"释放气压":n===11?"保压复查":"气门基准",[753,303,0],201,28);
      m.label(m.root,n>=2&&n<10?"已放气":"检查整周",[753,260,0],201,23,teal);
      m.box(m.root,amber,[401,38,0],[6,27,5]);
    }
    return;
  }
  const tray=m.group(m.root,718,252,0);tray.name="tube.tray";
  const tube=m.group(tray,0,0,0,"tube");
  m.ring(tube,black,[0,0,0],159,n===4||n===3?10:17);
  m.ring(tube,gun,[0,0,n===4||n===3?8:13],159,4);
  m.at("tube",tube,n===3?[156,12,9]:[-146,27,9],n===3?[66,44]:[-58,-63]);
  const stem=valveStem(m,tube,-136);
  m.label(m.root,tape?"轮圈内侧":"外胎内壁",[139,477,0],171,22);
  m.label(m.root,"内胎 / 气门向下",[718,477,0],243,22);
  // Carry the valve with its inner tube. First clear the hole, then
  // move the tube across the worktop. Reverse the same route on refit.
  if(n===3||n===8){
    const seat=m.pin(tray,r,[0,0,14]);
    let travel=n===3?0:1;
    m.before=()=>{
      const t=travel,k=limit((t-.30)/.70,0,1);
      const slide=k*k*(3-2*k);
      tube.position.copy(seat()).multiplyScalar(1-slide);
      tube.position.y+=31*limit(t/.16,0,1)*(1-slide);
      tube.position.z+=57*limit((t-.12)/.18,0,1)*(1-slide);
      tube.scale.setScalar(1+.026*(1-slide));
      stem.position.z=-10*(1-slide);
    };
    m.onDrag("tube",q=>travel=limit((n===3?0:1)+q/commitTravel,0,1));
  }
  if(n===4&&w.tool==="pump"){
    const g=m.group(tube,0,-6,10);g.scale.setScalar(.6);pump(m,g,stem,true);
  }
  if(n<=4)return;
  const k=[1,3,0][v.injury];
  for(let i=0;i<4;i++){
    const a=angle(i,4),x=Math.sin(a),y=Math.cos(a),rad=tape?159:182;
    const g=m.group(r,x*rad,y*rad,14,"sector"+i);
    m.at("sector"+i,g,[0,0,0],[x*40+31,-y*37],54);
    if(n===5)cloth(m,g,"sector"+i,w);
    if(v.checked&(1<<i))m.disk(g,aqua,[0,0,3],9,4);
    if(i!==k)continue;
    const position=tape?148:170;
    const hole=m.group(tube,x*position,y*position,13,"hole");
    m.at("hole",hole,[0,0,0],[x*60+18,-y*52]);
    if(v.sealed)m.disk(hole,amber,[0,0,1],19,4);
    else{
      m.disk(hole,red,[0,0,0],5,4);
      if(v.injury===2)m.disk(hole,red,[17,0,0],5,4);
      if(n<7)for(let j=0;j<6;j++)m.ring(hole,blue,[Math.sin(j*3)*21,j*10+12,11],3+(j%3)*2,1.6,18);
      if(n===7){
        cloth(m,hole,"hole",w);
        if(w.tool==="patch"){
          const patch=m.group(hole,0,0,29);patch.name="tube.patch";
          m.disk(patch,ink,[0,0,0],22,5);m.disk(patch,amber,[0,0,2],18,4);
          m.onDrag("hole",q=>patch.position.z=29-limit(q,0,1)*26);
        }
      }
    }
    if(v.found){
      const piece=m.group(g,0,0,1,"injury");
      if(!v.cleared){
        if(tape)m.disk(piece,red,[0,0,0],12,8);
        else{
          m.rod(piece,gun,[-17,-9,-6],[29,18,17],4);m.disk(piece,amber,[29,18,17],9,5);
          if(w.tool==="tweezer")for(const d of [-1,1])m.rod(piece,grey,[28,18,19],[83,31+d*9,33],3);
          m.onDrag("injury",q=>{
            const t=limit(q/commitTravel,0,1);
            piece.position.set(69*t,29*t,1+43*t);
          });
        }
      }else m.disk(piece,aqua,[0,0,3],8,3);
      m.at("injury",piece,[0,0,0],[70,-43]);
    }
  }
}
