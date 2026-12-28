import {assert,sim,close} from "./sandbox-kit.mjs";
const {bearing,freeContact,freewheel:f,leafOutline,rampRadius}=sim;
let peak=0,run=0,worst=0,count=0,loss=0;
for(const outer of [false,true])for(const clearance of [0,6,15,29,40])for(const wear of [0,8,15,40]){
  for(const force of [0,.1,1,10,85,315,600,1100,1800]){
    for(let k=0;k<125;k++){
      const b=bearing(k*.0619,{force,wear,clearance,outer});
      let dx=0,dy=-force;
      b.loads.forEach((v,j)=>{
        assert(v>=0);
        const a=b.cage+j*Math.PI*2/11;
        dx+=v*Math.cos(a);dy+=v*Math.sin(a);
        const d=Math.max(0,b.x*Math.cos(a)+b.y*Math.sin(a)+(wear-clearance)/2);
        close(v,6.2*d**1.5,1e-6);
      });
      close(b.cage*b.pitchR-b.spin*b.ballR,b.innerAngle*44);
      close(b.cage*b.pitchR+b.spin*b.ballR,b.outerAngle*68);
      if(!force&&wear<=clearance)close(b.shift+b.drag,0);
      peak=Math.max(peak,Math.hypot(dx,dy));
      if(peak>.00005)throw Error(JSON.stringify({force,outer,wear,clearance,k,dx,dy}));
      run++;
    }
  }
}
// Transform the entire working flank, not just the end of the pawl,
// to the rotating ring coordinates. Include fresh, worn and slipping.
for(const torque of [0,18,82,110])for(const drive of [false,true])for(const damage of [0,10,49,62,94,100]){
  for(let i=0;i<701;i++){
    const u=freeContact(i/960,torque,damage,drive);
    const c=Math.cos(u.angle),s=Math.sin(u.angle);
    const error=Math.abs(u.transmitted-3*u.tangential*u.radius*f.mm/1000);
    assert(error<1e-8);
    if(!drive)close(u.driver,0);
    if(u.drive&&!u.slip){
      close(u.driver-u.hub,u.azimuth);
      close(u.transmitted,torque);
    }else close(u.transmitted,0);
    const q=(u.azimuth+u.hub-u.driver)/f.pitch;
    const ramp=rampRadius(q-Math.floor(q-1e-10));
    if(!u.drive&&damage===0&&Math.abs(u.radius-ramp)<1e-5)loss++;
    for(let k=1;k<leafOutline.length;k++){
      const [x,y]=leafOutline[k-1], [a,b]=leafOutline[k];
      for(let j=0;j<=8;j++){
        const tx=x+(a-x)*j/8,ty=y+(b-y)*j/8;
        const px=f.pivot+tx*c-ty*s,py=tx*s+ty*c;
        const h=(Math.atan2(py,px)+u.hub-u.driver)/f.pitch;
        const r=rampRadius(h-Math.floor(h-1e-9));
        const collision=Math.hypot(px,py)-r;
        worst=Math.max(worst,collision);
        if(collision>1e-5)throw Error(JSON.stringify({q,h,k,j,damage,drive,torque,i,collision}));
      }
    }
    count++;
  }
}
assert(loss>2500);
console.log({bearing:run,maxResidual:peak,pawl:count,contact:loss,maxInterference:worst});
