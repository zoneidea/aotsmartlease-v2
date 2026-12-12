import type { Background } from "@/types/editor";
export const backgroundRepository={
 async store(dataUrl: string | null, key = "current") {
  const db = await openDatabase();
  try {
   await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("images", "readwrite");
    const images = tx.objectStore("images");
    if (dataUrl) images.put(dataUrl, key);
    else images.delete(key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Background storage was interrupted."));
   });
  } finally {
   db.close();
  }
 },
 async load(key = "current"): Promise<string | null> {
  const db = await openDatabase();
  try {
   return await new Promise<string | null>((resolve, reject) => {
    const tx = db.transaction("images", "readonly");
    const request = tx.objectStore("images").get(key);
    tx.oncomplete = () => resolve(request.result ?? null);
    tx.onabort = () => reject(tx.error ?? new Error("Background storage was interrupted."));
   });
  } finally {
   db.close();
  }
 },
 async fromFile(file:File):Promise<NonNullable<Background>>{
  const type=file.type==="application/pdf"?"pdf":"image";
  if(!["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type))throw Error("Choose PNG, JPG, WEBP or PDF");
  if(file.size>20*1024*1024)throw Error("Maximum file size is 20 MB");
  let dataUrl:string;
  if(type==="pdf"){
   const pdfjs=await import("pdfjs-dist");
   pdfjs.GlobalWorkerOptions.workerSrc="/pdf.worker.min.mjs";
   const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
   try {
    const page=await pdf.getPage(1);
    const size=page.getViewport({scale:1});
    const scale=Math.min(3,6400/Math.max(size.width,size.height),Math.sqrt(16000000/(size.width*size.height)));
    const viewport=page.getViewport({scale});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvas,canvasContext:canvas.getContext("2d")!,viewport}).promise;
    dataUrl=canvas.toDataURL("image/png");
   } finally { await pdf.destroy(); }
  }else dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Could not read image"));reader.readAsDataURL(file);});
  const image=new Image();image.src=dataUrl;await image.decode();return {name:file.name,type,dataUrl,width:image.naturalWidth,height:image.naturalHeight,keepAspect:true,opacity:1,locked:true,visible:true,x:0,y:0,rotation:0};
 }
};
function openDatabase():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open("dmk-floorplan-assets",1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("images"))req.result.createObjectStore("images");};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
