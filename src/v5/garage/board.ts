import {seat,seatModel} from "./seat";
import type {Work,Board} from "./model";
import {pressure,pressureModel,hydraulics,hydraulicModel} from "./checks";
import {link,linkModel,baggage,baggageModel} from "./safety";
import {suspension,suspensionModel} from "./suspension";
import {hub,hubModel,truing,truingModel} from "./rolling";
import {shifting,shiftingModel} from "./derailleur";
import {bearing,bearingModel} from "./bearings";
import {disc,discModel} from "./disc";
import {tube,tubeModel} from "./tyre";
import {cassette} from "./cassette";
import type {Rig} from "./rig";
import {cassetteModel,axleModel,stackModel} from "./cassetteModel";

export function setup(w:Work):Board{
  if(w.job.station==="seat")return seat(w);
  if(w.job.station==="chain")return link(w);
  if(w.job.station==="rack")return baggage(w);
  if(w.job.station==="rim")return truing(w);
  if(w.job.station==="hub")return hub(w);
  if(w.v.regulate)return pressure(w);
  if(w.v.disc===4)return hydraulics(w);
  if(w.job.station==="shock"||w.job.station==="fork")return suspension(w);
  if(w.job.station==="shift")return shifting(w);
  if(w.job.station==="headset"||w.job.station==="crank")return bearing(w);
  if(w.job.station==="disc")return disc(w);
  if(w.job.station==="tube")return tube(w);
  return cassette(w);
}
export function expose(m:Rig,w:Work,board:Board){
  build(m,w,board);
  if(!m.portrait)return;
  const n=w.v.step;
  switch(board.scene){
    case "shift":m.stack(340,847,193,535,640,913);break;
    case "disc":if(w.v.disc!==4)m.stack(316,734,220);break;
    case "rim":m.stack(288,731,219);break;
    case "tube":if(!w.v.regulate&&w.v.injury!==3&&n>=3&&n<=8)m.stack(271,718,230,535,591,982);break;
    case "headset":case "crank":m.stack(329,783,216,525,643,932);break;
    case "chain":m.stack(269,709,207);break;
    case "hub":m.stack(337,766,200,541,588,895);break;
    case "rack":m.fit(838,636);break;
  }
}
function build(m:Rig,w:Work,board:Board){
  switch(board.scene){
    case "seat":return seatModel(m,w);
    case "chain":return linkModel(m,w);
    case "rack":return baggageModel(m,w);
    case "rim":return truingModel(m,w);
    case "hub":return hubModel(m,w);
    case "shock":case "fork":return suspensionModel(m,w);
    case "shift":return shiftingModel(m,w);
    case "crank":case "headset":return bearingModel(m,w);
    case "disc":return w.v.disc===4?hydraulicModel(m,w):discModel(m,w);
    case "tube":return w.v.regulate?pressureModel(m,w):tubeModel(m,w);
    case "axle":return axleModel(m,w);
    case "stack":return stackModel(m,w);
    case "cassette":return cassetteModel(m,w);
  }
}
