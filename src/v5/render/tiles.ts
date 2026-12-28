type Exported={
  memory:WebAssembly.Memory;
  draw:(view:number,commands:number,count:number)=>void;
};
type Region=[number,number,number,number];
type Update=[number,Uint8Array];
type Frame={
  view:number;commands:number;world:number;memory:number;
  bytes:Update[];w:number;h:number;count:number;area?:Region;
};
type Reply={area:Region;pixels:Uint8ClampedArray;vertices:number;triangles:number;objects:number};

// The worker owns only the compiled code, a copy of the draw resources
// and a small output tile. Mechanical state never leaves the main thread.
// A blob keeps file:// installs self contained and works without COOP/COEP.
function renderer(){
  let k:Exported,lastBuffer=0,lastSize=0,tick=0;
  self.onmessage=(event:MessageEvent<WebAssembly.Module|Frame>)=>{
    const f=event.data;
    if(f instanceof WebAssembly.Module){
      k=new WebAssembly.Instance(f).exports as unknown as Exported;
      self.postMessage(null);return;
    }
    const {view,commands,world,memory,bytes,w,h,count,area}=f;
    const [x,y,right,bottom]=area!,width=right-x,height=bottom-y,n=width*height;
    const more=memory+n*8-k.memory.buffer.byteLength;
    if(more>0)k.memory.grow(Math.ceil(more/65536));
    const raw=k.memory.buffer,heap=new Uint8Array(raw);
    for(const [p,data] of bytes)heap.set(data,p);
    const floats=new Float32Array(raw,view,32),ints=new Uint32Array(raw,view,32);
    // Off-axis subfrusta, retaining the exact depth, field of view and
    // sample centres of the full viewport. No compositing seams or overlap.
    for(let i=0;i<16;i+=4){
      floats[i]=(w/width)*floats[i]+((w-2*x)/width-1)*floats[i+3];
      floats[i+1]=(h/height)*floats[i+1]+(1-(h-2*y)/height)*floats[i+3];
    }
    ints[20]=width;ints[21]=height;ints[22]=memory;ints[23]=memory+n*4;
    if(lastBuffer!==ints[24]||lastSize!==memory){
      heap.fill(0,ints[24],memory);lastBuffer=ints[24];lastSize=memory;
    }
    if(ints[30]){
      const sky=new Float32Array(raw,world,48);
      sky[33]+=y*sky[34];
    }
    ints[25]=tick;
    k.draw(view,commands,count);
    tick=ints[25];
    const pixels=new Uint8ClampedArray(raw,memory,n*4).slice();
    self.postMessage({area,pixels,vertices:ints[27],triangles:ints[26],objects:ints[28]},
      {transfer:[pixels.buffer]});
  };
}

export class Tiles{
  private threads:Worker[]=[];
  private active?:{finish:(pixels?:Reply[])=>void;out:Reply[]};
  private loaded=0;
  private disabled=false;
  private timer=0;
  private script="";
  private end=0;
  private revision=-1;
  private changes=new Map<number,number>();
  private launch(module:WebAssembly.Module){
    const text="("+renderer.toString()+")()";
    this.script=URL.createObjectURL(new Blob([text],{type:"text/javascript"}));
    for(let i=0;i<4;i++){
      const worker=new Worker(this.script,{name:"BikeHelper "+i});
      this.threads.push(worker);
      worker.onmessage=(e:MessageEvent<Reply|null>)=>{
        if(!e.data){
          if(++this.loaded===4)URL.revokeObjectURL(this.script);
          return;
        }
        const a=this.active;
        if(!a)return;
        a.out.push(e.data);
        if(a.out.length===4){
          this.active=undefined;clearTimeout(this.timer);a.finish(a.out);
        }
      };
      const fail=(event:Event)=>{event.preventDefault();this.fail()};
      worker.onmessageerror=fail;worker.onerror=fail;
      worker.postMessage(module);
    }
  }
  change(address:number,bytes:number){
    if(!this.disabled&&this.end>address)this.changes.set(address,bytes);
  }
  private suitable(end:number){
    const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory;
    return navigator.hardwareConcurrency>=6&&(!memory||memory>=6)&&end<=44*1024*1024;
  }
  warm(module:WebAssembly.Module,end:number){
    if(this.disabled||this.threads.length||!this.suitable(end))return;
    try{this.launch(module)}catch{this.fail()}
  }
  paint(heap:ArrayBuffer,f:Omit<Frame,"bytes"|"area">,
        end:number,step:number,revision:number,finish:(pixels?:Reply[])=>void){
    if(this.disabled||this.active||this.loaded!==4||!this.suitable(end))return false;
    const {w,h,world,commands,view,count}=f;
    try{
      const bytes:Update[]=[];
      const copy=(address:number,length:number)=>bytes.push([address,new Uint8Array(heap,address,length).slice()]);
      copy(view,128);
      if(this.revision!==revision){
        copy(commands,step*4*count);
        this.revision=revision;
      }
      if(this.end<end){
        const start=this.end||world;
        copy(start,end-start);
      }
      if(this.end)copy(world,192);
      for(const [address,length] of this.changes)copy(address,length);
      this.end=end;this.changes.clear();
      this.active={finish,out:[]};
      this.timer=window.setTimeout(()=>this.fail(),1600);
      const half=w>>1,mid=h>>1;
      for(let i=0;i<4;i++){
        const area:Region=[i&1?half:0,i&2?mid:0,i&1?w:half,i&2?h:mid];
        this.threads[i].postMessage({...f,area,bytes});
      }
      return true;
    }catch{this.active=undefined;this.fail();return false}
  }
  private fail(){
    const frame=this.active;
    this.dispose();
    frame?.finish();
  }
  dispose(){
    this.active=undefined;this.disabled=true;
    clearTimeout(this.timer);
    this.threads.forEach(w=>w.terminate());this.threads.length=0;
    if(this.script)URL.revokeObjectURL(this.script);
  }
}
