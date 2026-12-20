import { CanvasTexture, Color, Vector2, type MeshStandardMaterial, type Vector3 } from "three";
import { roadTubeEnd } from "../../assets/systems/frame/road";
import { BB, HEAD, RIM, TIRE, mm } from "../../engine/frameDatums";
import { palette } from "../../engine/geometry";

export type Surface = "enamel" | "downtube" | "bakedFrame" | "lower" | "bakedFork" | "rigid" | "rim";

/** Small coverage mask generated from local system type. No external decals,
 * model UV edits, downloaded images or additional draw calls. */
export function wordmark() {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "white";
  ctx.font = "italic 900 124px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BIKEHELPER", 512, 108, 950);
  const texture = new CanvasTexture(canvas);
  texture.name = "BikeHelper / down tube";
  return texture;
}

// A tyre sidewall print in wheel-local coordinates. The same draw rotates
// and deforms with the casing, with no added geometry at the contact patch.
export function sidewall(road:boolean,width:number,small:boolean){
  if(typeof document==="undefined")return;
  const canvas=document.createElement("canvas");
  canvas.width=1024;canvas.height=144;
  const g=canvas.getContext("2d");
  if(!g)return;
  const ink=road?"#202936":"#e8e4cd";
  g.fillStyle=ink;g.font="italic 900 104px Arial";g.textAlign="left";
  g.fillText(road?"VELOCE":"RIDGE",75,110,494);
  g.fillStyle=road?"#af4222":"#ff9b47";
  for(let i=0;i<3;i++){
    g.beginPath();g.moveTo(587+28*i,108);g.lineTo(607+28*i,108);
    g.lineTo(638+28*i,37);g.lineTo(618+28*i,37);g.fill();
  }
  g.fillStyle=ink;g.font="bold 59px Arial";
  g.fillText(road?"700 × "+width:small?"27.5  TRAIL":"29  TRAIL",703,94,277);
  const texture=new CanvasTexture(canvas);texture.colorSpace="srgb";
  const radius=road?RIM+mm(width*.451):small?(TIRE+.058)*27.5/29-.058:TIRE;
  const size=road?mm(width*.471):.044;
  return {texture,radius,size};
}
export function letterTyre(mat:MeshStandardMaterial,mark:NonNullable<ReturnType<typeof sidewall>>){
  mat.customProgramCacheKey=()=>"bikehelper/sidewall/1";
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tyreBadge={value:mark.texture};
    shader.uniforms.tyreData={value:new Vector2(mark.radius,mark.size)};
    shader.vertexShader="varying vec3 casingRest;\n"+
      shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n casingRest=position;");
    shader.fragmentShader=`
      varying vec3 casingRest;
      uniform sampler2D tyreBadge;
      uniform vec2 tyreData;
    `+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float t=atan(casingRest.y,casingRest.x)+.38;
      float r=(length(casingRest.xy)-tyreData.x)/tyreData.y;
      float u=(fract(t/3.14159265)-.5)*3.14159265*tyreData.x/(tyreData.y*7.1);
      vec2 uvMark=vec2(-sign(casingRest.z)*u,r)+.5;
      vec4 printInk=texture2D(tyreBadge,uvMark);
      float stipple=.5+.5*cos(t*560.+r*3.);
      float area=1.-smoothstep(.03,.135,fwidth(t));
      diffuseColor.rgb*=.94+.10*stipple*area;
      diffuseColor.rgb=mix(diffuseColor.rgb,printInk.rgb,printInk.a*.91);
      float ridge=abs(abs(r)-.811);
      diffuseColor.rgb*=1.+.32*(1.-smoothstep(.025,.082,ridge))*area;
    `);
  };
}
const axis = new Vector2(HEAD[0] - BB[0], HEAD[1] - BB[1]).normalize();
const centre = new Vector2((HEAD[0]+BB[0]) / 2, (HEAD[1]+BB[1]) / 2);

// The aero down tube meets the lower head seat, not the top bearing.
// Move the graphic slightly forward to leave the cable entry clear.
const tip = roadTubeEnd();
const roadAxis = new Vector2(tip.x - BB[0], tip.y - BB[1]).normalize();
const roadCentre = new Vector2(BB[0], BB[1]).lerp(new Vector2(tip.x,tip.y), .54);

// A projected wrap in *rest* space. The down-tube graphic stays on both faces
// throughout disassembly. Fade at the lateral seam rather than mirroring text.
const tube = `
  vec2 relativeXY = paintPoint.xy - tubeMidpoint;
  float along = dot(relativeXY, tubeAxis);
  float across = dot(relativeXY, vec2(-tubeAxis.y, tubeAxis.x));
  float pitch = along - across * .55;
  float edge = max(.0002, fwidth(pitch)*.6);
  float wide = 1. - smoothstep(.038-edge, .038+edge, abs(pitch+.61));
  float slim = 1. - smoothstep(.010-edge, .010+edge, abs(pitch+.53));
  float band = 1. - smoothstep(.08,.09,abs(across));
  finishColor = mix(finishColor, paintStripe, max(wide,slim)*band*.88);
  vec2 decalUV = vec2(sign(paintPoint.z)*along / 1.06, across / .116) + .5;
  float ink = texture2D(paintMark, decalUV).a * smoothstep(.01,.035,abs(paintPoint.z));
  finishColor = mix(finishColor, paintInk, ink * band);
`;

// The carbon look is a decorative diagonal weave. Suppress high frequencies
// when the weave is smaller than the pixel footprint (including on the rim).
const weave = `
  vec2 xy = (paintPoint.xy + paintPoint.z*vec2(.55, .77))*paintScale;
  vec2 woven = vec2(xy.x + xy.y, xy.x - xy.y);
  float fade = 1.0 - smoothstep(.15, .92, max(fwidth(woven.x), fwidth(woven.y)));
  float yarn = sin(woven.x*3.14159) * sin(woven.y*3.14159);
  finishColor *= 1. + .36 * yarn * fade;
`;

export function decorate(source: MeshStandardMaterial, copy: MeshStandardMaterial, surface: Surface,
  color: Color, carbon: boolean, origin: Vector3, mark?: CanvasTexture, road=false) {
  // Baked B0 assemblies multiplex graphite, alloy, rubber, pins and seals on
  // one material. Select the authored base tint only, never tint every bolt.
  const baked = source.vertexColors && (surface === "bakedFrame" || surface === "bakedFork" || surface === "rigid");
  const label = Boolean(mark && (surface === "downtube" || surface === "bakedFrame"));
  const lower = surface === "lower";
  const mask = surface === "bakedFrame" ? palette.alloy : surface === "rigid" ? "#1c2128" : palette.graphite;
  const ink = new Color(color.g > .45 ? "#172635" : "#e8f4ee");
  if (!baked) copy.color.copy(color);
  // MeshStandardMaterial.clone() does not transfer the existing frame brush.
  const inherited = source.customProgramCacheKey();
  copy.customProgramCacheKey = () => inherited + "/paint/" + [baked,label,lower,carbon].join("/");
  copy.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    if (!baked && !label && !lower && !carbon) return;
    Object.assign(shader.uniforms, {
      paintOrigin: { value: origin }, paintBase: { value: color }, paintInk: { value: ink },
      paintSlot: { value: new Color(mask) }, paintScale: { value: lower ? .09 : 90 },
      paintStripe: { value: road && color.g>.45 ? new Color("#f46424") : ink },
      tubeAxis: { value: road ? roadAxis : axis }, tubeMidpoint: { value: road ? roadCentre : centre }, paintMark: { value: mark },
    });
    shader.vertexShader = "varying vec3 paintPoint;\nuniform vec3 paintOrigin;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\npaintPoint = position + paintOrigin;");
    shader.fragmentShader = `
      varying vec3 paintPoint;
      uniform vec3 paintBase, paintInk, paintSlot, paintStripe;
      uniform float paintScale;
      uniform vec2 tubeAxis, tubeMidpoint;
      uniform sampler2D paintMark;
    ` + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec3 finishColor = ${baked ? "paintBase" : "diffuseColor.rgb"};
      ${carbon ? weave : ""}
      ${label ? tube : ""}
      ${lower ? `// G2 fork lower profiles are authored in local millimetres.
        float y = paintPoint.y;
        float stripe = max(1. - smoothstep(19.,23.,abs(y+495.)),1. - smoothstep(5.,10.,abs(y+548.)));
        finishColor = mix(finishColor,paintInk,.88*stripe);` : ""}
      ${baked ? `
        float baseMask = 1. - step(.008, distance(vColor.rgb, paintSlot));
        diffuseColor.rgb = mix(diffuseColor.rgb, finishColor, baseMask);` : "diffuseColor.rgb = finishColor;"}
    `);
  };
}
