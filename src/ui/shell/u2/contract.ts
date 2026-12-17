import type {ReactNode} from "react";
import type {AssemblyPart} from "../../../data/assembly";
import type {U1LayoutReport} from "../measure";

export type Sheet="find"|"tools";
export type Command=
 | {type:"home"|"aid"|"whole"|"view"|"pause"|"guide"|"resume"|"retry"|"reset"}
 | {type:"pick";id:string}
 | {type:"play";backwards:boolean}
 | {type:"seek";progress:number}
 | {type:"level";level:"local"|"part"};
export interface ShellProps {
  parts:readonly AssemblyPart[];
  selected:string;
  level:"assembly"|"local"|"part";
  progress:number;
  playing:boolean;
  backwards:boolean;
  manual:boolean;
  loading?:boolean;
  error?:string;
  notice:ReactNode;
  explanation?:ReactNode;
  tools:ReactNode;
  canvas:ReactNode;
  initialSheet?:Sheet;
  /** Only the route owner validates and restores this state. */
  context?:{step:number;total:number;name:string};
  guideAvailable?:boolean;
  unavailable?:string;
  send:(event:Command)=>void;
  onLayout?:(report:U1LayoutReport)=>void;
}