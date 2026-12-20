import {useState} from "react";
import {Check,Search,X} from "lucide-react";
import {catalogue,swatches,type Loadout,type Mount} from "./catalog";
import {products,type Product} from "./shelf";

function Art({p}:{p:Product}){
  const k=p.sites[0],c="currentColor",f="#3c646b",metal="#a4c2c0";
  const basket=p.id==="basket";
  return <svg viewBox="0 0 76 48" aria-hidden="true" fill="none" stroke="#173b43" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3">
    <ellipse cx="38" cy="43" rx="27" ry="2.4" fill="#1b5a6114" stroke="none"/>
    {k==="rack"?<>
      <path d="M10 14 27 7H65L49 15H10Zm10 0 13-7m2 8 13-7M10 14v4h39l16-8"/>
      {p.id==="rails"?<path d="m14 18 16 22 17-22m-22-1 13 17 20-19M19 25h22M30 17v23"/>:<path d="M25 18v3h32l7-6v6h-7M17 18l11 4"/>}
    </>:k==="bottle"?<g transform="rotate(17 38 24)">
      <rect x="29" y={p.id==="large"?9:14} width="18" height={p.id==="large"?32:27} rx="4" fill="#f9fffe"/>
      <path d="M32 8h12v4H32zM36 4h4v4h-4" fill={f}/>
      <path d="M29 20h18v13H29z" fill={c}/><path d="M35 26h6" stroke="#fff"/>
    </g>:basket?<><path d="M10 12h46l10-5-6 25-11 7H17z" fill={metal}/>
      <path d="M11 12 21 7h45M56 12l-7 27M14 22h39l10-6M16 30h35l10-6M21 13l4 25m5-25 3 25m6-25v25m9-25-3 25"/>
    </>:k==="extension"?<>{[0,17].map(x=><g key={x} transform={"translate("+x+" 0)"}>
      <path strokeWidth="5" d={p.id==="horn"?"M19 37V19Q19 14 30 9":"M10 34 43 17 47 8"}/>
      <path strokeWidth="2" stroke={metal} d={p.id==="horn"?"M18 32V19":"M10 33 43 16"}/>
      <circle cx={p.id==="horn"?19:10} cy={p.id==="horn"?36:34} r="4" fill="#fff"/>
    </g>)}</>:k==="mirror"?<><path strokeWidth="4" d="m18 39 8-18 20-5"/>
      <ellipse cx="51" cy="17" rx="14" ry="10" fill={metal}/><path d="m45 18 6-6m-2 9 7-7" stroke="#fff"/>
    </>:k==="frontGuard"||k==="rearGuard"?<>
      <path d={p.id==="short"?"M18 18q20-19 44 3":"M7 31Q13 7 36 7t33 24"} strokeWidth="5"/>
      <path d="m16 19 21 20 20-24" strokeWidth="1.4"/>
    </>:k==="stand"?<><path strokeWidth="5" d="m22 10 7 8 19 21h8"/><rect x="14" y="7" width="20" height="8" rx="2" fill={metal}/></>:
    k==="bell"?<><path d="M19 26q0-17 17-17t17 17z" fill={p.id==="brass"?"#edb658":f}/>
      <path d="M26 28v6h18v-6m10-8 6-4M32 7h8"/><circle cx="35" cy="34" r="6" fill={metal}/></>:
    k==="head"||k==="tail"?<><rect x="15" y="14" width="43" height="20" rx="7" fill={f}/>
      <rect x={k==="head"?37:18} y="16" width={k==="head"?23:35} height="16" rx="6" fill={k==="head"?"#f7efcb":"#e9523f"}/>
      <path d="M29 35v4h14v-4"/></>:k==="triangle"?<><path d="M10 10h55L25 37z" fill={c}/>
      <path d="M17 16h34m-18-5v6M21 7v7m19-7v7"/></>:<g transform={k==="top"||k==="saddle"?"translate(0 10) scale(1 .7)":""}>
      <rect x="15" y="10" width="46" height="30" rx="8" fill={c}/>
      <rect x="13" y="8" width="50" height="9" rx="4" fill={f}/>
      <path d="M24 9v30m27-30v30" strokeWidth="4"/><path d="M32 24h11" stroke="#fff"/>
    </g>}
  </svg>;
}
type Props={kit:Loadout;choose:(p?:Product)=>void;preview?:Product;put:(k:Mount)=>void};
export function Shelf({kit,choose,preview,put}:Props){
  const [search,filter]=useState("");
  const list=products.filter(p=>[p.name,...p.sites.map(k=>catalogue[k].title+catalogue[k].group)].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="eq-shelf">
    <label><Search/><input type="search" aria-label="搜索选件" placeholder="找货架、驮包、水壶…" value={search} onChange={e=>{filter(e.target.value);choose()}}/><small>{list.length} 款</small></label>
    {preview?<section className="eq-dest">
      <div><strong>{preview.name}</strong><button aria-label="取消预装" onClick={()=>choose()}><X/></button></div>
      <div>{preview.sites.map((k,i)=><button key={k} onClick={()=>put(k)}>
        {i+1} · {catalogue[k].title}{kit.parts[k]===preview.id?" ✓":kit.parts[k]?" · 换":" · 装"}</button>)}</div>
    </section>:<p>点选预览，或拖到整车。左右两侧可分别装配，驮包会自动配上货架。</p>}
    <div className="eq-stock">{list.map(p=>{
      const k=p.sites.find(k=>kit.parts[k]===p.id);
      return <button draggable key={p.key} aria-label={"预装"+p.name} aria-pressed={preview===p}
        onDragStart={e=>{e.dataTransfer.setData("application/x-bikehelper",p.key);e.dataTransfer.effectAllowed="copy";choose(p)}}
        onClick={()=>choose(preview===p?undefined:p)}>
        <span style={{color:swatches[k&&kit.colors?.[k]||kit.color][1]}}><Art p={p}/></span>
        <b>{p.name}</b><small>{Math.round(p.mass*1000)} g{p.sites.length>1?" · "+p.sites.length+" 处":""}</small>
        {k&&<Check className="eq-in-use"/>}
      </button>;
    })}</div>
    {!list.length&&<button onClick={()=>filter("")}>清空搜索，查看全部</button>}
  </div>;
}
