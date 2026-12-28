import assert from "node:assert/strict";
import {build} from "esbuild";
const {outputFiles}=await build({stdin:{contents:["physics","design/analysis","design/seat","garage/train","garage/chainShape","design/geometry","design/rearAxis","design/standards","design/spokes","design/members","design/project","design/gearStack","design/mechanisms","design/engagement","design/preload","design/interfaces","design/actuation","sandbox/kit","sandbox/rebuild","sandbox/joints","sandbox/state","sandbox/operations","sandbox/response","sandbox/life","sandbox/age","sandbox/stock","sandbox/care","sandbox/secondhand","sandbox/season","sandbox/missions","sandbox/inspection","design/selector","sandbox/portable","sandbox/routing"].map(p=>'export * from "./src/v5/'+p+'"').join(";")+';export {factory,families} from "./src/v5/equipment/plans"',resolveDir:process.cwd()},bundle:true,format:"esm",write:false});
const sim=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const {defaults,datums,length,linkage,starting,review,validValue,checked,gearR,tensioner,cogZ,
  Trial,parseCogs,hydraulic,ratchet,bearing,damper,roller,settings,parameters,roadPose,combinedCentre,autoSize}=sim;
const close=(a,b,eps=.0001)=>assert(Math.abs(a-b)<eps,[a,b]);
function specimen(road=false,soft=true,width=58,rim=622){
  return starting({config:{s:{...defaults,road,soft,width},fit:{crank:170,stem:60,rise:5,saddle:700},
    plan:{family:"测试车",kit:{cargo:{},parts:{}},slots:{"slot.wheelset":rim===584?"wheelset_275_qr_tube":"wheelset_29_boost_ta_tube","slot.drivetrain_rear":"many"}}}});
}

const {world,fresh,grip,operate,checkedState}=sim;
function sample(build={},d=specimen()){
  const w=world(d,structuredClone(defaults),{quick:false,mechanical:false,sealed:false,coil:false,...build}),s=fresh(w,Math.min(3,d.cogs.length-1));
  const apply=(id,tool="hand",amount=1,size,action,source,spoke,limit)=>{
    const result=operate(w,s,id,grip(tool,size,limit),{amount,action,source,spoke});
    assert.deepEqual(checkedState(w,JSON.parse(JSON.stringify(s))),s,"bad serialization "+id+" "+tool);
    return result;
  };
  const install=(id,target=id)=>apply(target,"hand",1,undefined,"install",id);
  const lift=id=>apply(id,"hand",1,undefined,"lift");
  const spin=(id,t,size=5)=>apply(id,"hex",t,size);
  return {apply,install,lift,spin,w,s};
}
export {sample,sim,specimen,close,assert};
