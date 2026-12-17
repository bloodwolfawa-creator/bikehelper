import type {ReactNode} from "react";
import type {ShellProps,Command} from "../u2/contract";
export type {Command};
export {measureU2 as measureU3,observeU2 as observeU3} from "../u2/layout";

export const destinations={
 find:"找零件",guide:"维修指南",tools:"整车工具",more:"更多功能",
 slots:"七槽换件",explore:"结构探索与调校",repair:"修车与保养",inspect:"安全检车",
 principle:"机械原理",utilities:"实用工具与车库",rear:"后拨指南",aid:"安全急救"
} as const;
export type Panel=keyof typeof destinations;
export const modes={explore:0,repair:1,inspect:2,principle:3,aid:4,utilities:5} as const;
export type View=Panel|null;
export interface Navigation {
 /** null leaves the bike as the sole primary view. I1/J own history and business state. */
 panel:View;
 open:(to:Panel)=>void;
 close:()=>void;
 /** Current tool body only, no second global header. */
 content?:ReactNode;
 /** Persistent extras, e.g. offline status on More. */
 settings?:ReactNode;
 tune?:()=>void;
 /** J may supply a resume label or an explanation if unavailable. */
 resume?:string;
 reason?:string;
}
export interface U3Props extends Omit<ShellProps,"initialSheet"> {shifting?:boolean;nav:Navigation;quick?:ReactNode;profile?:string;road?:boolean;switchBike?:()=>void;switchLocked?:boolean;returnLabel?:string}
