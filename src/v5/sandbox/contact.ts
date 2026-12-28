export type Feel="free"|"turn"|"resist"|"hit"|"slip"|"spin"|"flow"|"loose"|"measure"|"seat"|"press";
export type Result={feel:Feel;message:string;detail?:string;fault?:boolean;part?:string};
export const report=(message:string,feel:Feel="free",part?:string):Result=>({feel,message,part});
export const fault=(message:string,detail?:string,feel:Feel="resist"):Result=>({fault:true,message,detail,feel});
export type Stroke={amount:number;action?:"use"|"lift"|"install"|"shake"|"slide"|"rail"|"remote";source?:string;spoke?:number};
