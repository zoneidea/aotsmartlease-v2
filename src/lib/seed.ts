import type { Block, DocumentData, ShapeType, SpaceStatus, Zoning } from "@/types/editor";
import skeleton from "../../data/seed/floorplan.json";
const entries:[string,string,Zoning,SpaceStatus,ShapeType,number,number,number,number,string][]=[
 ["R04","Travel Retail","Retail","Occupied","rectangle",456,1528,176,56,"#9fe2b9"],
 ["F09","Quick Bites","F&B","Occupied","rectangle",636,1528,176,56,"#ffd984"],
 ["L02","Premium Lounge","Lounge","Occupied","rectangle",816,1528,176,56,"#b6a0f3"],
 ["B11","Currency Exchange","Bank","Occupied","rectangle",1088,1976,100,92,"#8bd3f5"],
 ["K16","Gate Kiosk","F&B","Vacant","rectangle",1684,1728,72,104,"#ffe08c"],
 ["K17","Dining Point","F&B","Occupied","rectangle",1760,1728,68,104,"#ffd984"],
 ["R18","Retail Corner","Retail","Occupied","rectangle",1832,1728,72,104,"#9fe2b9"],
 ["K20","Gate Café","F&B","On Process","rectangle",3024,1756,80,80,"#ffe08c"],
 ["K5","Commercial Kiosk","F&B","Vacant","rectangle",4080,1968,136,48,"#ffe078"],
 ["K6","Snack Point","F&B","Occupied","rectangle",3108,1756,64,80,"#ffd984"],
 ["K10","Food Court","F&B","Vacant","rectangle",3624,1676,144,156,"#ffe08c"],
 ["K12","Coffee Bar","F&B","Occupied","rectangle",3772,1676,72,156,"#ffd984"],
 ["K25","Retail Unit","Retail","Vacant","rectangle",3848,1676,68,156,"#9fe2b9"],
 ["K31","Service Desk","Service","Occupied","rectangle",4280,1284,244,492,"#8bd3f5"]
];
const skew=(w:number,h:number)=>[{x:0,y:15},{x:w-19,y:0},{x:w,y:h-17},{x:18,y:h}];
export function seedBlock(code:string,name:string,zoning:Zoning,status:SpaceStatus,type:ShapeType,x:number,y:number,width:number,height:number,fillColor:string):Block{return {id:code.toLowerCase(),spaceCode:code,name,zoning,status,geometry:{type,x,y,width,height,rotation:0,points:type==="polygon"?skew(width,height):[],cornerRadius:24,extrusionHeight:22},fillColor,borderColor:"#ffffff",borderWidth:2,opacity:.9,visible:true,locked:false,labelVisible:true,notes:"",tags:[]};}
export function seedDocument():DocumentData{return {...skeleton as DocumentData,blocks:entries.map(e=>({...seedBlock(...e),opacity:.4,borderWidth:2,borderColor:"#145d88"})),meta:{...skeleton.meta,updatedAt:new Date().toISOString()}};}
export function blankFloorDocument(building: string, floor: string): DocumentData {
  const source = seedDocument();
  return {
    ...source,
    meta: { ...source.meta, building, floor, published: false, updatedAt: "" },
    canvas: { width: 1040, height: 650 },
    background: null,
    outline: undefined,
    blocks: [],
    facilities: [],
  };
}
export function createBlockId():string {
  // randomUUID is unavailable on plain HTTP LAN origins.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}
export function newBlock(type:ShapeType,x:number,y:number,width:number,height:number,existing:ReadonlySet<string>):Block{let n=1;while(existing.has(`n${n.toString().padStart(2,"0")}`))n++; const code=`N${n.toString().padStart(2,"0")}`;const b=seedBlock(code,"New Space","Retail","Vacant",type,x,y,width,height,"#a7e4c3");b.id=createBlockId();if(type==="curve")b.geometry.points=[{x:0,y:height*.35,outX:width*.1,outY:-height*.2},{x:width*.55,y:0,inX:width*.3,inY:-height*.1,outX:width*.8,outY:height*.1},{x:width,y:height*.55,inX:width*1.1,inY:height*.3},{x:width*.15,y:height,inX:width*.65,inY:height*1.15}];return b;}
