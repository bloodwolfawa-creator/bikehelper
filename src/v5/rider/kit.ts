import {
  BoxGeometry,BufferGeometry,CatmullRomCurve3,Color,Float32BufferAttribute,Group,
  Mesh,MeshStandardMaterial,SphereGeometry,TubeGeometry,Vector3 as V,
} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

const skin="#c5825c",lips="#99553e",shorts="#16243c",trim="#26374d",white="#fff6db";
const silk="#047771",aqua="#4ee3bc",band="#ff6932",visor="#101a2b",glass="#05748b";
type XYZ=[number,number,number];
type Section=[number,number,number,number?];

// Bake a single vertex-coloured surface per rigid body. A rider's joints
// can then articulate without rebuilding any geometry during pedalling.
export class Painter {
  private pieces:BufferGeometry[]=[];
  protected add(source:BufferGeometry,tint:string){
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
  // A shaped strip of fabric or shell. Keep continuous lighting through a
  // curved patch and leave gaps between strips for real helmet vents.
  surface(tint:string,u:number,v:number,sample:(s:number,t:number)=>XYZ){
    const xyz:number[]=[],idx:number[]=[];
    for(let i=0;i<=u;i++)for(let j=0;j<=v;j++){
      xyz.push(...sample(i/u,j/v));
      const a=i*(v+1)+j;
      if(i&&j)idx.push(a-v-2,a-1,a-v-1,a-v-1,a-1,a);
    }
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(xyz,3));
    g.setIndex(idx);g.computeVertexNormals();
    this.add(g,tint);
  }
  // Cross sections perpendicular to the local long axis, with variable
  // width, depth and anterior offset. Consecutive seams share normals.
  loft(color:string,...sections:Section[]){
    const xyz:number[]=[],indices:number[]=[],n=28;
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
  p.egg(shorts,[-.048,-.002,0],[.253,.219,.353]);
  for(const side of [-1,1]){
    p.line(trim,.008,[-.202,-.124,side*.14],[-.28,.007,side*.145],[-.231,.127,side*.123]);
  }
  const pelvis=piece("Rider / bib");
  p.loft(shorts,[.0,.25,.335],[.1,.241,.339],[.21,.239,.331,-.01]);
  p.loft(silk,[.158,.248,.339],[.28,.229,.326,-.028],[.5,.24,.376,-.063],
    [.714,.277,.431,-.067],[.83,.268,.46,-.046],[.968,.225,.467,-.018],
    [1.065,.126,.381],[1.104,.096,.204],[1.11,.001,.001]);
  p.loft(aqua,[.16,.252,.341],[.188,.251,.342]);
  p.loft(white,[.69,.281,.437,-.067],[.718,.283,.441,-.067]);
  p.loft(band,[.718,.283,.441,-.067],[.767,.282,.45,-.057]);
  p.line(trim,.009,[.245,.18,0],[.174,.45,0],[.216,.72,0],[.216,.91,0],[.104,1.083,0]);
  // Three separate elasticated pockets follow the lumbar curve. The
  // band's graphic continues onto the flanks instead of floating above it.
  const wrap=(a:number,y:number,extra:number):XYZ=>{
    const u=(y-.28)/.22;
    return [-.028-.035*u-(.232+.012*u+extra)*Math.cos(a),y,(.33+.05*u+extra)*Math.sin(a)];
  };
  for(const i of [-1,0,1]){
    const pocket=(s:number,t:number,r:number)=>wrap((i+s-.5)*.567,
      .236+t*(.183-.021*Math.abs(i))+.013*(s-.5)**2,r+.014*Math.sin(s*Math.PI));
    p.surface(i===0?"#09515b":"#046961",10,7,(u,v)=>pocket(u,v,.008));
    p.line(i===0?white:aqua,.006,...Array.from({length:9},(_,j)=>pocket(j/8,1,.012)));
    if(i===0){
      for(let k=0;k<3;k++)p.line(k===2?band:aqua,.006,pocket(.26+.161*k,.29,.016),pocket(.41+.161*k,.56,.016));
    }
  }
  for(const side of [-1,1]){
    p.line("#145964",.012,[-.045,.203,side*.339],[-.089,.46,side*.371],[-.129,.667,side*.419],
      [-.123,.814,side*.448],[-.076,.956,side*.464]);
    p.line(aqua,.005,[-.019,.203,side*.34],[-.064,.46,side*.373],[-.098,.667,side*.426]);
  }
  p.loft("#065764",[.515,.246,.382,-.063],[.624,.267,.419,-.064]);
  p.loft(aqua,[.645,.276,.425,-.067],[.657,.276,.427,-.067]);
  p.loft(trim,[1.036,.15,.401],[1.061,.13,.385]);
  const chest=piece("Rider / jersey");
  p.loft(skin,[-.07,.097,.115],[.5,.111,.123],[1.1,.108,.14]);
  p.loft(trim,[-.01,.146,.169],[.26,.147,.162]);
  const neck=piece("Rider / neck");
  p.egg(skin,[.012,.003,0],[.204,.26,.176],-.06);
  p.egg(skin,[.089,-.116,0],[.132,.141,.154],.18);
  p.egg(skin,[.207,-.046,0],[.046,.036,.039],.15);
  p.line(lips,.007,[.201,-.113,-.048],[.215,-.114,0],[.201,-.113,.048]);
  p.egg(shorts,[-.071,.042,0],[.191,.223,.2]);
  p.egg(visor,[-.013,.113,0],[.311,.207,.217]);
  p.egg(white,[.173,.122,0],[.184,.029,.21],-.07);
  // Six moulded ribs form the white shell over the dark liner.
  for(let i=-3;i<=3;i++){
    const rib=(u:number,v:number):XYZ=>{
      const theta=.138+u*3.326;
      const phi=(i+(v-.5)*(.709+.22*Math.cos(theta*2)))*.393;
      const lift=.98+.025*Math.sin(Math.PI*v);
      return [-.019+.345*Math.cos(theta)*Math.cos(phi)*lift,
        .13+.236*Math.sin(theta)*Math.cos(phi)*lift,.25*Math.sin(phi)*lift];
    };
    p.surface(Math.abs(i)===3?"#f2e9d8":"#fffbe9",24,7,rib);
    p.line(white,.016,rib(.09,.5),rib(.037,.5),rib(0,.5));
    p.line(white,.013,rib(.79,.5),rib(.867,.5),rib(.955,.5));
  }
  for(const s of [-1,1]){
    p.egg(white,[-.043,.131,.205*s],[.247,.063,.034],-.072);
    p.line(visor,.014,[-.251,.112,.19*s],[-.17,.111,.236*s],[.001,.098,.238*s]);
    p.egg(skin,[-.007,-.039,.171*s],[.047,.07,.028],-.12);
    p.line(shorts,.011,[-.16,.095,.161*s],[-.082,-.102,.156*s],[.085,-.244,.068*s]);
    p.line(shorts,.011,[.083,.129,.183*s],[.065,-.063,.178*s],[.085,-.244,.068*s]);
    p.line(band,.013,[-.246,.162,.185*s],[-.085,.15,.24*s],[.135,.125,.227*s]);
    p.line(aqua,.007,[-.245,.143,.184*s],[-.14,.138,.234*s],[-.023,.127,.241*s]);
    p.egg(visor,[.188,.028,.094*s],[.067,.085,.129],.09);
    p.egg(glass,[.202,.024,.094*s],[.066,.068,.123],.09);
    p.line("#158591",.011,[.26,.029,.066*s],[.244,.029,.159*s],[.202,.025,.214*s]);
    p.line(white,.007,[.247,.043,.07*s],[.235,.046,.16*s],[.2,.044,.211*s]);
    p.line(visor,.017,[.195,.062,.199*s],[.109,.056,.199*s],[-.053,.026,.197*s]);
  }
  const head=piece("Rider / ventilated helmet");
  const limbs=[1,-1].map(side=>{
    const name=side===1?"Right":"Left";
    p.egg(silk,[0,.014,0],[.147,.183,.15]);
    p.loft(silk,[.004,.148,.147],[.207,.145,.133],[.47,.122,.118]);
    p.loft("#045760",[.329,.135,.129],[.407,.128,.124]);
    p.loft(aqua,[.428,.128,.124],[.446,.126,.121]);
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
    for(let j=0;j<3;j++){
      const z=(j-1)*.038;
      p.egg("#38455c",[.026,.094,z],[.025,.013,.015]);
    }
    const hand=piece(name+" / glove");
    p.egg(shorts,[0,.034,0],[.219,.217,.179]);
    p.loft(shorts,[0,.216,.174],[.212,.214,.181,.019],[.482,.183,.171,.012],
      [.614,.152,.146,.013],[.669,.149,.138,.013]);
    p.loft(aqua,[.63,.156,.145,.013],[.655,.155,.144,.013]);
    p.loft(skin,[.661,.144,.134,.012],[.776,.13,.123,.015],[.94,.111,.103],[1,.107,.099]);
    p.egg(skin,[.009,1,0],[.118,.108,.102]);
    p.line(trim,.009,[.018,.023,-.18*side],[.065,.218,-.181*side],
      [.067,.467,-.166*side],[.027,.617,-.147*side]);
    p.loft("#384059",[.562,.173,.161,.013],[.592,.162,.154,.013]);
    p.loft(white,[.595,.159,.152,.013],[.607,.157,.149,.013]);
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
    p.egg(trim,[-.142,.14,side*.105],[.036,.033,.021]);
    p.egg(band,[-.142,.14,side*.126],[.025,.024,.009]);
    p.line(aqua,.008,[-.355,.068,.091*side],[-.155,.07,.113*side],[.129,.072,.081*side]);
    for(let i=0;i<4;i++)p.egg(trim,[.005+.026*i,.118,.11*side-.005*side*i],[.007,.009,.009]);
    const shoe=piece(name+" / shoe");
    return {arm,forearm,hand,thigh,shin,shoe};
  });
  return {pelvis,chest,neck,head,limbs};
}
