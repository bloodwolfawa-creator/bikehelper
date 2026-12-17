import { BARREL_RANGE, BARREL_TRIM, B_GAP_GREEN, B_GAP_RANGE, LAST_GEAR, WIND_FAULT, viewOf } from "../../engine/simulators/drivetrainTuner";

// Workbench indices start at the smallest cog. Mounted rows run from the
// largest down and stop early on the 26T ring. Measure each limit from
// its own end so that a stock L screw also permits all twelve sprockets.
export function rearResponse(params:Record<string,number>, speeds:number, row:number, roadCassette?:number) {
  const read=(key:string,defaultValue:number)=>Number.isFinite(params[key])?params[key]:defaultValue;
  const last=speeds-1, selected=last-row;
  const high=read("highLimit",0), low=last+(read("lowLimit",LAST_GEAR)-LAST_GEAR);
  const loose=read("cableClamped",1)<.5;
  const wound=loose && read("shiftInput",0)>=WIND_FAULT;
  const barrel=Math.max(BARREL_RANGE[0],Math.min(BARREL_RANGE[1],read("barrelTurns",0)));
  const trim=loose?0:barrel*BARREL_TRIM;
  const gap=Math.max(B_GAP_RANGE[0],Math.min(B_GAP_RANGE[1],read("bGapMm",9)));
  const [minGap,maxGap]=B_GAP_GREEN;
  const gapError=gap<minGap?gap-minGap:gap>maxGap?gap-maxGap:0;
  const crossed=high>low;
  const pull=selected+trim;
  const index=loose || pull<=0?high:Math.min(low,Math.max(high,pull));
  const seat=Math.max(0,Math.min(last,Math.round(index)));
  const reachedH=selected===0 || loose, reachedL=selected===last && !loose;
  const overrun=reachedH && high<-.35 || reachedL && low>last+.35;
  const blocked=seat!==selected || crossed;
  const off=Math.abs(trim)>=.5*BARREL_TRIM;
  const fault=crossed?"H / L 限位相抵":wound?"指拨卷线":loose?"夹线未锁紧":
    high>.05?"H 限位过紧":low<last-.05?"L 限位过紧":
    high<-.35?"H 限位过松":low>last+.35?"L 限位过松":
    off?(trim>0?"微调过紧":"微调过松"):gapError<0?"B 间距过小":gapError>0?"B 间距过大":"";
  const bound=selected<high-.05 || selected>low+.05;
  const delay=1+Math.min(1.5,(off ? .35+Math.abs(trim)*1.6 : 0)+Math.abs(gapError)*.25+(bound ? .35 : 0));
  const skip=overrun || Math.abs(trim)>=BARREL_TRIM || Math.abs(gapError)>=1 ||
    bound && Math.abs(index-seat)>=.25;
  // The road cage closes its loop through the entire bench screw travel.
  // The MTB cage would run out of travel on a 36T/51T shift. Apply a
  // fraction of its excess angle while keeping the full timing penalty.
  const angle=roadCassette ? (gap===9 ? 0 : viewOf({_road:1,_roadCassette:roadCassette,bGapMm:gap}).bAngle)
    : gapError ? .2*(viewOf({bGapMm:gap}).bAngle-viewOf({bGapMm:gap-gapError}).bAngle) : 0;
  return {row:crossed?undefined:last-seat,fault,delay,skip,angle,trim:off?trim:0,
    side:overrun?(reachedH ? .004 : -.004):-trim*.008,
    blocked:loose?"指拨空行程":blocked?"换挡不到位":"",
    clash:gapError<0};
}
