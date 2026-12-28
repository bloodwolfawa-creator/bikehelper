import {WebGLRenderer, type DataTexture, type Material} from "three";
import {panorama,type Quality} from "../../look/head/studio";

// A display outlives a single build. Keep the GPU context and studio lighting,
// never a bicycle, a gesture subscription or a simulation checkpoint.
const surfaces=new WeakMap<HTMLCanvasElement,Surface>();
export function softwareGL(renderer:WebGLRenderer){
  const gl=renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
  return !!ext&&/swiftshader|llvmpipe|software rasterizer|basic render driver/i.test(
    gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
}
export class Surface {
  private readonly gl=document.createElement("canvas");
  readonly canvas:HTMLCanvasElement;
  private renderer?:WebGLRenderer;
  private sky?:DataTexture;
  private quality?:Quality;
  // Three releases a shader when its final material goes away. Retain a
  // single set until the next bike's first draw can reuse those programs.
  private previous:Material[]=[];
  retire(list:Material[]){
    this.rendered();
    if(this.renderer)this.previous=list;
    else for(const material of list)material.dispose();
  }
  rendered(){
    if(!this.previous.length)return;
    for(const material of this.previous)material.dispose();
    this.previous=[];
  }
  constructor(cpu:()=>boolean){
    // On emulated GL the visible canvas belongs to the CPU renderer. Pick
    // this once so that observers, gestures and labels keep the same node.
    const renderer=this.acquire();
    this.canvas=softwareGL(renderer)&&cpu()?document.createElement("canvas"):this.gl;
    surfaces.set(this.gl,this);
    surfaces.set(this.canvas,this);
    this.canvas.setAttribute("aria-label","试验场整车");
  }
  static for(canvas:HTMLCanvasElement){return surfaces.get(canvas)}
  acquire(){
    return this.renderer??=new WebGLRenderer({canvas:this.gl,antialias:true,alpha:true,powerPreference:"high-performance"});
  }
  environment(quality:Quality){
    if(!this.sky||quality!==this.quality){
      this.sky?.dispose();
      this.sky=panorama(quality);this.quality=quality;
    }
    return this.sky;
  }
  dispose(){
    this.rendered();
    this.sky?.dispose();this.sky=undefined;
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer=undefined;
  }
}
