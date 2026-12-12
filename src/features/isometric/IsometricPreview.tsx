"use client";
import { useEditorStore } from "@/stores/editorStore";
import { hexShade } from "@/lib/geometry";
import type { Block, Point } from "@/types/editor";
import { legacyCanvas } from "@/lib/planView";
const vertices=(b:Block):Point[]=>{const g=b.geometry;const pts=g.points.length?g.points:[{x:0,y:0},{x:g.width,y:0},{x:g.width,y:g.height},{x:0,y:g.height}];const angle=g.rotation*Math.PI/180;return pts.map(p=>({x:g.x+p.x*Math.cos(angle)-p.y*Math.sin(angle),y:g.y+p.x*Math.sin(angle)+p.y*Math.cos(angle)}));};
const path=(points:{x:number;y:number}[])=>points.map((p,i)=>`${i?"L":"M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")+" Z";
export default function IsometricPreview(){const doc=useEditorStore(s=>s.doc),selectedId=useEditorStore(s=>s.selectedId),select=useEditorStore(s=>s.setSelected);
 const {width,height}=doc.canvas??legacyCanvas;
 const scale=Math.min(840/((width+height)*.48),535/((width+height)*.27));
 const project=(x:number,y:number,z=0)=>({x:450+(x-y-(width-height)/2)*.48*scale,y:350+((x+y-(width+height)/2)*.27-z)*scale});
 return <div className="iso-shell"><div className="iso-caption"><strong>Isometric preview</strong><span>Rendered from the current block geometry · Select a space to inspect</span></div><svg viewBox="0 0 900 665" role="img" aria-label="Isometric preview of floor plan" preserveAspectRatio="xMidYMid meet"><defs><pattern id="iso-grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M 26 0 L 0 0 0 26" fill="none" stroke="#e4eef8" strokeWidth="1"/></pattern></defs><rect width="900" height="665" fill="url(#iso-grid)"/><path d={path([project(0,0),project(width,0),project(width,height),project(0,height)])} fill="#e5f1fa" stroke="#a9c4db" strokeWidth="3"/>
 {doc.blocks.filter(b=>b.visible).sort((a,b)=>(a.geometry.x+a.geometry.y)-(b.geometry.x+b.geometry.y)).map(b=>{const top=vertices(b).map(p=>project(p.x,p.y,b.geometry.extrusionHeight));const bottom=vertices(b).map(p=>project(p.x,p.y));const center=project(b.geometry.x+b.geometry.width/2,b.geometry.y+b.geometry.height/2,b.geometry.extrusionHeight+2);return <g key={b.id} onClick={()=>select(b.id)} className="iso-block" style={{opacity:b.opacity}}>{top.map((p,i)=>{const j=(i+1)%top.length;return <path key={i} d={path([p,top[j],bottom[j],bottom[i]])} fill={hexShade(b.fillColor,i%2?-43:-65)} stroke="#fff" strokeWidth=".7"/>;})}<path d={path(top)} fill={b.fillColor} stroke={selectedId===b.id?"#0069d1":"#fff"} strokeWidth={selectedId===b.id?4:2}/>{b.labelVisible&&<text x={center.x} y={center.y} textAnchor="middle" dominantBaseline="middle" fill="#102849" fontSize={Math.min(15,Math.max(4,b.geometry.width*scale*.35))} fontWeight="800" paintOrder="stroke" stroke="#ffffff" strokeWidth="2">{b.spaceCode}</text>}</g>;})}
 </svg></div>;}
