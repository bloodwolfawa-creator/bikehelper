import {
  BoxGeometry,BufferGeometry,CatmullRomCurve3,Color,Float32BufferAttribute,Group,
  Mesh,MeshStandardMaterial,SphereGeometry,TubeGeometry,Vector3 as V,
} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

const skin="#c5825c",lips="#99553e",shorts="#16243c",trim="#26374d",white="#fff6db";
const silk="#007874",aqua="#30c4af",band="#ff7541",visor="#142132",glass="#20687e";
type XYZ=[number,number,number];
type Section=[number,number,number,number?];

// Bake a single vertex-coloured surface per rigid body. A rider's joints
// can then articulate without rebuilding any geometry during pedalling.
export class Painter {
  private pieces:BufferGeometry[]=[];
  private add(source:BufferGeometry,tint:string){
    const g=source.index?source.toNonIndexed():source;
    if(source!==g)source.dispose();
    g.deleteAttribute("uv");
    const color=new Color(tint);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
    g.setAttribute("color",new Float32BufferAttribute(rgb,3));
    this.pieces.push(g);
  }
  egg(color:string,centre:XYZ,radii:XYZ,rotation=0){
    this.add(new SphereGeometry(1,18,12).scale(...radii).rotateZ(rotation).translate(...centre),color);
  }
  box(color:string,centre:XYZ,size:XYZ,angle=0){
    this.add(new BoxGeometry(...size).rotateZ(angle).translate(...centre),color);
  }
  line(color:string,r:number,...points:XYZ[]){
    this.add(new TubeGeometry(new CatmullRomCurve3(points.map(p=>new V(...p))),points.length*3,r,7),color);
  }
  // Cross sections perpendicular to the local long axis, with variable
  // width, depth and anterior offset. Consecutive seams share normals.
  loft(color:string,...sections:Section[]){
    const xyz:number[]=[],indices:number[]=[],n=18;
    for(let k=0;k<sections.length;k++){
      const [y,x,z,shift=0]=sections[k];
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        xyz.push(shift+x*Math.cos(a),y,z*Math.sin(a));
        if(!k)continue;
        const j=n*k+i,l=n*k+(i+1)%n;
        indices.push(j-n,j,l-n,l-n,j,l);
      }
    }
    const g=new BufferGeometry();
    g.setIndex(indices);
    g.setAttribute("position",new Float32BufferAttribute(xyz,3));
    g.computeVertexNormals();
    this.add(g,color);
  }
  finish(material:MeshStandardMaterial,name:string){
    const geometry=mergeGeometries(this.pieces);
    this.pieces.forEach(g=>g.dispose());
    this.pieces=[];
    const mesh=new Mesh(geometry,material);
    mesh.name=name;
    mesh.castShadow=true;
    return mesh;
  }
}
export function kit(group:Group,material:MeshStandardMaterial) {
  const p=new Painter();
  function piece(name:string){const mesh=p.finish(material,name);group.add(mesh);return mesh}
  p.egg(shorts,[-.05,0,0],[.279,.236,.36]);
  const pelvis=piece("Rider / bib");
  p.loft(shorts,[.0,.25,.335],[.1,.241,.339],[.21,.239,.331,-.01]);
  p.loft(silk,[.158,.248,.339],[.28,.229,.326,-.028],[.5,.24,.376,-.063],
    [.714,.277,.431,-.067],[.83,.268,.46,-.046],[.968,.225,.467,-.018],
    [1.065,.126,.381],[1.104,.096,.204],[1.11,.001,.001]);
  p.loft(aqua,[.16,.252,.341],[.188,.251,.342]);
  p.loft(white,[.69,.281,.437,-.067],[.718,.283,.441,-.067]);
  p.loft(band,[.718,.283,.441,-.067],[.767,.282,.45,-.057]);
  p.line(trim,.009,[.245,.18,0],[.174,.45,0],[.216,.72,0],[.216,.91,0],[.104,1.083,0]);
  for(const s of [-1,0,1]){
    const x=-.264+.036*Math.abs(s);
    p.egg("#105867",[x,.341,.168*s],[.04,.105,.105],.135);
    p.box(aqua,[x-.033,.396,.168*s],[.012,.015,.142],.09);
  }
  const chest=piece("Rider / jersey");
  p.loft(skin,[-.07,.097,.115],[.5,.111,.123],[1.1,.108,.14]);
  p.loft(trim,[-.01,.146,.169],[.26,.147,.162]);
  const neck=piece("Rider / neck");
  p.egg(skin,[.012,.003,0],[.204,.26,.176],-.06);
  p.egg(skin,[.089,-.116,0],[.132,.141,.154],.18);
  p.egg(skin,[.207,-.046,0],[.046,.036,.039],.15);
  p.line(lips,.007,[.201,-.113,-.048],[.215,-.114,0],[.201,-.113,.048]);
  p.egg(shorts,[-.071,.042,0],[.191,.223,.2]);
  p.egg(visor,[.006,.127,0],[.294,.224,.226]);
  p.egg(white,[.005,.151,0],[.313,.219,.241]);
  p.egg(white,[.168,.134,0],[.19,.032,.213],-.07);
  for(const k of [-2,-1,0,1,2]){
    const h=Math.sqrt(1-k*k*.139);
    p.egg(visor,[.016,.147+.198*h,k*.085],[.159*h,.029,.023],-.076);
    p.egg(trim,[.255*h,.148+.092*h,k*.083],[.025,.066*h,.021],-.6);
  }
  for(const s of [-1,1]){
    p.egg(skin,[-.007,-.039,.171*s],[.047,.07,.028],-.12);
    p.line(shorts,.011,[-.16,.095,.161*s],[-.082,-.102,.156*s],[.085,-.244,.068*s]);
    p.line(shorts,.011,[.083,.129,.183*s],[.065,-.063,.178*s],[.085,-.244,.068*s]);
    p.line(band,.014,[-.233,.195,.135*s],[-.085,.179,.233*s],[.123,.137,.218*s]);
    p.egg(visor,[.188,.028,.094*s],[.067,.085,.129],.09);
    p.egg(glass,[.193,.022,.094*s],[.068,.073,.12],.09);
    p.line(white,.007,[.247,.043,.07*s],[.235,.046,.16*s],[.2,.044,.211*s]);
    p.line(visor,.017,[.195,.062,.199*s],[.109,.056,.199*s],[-.053,.026,.197*s]);
  }
  const head=piece("Rider / ventilated helmet");
  const limbs=[1,-1].map(side=>{
    const name=side===1?"Right":"Left";
    p.egg(silk,[0,.014,0],[.147,.183,.15]);
    p.loft(silk,[.004,.148,.147],[.207,.145,.133],[.47,.122,.118]);
    p.loft(aqua,[.468,.123,.118],[.517,.117,.116]);
    p.loft(white,[.517,.117,.116],[.535,.117,.116]);
    p.loft(band,[.535,.117,.116],[.582,.115,.113]);
    p.loft(skin,[.547,.104,.102],[.693,.102,.094],[.9,.079,.081],[1,.078,.073]);
    p.egg(skin,[0,1,0],[.08,.101,.078]);
    const arm=piece(name+" / sleeve");
    p.loft(skin,[-.018,.068,.068],[.158,.095,.085,-.004],[.366,.085,.076],
      [.676,.061,.06],[.852,.058,.063],[.957,.054,.054]);
    p.loft(shorts,[.801,.064,.069],[.93,.071,.067]);
    p.loft(band,[.809,.066,.071],[.832,.066,.071]);
    const forearm=piece(name+" / forearm");
    p.egg(shorts,[-.019,.034,0],[.104,.079,.096],-.219);
    p.egg(trim,[.027,.023,0],[.069,.048,.104]);
    for(let i=0;i<4;i++) {
      const z=(i-1.5)*.044;
      p.line(trim,.021,[.044,.057,z],[.071,.017,z],[.058,-.038,z],[.024,-.044,z]);
    }
    p.line(shorts,.033,[-.069,.038,-.081*side],[-.055,-.039,-.08*side],[.01,-.052,-.058*side]);
    p.line(aqua,.009,[-.064,.093,-.054],[-.007,.109,0],[.01,.1,.066]);
    const hand=piece(name+" / glove");
    p.egg(shorts,[0,.034,0],[.219,.217,.179]);
    p.loft(shorts,[0,.216,.174],[.212,.214,.181,.019],[.482,.183,.171,.012],
      [.614,.152,.146,.013],[.669,.149,.138,.013]);
    p.loft(aqua,[.63,.156,.145,.013],[.655,.155,.144,.013]);
    p.loft(skin,[.661,.144,.134,.012],[.776,.13,.123,.015],[.94,.111,.103],[1,.107,.099]);
    p.egg(skin,[.009,1,0],[.118,.108,.102]);
    const thigh=piece(name+" / thigh");
    p.loft(skin,[0,.097,.095],[.118,.112,.106,-.016],[.266,.123,.113,-.029],
      [.391,.104,.092,-.034],[.582,.081,.068,-.017],[.765,.063,.061],[1,.06,.054]);
    p.loft(white,[.595,.087,.079,-.015],[.762,.072,.067],[1.06,.081,.068]);
    p.loft(aqua,[.595,.089,.081,-.015],[.628,.087,.08,-.013]);
    p.loft(shorts,[.644,.084,.08,-.011],[.661,.084,.079,-.009]);
    const shin=piece(name+" / calf");
    p.egg(visor,[-.093,.039,0],[.33,.038,.107]);
    p.egg(white,[-.089,.094,0],[.314,.079,.119]);
    p.egg(white,[-.265,.136,0],[.145,.096,.113],.04);
    p.egg(silk,[-.365,.091,0],[.051,.078,.086]);
    for(const x of [-.06,-.137,-.208]){
      p.line(trim,.016,[x,.098,-.107],[x,.16,-.077],[x,.174,0],[x,.16,.077],[x,.098,.107]);
    }
    p.egg(band,[-.143,.135,side*.109],[.028,.024,.016]);
    const shoe=piece(name+" / shoe");
    return {arm,forearm,hand,thigh,shin,shoe};
  });
  return {pelvis,chest,neck,head,limbs};
}
