import {Detail,type XYZ,ink,rubber,gun,alloy,tape,sides,orange} from "./hardware";

// Carrier datum is the centre of the rack deck, Y up, +Z drive side.
export function carrier(p:Detail,beam:boolean,height:number,post:XYZ,qr:boolean,swing=0){
  for(const k of sides){
    const z=.157*k;
    p.line(ink,.017,[-.47,0,0],[-.464,0,z*.885],[-.413,0,z],[.29,0,z],[.333,0,z*.86],[.336,0,0]);
    p.pin(gun,.012,[-.463,-.041,z],[.33,-.041,z]);
    if(beam){
      p.pin(gun,.022,[-.18,-.062,z],[post[0],post[1],.036*k]);
      p.pin(ink,.024,[.29,-.041,z],[post[0],post[1],.046*k]);
      p.lug([post[0],post[1],.042*k],k);
      continue;
    }
    const foot:XYZ=[swing+(swing?0:.01),-height+(swing?0:.061),(qr?.186:.204)*k];
    p.pin(ink,.018,foot,[-.398,-.033,z]);
    p.pin(ink,.019,foot,[.207,-.029,z]);
    p.line(ink,.014,[-.408,-.015,z],[-.418,-.48,z*1.18],[-.364,-.563,z*1.18],[.10,-.563,z*1.18]);
    p.pin(gun,.015,[-.422,-.135,z],[.23,-.135,z]);
    p.lug(foot,k);p.lug([-.417,-.137,z],k);
    if(swing){
      // Both tie points are on the moving part of the Horst linkage.
      // Never bridge a suspension pivot with a rigid stay.
      const clamp:XYZ=[swing+.242,-height+.094,.167*k];
      p.pin(alloy,.024,foot,[swing,-height,.148*k]);
      p.pin(ink,.018,[.255,-.034,z],clamp);
      p.pin(gun,.016,foot,clamp);
      p.round(gun,clamp,[.086,.051,.065],.012,.49);
      p.lug(clamp,k);
    }else{
      p.pin(gun,.012,[.238,-.017,z],[post[0],post[1],.062*k]);
      p.lug([post[0],post[1],.054*k],k);
    }
  }
  if(beam)p.ring(gun,post,.064,.018,"y");
  for(let j=0;j<5;j++)p.pin(gun,.014,[-.35+.144*j,-.006,-.155],[-.35+.144*j,-.006,.155]);
  p.round(gun,[-.462,-.049,0],[.033,.091,.17],.012);
  p.round(orange,[-.484,-.049,0],[.02,.052,.15],.009);
}
export function pannier(p:Detail,side:number,large:boolean,color:string,fill:number){
  const w=large?.663:.53,h=large?.722:.578,d=(large?.31:.232)+.063*fill;
  const z=(.177+d*.5)*side,face=(.18+d)*side;
  const y=-h*.5-.058,x=-.17;
  p.round(ink,[x,y,z],[w+.018,h+.022,d],.072);
  p.round(color,[x,y+.017,z+side*.022],[w,h,d],.068);
  p.round(rubber,[x,y-h*.418,z+.019*side],[w+.008,h*.185,d+.021],.046);
  p.round(color,[x,-.102,z],[w+.01,.17,d+.058],.052);
  p.round(gun,[x,-.029,z],[w+.015,.074,d+.015],.031);
  p.line(ink,.019,[x-.112,-.042,z],[x-.091,.031,z],[x+.091,.031,z],[x+.112,-.042,z]);
  for(const k of sides){
    const a=x+k*w*.307;
    p.round(ink,[a,-.127,face+.026*side],[.052,.246,.026],.011);
    p.strap([a,-.165,face+.048*side],side);
    p.round(ink,[a,-.123,side*.17],[.091,.082,.059],.01);
    p.pin(gun,.008,[a,-.254,face+.021*side],[a,y-h*.21,face+.021*side]);
  }
  p.round(tape,[x,y-h*.269,face+.024*side],[w*.79,.036,.011],.005);
  p.round(rubber,[x,y-.033,face+.022*side],[.155,.093,.012],.008);
  p.round(tape,[x-.029,y-.033,face+.033*side],[.016,.058,.008],.004,-.6);
  p.round(tape,[x+.011,y-.033,face+.033*side],[.016,.058,.008],.004,-.6);
}
export function trunk(p:Detail,basket:boolean,color:string,fill:number){
  const w=basket?.757:.684,h=basket?.444:.291+.122*fill,d=basket?.548:.369;
  p.round(ink,[-.097,.044,0],[w,.069,d],.028);
  if(basket){
    for(const k of sides){
      for(const y of [.119,h-.041,h]) {
        const inset=(h-y)*.096;
        p.pin(ink,.012,[-.09-w*.5+inset,y,k*(d*.5-inset)],[-.09+w*.5-inset,y,k*(d*.5-inset)]);
        p.pin(ink,.012,[-.09+k*(w*.5-inset),y,-d*.5+inset],[-.09+k*(w*.5-inset),y,d*.5-inset]);
      }
      for(let i=0;i<=10;i++)p.pin(gun,.006,[-.09+(i-5)*(w-.078)/10,.068,(d*.5-.039)*k],[-.09+(i-5)*w/10,h,k*d*.5]);
      for(let i=1;i<=6;i++)p.pin(gun,.006,[-.09+k*(w*.5-.039),.068,(i/7-.5)*(d-.078)],[-.09+k*w*.5,h,(i/7-.5)*d]);
    }
    if(fill>0){
      p.round(color,[-.185,.089+.195*fill,0],[.399,.39*fill,.395],.038);
      p.round(tape,[-.185,.095+.39*fill,0],[.058,.027,.391],.012);
      if(fill>.2)p.round("#e6bc7c",[.109,.083+.226*fill,.03],[.145,.452*fill,.31],.023,-.07);
    }
    return;
  }
  p.round(color,[-.097,h*.5+.06,0],[w,h,d],.042);
  p.round(gun,[-.097,h+.032,0],[w+.01,.084,d+.019],.035);
  for(const k of sides){
    p.round(ink,[-.097+.207*k,h*.5+.064,0],[.039,h+.039,d+.019],.015);
    p.strap([-.302,h*.64,k*(d*.5+.016)],k);
    p.round(tape,[-.087,h*.44,k*(d*.5+.013)],[.308,.024,.01],.004);
  }
  p.line(ink,.014,[-.214,h+.06,0],[-.197,h+.119,0],[-.027,h+.119,0],[.02,h+.06,0]);
}

export function seatBag(p:Detail,long:boolean,color:string,fill:number,suspended:boolean){
  if(suspended){
    // A wide, shallow roll tucked between the rails and the rising rear
    // tyre. Keep its underside and lamp clear even at the lowest saddle.
    const depth=(long?.277:.195)+fill*.023;
    if(long){
      p.round(color,[-.407,-.06,0],[.243,.1,depth+.011],.039,.03);
      p.round(ink,[-.507,-.055,0],[.068,.107,depth+.021],.021);
      p.round(ink,[-.38,-.061,0],[.035,.111,depth+.021],.013);
    }
    p.round(color,[-.166,-.067,0],[.264,.085,depth],.032,.029);
    p.round(ink,[-.285,-.067,0],[.049,.094,depth+.012],.016);
    for(const k of sides){
      const z=(depth*.5+.004)*k;
      p.line(ink,.009,[-.065,.003,k*.05],[-.076,-.039,z],[-.082,-.098,z],[-.082,-.114,0]);
      p.round(tape,[-.188,-.07,z],[.104,.018,.008],.003,.03);
      p.pin(gun,.008,[-.229,-.002,k*.052],[-.236,-.051,z]);
      p.round(ink,[-.236,-.064,z],[.022,.08,.011],.004);
    }
    return;
  }
  const w=long?.573+.105*fill:.312,h=long?.245:.169,d=long?.271:.165;
  p.panel(color,[[.012,-.113],[-w,-.031],[-w-.036,-h+.028],[-.089,-.118-h*.72]],d);
  for(const k of sides){
    p.line(ink,.016,[-.04,-.055,k*.062],[-.04,-.12,k*d*.51],[-.125,-.11-h*.776,k*d*.49],[-.142,-.118-h*.76,0]);
    p.pin(gun,.008,[-.053,-.127,k*d*.504],[-w,-.055,k*d*.504]);
    p.strap([-.088,-.182,k*d*.512],k);
    p.round(tape,[-w*.722,-.135,k*d*.507],[.114,.023,.009],.004,-.14);
  }
  p.round(ink,[-w-.014,-h*.5-.015,0],[.077,h,.028+d],.032,-.119);
}
export function handleBag(p:Detail,roll:boolean,color:string,fill:number,wide:boolean,offset=false){
  if(offset){
    for(const k of sides){
      p.ring(gun,[0,.047,k*.264],.044,.011);
      p.line(gun,.017,[0,.05,k*.264],[.095,.022,k*.264],[.159,-.147,k*.152]);
    }
  }
  const d=roll?(wide?.786:.552):.494,h=.283+fill*.077;
  const x=.206;
  if(roll){
    p.pin(color,h*.5,[x,-.201,-d/2],[x,-.201,d/2],26);
    for(const k of sides){
      p.pin(gun,h*.485,[x,-.201,d*.498*k],[x,-.201,(d*.5+.03)*k],22);
      p.round(ink,[x,-.201,(d*.5+.036)*k],[.068,.216,.03],.015);
      p.ring(ink,[x,-.201,.16*k],h/2,.014);
    }
  }else{
    p.round(color,[x,-.195,0],[.332,h,d],.045);
    p.round(ink,[x,-.051,0],[.358,.083,d+.027],.033);
    p.round(tape,[.378,-.203,0],[.012,.039,d*.74],.005);
  }
  for(const k of sides){
    if(!offset){p.ring(ink,[0,0,.139*k],.043,.015);
      p.pin(gun,.022,[0,0,.139*k],[.129,-.102,.16*k])}
    p.round(ink,[.352,-.135,.16*k],[.044,.076,.054],.011);
  }
}
export function tubeBag(p:Detail,top:boolean,large:boolean,color:string,fill:number){
  const w=top?(large?.514:.33):large?.768:.418;
  const h=(top?.151:large?.269:.185)+fill*.037,d=top?.114:.142,sign=top?1:-1;
  p.panel(color,[[0,0],[-w,0],[-w+.024,h*sign],[-.193,h*sign],[-.043,.047*sign]],d);
  for(const k of sides){
    p.pin(ink,.009,[-w+.025,.027*sign,k*d*.506],[-.028,.027*sign,k*d*.506]);
    p.round(tape,[-w+.114,.082*sign,k*d*.51],[.115,.022,.008],.004);
    p.box(gun,[-w+.058,.051*sign,d*.564*k],[.029,.049,.018]);
  }
  for(const x of [-w+.052,-.082])p.round(ink,[x,-.042*sign,0],[.044,.193,d+.02],.019);
}
