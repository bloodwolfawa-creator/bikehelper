import type {Vector3} from "three";

type Point={x:number;y:number};
type Pin=Point & {node:HTMLElement;w:number;h:number;dx:number;dy:number;mx:number;my:number;topAt:(x:number)=>number};

// Project the complete set before arranging any captions. A label should
// cover neither another label nor a contact point still waiting its turn.
export function marker(node:HTMLElement,ndc:Vector3,w:number,h:number,pins:Pin[],dx:number,dy:number,
  mx:number,my:number,topAt:(x:number)=>number){
  const x=(ndc.x+1)*w/2,y=(1-ndc.y)*h/2;
  node.hidden=!(x>=0&&x<=w&&y>=0&&y<=h&&Math.abs(ndc.z)<=1);
  if(!node.hidden)pins.push({node,x,y,w,h,dx,dy,mx,my,topAt});
}
export type Markers=Pin[];
const clip=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const rows=[0,-1,1,-2,2,-3,3,-4,4,-5,5];
const cols=[0,-1,1,-2,2,-3,3];
type Leader=Point & {ax:number;ay:number;mx:number;my:number};
// The label box and the two leader segments share the same displayed
// projection. Test both directions to avoid running through earlier text.
function crosses(x:number,y:number,dx:number,dy:number,cx:number,cy:number,rx:number,ry:number){
  const vx=dx/rx,vy=dy/ry,u=(cx-x)/rx,v=(cy-y)/ry;
  const t=clip((u*vx+v*vy)/(vx*vx+vy*vy||1),0,1);
  return Math.abs(u-t*vx)<1&&Math.abs(v-t*vy)<1;
}
export type Occupied={left:number;right:number;top:number;bottom:number};
export function arrange(pins:Markers,controls:Occupied[]=[]){
  const placed:Leader[]=[];
  for(const {node,x,y,w,h,dx,dy,mx,my,topAt} of pins){
    let px=0,py=0,best=Infinity;
    const goal=x+dx;
    scan:for(const col of cols)for(const row of rows){
      const a=clip(goal+col*mx*2,mx,w-mx);
      const b=clip(y+dy+row*my*2,topAt(a),h-my);
      let cost=Math.hypot(a-goal,b-y-dy);
      if(cost>=best)continue;
      if(controls.some(c=>a+mx>c.left&&a-mx<c.right&&b+my>c.top&&b-my<c.bottom))cost+=20000;
      if(placed.some(c=>Math.abs(c.x-a)<mx+c.mx-.1&&Math.abs(c.y-b)<my+c.my-.1))cost+=10000;
      if(pins.some(c=>Math.abs(c.x-a)<mx+6&&Math.abs(c.y-b)<my+6))cost+=1200;
      if(cost<best&&placed.some(c=>
        crosses(x,y,a-x,b-y,c.x,c.y,c.mx,c.my)||
        crosses(c.ax,c.ay,c.x-c.ax,c.y-c.ay,a,b,mx,my)))cost+=135;
      // The interaction target stays fixed at the projection. Only the
      // label is displaced, including during a pinch or camera-only paint.
      if(cost<best){best=cost;px=a;py=b}
      if(best<.01)break scan;
    }
    placed.push({x:px,y:py,ax:x,ay:y,mx,my});
    node.style.left=px+"px";node.style.top=py+"px";
    const dist=Math.hypot(px-x,py-y);
    const lead=Math.min(mx*.78*dist/Math.max(.1,Math.abs(px-x)),my*.77*dist/Math.max(.1,Math.abs(py-y)));
    node.style.setProperty("--lead",lead+"px");
    node.style.setProperty("--d",dist+"px");
    node.style.setProperty("--a",Math.atan2(y-py,x-px)+"rad");
    node.dataset.anchorX=String(x);node.dataset.anchorY=String(y);
  }
}
