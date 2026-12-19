import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import type {Frame} from "../physics";

// Bar-local geometry, including the mount. Reuse one small GPU texture
// for the LCD. Replays and the A/B bike use the same frame as the HUD.
export class CycleComputer {
  private root=new T.Group();
  private panel=document.createElement("canvas");
  private lcd:T.CanvasTexture;
  private ctx:CanvasRenderingContext2D;
  private last="";
  constructor(scene:T.Scene){
    const group=this.root;
    group.name="V5 / handlebar computer";
    group.matrixAutoUpdate=false;
    const parts:T.BufferGeometry[]=[];
    const body=(g:T.BufferGeometry,shade:number)=>{
      const v=new T.Color(shade),geom=g.index?g.toNonIndexed():g;
      const rgb=new Float32Array(geom.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)v.toArray(rgb,i);
      geom.setAttribute("color",new T.BufferAttribute(rgb,3));
      parts.push(geom);
    };
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,r:number,c:number)=>
      body(new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z),c);
    const ink=0x142331,alloy=0x3d5261;
    body(new T.TorusGeometry(.047,.009,8,24).translate(0,0,-.106),alloy);
    box(.098,0,-.106,.198,.024,.031,.007,ink);
    box(.19,0,-.049,.038,.029,.128,.008,ink);
    body(new T.CylinderGeometry(.045,.04,.044,24).translate(.19,.018,0),alloy);
    // The upper edge is tipped away from the rider.
    const origin=new T.Vector3(.19,.078,0),tilt=.356;
    const count=parts.length;
    box(0,0,0,.236,.049,.158,.021,ink);
    box(0,.017,0,.231,.021,.153,.011,alloy);
    box(0,.024,0,.223,.018,.147,.009,0x0a161f);
    for(const side of [-1,1])for(const x of [-.041,.039])
      box(x,0,side*.079,.037,.014,.01,.004,side>0&&x>0?0xf58b42:alloy);
    for(let i=0;i<3;i++)box(-.103,.033,.012*(i-1),.005,.002,.007,.0008,0x76b1a5);
    for(const g of parts.slice(count))g.rotateZ(tilt).translate(...origin.toArray());
    const casing=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.31}));
    parts.forEach(g=>g.dispose());
    casing.castShadow=true;group.add(casing);
    this.panel.width=176;this.panel.height=256;
    this.ctx=this.panel.getContext("2d")!;
    this.lcd=new T.CanvasTexture(this.panel);
    this.lcd.colorSpace=T.SRGBColorSpace;
    const screen=new T.Mesh(new T.PlaneGeometry(.129,.188),
      new T.MeshBasicMaterial({map:this.lcd,toneMapped:false}));
    screen.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(0,0,1),new T.Vector3(Math.cos(tilt),Math.sin(tilt),0),new T.Vector3(-Math.sin(tilt),Math.cos(tilt),0)));
    screen.position.set(0,.0338,0).applyAxisAngle(new T.Vector3(0,0,1),tilt).add(origin);
    group.add(screen);scene.add(group);
  }
  update(bar:T.Matrix4|undefined,f:Frame,near:boolean){
    this.root.visible=!!bar;
    if(!bar)return;
    this.root.matrix.copy(bar);this.root.matrixWorldNeedsUpdate=true;
    const cadence=Math.round(f.rpm),speed=(f.v*3.6).toFixed(1);
    const key=[speed,cadence,f.ring,f.cog].join("/");
    if(this.last&&(this.last===key||!near))return;
    this.last=key;
    const g=this.ctx;
    g.fillStyle="#112634";g.fillRect(0,0,176,256);
    const label=(text:string,x:number,y:number,size:number,color:string)=>{
      g.fillStyle=color;g.font="bold "+size+"px Arial";g.textAlign="center";g.fillText(text,x,y);
    };
    g.fillStyle="#eef8f0";g.fillRect(0,0,176,133);
    label("KM/H",88,30,22,"#126f6b");
    label(speed,88,101,speed.length>4?56:74,"#102836");
    g.fillStyle="#22b497";g.fillRect(0,119,Math.min(176,f.v*10),14);
    label("RPM",88,163,21,"#86d9ca");
    label(String(cadence),88,211,53,"#fff");
    label(f.ring+" / "+f.cog,88,245,24,"#ffbb70");
    this.lcd.needsUpdate=true;
  }
  dispose(){
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});
    this.lcd.dispose();
  }
}
