"use client";

import { useMemo } from "react";
import { Group, Image as KonvaImage, Shape } from "react-konva";
import type { Point } from "@/types/editor";
import type { planFrame } from "@/lib/planView";

const tileSize = 64;

export default function PlanGrid({ frame, step, zoom, mask }: {
  frame: ReturnType<typeof planFrame>; step: Point; zoom: number; mask?: HTMLImageElement;
}) {
  const { width, height, origin, rotation, offsetX, offsetY, points } = frame;
  const tile = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = tileSize;
    const context = canvas.getContext("2d")!;
    const opacity = Math.min(0.25, 0.25 * Math.min(step.x, step.y) * zoom / 5);
    context.fillStyle = `rgba(59, 113, 146, ${opacity})`;
    context.fillRect(0, 0, Math.min(tileSize / 3, tileSize * 0.6 / (step.x * zoom)), tileSize);
    context.fillRect(0, 0, tileSize, Math.min(tileSize / 3, tileSize * 0.6 / (step.y * zoom)));
    return canvas;
  }, [step.x, step.y, zoom]);

  return <Group listening={false} x={origin.x} y={origin.y} rotation={rotation} offsetX={offsetX} offsetY={offsetY}
    clipFunc={points && (context => {
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach(point => context.lineTo(point.x, point.y));
      context.closePath();
    })}>
    <Shape sceneFunc={context => {
      const pattern = context.createPattern(tile, "repeat");
      if (!pattern) return;
      // Undo the surface transform for the grid pattern while retaining the surface clip.
      pattern.setTransform(new DOMMatrix()
        .translate(offsetX, offsetY).rotate(-rotation).translate(-origin.x, -origin.y)
        .scale(step.x / tileSize, step.y / tileSize));
      context.save();
      context.setAttr("fillStyle", pattern);
      context.fillRect(0, 0, width, height);
      context.restore();
    }}/>
    {mask && <KonvaImage image={mask} width={width} height={height} globalCompositeOperation="destination-in"/>}
  </Group>;
}
