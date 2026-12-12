"use client";

import { useState } from "react";
import { Group, Line, Path, Rect, Text } from "react-konva";
import type Konva from "konva";
import { containsFacilityPoint, facilityIcon } from "@/lib/facilityGeometry";
import { facilitySymbols } from "@/lib/facilitySymbols";
import type { Facility } from "@/types/editor";

export default function FacilityNode({ facility, editable, selected, zoom, snap, nodeRef, select, change }: {
  facility: Facility;
  editable: boolean;
  selected: boolean;
  zoom: number;
  snap: (x: number, y: number) => { x: number; y: number };
  nodeRef: (node: Konva.Group | null) => void;
  select: () => void;
  change: (changes: Partial<Facility>) => void;
}) {
  const [moving, setMoving] = useState(false);
  const { width, height, x, y, rotation, boundary } = facility;
  const icon = facilityIcon(facility);
  const symbol = facilitySymbols[facility.iconType];
  const color = symbol.color ?? "#13517e";
  const glyphSize = Math.min(icon.width, icon.height) * .72;
  const angle = rotation * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const labelX = x + cos * icon.x - sin * icon.y;
  const labelY = y + sin * icon.x + cos * icon.y + (Math.abs(sin) * icon.width + Math.abs(cos) * icon.height) / 2;
  const labelSize = Math.min(14, Math.max(7, icon.height * zoom * .48)) / zoom;
  const labelWidth = Math.max(icon.width, labelSize * (facility.name.length + 1));

  return <>
    <Group ref={nodeRef} x={x} y={y} rotation={rotation} listening={editable} draggable={editable}
      onPointerDown={select}
      onDragStart={() => setMoving(true)}
      onDragEnd={e => {
        setMoving(false);
        if (e.target !== e.currentTarget) return;
        change(snap(e.target.x(), e.target.y()));
      }}
      onTransformStart={() => setMoving(true)}
      onTransformEnd={e => {
        setMoving(false);
        const node = e.target;
        const widthAfter = Math.max(1, width * node.scaleX());
        const heightAfter = Math.max(1, height * node.scaleY());
        node.scale({ x: 1, y: 1 });
        change({ x: node.x(), y: node.y(), rotation: node.rotation(), width: widthAfter, height: heightAfter });
      }}>
      {boundary && <Line points={boundary.points.flatMap(p => [p.x * width, p.y * height])}
        closed fill="rgba(42, 127, 193, .18)" stroke={color} strokeWidth={1.5} strokeScaleEnabled={false}/>}
      <Group x={icon.x} y={icon.y} draggable={Boolean(boundary && selected && editable)}
        onDragEnd={e => {
          if (!boundary) return;
          const position = { x: e.target.x() / width, y: e.target.y() / height };
          if (containsFacilityPoint(boundary.points, position)) change({ boundary: { ...boundary, icon: position } });
          else e.target.position(icon);
        }}>
        <Rect x={-icon.width / 2} y={-icon.height / 2} width={icon.width} height={icon.height}
          cornerRadius={Math.min(icon.width, icon.height) * .17}
          fill={color} stroke="#fff" strokeWidth={1.5} strokeScaleEnabled={false}/>
        <Path data={symbol.path} x={-glyphSize / 2} y={-glyphSize / 2} scaleX={glyphSize / 24} scaleY={glyphSize / 24}
          stroke="#fff" strokeWidth={1.9} lineCap="round" lineJoin="round" listening={false}/>
      </Group>
    </Group>
    {facility.labelVisible && facility.name && !moving && <Text
      x={labelX - labelWidth / 2} y={labelY + 2 / zoom} width={labelWidth}
      text={facility.name} align="center" fontSize={labelSize} fontStyle="bold"
      fill="#102849" stroke="#fff" strokeWidth={2 / zoom} fillAfterStrokeEnabled listening={false}/>}
  </>;
}
