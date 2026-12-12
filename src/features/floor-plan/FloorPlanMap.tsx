"use client";

import { useId, useMemo } from "react";
import { Focus, Maximize, Minus, Plus } from "lucide-react";
import { facilitySymbols } from "@/lib/facilitySymbols";
import { hexShade, pathData } from "@/lib/geometry";
import { planExtrusion } from "@/lib/planExtrusion";
import { backgroundPlacement, legacyCanvas, planBounds, planFrame, spaceExtent } from "@/lib/planView";
import type { Tenant } from "@/lib/commercialDemo";
import type { Block, DocumentData } from "@/types/editor";
import { daysUntilExpiry, displayedStatus } from "./spaceData";
import type { AlertRule, Zone } from "@/lib/adminMaster";
import { usePlanViewport } from "./usePlanViewport";

function SpaceTile({ block, tenant, zone, alerts, selected, minimumDepth, onSelect }: {
  block: Block; tenant?: Tenant; zone?: Zone; alerts: AlertRule[]; selected: boolean; minimumDepth: number; onSelect: () => void;
}) {
  const g = block.geometry;
  const status = displayedStatus(block, tenant);
  const { fill, edge } = zone ?? { fill: block.fillColor, edge: block.borderColor };
  const label = `${block.spaceCode} · ${tenant?.shopName || block.name} · ${status}`;
  const days = daysUntilExpiry(tenant);
  const expiryColor = days === null || days < 0 ? null : alerts.find(rule => days <= rule.days)?.color;
  const { footprint, lift, walls } = planExtrusion(block, minimumDepth);
  const marker = Math.min(g.width, g.height) * 0.14;
  const fontSize = Math.min(g.height * 0.52, g.width / Math.max(3, block.spaceCode.length * 0.67));
  return <g className="floor-map-tile" data-selected={selected} role="button" tabIndex={0} aria-label={label} aria-pressed={selected}
    transform={`translate(${g.x} ${g.y}) rotate(${g.rotation})`} onClick={onSelect}
    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(); } }}>
    <title>{label}</title>
    <path className="floor-map-footprint" d={footprint} fill={edge} fillOpacity={0.18} stroke={edge} strokeOpacity={0.64} strokeWidth={0.8} vectorEffect="non-scaling-stroke"/>
    {walls.map(wall => <path className="floor-map-wall" key={wall.d} d={wall.d} fill={hexShade(fill, wall.shade)} stroke={edge} strokeOpacity={0.55} strokeWidth={0.65} strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
    <g transform={`translate(${lift.x} ${lift.y})`}>
      <path className="floor-map-face" d={footprint} fill={hexShade(fill, 4)} stroke={selected ? "#057bc3" : "#fbfffd"} strokeWidth={selected ? 2.1 : 1} strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      {expiryColor && <circle pointerEvents="none" cx={g.width - marker * 1.5} cy={marker * 1.5} r={marker * 0.82} fill={expiryColor} stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke"/>}
      {block.labelVisible && <text className="floor-map-text" textAnchor="middle" dominantBaseline="central" x={g.width / 2} y={g.height / 2} fontSize={fontSize}>{block.spaceCode}</text>}
    </g>
  </g>;
}

export default function FloorPlanMap({ plan, blocks, tenants, zones, alerts, selected, onSelect, onLocate }: {
  plan: DocumentData; blocks: Block[]; tenants: Map<string, Tenant>; selected?: Block;
  zones: ReadonlyMap<string, Zone>; alerts: AlertRule[];
  onSelect: (id: string) => void; onLocate: (id: string) => void;
}) {
  const grid = useId();
  const hint = useId();
  const world = plan.canvas ?? legacyCanvas;
  const frame = useMemo(() => planFrame(plan), [plan]);
  const bounds = useMemo(() => frame.points || (plan.background?.visible && plan.background.realSizeM) ? planBounds(frame) : world, [frame, plan.background, world]);
  const { surface, size, view, dragging, locate, changeZoom, reset, zoomPercent, canZoomIn, canZoomOut, handlers } = usePlanViewport(bounds);
  const bg = plan.background;
  const placement = bg && backgroundPlacement(bg, world);
  const gridSize = world.width / 75;
  // SVG paints later elements on top. Compare the floor footprints, which stay fixed as roofs rise.
  const drawOrder = useMemo(() => blocks
    .map(block => ({ block, left: spaceExtent(block).x }))
    .sort((a, b) => b.left - a.left), [blocks]);
  const locateSpace = (id: string) => {
    const block = blocks.find(item => item.id === id);
    if (!block) return;
    locate(spaceExtent(block));
    onLocate(id);
  };

  return <>
    <header className="floor-map-heading">
      <h2>{plan.meta.building} · {plan.meta.floor}</h2>
      <div className="floor-space-controls" role="group" aria-label="Plan navigation">
        <label className="floor-select"><span>Space</span><select aria-label="Find a space" value={selected?.id ?? ""} disabled={!blocks.length} onChange={event => locateSpace(event.target.value)}>
          <option value="" disabled>Find a space…</option>
          {blocks.map(block => <option key={block.id} value={block.id}>{block.spaceCode} · {tenants.get(block.spaceCode.toLowerCase())?.shopName || block.name}</option>)}
        </select></label>
        <button type="button" className="demo-secondary floor-locate" disabled={!selected} onClick={() => selected && locateSpace(selected.id)}><Focus size={15}/>Locate</button>
      </div>
    </header>
    <div className="floor-map-stage">
    <span id={hint} className="floor-map-hint">Scroll or pinch to zoom · Drag to move</span>
    <svg ref={surface} className="floor-map" data-dragging={dragging} aria-label="Interactive floor plan" aria-describedby={hint} tabIndex={0} viewBox={`0 0 ${size.width} ${size.height}`} {...handlers}>
      <defs><pattern id={grid} width={gridSize} height={gridSize} patternUnits="userSpaceOnUse"><path d={`M ${gridSize} 0 H 0 V ${gridSize}`} fill="none" stroke="#dce8f1" strokeWidth="1" vectorEffect="non-scaling-stroke"/></pattern></defs>
      <g data-testid="floor-plan-camera" transform={`translate(${view.pan.x} ${view.pan.y}) scale(${view.zoom})`}>
      {frame.points ? <path d={pathData(frame.points)} transform={`translate(${frame.origin.x} ${frame.origin.y})`} fill={`url(#${grid})`} stroke="#6b9bb9" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        : <rect width={world.width} height={world.height} rx={gridSize} fill={`url(#${grid})`} stroke="#cfdeeb" strokeWidth="1" vectorEffect="non-scaling-stroke"/>}
      {bg?.visible && bg.dataUrl && placement && <image href={bg.dataUrl} opacity={bg.opacity * 0.52} width={placement.width} height={placement.height}
        x={-placement.offsetX} y={-placement.offsetY} preserveAspectRatio="none"
        transform={`translate(${placement.origin.x + bg.x} ${placement.origin.y + bg.y}) rotate(${bg.rotation})`}/>}
      {plan.facilities?.filter(item => item.floorId === plan.meta.floor).map(item => {
        const symbol = facilitySymbols[item.iconType];
        const size = Math.min(item.width, item.height, world.width / 55);
        return <g key={item.id} transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`} pointerEvents="none">
          {item.boundary && <polygon points={item.boundary.points.map(point => `${point.x * item.width},${point.y * item.height}`).join(" ")} fill="#d0ebfc" fillOpacity=".55" stroke="#3d83b7" vectorEffect="non-scaling-stroke"/>}
          <svg x={item.boundary ? item.boundary.icon.x * item.width - size / 2 : 0} y={item.boundary ? item.boundary.icon.y * item.height - size / 2 : 0} width={size} height={size} viewBox="0 0 24 24"><title>{item.name}</title><path d={symbol.path} stroke={symbol.color} strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </g>;
      })}
      {drawOrder.map(({ block }) => <SpaceTile key={block.id} block={block} tenant={tenants.get(block.spaceCode.toLowerCase())} zone={zones.get(block.zoning)} alerts={alerts} selected={block.id === selected?.id}
        minimumDepth={world.width / 235} onSelect={() => onSelect(block.id)}/>)}
      </g>
    </svg>
    {!blocks.length && <p className="floor-map-empty" role="status">
      {plan.blocks.length ? "No spaces match these filters." : "No spaces have been added to this floor yet."}
    </p>}
    <div className="floor-map-controls" aria-label="Map zoom">
      <button type="button" aria-label="Zoom out" disabled={!canZoomOut} onClick={() => changeZoom(1 / 1.4)}><Minus size={17}/></button>
      <output aria-label="Zoom level">{zoomPercent}%</output>
      <button type="button" aria-label="Zoom in" disabled={!canZoomIn} onClick={() => changeZoom(1.4)}><Plus size={17}/></button>
      <button type="button" onClick={reset}><Maximize size={14}/>Fit</button>
    </div>
    </div>
  </>;
}
