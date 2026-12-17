import {GEARS} from "../../engine/simulators/drivetrainTuner";
import type {Tuning} from "../foundation/contracts";

type Position=Pick<Tuning,"actualGear"|"targetGear"|"selectedGear"|"teeth">;
type Warning=Pick<Tuning["warnings"][number],"code"|"messageZh"|"stop">;
export function positionText(value:Position){
  const {targetGear,selectedGear,actualGear,teeth}=value;
  return "目标 "+targetGear+" 档 · 选择 "+selectedGear+" 档 "+GEARS[selectedGear-1]+"T · 实落 "+actualGear+" 档 "+teeth+"T";
}

// Keep the source direction words. The legacy tuner pairs them with
// contradictory arrows, including in the two stop warnings.
export function warningText(warning:Warning,position:Position){
  const {messageZh,code}=warning;
  const text=messageZh.replace(/（[↺↻]）/g,"").replace(/（[↺↻]\s*(顺时针|逆时针)）/g,"（$1）");
  if(code!=="l_limit_tight" && code!=="h_limit_tight")return text;

  // The side describes the limit, not the cog the chain landed on.
  return text.replace(/([HL] 限位过紧)：导轮到不了第\s*\d+\s*档（(最[大小]飞轮侧)）/,
    "$1（$2）。目标 "+position.targetGear+" 档，当前实落 "+position.actualGear+" 档");
}
export function displayState<S extends {warnings:readonly Warning[]}>(state:S,position:Position):S{
  return {...state,warnings:state.warnings.map(w=>({...w,messageZh:warningText(w,position)}))};
}
