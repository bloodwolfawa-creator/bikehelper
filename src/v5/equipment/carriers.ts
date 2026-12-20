import {Detail,bottle,ink,gun,tape,rubber,alloy,sides} from "./hardware";

// Front packs ride on the fork lower rather than the spinning hub. The two
// bands have different lengths because the fork tapers above the axle.
export function forkPack(p:Detail,side:number,id:string,c:string,fill:number,road:boolean){
  const dry=id==="dry",z=(road?.281:.32)*side;
  const foot=(road?.134:.165)*side;
  p.round(gun,[.007,.182,foot-z],[.119,.421,.031],.014);
  for(const y of [.046,.309]){
    p.ring(ink,[.008,y,foot-z],road?.046:.064,.012,"y");
    p.pin(gun,.022,[.007,y,foot-z],[0,y,-.073*side]);
    p.lug([.04,y,foot-z],side);
  }
  p.round(ink,[.003,-.012,-side*.033],[.168,.036,.165],.012);
  p.round(ink,[0,.195,-side*.102],[.132,.405,.033],.014);
  if(!dry){
    bottle(p,id==="large",false,c,fill);
    for(const y of [.076,.239])p.ring(gun,[0,y,0],.091,.01,"y");
    return;
  }
  const h=.406+.101*fill;
  p.loft(c,[0,.072,.081],[.024,.116,.114],[h-.105,.117,.114],[h-.042,.142,.058],[h,.131,.037]);
  p.round(rubber,[0,h,0],[.298,.068,.079],.027);
  for(const y of [.071,.266]){
    p.pin(ink,.12,[0,y-.018,0],[0,y+.018,0],16);
    p.strap([0,y,.123*side],side);
  }
  p.round(tape,[0,.166,side*.114],[.087,.039,.012],.006);
}

export function rearPouch(p:Detail,long:boolean,c:string,fill:number){
  // A detachable rail below the rear reflector accepts the saddle straps.
  const w=long?.267:.169,h=long?.212:.146,z=(long?.292:.212)+.021*fill;
  p.pin(gun,.016,[.005,-.004,-.139],[.005,-.004,.139]);
  for(const k of sides){
    p.line(ink,.014,[.024,.002,.132*k],[-.075,.004,.091*k],[-.128,-.034,.08*k]);
    p.round(ink,[-w*.55,-h*.49,k*z*.507],[w*.82,.035,.016],.007);
  }
  p.round(c,[-w*.53,-h*.52,0],[w,h,z],.046,-.033);
  p.round(ink,[-w,-h*.5,0],[.069,h+.008,z+.019],.031);
  for(const k of sides)p.round(ink,[-w*.347,-h*.504,k*z*.49],[.033,h+.01,.035],.008);
}

export function frontBasket(p:Detail,c:string,fill:number,aero:boolean,wide:boolean){
  const w=.441,d=wide?.682:.547,h=.304;
  const z=aero?.262:.145;
  for(const k of sides){
    p.ring(gun,[0,0,z*k],.043,.009);
    p.line(ink,.017,[0,.012,z*k],[.094,-.021,z*k],[.11,-.332,k*d*.391],[.48,-.332,k*d*.391]);
    p.round(gun,[.11,-.094,z*k],[.052,.087,.051],.014);
  }
  p.round(ink,[.306,-.318,0],[w,.041,d],.014);
  const at=(x:number,y:number,z:number):[number,number,number]=>[.306+x*(w*.5+.045*y),-.314+y*h,z*(d*.5+.028*y)];
  for(const k of sides){
    for(const y of [0,.81,1]){
      p.pin(ink,.011,at(-1,y,k),at(1,y,k));
      p.pin(ink,.011,at(k,y,-1),at(k,y,1));
    }
    for(let j=0;j<=9;j++){
      const u=j/4.5-1;
      p.pin(gun,.0055,at(u,0,k),at(u,1,k));
      if(j>0&&j<9)p.pin(gun,.0055,at(k,0,u),at(k,1,u));
    }
  }
  p.round(alloy,[.565,-.098,0],[.031,.062,.177],.009);
  if(fill){
    p.round(c,[.3,-.286+fill*.123,0],[.332,.245*fill,d*.8],.024);
    p.round(tape,[.301,-.28+fill*.245,0],[.058,.015,d*.79],.005);
  }
}
