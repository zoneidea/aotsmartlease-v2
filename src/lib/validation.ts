import { z } from "zod";
import { containsFacilityPoint, signedDoubleArea } from "./facilityGeometry";
import { facilitySymbols, facilityTypes, type FacilitySymbol, type FacilityType } from "./facilitySymbols";
const point=z.object({x:z.number().finite(),y:z.number().finite(),inX:z.number().finite().optional(),inY:z.number().finite().optional(),outX:z.number().finite().optional(),outY:z.number().finite().optional()});
const block=z.object({id:z.string().min(1),spaceCode:z.string().trim().min(1),name:z.string(),zoning:z.string().trim().min(1).max(80),status:z.enum(["Vacant","Occupied","On Process"]),geometry:z.object({type:z.enum(["rectangle","rounded","polygon","curve"]),x:z.number().finite(),y:z.number().finite(),width:z.number().positive(),height:z.number().positive(),rotation:z.number().finite(),points:z.array(point),cornerRadius:z.number().min(0),extrusionHeight:z.number().min(0)}),fillColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),borderColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),borderWidth:z.number().min(0),opacity:z.number().min(0).max(1),visible:z.boolean(),locked:z.boolean(),labelVisible:z.boolean(),notes:z.string(),tags:z.array(z.string())}).superRefine((v,ctx)=>{const pts=v.geometry.points;if((v.geometry.type==="polygon"||v.geometry.type==="curve")&&pts.length<3)ctx.addIssue({code:"custom",message:"Polygon and curve need at least three points"});if(pts.length>=3){const area=Math.abs(pts.reduce((sum,p,i)=>sum+p.x*pts[(i+1)%pts.length].y-pts[(i+1)%pts.length].x*p.y,0))/2;if(area<1)ctx.addIssue({code:"custom",message:"Shape points must enclose an area"});}});
const unitPoint = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const spaceChange = z.object({
  id: z.string().min(1), kind: z.enum(["merge", "split"]), occurredAt: z.iso.datetime(),
  actor: z.string().trim().min(1).max(100), reason: z.string().trim().min(1).max(500),
  before: z.array(block).min(1), after: z.array(block).min(1),
  restoresMergeId: z.string().min(1).optional(), reverted: z.boolean().optional(),
}).refine(change => change.kind === "merge" ? change.before.length >= 2 && change.after.length === 1 :
  change.before.length === 1 && change.after.length >= 2, { message: "Invalid space change participants" });
const facility = z.object({
  id: z.string().min(1), type: z.enum(Object.keys(facilityTypes) as FacilityType[]),
  iconType: z.enum(Object.keys(facilitySymbols) as FacilitySymbol[]),
  name: z.string(), floorId: z.string().min(1), x: z.number(), y: z.number(),
  width: z.number().positive(), height: z.number().positive(), rotation: z.number(),
  labelVisible: z.boolean(), details: z.string(), bank: z.string().optional(),
  boundary: z.object({ points: z.array(unitPoint).min(3), icon: unitPoint })
    .refine(({ points, icon }) => signedDoubleArea(points) !== 0 && containsFacilityPoint(points, icon), {
      message: "The boundary must enclose an area and contain its symbol",
    }).optional(),
}).refine(item => facilityTypes[item.type].symbols.some(symbol => symbol === item.iconType), {
  message: "Symbol must match the facility type", path: ["iconType"],
});
const realSizeM = z.object({ width: z.number().positive().max(10_000), height: z.number().positive().max(10_000) });
const outline = z.object({
  points: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).min(3),
  realSizeM: realSizeM.optional(),
}).refine(value => Math.abs(signedDoubleArea(value.points)) >= 2, { message: "Plan outline must enclose an area", path: ["points"] });

export const documentSchema=z.object({meta:z.object({projectName:z.string(),building:z.string(),floor:z.string(),version:z.string(),published:z.boolean(),updatedAt:z.string()}),canvas:z.object({width:z.number().positive(),height:z.number().positive()}).optional(),outline:outline.optional(),background:z.object({realSizeM:realSizeM.optional(),keepAspect:z.boolean().optional(),name:z.string(),type:z.enum(["image","pdf"]),dataUrl:z.string(),width:z.number().positive(),height:z.number().positive(),opacity:z.number().min(0).max(1),locked:z.boolean(),visible:z.boolean(),x:z.number(),y:z.number(),rotation:z.number()}).nullable(),blocks:z.array(block),spaceChanges:z.array(spaceChange).optional(),facilities:z.array(facility).optional(),settings:z.object({snap:z.boolean(),grid:z.boolean(),gridSize:z.number().positive(),scale:z.number().positive()})}).superRefine((v,ctx)=>{for(const key of ["id","spaceCode"] as const){const seen=new Set<string>();v.blocks.forEach((b,i)=>{const val=b[key].toLowerCase();if(seen.has(val))ctx.addIssue({code:"custom",message:`Duplicate ${key}: ${b[key]}`,path:["blocks",i,key]});seen.add(val);});} const ids=new Set(v.blocks.map(b=>b.id.toLowerCase()));v.facilities?.forEach((item,i)=>{const id=item.id.toLowerCase();if(ids.has(id))ctx.addIssue({code:"custom",message:"Duplicate facility ID",path:["facilities",i,"id"]});ids.add(id);});});
