"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, Layer, Group, Rect, Line, Text, Circle, Transformer, Image as KonvaImage, Path } from "react-konva";
import { Eye, EyeOff, Focus, Hand, Maximize2, Minus, Plus } from "lucide-react";
import type Konva from "konva";
import type { Block, Point } from "@/types/editor";
import { usedSpaceCodes, useEditorStore } from "@/stores/editorStore";
import { newBlock } from "@/lib/seed";
import { commercialDemo } from "@/lib/commercialDemo";
import { pathData, snapValue } from "@/lib/geometry";
import { slideSpace, spaceCanFit, spaceFootprint } from "@/lib/spaceCollision";
import { backgroundPlacement, fitView, gridStep, legacyCanvas, planBounds, planFrame, spaceExtent, zoomAt } from "@/lib/planView";
import { facilityWithBoundary, newFacility, signedDoubleArea } from "@/lib/facilityGeometry";
import { facilitySymbols } from "@/lib/facilitySymbols";
import FacilityNode from "./FacilityNode";
import PlanGrid from "./PlanGrid";

function newZonedBlock(...args: Parameters<typeof newBlock>) {
  const block = newBlock(...args);
  const { zones } = commercialDemo.loadAdmin();
  const zone = zones.find(item => item.name === block.zoning) ?? zones[0];
  return { ...block, zoning: zone.name, fillColor: zone.fill, borderColor: zone.edge };
}

function useImage(src: string | undefined) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImage(null);
    if (!src) return;
    const img = new Image();
    img.onload = () => setImage(img);
    img.onerror = () => useEditorStore.getState().setMessage("Could not load the background image");
    img.src = src;
    return () => { img.onload = null; img.onerror = null; };
  }, [src]);
  return image;
}

export default function FloorCanvas() {
  const container = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformer = useRef<Konva.Transformer>(null);
  const nodeRefs = useRef<Record<string, Konva.Group>>({});
  const panning = useRef<{pointer: number; from: Point; pan: Point; clearOnClick?: boolean; moved?: boolean} | null>(null);
  const [draggingView, setDraggingView] = useState(false);
  const [size, setSize] = useState({width: 1, height: 1});
  const [start, setStart] = useState<Point | null>(null);
  const [draft, setDraft] = useState<Point | null>(null);
  const [poly, setPoly] = useState<Point[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [showSpaces, setShowSpaces] = useState(true);
  const blockDrag = useRef<{id: string; position: Point} | null>(null);
  const {doc, tool, selectedId, zoom, pan, mode, setSelected, setTool, setView, addBlock, updateBlock,
    placement: facilityPlacement, addFacility, updateFacility, updateDoc} = useEditorStore();
  const world = doc.canvas ?? legacyCanvas;
  const {width: WORLD_W, height: WORLD_H} = world;
  const frame = useMemo(() => planFrame(doc), [doc]);
  const boundsRef = useRef(planBounds(frame));
  boundsRef.current = planBounds(frame);
  const step = gridStep(doc.settings.scale);
  const selected = doc.blocks.find(b => b.id === selectedId);
  const obstacles = useMemo(() => doc.blocks.map(block => spaceFootprint(block.geometry, block.id)), [doc.blocks]);
  const facilities = doc.facilities?.filter(item => item.floorId === doc.meta.floor);
  const selectedFacility = facilities?.find(item => item.id === selectedId);
  const bg = useImage(doc.background?.dataUrl);
  const placement = doc.background && backgroundPlacement(doc.background, world);
  const isTransparentPlan = doc.background?.visible && doc.background.type === "image" && /^data:image\/(png|webp)[;,]/i.test(doc.background.dataUrl);
  const placingFacility = tool === "place-facility";
  const tracingRestroom = tool === "restroom-boundary";
  const tracingOutline = tool === "plan-outline";
  const tracing = tool === "polygon" || tool === "curve" || tracingRestroom || tracingOutline;
  const center = {x: size.width / 2, y: size.height / 2};
  const cursor = draggingView ? "grabbing" : tool === "pan" || tool === "select" ? "grab" : "crosshair";
  const rectangleDraft: Block["geometry"] | null = start && draft && (tool === "rectangle" || tool === "rounded") ? {
    type: tool, x: Math.min(start.x, draft.x), y: Math.min(start.y, draft.y),
    width: Math.abs(start.x - draft.x), height: Math.abs(start.y - draft.y),
    rotation: 0, points: [], cornerRadius: 24, extrusionHeight: 22,
  } : null;
  const validDraft = rectangleDraft && rectangleDraft.width >= 3 && rectangleDraft.height >= 3 &&
    spaceCanFit(rectangleDraft, obstacles) ? rectangleDraft : null;

  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      if (width < 1 || height < 1) return;
      setSize({width, height});
      setView(fitView({width, height}, boundsRef.current));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [setView, WORLD_W, WORLD_H]);

  useEffect(() => {
    const t = transformer.current;
    if (!t) return;
    const node = selectedId && nodeRefs.current[selectedId];
    const canTransform = selectedFacility || (showSpaces && selected?.visible && !selected.locked);
    t.nodes(node && canTransform && tool === "select" ? [node] : []);
    t.getLayer()?.batchDraw();
  }, [selectedId, selected, selectedFacility, showSpaces, tool]);

  useEffect(() => {
    setPoly([]); setDraft(null); setStart(null); setHover(null);
  }, [tool, WORLD_W, WORLD_H]);

  useEffect(() => {
    if (!tracing) return;
    const removeLast = (event: KeyboardEvent) => {
      if (event.key !== "Backspace" || (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      event.preventDefault();
      setPoly(points => points.slice(0, -1));
    };
    window.addEventListener("keydown", removeLast);
    return () => window.removeEventListener("keydown", removeLast);
  }, [tracing]);

  const snapPosition = (x: number, y: number) => ({
    x: snapValue(x, doc.settings.snap, step.x), y: snapValue(y, doc.settings.snap, step.y),
  });
  const pointer = () => {
    const p = stageRef.current?.getPointerPosition();
    return p && snapPosition((p.x - pan.x) / zoom, (p.y - pan.y) / zoom);
  };
  const constrainBlockDrag = (block: Block, absolute: Point) => {
    const footprint = obstacles.find(item => item.id === block.id);
    if (!footprint) return absolute;
    const target = snapPosition((absolute.x - pan.x) / zoom, (absolute.y - pan.y) / zoom);
    const from = blockDrag.current?.id === block.id ? blockDrag.current.position : block.geometry;
    const position = slideSpace(footprint, block.geometry, from, target, obstacles);
    blockDrag.current = { id: block.id, position };
    return { x: position.x * zoom + pan.x, y: position.y * zoom + pan.y };
  };
  const finishBlockDrag = (block: Block, event: Konva.KonvaEventObject<DragEvent>) => {
    if (event.target !== event.currentTarget) return;
    const position = blockDrag.current?.id === block.id ? blockDrag.current.position : block.geometry;
    blockDrag.current = null;
    const saved = updateBlock(block.id, old => ({ ...old, geometry: { ...old.geometry, x: position.x, y: position.y } }));
    if (saved) event.target.position({ x: saved.geometry.x, y: saved.geometry.y });
    setSelected(block.id);
  };
  const finishBlockTransform = (block: Block, node: Konva.Node) => {
    const sx = node.scaleX(), sy = node.scaleY();
    const { width, height, points } = block.geometry;
    const saved = updateBlock(block.id, old => ({
      ...old,
      geometry: {
        ...old.geometry, ...snapPosition(node.x(), node.y()), width: Math.max(10, width * sx),
        height: Math.max(10, height * sy), rotation: node.rotation(),
        points: points.map(point => ({
          x: point.x * sx, y: point.y * sy,
          inX: point.inX === undefined ? undefined : point.inX * sx,
          inY: point.inY === undefined ? undefined : point.inY * sy,
          outX: point.outX === undefined ? undefined : point.outX * sx,
          outY: point.outY === undefined ? undefined : point.outY * sy,
        })),
      },
    }));
    node.scale({ x: 1, y: 1 });
    if (saved) {
      node.position({ x: saved.geometry.x, y: saved.geometry.y });
      node.rotation(saved.geometry.rotation);
    }
  };
  const focusSpace = (id: string) => {
    const block = doc.blocks.find(b => b.id === id);
    if (!block) return;
    setSelected(id); setTool("select"); setShowSpaces(true);
    setView(fitView(size, spaceExtent(block), Math.min(75, size.width / 5, size.height / 5), 1));
  };
  const focusFacility = () => {
    if (!selectedFacility) return;
    const node = nodeRefs.current[selectedFacility.id];
    const layer = node?.getLayer();
    if (!node || !layer) return;
    setTool("select");
    setView(fitView(size, node.getClientRect({ relativeTo: layer, skipStroke: true }),
      Math.min(75, size.width / 5, size.height / 5), 1));
  };
  const finishPolygon = () => {
    if (poly.length < 3) return;
    if (Math.abs(signedDoubleArea(poly)) < 2) {
      useEditorStore.getState().setMessage("Add a point away from the line to enclose an area");
      return;
    }
    if (tracingOutline) {
      const outline = { points: poly };
      const next = { ...doc, background: null, outline };
      updateDoc(() => next);
      setView(fitView(size, planBounds(planFrame(next))));
      setTool("select");
      setPoly([]);
      return;
    }
    if (tracingRestroom) {
      const restroom = newFacility("restroom", facilityPlacement.iconType, doc.meta.floor, poly[0], 1);
      addFacility(facilityWithBoundary(restroom, poly));
      setPoly([]);
      return;
    }
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    const b = newZonedBlock(tool === "curve" ? "curve" : "polygon", x, y, Math.max(...xs) - x, Math.max(...ys) - y, usedSpaceCodes(doc));
    b.geometry.points = poly.map(p => ({x: p.x - x, y: p.y - y}));
    if (tool === "curve") b.geometry.points = b.geometry.points.map((p, i, a) => {
      const prev = a[(i + a.length - 1) % a.length], next = a[(i + 1) % a.length];
      const dx = (next.x - prev.x) * .15, dy = (next.y - prev.y) * .15;
      return {...p, inX: p.x - dx, inY: p.y - dy, outX: p.x + dx, outY: p.y + dy};
    });
    if (addBlock(b)) { setShowSpaces(true); setPoly([]); }
  };
  const pointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (e.evt.button !== 0) return;
    if (e.target !== stageRef.current && e.target.name() !== "workspace") return;
    if (tool === "select" && container.current) {
      container.current.setPointerCapture(e.evt.pointerId);
      panning.current = { pointer: e.evt.pointerId, from: { x: e.evt.clientX, y: e.evt.clientY }, pan, clearOnClick: true };
      return;
    }
    const p = pointer();
    if (!p) return;
    if (placingFacility) {
      const size = Math.max(12, Math.min(WORLD_H * .12, Math.round(24 / zoom)));
      addFacility(newFacility(facilityPlacement.type, facilityPlacement.iconType, doc.meta.floor, p, size));
      return;
    }
    if (tool === "rectangle" || tool === "rounded") { setStart(p); setDraft(p); }
    if (tracing) {
      setPoly(points => points.at(-1)?.x === p.x && points.at(-1)?.y === p.y ? points : [...points, p]);
      setDraft(p);
    }
  };
  const pointerUp = () => {
    if (validDraft) {
      const { type, x, y, width, height } = validDraft;
      if (addBlock(newZonedBlock(type, x, y, width, height, usedSpaceCodes(doc)))) setShowSpaces(true);
    }
    setStart(null);
  };
  return <>
    <div className="plan-browser" role="group" aria-label="Plan navigation">
      <select aria-label="Find a space" value={selected?.id ?? ""} onChange={e=>focusSpace(e.target.value)}>
        <option value="" disabled>Find a space…</option>
        {doc.blocks.map(b=><option key={b.id} value={b.id}>{b.spaceCode} · {b.name}{b.visible ? "" : " (hidden)"}</option>)}
      </select>
      <button title={selectedFacility ? "Zoom to selected facility" : "Zoom to selected space"}
        disabled={!selected && !selectedFacility} onClick={() => selectedFacility ? focusFacility() : selected && focusSpace(selected.id)}>
        <Focus size={16}/><span>Locate</span>
      </button>
      <button aria-pressed={showSpaces} onClick={()=>{setShowSpaces(!showSpaces);setHover(null);}}><span>{showSpaces ? "Hide spaces" : "Show spaces"}</span>{showSpaces ? <Eye size={16}/> : <EyeOff size={16}/>}</button>
    </div>
    <div ref={container} className="canvas-shell" data-testid="canvas-shell" style={{cursor}}
      onPointerDownCapture={e=>{
        if (e.button !== 1 && (tool !== "pan" || e.button !== 0)) return;
        if ((e.target as HTMLElement).closest("button")) return;
        e.preventDefault(); e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        panning.current = {pointer:e.pointerId, from:{x:e.clientX,y:e.clientY}, pan};
        setDraggingView(true);
      }}
      onPointerMoveCapture={e=>{
        const drag = panning.current;
        if (drag?.pointer !== e.pointerId) return;
        e.stopPropagation();
        const x = e.clientX - drag.from.x, y = e.clientY - drag.from.y;
        if (!drag.moved && Math.hypot(x, y) < 3) return;
        if (!drag.moved) { drag.moved = true; setDraggingView(true); }
        setView({zoom,pan:{x:drag.pan.x + x, y:drag.pan.y + y}});
      }}
      onPointerUpCapture={e=>{
        const drag = panning.current;
        if (drag?.pointer !== e.pointerId) return;
        e.stopPropagation();
        if (drag.clearOnClick && !drag.moved) setSelected(null);
        panning.current = null;
        setDraggingView(false);
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onLostPointerCapture={()=>{panning.current=null;setDraggingView(false);}}
      onDoubleClick={e=>{if(tracing && e.target instanceof Element && e.target.closest(".konvajs-content"))finishPolygon();}}>
    <Stage ref={stageRef} width={size.width} height={size.height} onPointerDown={pointerDown}
      onPointerMove={()=>{if(start || (tracing && poly.length))setDraft(pointer() ?? null);}}
      onPointerUp={pointerUp} onPointerCancel={()=>{setStart(null);setDraft(null);}}
      onWheel={e=>{
        e.evt.preventDefault();
        const anchor=stageRef.current?.getPointerPosition();
        if(anchor)setView(zoomAt(zoom,pan,anchor,zoom*(e.evt.deltaY>0?1/1.2:1.2)));
      }} style={{cursor}}>
    <Layer x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom}>
      {frame.points ? <Path name="workspace" x={frame.origin.x} y={frame.origin.y} data={pathData(frame.points)} fill="#f6fbff" stroke="#6b9bb9" strokeWidth={1.5} strokeScaleEnabled={false}/>
        : !doc.background?.visible && <Rect name="workspace" width={WORLD_W} height={WORLD_H} fill="#fff" stroke="#c6d5df" strokeScaleEnabled={false}/>}
      {bg && placement && doc.background?.visible && <KonvaImage image={bg}
        width={placement.width} height={placement.height} offsetX={placement.offsetX} offsetY={placement.offsetY}
        x={placement.origin.x+doc.background.x} y={placement.origin.y+doc.background.y}
        rotation={doc.background.rotation} opacity={doc.background.opacity}
        listening={!doc.background.locked && tool==="select"} draggable={!doc.background.locked && tool==="select"}
        onDragEnd={e=>{const x=Math.round(e.target.x()-placement.origin.x),y=Math.round(e.target.y()-placement.origin.y);
          useEditorStore.getState().updateDoc(d=>({...d,background:d.background?{...d.background,x,y}:null}));
        }}/>}
 {!doc.canvas&&!doc.background&&!doc.outline&&<Group listening={false} opacity={.72}><Rect x={22} y={40} width={995} height={565} fill="#e4f1fd" cornerRadius={20}/><Line points={[0,210,210,145,480,107,777,159,1040,260]} stroke="#bed5e9" strokeWidth={38} lineCap="round"/><Line points={[0,225,210,160,480,122,777,174,1040,275]} stroke="#ffffff" strokeWidth={18} lineCap="round"/><Line points={[0,508,201,541,428,575,760,583,1040,508]} stroke="#a6c9e5" strokeWidth={115} lineCap="round"/><Line points={[0,508,201,541,428,575,760,583,1040,508]} stroke="#ffffff" strokeWidth={84} lineCap="round"/><Rect x={428} y={265} width={205} height={164} fill="#8fc2e4" stroke="#ffffff" strokeWidth={12} rotation={15}/><Text x={427} y={322} width={196} text="CENTRAL ATRIUM" align="center" fontSize={18} fontStyle="bold" fill="#2973a5"/></Group>}
 </Layer>
 {doc.settings.grid && (!isTransparentPlan || bg) && <Layer listening={false} x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom}>
   <PlanGrid frame={frame} step={step} zoom={zoom} mask={isTransparentPlan ? bg ?? undefined : undefined}/>
 </Layer>}
 <Layer x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom}>
 {showSpaces && doc.blocks.map(b => b.visible && <Group
   key={b.id} ref={node => { if (node) nodeRefs.current[b.id] = node; else delete nodeRefs.current[b.id]; }}
   listening={tool === "select" || tool === "points"}
   x={b.geometry.x} y={b.geometry.y} rotation={b.geometry.rotation}
   draggable={mode === "2d" && tool === "select" && !b.locked}
   dragBoundFunc={absolute => constrainBlockDrag(b, absolute)}
   onDragEnd={event => finishBlockDrag(b, event)}
   onTransformEnd={event => finishBlockTransform(b, event.target)}
   onClick={event => { event.cancelBubble = true; setSelected(b.id); }}
   onTap={event => { event.cancelBubble = true; setSelected(b.id); }}
   onMouseEnter={() => setHover(b.id)} onMouseLeave={() => setHover(null)}>
 {(b.geometry.type==="rectangle"||b.geometry.type==="rounded")?<Rect width={b.geometry.width} height={b.geometry.height} cornerRadius={b.geometry.type==="rounded"?b.geometry.cornerRadius:0} fill={b.fillColor} stroke={selectedId===b.id?"#0968dd":b.borderColor} strokeWidth={selectedId===b.id?2:b.borderWidth} strokeScaleEnabled={false} opacity={b.opacity} shadowColor="#376894" />:<Path data={pathData(b.geometry.points)} fill={b.fillColor} stroke={selectedId===b.id?"#0968dd":b.borderColor} strokeWidth={selectedId===b.id?2:b.borderWidth} strokeScaleEnabled={false} opacity={b.opacity} shadowColor="#376894" />}
 {b.labelVisible&&<Text text={b.spaceCode} x={0} height={b.geometry.height} verticalAlign="middle" width={b.geometry.width} align="center" fontSize={Math.max(5,Math.min(b.geometry.height*.55,b.geometry.width/(b.spaceCode.length*.8),14/zoom))} fontStyle="bold" fill="#102849" listening={false}/>}
 {selectedId===b.id&&!b.locked&&tool==="points"&&(b.geometry.type==="polygon"||b.geometry.type==="curve")&&b.geometry.points.map((p,i)=><Group key={i}>
 {b.geometry.type==="curve"&&(["in","out"] as const).map(which=>{const hx=which==="in"?p.inX:p.outX,hy=which==="in"?p.inY:p.outY;if(hx===undefined||hy===undefined)return null;return <Group key={which}><Line points={[p.x,p.y,hx,hy]} stroke="#1281cb" dash={[3,3]} strokeWidth={1}/><Circle x={hx} y={hy} radius={4/zoom} strokeScaleEnabled={false} fill="#ffffff" stroke="#1281cb" draggable onDragEnd={e=>{const x=e.target.x(),y=e.target.y();const saved=updateBlock(b.id,old=>({...old,geometry:{...old.geometry,points:old.geometry.points.map((q,j)=>j===i?{...q,[which==="in"?"inX":"outX"]:x,[which==="in"?"inY":"outY"]:y}:q)}}));const point=saved?.geometry.points[i];if(point)e.target.position({x:(which==="in"?point.inX:point.outX)??hx,y:(which==="in"?point.inY:point.outY)??hy});}}/></Group>;})}
 <Circle x={p.x} y={p.y} radius={5/zoom} strokeScaleEnabled={false} fill="#ffffff" stroke="#0968dd" strokeWidth={2} draggable onDragEnd={e=>{const x=snapValue(e.target.x(),doc.settings.snap,step.x),y=snapValue(e.target.y(),doc.settings.snap,step.y);const saved=updateBlock(b.id,old=>({...old,geometry:{...old.geometry,points:old.geometry.points.map((q,j)=>j===i?{...q,x,y}:q)}}));e.target.position(saved?.geometry.points[i]??p);}} onDblClick={e=>{e.cancelBubble=true;if(b.geometry.points.length<=3)return;updateBlock(b.id,old=>({...old,geometry:{...old.geometry,points:old.geometry.points.filter((_,j)=>j!==i)}}));}}/>
 </Group>)}
 </Group>)}
 {facilities?.map(facility => <FacilityNode key={facility.id} facility={facility}
   zoom={zoom} snap={snapPosition} editable={tool === "select"} selected={facility.id === selectedId}
   nodeRef={node => {
     if (node) nodeRefs.current[facility.id] = node;
     else delete nodeRefs.current[facility.id];
   }}
   select={() => setSelected(facility.id)}
   change={changes => updateFacility(facility.id, item => ({ ...item, ...changes }))}/>)}
 {showSpaces&&selected?.visible&&!selected.locked&&tool==="points"&&(selected.geometry.type==="polygon"||selected.geometry.type==="curve")&&<Text x={selected.geometry.x} y={selected.geometry.y-26} text="Drag points · double-click a point to remove · click Add point in properties" fontSize={11} fill="#075ba6"/>}
 {validDraft && <Rect listening={false} x={validDraft.x} y={validDraft.y}
   width={validDraft.width} height={validDraft.height}
   cornerRadius={validDraft.type === "rounded" ? validDraft.cornerRadius : 0}
   fill="#49c5d9" opacity={.5} stroke="#0873be" strokeScaleEnabled={false}/>}
 {tracing && poly.length>0 && <Group listening={false}>
   <Line points={[...poly,...(draft?[draft]:[])].flatMap(p=>[p.x,p.y])} stroke="#005caa" strokeWidth={2} strokeScaleEnabled={false}/>
   {poly.map((p,i)=><Circle key={i} x={p.x} y={p.y} radius={3/zoom} fill="white" stroke="#005caa" strokeWidth={1} strokeScaleEnabled={false}/>)}
 </Group>}
 <Transformer ref={transformer} rotateEnabled flipEnabled={false} anchorSize={8} borderStroke="#0968dd" anchorStroke="#0968dd" anchorFill="#ffffff" boundBoxFunc={(oldBox,newBox)=>newBox.width<2||newBox.height<2?oldBox:newBox}/>
 </Layer></Stage>
 {(placingFacility || ((tracingRestroom || tracingOutline) && poly.length === 0)) && <div className="canvas-hint" role="status">
   {placingFacility ? `Place ${facilitySymbols[facilityPlacement.iconType].label} · Click the plan` : tracingOutline ? "Draw plan outline · Click the corners" : "Draw restroom boundary · Click the corners"} {" · "}
   <button type="button" onClick={() => setTool("select")}>Cancel</button>
 </div>}
 {tracing && poly.length > 0 && <div className="canvas-hint">
   {tracingRestroom ? "Restroom boundary · " : tracingOutline ? "Plan outline · " : ""}{poly.length} points · <button onClick={() => setPoly(points => points.slice(0, -1))}>Undo point</button>
   {" · "}<button onClick={finishPolygon} disabled={poly.length < 3}>{tracingOutline ? "Use as background" : "Finish shape"}</button>
   {" · "}<button onClick={() => { setPoly([]); setDraft(null); if (tracingRestroom || tracingOutline) setTool("select"); }}>Cancel</button>
 </div>}
 {showSpaces&&hover&&mode==="2d"&&<div className="canvas-hover">{doc.blocks.find(b=>b.id===hover)?.name}</div>}
 </div>
 <div className="floating-tools">
   <button onClick={()=>setTool(tool==="pan"?"select":"pan")} aria-pressed={tool==="pan"} title="Pan the drawing"><Hand size={16}/></button>
   <button onClick={()=>setView(zoomAt(zoom,pan,center,zoom/1.5))} title="Zoom out"><Minus size={17}/></button>
   <strong>{Math.round(zoom*100)}%</strong>
   <button onClick={()=>setView(zoomAt(zoom,pan,center,zoom*1.5))} title="Zoom in"><Plus size={17}/></button>
   <button onClick={()=>setView(fitView(size,boundsRef.current))} title="Fit to screen"><Maximize2 size={17}/></button>
 </div>
 </>;
}
