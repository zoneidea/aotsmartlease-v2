import { create } from "zustand";
import type { Block, DocumentData, Facility, Tool } from "@/types/editor";
import type { FacilitySymbol, FacilityType } from "@/lib/facilitySymbols";
import { blankFloorDocument, createBlockId, seedDocument } from "@/lib/seed";
import { assertUniqueSpaceCodes, editorRepository, otherFloorSpaceCodes, spaceCodeConflict } from "@/repositories/editorRepository";
import { documentSchema } from "@/lib/validation";
import { adjacentCopyPosition, spaceCanFit, spaceFootprint } from "@/lib/spaceCollision";
import { getMockFloorPlan } from "@/lib/floorPlanApi";
import { commercialDemo } from "@/lib/commercialDemo";
import { spaceCodeKey } from "@/lib/spaceCodes";
import { assertPreservesSpaceHistory, knownSpaces, reconcileSpaceHistory } from "@/lib/spaceLineage";
type State={doc:DocumentData;selectedId:string|null;tool:Tool;mode:"2d"|"isometric";zoom:number;pan:{x:number;y:number};past:DocumentData[];future:DocumentData[];dirty:boolean;savedAt:string|null;message:string; hydrated:boolean;locationBusy:boolean;
 hydrate:()=>Promise<void>;switchLocation:(building:string,floor:string)=>Promise<boolean>;setTool:(tool:Tool)=>void;setMode:(mode:"2d"|"isometric")=>void;setSelected:(id:string|null)=>void;setView:(view:{zoom:number;pan:{x:number;y:number}})=>void;updateDoc:(fn:(doc:DocumentData)=>DocumentData)=>boolean;replaceDoc:(doc:DocumentData)=>void;updateBlock:(id:string,fn:(block:Block)=>Block)=>Block|undefined;addBlock:(block:Block)=>boolean;deleteBlock:(id:string)=>void;duplicateBlock:(id:string)=>void;moveLayer:(id:string,amount:number)=>void;undo:()=>void;redo:()=>void;save:()=>Promise<boolean>;publish:()=>Promise<boolean>;reset:()=>Promise<void>;setMessage:(message:string)=>void
 placement:{type:FacilityType;iconType:FacilitySymbol};
 setFacilityPlacement:(type:FacilityType,iconType:FacilitySymbol,boundary?:boolean)=>void;
 addFacility:(facility:Facility)=>void;
 updateFacility:(id:string,fn:(item:Facility)=>Facility)=>void;
 duplicateFacility:(id:string)=>void;
 deleteFacility:(id:string)=>void;
 savePendingEdits:()=>Promise<boolean>;
};
export function usedSpaceCodes(doc: DocumentData) {
 return new Set([...otherFloorSpaceCodes(doc.meta).keys(), ...knownSpaces(doc).keys()]);
}

function changedSpaceCodeError(before: DocumentData, next: DocumentData) {
 const previous = new Map(before.blocks.map(block => [block.id, spaceCodeKey(block.spaceCode)]));
 const changed = next.blocks.filter(block => previous.get(block.id) !== spaceCodeKey(block.spaceCode));
 if (!changed.length) return null;
 const otherFloors = otherFloorSpaceCodes(next.meta);
 const known = knownSpaces(before);
 const tracked = new Set(before.spaceChanges?.flatMap(change => [...change.before, ...change.after].map(space => space.id)));
 for (const block of changed) {
  const code = spaceCodeKey(block.spaceCode);
  if (!code) return "Space ID is required.";
  if (tracked.has(block.id) && previous.has(block.id)) return "Space IDs with Merge / Split history cannot be renamed.";
  const owner = known.get(code);
  if (owner && owner.id !== block.id) return `Space ID "${block.spaceCode.trim()}" is reserved in this floor's history.`;
  if (next.blocks.some(peer => peer.id !== block.id && spaceCodeKey(peer.spaceCode) === code)) {
   return `Space ID "${block.spaceCode.trim()}" is already used on this floor.`;
  }
  const conflict = spaceCodeConflict(block.spaceCode, otherFloors);
  if (conflict) return conflict;
 }
 return null;
}

const clone=(d:DocumentData):DocumentData=>structuredClone(d);
const footprints=(blocks:Block[])=>blocks.map(block=>spaceFootprint(block.geometry,block.id));
const footprintKey=({type,x,y,width,height,rotation,points,cornerRadius}:Block["geometry"])=>
 JSON.stringify([type,x,y,width,height,rotation,points,cornerRadius]);
let pendingSave = Promise.resolve(true);
let resetting = false;

export const useEditorStore=create<State>((set,get)=>({
 doc:seedDocument(),selectedId:"k5",tool:"select",mode:"2d",zoom:1,pan:{x:0,y:0},past:[],future:[],dirty:false,savedAt:null,message:"",hydrated:false,locationBusy:false,
 placement:{type:"lift",iconType:"lift"},
 setFacilityPlacement:(type,iconType,boundary=false)=>set({placement:{type,iconType},tool:boundary?"restroom-boundary":"place-facility"}),
 hydrate:async()=>{
  const doc = await editorRepository.loadLast() ?? await commercialDemo.loadDocument();
  set({doc,hydrated:true,dirty:false,savedAt:doc.meta.updatedAt||null,selectedId:doc.blocks.some(block=>block.id==="k5")?"k5":null});
 },
 switchLocation:async(building,floor)=>{
  if (get().locationBusy) return false;
  const { meta } = get().doc;
  if (meta.building === building && meta.floor === floor) return true;
  set({ locationBusy: true });
  try {
   const doc = await commercialDemo.loadDocument(building, floor);
   do {
    if (!(await get().savePendingEdits())) return false;
   } while (get().dirty);
   set({ doc, selectedId:doc.blocks.find(block=>block.id==="k5")?.id??null,
    past:[], future:[], dirty:false, tool:"select", savedAt:doc.meta.updatedAt||null, message:"Loaded "+building+" / "+floor });
   return true;
  } finally {
   set({ locationBusy: false });
  }
 },
 setTool:tool=>set({tool}),setMode:mode=>set({mode,tool:"select"}),setSelected:selectedId=>set({selectedId}),setView:view=>set(view),setMessage:message=>set({message}),
 updateDoc:fn=>{
  const before = get().doc;
  const next = fn(clone(before));
  const error = changedSpaceCodeError(before, next);
  if (error) {
   set({ message: error });
   return false;
  }
  set({doc:next,past:[...get().past.slice(-49),clone(before)],future:[],dirty:true});
  return true;
 },
 replaceDoc:doc=>{
  const parsed = documentSchema.parse(doc);
  const current = get().doc;
  if (current.meta.building === parsed.meta.building && current.meta.floor === parsed.meta.floor) {
   assertPreservesSpaceHistory(current, parsed);
  }
  assertUniqueSpaceCodes(parsed);
  set({doc:parsed,selectedId:null,past:[],future:[],dirty:true,mode:"2d",tool:"select"});
 },
 updateBlock:(id,fn)=>{
  const {blocks}=get().doc;
  const previous=blocks.find(block=>block.id===id);
  if(!previous)return;
  const next=fn(structuredClone(previous));
  const footprintChanged=footprintKey(previous.geometry)!==footprintKey(next.geometry);
  if(footprintChanged&&!spaceCanFit(next.geometry,footprints(blocks),id))return previous;
  if(JSON.stringify(previous)!==JSON.stringify(next)){
   if (!get().updateDoc(d=>({...d,blocks:d.blocks.map(block=>block.id===id?next:block)}))) return previous;
  }
  return next;
 },
 addBlock:block=>{
  if(!spaceCanFit(block.geometry,footprints(get().doc.blocks)))return false;
  if (!get().updateDoc(d=>({...d,blocks:[...d.blocks,block]}))) return false;
  set({selectedId:block.id,tool:"select"});
  return true;
 },
 deleteBlock:id=>{get().updateDoc(d=>({...d,blocks:d.blocks.filter(b=>b.id!==id)}));set({selectedId:null});},
 duplicateBlock:id=>{
  const {blocks}=get().doc;
  const original=blocks.find(block=>block.id===id);
  if(!original)return;
  const copy=structuredClone(original);
  copy.id=createBlockId();
  const existing = usedSpaceCodes(get().doc);
  let number=1;
  while(existing.has(spaceCodeKey(`${original.spaceCode}-${number}`)))number++;
  copy.spaceCode=`${original.spaceCode}-${number}`;
  copy.name+=` Copy`;
  Object.assign(copy.geometry,adjacentCopyPosition(copy.geometry,footprints(blocks)));
  get().addBlock(copy);
 },
 moveLayer:(id,amount)=>get().updateDoc(d=>{const i=d.blocks.findIndex(b=>b.id===id);const to=Math.max(0,Math.min(d.blocks.length-1,i+amount));if(i<0||i===to)return d;const [b]=d.blocks.splice(i,1);d.blocks.splice(to,0,b);return d;}),
 addFacility:facility=>{
  get().updateDoc(d=>({...d,facilities:[...(d.facilities??[]),facility]}));
  set({selectedId:facility.id,tool:"select"});
 },
 updateFacility:(id,fn)=>get().updateDoc(d=>({...d,facilities:d.facilities?.map(item=>item.id===id?fn(item):item)})),
 duplicateFacility:id=>{
  const item=get().doc.facilities?.find(facility=>facility.id===id);
  if(!item)return;
  const copy=structuredClone(item);
  get().addFacility({...copy,id:createBlockId(),name:`${copy.name} Copy`,x:copy.x+24,y:copy.y+24});
 },
 deleteFacility:id=>{
  get().updateDoc(d=>({...d,facilities:d.facilities?.filter(item=>item.id!==id)}));
  set({selectedId:null});
 },
 undo:()=>{
  const s = get();
  const prior = s.past.at(-1);
  if (!prior) return;
  const error = changedSpaceCodeError(s.doc, prior);
  if (error) return set({ message: error });
  set({doc:reconcileSpaceHistory(s.doc, clone(prior)),past:s.past.slice(0,-1),future:[clone(s.doc),...s.future],dirty:true});
 },
 redo:()=>{
  const s = get();
  const next = s.future[0];
  if (!next) return;
  const error = changedSpaceCodeError(s.doc, next);
  if (error) return set({ message: error });
  set({doc:reconcileSpaceHistory(s.doc, clone(next)),past:[...s.past,clone(s.doc)],future:s.future.slice(1),dirty:true});
 },
 save:()=>{
  if (resetting) return Promise.resolve(false);
  pendingSave = pendingSave.then(async () => {
   try {
    const source = get().doc;
    const doc = clone(source);
    doc.meta.updatedAt = new Date().toISOString();
    await editorRepository.save(doc);
    if (get().doc === source) set({doc,dirty:false,savedAt:doc.meta.updatedAt,message:"Saved locally"});
    return true;
   } catch (error) {
    set({ message:error instanceof Error ? error.message : "Save failed" });
    return false;
   }
  });
  return pendingSave;
 },
 savePendingEdits:async()=>{
  await pendingSave;
  while (get().dirty) {
   if (!(await get().save())) return false;
  }
  return true;
 },
 publish:async()=>{get().updateDoc(d=>({...d,meta:{...d.meta,published:true}}));const ok=await get().save();if(ok)set({message:"Demo publish status saved locally"});return ok;},
 reset:async()=>{
  if (get().locationBusy) return;
  if (get().doc.spaceChanges?.length) {
   set({ message: "Reset is disabled for a floor with Merge / Split history." });
   return;
  }
  resetting = true;
  set({ locationBusy: true });
  try {
   await pendingSave;
   const {meta}=get().doc;
   let doc: DocumentData | null;
   try { doc = await getMockFloorPlan(meta.building, meta.floor); } catch { doc = null; }
   doc ??= meta.building === "Terminal 2" && meta.floor === "Floor 1" ? seedDocument() : blankFloorDocument(meta.building, meta.floor);
   await editorRepository.clear(meta.building,meta.floor,doc);
   set({doc,past:[],future:[],selectedId:doc.blocks.find(block=>block.id==="k5")?.id??null,dirty:false,savedAt:doc.meta.updatedAt||null,message:"Demo data restored",mode:"2d",tool:"select"});
  } catch (error) {
   set({ message:error instanceof Error ? error.message : "Reset failed" });
  } finally {
   resetting = false;
   set({ locationBusy: false });
  }
 }
}));
