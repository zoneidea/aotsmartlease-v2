"use client";

import { Copy, Maximize2, Pentagon, RotateCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { facilitySymbols, facilityTypes, type FacilitySymbol, type FacilityType } from "@/lib/facilitySymbols";
import { useEditorStore } from "@/stores/editorStore";
import type { Facility } from "@/types/editor";
import NumberField from "./NumberField";

const types = Object.keys(facilityTypes) as FacilityType[];

function SymbolSelect({ type, value, onChange }: {
  type: FacilityType;
  value: FacilitySymbol;
  onChange: (value: FacilitySymbol) => void;
}) {
  const symbols = facilityTypes[type].symbols;
  if (symbols.length === 1) return null;
  const label = type === "escalator" ? "Direction" : "Symbol";
  return <label className="field-label">
    {label}
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value as FacilitySymbol)}>
      {symbols.map(symbol => <option key={symbol} value={symbol}>{facilitySymbols[symbol].label}</option>)}
    </select>
  </label>;
}

export function FacilityTools() {
  const { mode, tool, placement, setFacilityPlacement, doc, selectedId, setSelected, setTool } = useEditorStore();
  const drawingBoundary = tool === "restroom-boundary";
  const placing = tool === "place-facility";
  const facilities = doc.facilities?.filter(item => item.floorId === doc.meta.floor) ?? [];
  return <>
    <div className="tool-grid facility-tools">
      {types.map(type => {
        const { label, symbols } = facilityTypes[type];
        const active = placing && placement.type === type;
        const symbol = active ? placement.iconType : symbols[0];
        return <button type="button" key={type} className={`tool-tile ${active ? "active" : ""}`}
          aria-pressed={active} disabled={mode !== "2d"} onClick={() => setFacilityPlacement(type, symbol)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={facilitySymbols[symbol].path}/></svg>
          <span>{label}</span>
        </button>;
      })}
    </div>
    <button type="button" className="outline-wide facility-boundary-tool"
      aria-pressed={drawingBoundary} disabled={mode !== "2d"} onClick={() => setFacilityPlacement(
        "restroom", placement.type === "restroom" ? placement.iconType : "restroom-unisex", true,
      )}>
      <Pentagon size={16}/>Draw restroom boundary
    </button>
    {(placing || drawingBoundary) && <SymbolSelect type={placement.type} value={placement.iconType}
      onChange={symbol => setFacilityPlacement(placement.type, symbol, drawingBoundary)}/>}
    {facilities.length > 0 && <label className="field-label">
      Find a facility
      <select aria-label="Find a facility" disabled={mode !== "2d"}
        value={facilities.find(item => item.id === selectedId)?.id ?? ""}
        onChange={e => { setTool("select"); setSelected(e.target.value); }}>
        <option value="" disabled>Choose a facility…</option>
        {facilities.map(item => <option key={item.id} value={item.id}>
          {item.name || facilityTypes[item.type].label}
        </option>)}
      </select>
    </label>}
  </>;
}

export function FacilityProperties({ facility }: { facility: Facility }) {
  const { updateFacility, deleteFacility, duplicateFacility, save } = useEditorStore();
  const patch = (changes: Partial<Facility>) => updateFacility(facility.id, item => ({ ...item, ...changes }));
  return <aside className="right-panel">
    <div className="properties-header">
      <strong>Facility properties</strong><span className="property-id">{facility.floorId}</span>
    </div>
    <div className="properties-scroll">
      <div className="property-group">
        <h3>General</h3>
        <label className="field-label">Facility name
          <input value={facility.name} onChange={e => patch({ name: e.target.value })}/>
        </label>
        <label className="field-label">Facility type
          <select aria-label="Facility type" value={facility.type} onChange={e => {
            const type = e.target.value as FacilityType;
            patch({ type, iconType: facilityTypes[type].symbols[0] });
          }}>
            {types.map(type => <option key={type} value={type}>{facilityTypes[type].label}</option>)}
          </select>
        </label>
        <SymbolSelect type={facility.type} value={facility.iconType} onChange={iconType => patch({ iconType })}/>
        {facility.type === "atm" && <label className="field-label">Bank
          <input value={facility.bank ?? ""} onChange={e => patch({ bank: e.target.value })}/>
        </label>}
        <label className="field-label">Details
          <textarea rows={3} value={facility.details} onChange={e => patch({ details: e.target.value })}/>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={facility.labelVisible} onChange={e => patch({ labelVisible: e.target.checked })}/> Show label
        </label>
      </div>
      <div className="property-group">
        <h3>Position & size</h3>
        <div className="two-cols">
          <NumberField label="X position" value={facility.x} suffix="px" onChange={x => patch({ x })}/>
          <NumberField label="Y position" value={facility.y} suffix="px" onChange={y => patch({ y })}/>
          <NumberField label="Width" value={facility.width} min={1} suffix="px" onChange={width => patch({ width })}/>
          <NumberField label="Height" value={facility.height} min={1} suffix="px" onChange={height => patch({ height })}/>
        </div>
        <NumberField label="Rotation" value={facility.rotation} suffix="°" onChange={rotation => patch({ rotation })}/>
        <div className="button-row">
          <button type="button" className="light-button" onClick={() => patch({ rotation: (facility.rotation + 15) % 360 })}>
            <RotateCw size={15}/>Rotate 15°
          </button>
          <button type="button" className="light-button" onClick={() => patch({ width: facility.width * 1.1, height: facility.height * 1.1 })}>
            <Maximize2 size={15}/>Resize 110%
          </button>
        </div>
        {facility.boundary && <small className="help-text">Drag the symbol inside the selected area to move it. Drag the area to move both.</small>}
      </div>
    </div>
    <div className="properties-actions">
      <Button size="sm" onClick={save}><Save size={17}/>Save</Button>
      <button type="button" className="light-button" onClick={() => duplicateFacility(facility.id)}><Copy size={17}/>Duplicate</button>
      <button type="button" className="light-button danger-text" onClick={() => deleteFacility(facility.id)}><Trash2 size={17}/>Delete</button>
    </div>
  </aside>;
}
