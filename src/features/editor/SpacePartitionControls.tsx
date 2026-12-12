"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Combine, SplitSquareHorizontal, X } from "lucide-react";
import { mergeSpaces, originalMerge, splitSpaceGeometry } from "@/lib/spaceLineage";
import { clipLayout, mergeGeometry, sameFootprint } from "@/lib/spaceTopology";
import { splitLayouts, type SplitLayout } from "@/lib/spacePartition";
import { usedSpaceCodes, useEditorStore } from "@/stores/editorStore";

export default function SpacePartitionControls() {
  const { doc, selectedId, mode, updateDoc, setSelected, setTool, setMessage } = useEditorStore();
  const [operation, setOperation] = useState<"split" | "merge" | null>(null);
  const [layout, setLayout] = useState<SplitLayout | "restore">("columns");
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const eligible = doc.blocks.filter(block => block.visible && !block.locked);
  const selected = eligible.find(block => block.id === selectedId);
  const candidates = eligible.filter(block => block.id !== selectedId);
  const mergeSelection = selected ? [selected, ...candidates.filter(block => extraIds.includes(block.id))] : [];
  const previousMerge = selected && originalMerge(doc, selected);
  let canRestore = false;
  let mergeError = "";
  try {
    if (selected && previousMerge) canRestore = sameFootprint(selected.geometry, previousMerge.after[0].geometry);
    if (operation === "merge" && extraIds.length) mergeGeometry(mergeSelection);
  } catch (cause) {
    mergeError = cause instanceof Error ? cause.message : "Could not validate the boundary.";
  }

  useEffect(() => {
    if (operation && !dialog.current?.open) dialog.current?.showModal();
  }, [operation]);

  const close = () => { dialog.current?.close(); setOperation(null); };
  const open = (next: "split" | "merge") => {
    setLayout(canRestore ? "restore" : "columns");
    setExtraIds([]);
    setReason("");
    setError("");
    setOperation(next);
  };

  const apply = (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !operation) return;
    try {
      const current = useEditorStore.getState().doc;
      const anchor = current.blocks.find(space => space.id === selected.id);
      if (!anchor) throw new Error("This space is no longer available.");
      const reserved = usedSpaceCodes(current);
      const details = { actor: "Demo Admin", reason };
      const others = extraIds.map(id => current.blocks.find(space => space.id === id));
      if (others.some(space => !space)) throw new Error("A selected space is no longer available.");
      const result = operation === "merge" ?
        mergeSpaces(current, [anchor.spaceCode, ...others.map(space => space!.spaceCode)], details, reserved) :
        splitSpaceGeometry(current, anchor.spaceCode, layout === "restore" ? { restore: true } :
          { geometries: clipLayout(anchor.geometry, splitLayouts[layout].cells) }, details, reserved);
      if (!updateDoc(() => result.plan)) return;
      setSelected(result.change.after[0].id);
      setTool("select");
      setMessage(`${operation === "merge" ? "Merged" : "Split"} spaces: ${result.change.after.map(space => space.spaceCode).join(", ")}`);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change these spaces.");
    }
  };

  return <>
    <div className="partition-buttons">
      <button className="light-button" type="button" disabled={!selected || mode !== "2d"} onClick={() => open("split")}><SplitSquareHorizontal size={16}/>Split space</button>
      <button className="light-button" type="button" disabled={!selected || mode !== "2d" || !candidates.length} onClick={() => open("merge")}><Combine size={16}/>Merge spaces</button>
    </div>
    {!selected && <small className="help-text">Select a visible, unlocked space.</small>}
    {operation && selected && <dialog ref={dialog} className="floor-dialog partition-dialog" aria-labelledby="partition-title" onClose={() => setOperation(null)}>
      <div className="floor-dialog-heading"><div><h2 id="partition-title">{operation === "split" ? "Split space" : "Merge spaces"}</h2><p>{selected.spaceCode} · {selected.name}</p></div><button type="button" className="floor-close" aria-label="Close" onClick={close}><X size={19}/></button></div>
      <form onSubmit={apply}>
        <div className="floor-dialog-body">
          {operation === "split" ? <fieldset className="partition-options">
            <legend>Choose a split layout</legend>
            {canRestore && previousMerge && <label className="partition-option">
              <input type="radio" name="split-layout" value="restore" checked={layout === "restore"} onChange={() => setLayout("restore")}/>
              <strong>Restore original spaces</strong><small>{previousMerge.before.map(space => space.spaceCode).join(", ")}</small>
            </label>}
            {(Object.keys(splitLayouts) as SplitLayout[]).map(key => <label className="partition-option" key={key}>
              <input type="radio" name="split-layout" value={key} checked={layout === key} onChange={() => setLayout(key)}/>
              <span className="partition-picture" aria-hidden="true">
                {splitLayouts[key].cells.map(([left, top, right, bottom], index) =>
                  <span key={index} style={{ gridColumn: `${Math.round(left * 6) + 1} / ${Math.round(right * 6) + 1}`, gridRow: `${top * 2 + 1} / ${bottom * 2 + 1}` }}>{index + 1}</span>)}
              </span>
              <strong>{splitLayouts[key].label}</strong>
            </label>)}
          </fieldset> : <fieldset className="merge-options">
            <legend>Select other spaces to combine</legend>
            <p>Spaces must share edges and form one footprint without gaps or overlaps. The combined space receives a new Space ID.</p>
            <div className="merge-list">{candidates.map(block => <label key={block.id}>
              <input type="checkbox" checked={extraIds.includes(block.id)} onChange={event => setExtraIds(event.target.checked ? [...extraIds, block.id] : extraIds.filter(id => id !== block.id))}/>
              <strong>{block.spaceCode}</strong><span>{block.name}</span>
            </label>)}</div>
            <p role="status">{mergeError || (extraIds.length ? `${mergeSelection.length} spaces ready to merge.` : "Select at least one adjoining space.")}</p>
          </fieldset>}
          <label className="field-label">Reason<textarea required maxLength={500} rows={2} value={reason} onChange={event => setReason(event.target.value)}/></label>
          {error && <p className="demo-error" role="alert">{error}</p>}
        </div>
        <div className="floor-dialog-actions"><button type="button" className="demo-secondary" onClick={close}>Cancel</button><button type="submit" className="demo-primary" disabled={!reason.trim() || (operation === "merge" && (!extraIds.length || Boolean(mergeError)))}>{operation === "split" ? "Apply split" : "Apply merge"}</button></div>
      </form>
    </dialog>}
  </>;
}
