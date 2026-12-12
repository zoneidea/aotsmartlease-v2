import type { DocumentData } from "@/types/editor";
import { documentSchema } from "@/lib/validation";
import seed from "../../data/seed/floorplan.json";
export const importExportService={
 parse(text:string):DocumentData{return documentSchema.parse(JSON.parse(text));},
 async download(data:DocumentData){
  const snapshot=documentSchema.parse(data);
  if(snapshot.background?.dataUrl===seed.background.dataUrl){
   const response=await fetch(seed.background.dataUrl);
   if(!response.ok)throw Error("Could not load the plan image for export");
   const image=await response.blob();
   snapshot.background.dataUrl=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(Error("Could not include the plan image"));
    reader.readAsDataURL(image);
   });
  }
  const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`dmk-${data.meta.building.toLowerCase().replaceAll(" ","-")}-${data.meta.floor.toLowerCase().replaceAll(" ","-")}.json`;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
};
