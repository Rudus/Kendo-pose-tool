import React, { useEffect, useRef, useState } from 'react';
import { AnnotationColor, AnnotationItem } from '../../types/kendo';
import { useStudioStore } from '../../store/useStudioStore';
import { ProjectedPinMap } from '../scene/KendoViewport';

export function resolveAnnotationHex(color: AnnotationColor): string {
  if (color === 'red') return '#dc2626';
  if (color === 'gray') return '#475569';
  return '#0f172a';
}

/**
 * Shared 2D Canvas renderer so exported PNGs / Clipboard images render
 * identical razor-sharp vector arrows, target rings, callouts, and badges.
 */
export function drawAnnotationsOnCanvas2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  annotations: AnnotationItem[],
  projectedPins: ProjectedPinMap
): void {
  const scale = Math.max(1, Math.min(width, height) / 720);

  const drawArrowHead = (
    tipX: number,
    tipY: number,
    angle: number,
    size: number,
    color: string
  ) => {
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.44);
    ctx.lineTo(-size * 0.78, 0);
    ctx.lineTo(-size, size * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  for (const ann of annotations) {
    const stroke = resolveAnnotationHex(ann.color);
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.fillStyle = stroke;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (ann.kind === 'curved_arrow') {
      const sx = ann.start[0] * width;
      const sy = ann.start[1] * height;
      const cx = ann.control[0] * width;
      const cy = ann.control[1] * height;
      const ex = ann.end[0] * width;
      const ey = ann.end[1] * height;

      const sw = (ann.strokeWidth ?? 3.5) * scale;
      ctx.lineWidth = sw;
      if (ann.dashed) ctx.setLineDash([8 * scale, 6 * scale]);

      // Shorten curve very slightly so thick stroke doesn't poke past arrowhead tip
      const angle = Math.atan2(ey - cy, ex - cx);
      const stopX = ex - Math.cos(angle) * (sw * 1.4);
      const stopY = ey - Math.sin(angle) * (sw * 1.4);

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, stopX, stopY);
      ctx.stroke();
      ctx.setLineDash([]);

      drawArrowHead(ex, ey, angle, 15 * scale, stroke);

      if (ann.label) {
        const midX = 0.25 * sx + 0.5 * cx + 0.25 * ex;
        const midY = 0.25 * sy + 0.5 * cy + 0.25 * ey - 10 * scale;
        ctx.font = `700 ${Math.round(14 * scale)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * scale;
        ctx.strokeText(ann.label, midX, midY);
        ctx.fillText(ann.label, midX, midY);
      }
    } else if (ann.kind === 'straight_arrow') {
      const sx = ann.start[0] * width;
      const sy = ann.start[1] * height;
      const ex = ann.end[0] * width;
      const ey = ann.end[1] * height;
      const sw = (ann.strokeWidth ?? 3) * scale;
      ctx.lineWidth = sw;
      if (ann.dashed) ctx.setLineDash([8 * scale, 6 * scale]);

      const angle = Math.atan2(ey - sy, ex - sx);
      const stopX = ex - Math.cos(angle) * (sw * 1.4);
      const stopY = ey - Math.sin(angle) * (sw * 1.4);
      const startX = ann.doubleHeaded ? sx + Math.cos(angle) * (sw * 1.4) : sx;
      const startY = ann.doubleHeaded ? sy + Math.sin(angle) * (sw * 1.4) : sy;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(stopX, stopY);
      ctx.stroke();
      ctx.setLineDash([]);

      drawArrowHead(ex, ey, angle, 14 * scale, stroke);
      if (ann.doubleHeaded) {
        drawArrowHead(sx, sy, angle + Math.PI, 14 * scale, stroke);
      }

      if (ann.label) {
        const midX = (sx + ex) * 0.5;
        const midY = (sy + ey) * 0.5 - 8 * scale;
        ctx.font = `700 ${Math.round(13 * scale)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * scale;
        ctx.strokeText(ann.label, midX, midY);
        ctx.fillText(ann.label, midX, midY);
      }
    } else if (ann.kind === 'body_pin') {
      const proj = projectedPins[ann.id];
      if (!proj) {
        ctx.restore();
        continue;
      }
      const px = proj[0] * width;
      const py = proj[1] * height;
      const lx = (proj[0] + ann.labelOffset[0]) * width;
      const ly = (proj[1] + ann.labelOffset[1]) * height;

      // White halo + target marker on body/sword
      if (ann.symbol === 'target_ring') {
        ctx.lineWidth = 4 * scale;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, 10 * scale, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 2.4 * scale;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.arc(px, py, 10 * scale, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 3.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (ann.symbol === 'cross') {
        const r = 7 * scale;
        ctx.lineWidth = 2.5 * scale;
        ctx.beginPath();
        ctx.moveTo(px - r, py - r);
        ctx.lineTo(px + r, py + r);
        ctx.moveTo(px + r, py - r);
        ctx.lineTo(px - r, py + r);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 5.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      if (ann.label) {
        // Leader line
        ctx.lineWidth = 1.8 * scale;
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(lx, ly);
        ctx.stroke();

        ctx.font = `700 ${Math.round(13.5 * scale)}px Inter, system-ui, sans-serif`;
        const metrics = ctx.measureText(ann.label);
        const padX = 7 * scale;
        const boxW = metrics.width + padX * 2;
        const boxH = 22 * scale;

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.8 * scale;
        ctx.beginPath();
        ctx.roundRect(lx - boxW / 2, ly - boxH / 2, boxW, boxH, 4 * scale);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = stroke;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ann.label, lx, ly + 0.5 * scale);
      }
    } else if (ann.kind === 'badge') {
      const bx = ann.position[0] * width;
      const by = ann.position[1] * height;
      const r = 15 * scale;

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4 * scale;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = stroke;
      ctx.font = `800 ${Math.round(16 * scale)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ann.text, bx, by + 1 * scale);
    } else if (ann.kind === 'note') {
      const nx = ann.position[0] * width;
      const ny = ann.position[1] * height;
      ctx.font = `600 ${Math.round(14 * scale)}px Inter, system-ui, sans-serif`;
      const lines = ann.text.split('\n');
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 30);
      const lineH = 19 * scale;
      const padX = 9 * scale;
      const padY = 6 * scale;
      const boxW = maxLineW + padX * 2;
      const boxH = lines.length * lineH + padY * 2;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.roundRect(nx - boxW / 2, ny - boxH / 2, boxW, boxH, 5 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = stroke;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, nx, ny - boxH / 2 + padY + idx * lineH);
      });
    }

    ctx.restore();
  }
}

interface AnnotationOverlayProps {
  projectedPins: ProjectedPinMap;
}

export const AnnotationOverlay: React.FC<AnnotationOverlayProps> = ({ projectedPins }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1000, height: 700 });
  const [draftArrow, setDraftArrow] = useState<{
    start: [number, number];
    current: [number, number];
  } | null>(null);
  const [dragHandle, setDragHandle] = useState<{
    annId: string;
    handle: 'start' | 'control' | 'end' | 'position' | 'pin_label';
  } | null>(null);

  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeColor = useStudioStore((s) => s.activeAnnotationColor);
  const activeDashed = useStudioStore((s) => s.activeAnnotationDashed);
  const selectedAnnotationId = useStudioStore((s) => s.selectedAnnotationId);
  const isExporting = useStudioStore((s) => s.isExporting);

  const addAnnotation = useStudioStore((s) => s.addAnnotation);
  const updateAnnotation = useStudioStore((s) => s.updateAnnotation);
  const selectAnnotation = useStudioStore((s) => s.selectAnnotation);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const pushHistory = useStudioStore((s) => s.pushHistory);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const annotations = currentFrame?.annotations ?? [];

  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) setSize({ width, height });
      }
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  const toNorm = (clientX: number, clientY: number): [number, number] => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return [0.5, 0.5];
    return [
      Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width)),
      Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height)),
    ];
  };

  const isDrawingMode =
    activeTool === 'draw_curved_arrow' ||
    activeTool === 'draw_straight_arrow' ||
    activeTool === 'place_badge' ||
    activeTool === 'place_note';

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    if (!isDrawingMode) return;
    e.stopPropagation();
    const pt = toNorm(e.clientX, e.clientY);

    if (activeTool === 'place_badge') {
      const nextNum =
        annotations.filter((a) => a.kind === 'badge').length + 1;
      addAnnotation({
        id: `ann_${Math.random().toString(36).slice(2, 9)}`,
        kind: 'badge',
        position: pt,
        text: String(nextNum),
        color: activeColor,
      });
      setActiveTool('select_pose');
      return;
    }

    if (activeTool === 'place_note') {
      addAnnotation({
        id: `ann_${Math.random().toString(36).slice(2, 9)}`,
        kind: 'note',
        position: pt,
        text: 'Keep left fist on centerline',
        color: activeColor,
      });
      setActiveTool('select_pose');
      return;
    }

    if (activeTool === 'draw_curved_arrow' || activeTool === 'draw_straight_arrow') {
      setDraftArrow({ start: pt, current: pt });
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (draftArrow) {
      setDraftArrow({ ...draftArrow, current: toNorm(e.clientX, e.clientY) });
      return;
    }
    if (dragHandle) {
      const pt = toNorm(e.clientX, e.clientY);
      updateAnnotation(dragHandle.annId, (ann) => {
        if (ann.kind === 'curved_arrow') {
          if (dragHandle.handle === 'start') return { ...ann, start: pt };
          if (dragHandle.handle === 'control') return { ...ann, control: pt };
          if (dragHandle.handle === 'end') return { ...ann, end: pt };
        } else if (ann.kind === 'straight_arrow') {
          if (dragHandle.handle === 'start') return { ...ann, start: pt };
          if (dragHandle.handle === 'end') return { ...ann, end: pt };
        } else if (ann.kind === 'badge' || ann.kind === 'note') {
          if (dragHandle.handle === 'position') return { ...ann, position: pt };
        } else if (ann.kind === 'body_pin') {
          const base = projectedPins[ann.id] ?? [0.5, 0.5];
          return {
            ...ann,
            labelOffset: [pt[0] - base[0], pt[1] - base[1]],
          };
        }
        return ann;
      });
    }
  };

  const handlePointerUp = () => {
    if (draftArrow) {
      const dx = draftArrow.current[0] - draftArrow.start[0];
      const dy = draftArrow.current[1] - draftArrow.start[1];
      if (Math.hypot(dx, dy) > 0.02) {
        const id = `ann_${Math.random().toString(36).slice(2, 9)}`;
        if (activeTool === 'draw_curved_arrow') {
          // Default upward textbook arc like Screen #2!
          const midX = (draftArrow.start[0] + draftArrow.current[0]) * 0.5;
          const midY = (draftArrow.start[1] + draftArrow.current[1]) * 0.5 - 0.14;
          addAnnotation({
            id,
            kind: 'curved_arrow',
            start: draftArrow.start,
            control: [midX, Math.max(0.04, midY)],
            end: draftArrow.current,
            color: activeColor,
            dashed: activeDashed,
            strokeWidth: 3.5,
          });
        } else {
          addAnnotation({
            id,
            kind: 'straight_arrow',
            start: draftArrow.start,
            end: draftArrow.current,
            color: activeColor,
            dashed: activeDashed,
            strokeWidth: 3,
          });
        }
        setActiveTool('select_pose');
      }
      setDraftArrow(null);
    }
    if (dragHandle) {
      setDragHandle(null);
    }
  };

  const { width, height } = size;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: isDrawingMode || dragHandle ? 'auto' : 'none',
        cursor: isDrawingMode ? 'crosshair' : 'default',
        zIndex: 10,
      }}
    >
      <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          {(['black', 'red', 'gray'] as AnnotationColor[]).map((col) => (
            <marker
              key={col}
              id={`arrowhead_${col}`}
              markerWidth="10"
              markerHeight="10"
              refX="8"
              refY="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 L 2 5 z" fill={resolveAnnotationHex(col)} />
            </marker>
          ))}
        </defs>

        {/* Render existing annotations */}
        {annotations.map((ann) => {
          const stroke = resolveAnnotationHex(ann.color);
          const isSelected = ann.id === selectedAnnotationId && !isExporting;

          if (ann.kind === 'curved_arrow') {
            const sx = ann.start[0] * width;
            const sy = ann.start[1] * height;
            const cx = ann.control[0] * width;
            const cy = ann.control[1] * height;
            const ex = ann.end[0] * width;
            const ey = ann.end[1] * height;
            const pathD = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
            const midX = 0.25 * sx + 0.5 * cx + 0.25 * ex;
            const midY = 0.25 * sy + 0.5 * cy + 0.25 * ey - 10;

            return (
              <g
                key={ann.id}
                style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                }}
              >
                {/* Wide invisible hit target */}
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={16} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={ann.strokeWidth ?? 3.5}
                  strokeDasharray={ann.dashed ? '8 6' : undefined}
                  strokeLinecap="round"
                  markerEnd={`url(#arrowhead_${ann.color})`}
                />
                {ann.label && (
                  <text
                    x={midX}
                    y={midY}
                    textAnchor="middle"
                    fontSize={14}
                    fontWeight={700}
                    fill={stroke}
                    stroke="#ffffff"
                    strokeWidth={3.5}
                    paintOrder="stroke"
                  >
                    {ann.label}
                  </text>
                )}

                {isSelected && (
                  <>
                    <line
                      x1={sx}
                      y1={sy}
                      x2={cx}
                      y2={cy}
                      stroke="#3b82f6"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={ex}
                      y1={ey}
                      x2={cx}
                      y2={cy}
                      stroke="#3b82f6"
                      strokeDasharray="3 3"
                    />
                    {(['start', 'control', 'end'] as const).map((hKey) => {
                      const hx = hKey === 'start' ? sx : hKey === 'control' ? cx : ex;
                      const hy = hKey === 'start' ? sy : hKey === 'control' ? cy : ey;
                      return (
                        <circle
                          key={hKey}
                          cx={hx}
                          cy={hy}
                          r={6.5}
                          fill={hKey === 'control' ? '#f59e0b' : '#2563eb'}
                          stroke="#ffffff"
                          strokeWidth={2}
                          style={{ cursor: 'grab' }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            pushHistory();
                            setDragHandle({ annId: ann.id, handle: hKey });
                          }}
                        />
                      );
                    })}
                  </>
                )}
              </g>
            );
          }

          if (ann.kind === 'straight_arrow') {
            const sx = ann.start[0] * width;
            const sy = ann.start[1] * height;
            const ex = ann.end[0] * width;
            const ey = ann.end[1] * height;

            return (
              <g
                key={ann.id}
                style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                }}
              >
                <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="transparent" strokeWidth={16} />
                <line
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke={stroke}
                  strokeWidth={ann.strokeWidth ?? 3}
                  strokeDasharray={ann.dashed ? '8 6' : undefined}
                  strokeLinecap="round"
                  markerEnd={`url(#arrowhead_${ann.color})`}
                  markerStart={ann.doubleHeaded ? `url(#arrowhead_${ann.color})` : undefined}
                />
                {ann.label && (
                  <text
                    x={(sx + ex) * 0.5}
                    y={(sy + ey) * 0.5 - 8}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={700}
                    fill={stroke}
                    stroke="#ffffff"
                    strokeWidth={3.5}
                    paintOrder="stroke"
                  >
                    {ann.label}
                  </text>
                )}
                {isSelected &&
                  (['start', 'end'] as const).map((hKey) => (
                    <circle
                      key={hKey}
                      cx={hKey === 'start' ? sx : ex}
                      cy={hKey === 'start' ? sy : ey}
                      r={6.5}
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth={2}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        pushHistory();
                        setDragHandle({ annId: ann.id, handle: hKey });
                      }}
                    />
                  ))}
              </g>
            );
          }

          if (ann.kind === 'body_pin') {
            const proj = projectedPins[ann.id];
            if (!proj) return null;
            const px = proj[0] * width;
            const py = proj[1] * height;
            const lx = (proj[0] + ann.labelOffset[0]) * width;
            const ly = (proj[1] + ann.labelOffset[1]) * height;

            return (
              <g
                key={ann.id}
                style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                }}
              >
                {ann.label && (
                  <line x1={px} y1={py} x2={lx} y2={ly} stroke={stroke} strokeWidth={1.8} />
                )}

                {ann.symbol === 'target_ring' ? (
                  <>
                    <circle cx={px} cy={py} r={10} fill="none" stroke="#ffffff" strokeWidth={4} />
                    <circle cx={px} cy={py} r={10} fill="none" stroke={stroke} strokeWidth={2.4} />
                    <circle cx={px} cy={py} r={3.5} fill={stroke} />
                  </>
                ) : ann.symbol === 'cross' ? (
                  <path
                    d={`M ${px - 7} ${py - 7} L ${px + 7} ${py + 7} M ${px + 7} ${py - 7} L ${px - 7} ${py + 7}`}
                    stroke={stroke}
                    strokeWidth={2.5}
                  />
                ) : (
                  <circle cx={px} cy={py} r={5.5} fill={stroke} stroke="#ffffff" strokeWidth={1.5} />
                )}

                {ann.label && (
                  <g
                    transform={`translate(${lx}, ${ly})`}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      selectAnnotation(ann.id);
                      pushHistory();
                      setDragHandle({ annId: ann.id, handle: 'pin_label' });
                    }}
                  >
                    <rect
                      x={-Math.max(48, ann.label.length * 4.4 + 10)}
                      y={-12}
                      width={Math.max(96, ann.label.length * 8.8 + 20)}
                      height={24}
                      rx={4}
                      fill="#ffffff"
                      stroke={isSelected ? '#2563eb' : stroke}
                      strokeWidth={isSelected ? 2.2 : 1.7}
                    />
                    <text
                      x={0}
                      y={1}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={13}
                      fontWeight={700}
                      fill={stroke}
                    >
                      {ann.label}
                    </text>
                  </g>
                )}
              </g>
            );
          }

          if (ann.kind === 'badge') {
            const bx = ann.position[0] * width;
            const by = ann.position[1] * height;
            return (
              <g
                key={ann.id}
                transform={`translate(${bx}, ${by})`}
                style={{ pointerEvents: 'auto', cursor: 'grab' }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                  pushHistory();
                  setDragHandle({ annId: ann.id, handle: 'position' });
                }}
              >
                <circle
                  cx={0}
                  cy={0}
                  r={15}
                  fill="#ffffff"
                  stroke={isSelected ? '#2563eb' : stroke}
                  strokeWidth={2.4}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={16}
                  fontWeight={800}
                  fill={stroke}
                >
                  {ann.text}
                </text>
              </g>
            );
          }

          if (ann.kind === 'note') {
            const nx = ann.position[0] * width;
            const ny = ann.position[1] * height;
            const boxW = Math.max(90, ann.text.length * 7.8 + 20);
            return (
              <g
                key={ann.id}
                transform={`translate(${nx}, ${ny})`}
                style={{ pointerEvents: 'auto', cursor: 'grab' }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  selectAnnotation(ann.id);
                  pushHistory();
                  setDragHandle({ annId: ann.id, handle: 'position' });
                }}
              >
                <rect
                  x={-boxW / 2}
                  y={-14}
                  width={boxW}
                  height={28}
                  rx={5}
                  fill="rgba(255,255,255,0.95)"
                  stroke={isSelected ? '#2563eb' : stroke}
                  strokeWidth={isSelected ? 2.2 : 1.6}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={13.5}
                  fontWeight={600}
                  fill={stroke}
                >
                  {ann.text}
                </text>
              </g>
            );
          }

          return null;
        })}

        {/* Live preview while dragging a new arrow */}
        {draftArrow && (
          <path
            d={
              activeTool === 'draw_curved_arrow'
                ? `M ${draftArrow.start[0] * width} ${draftArrow.start[1] * height} Q ${((draftArrow.start[0] + draftArrow.current[0]) * 0.5) * width} ${Math.max(0.04, (draftArrow.start[1] + draftArrow.current[1]) * 0.5 - 0.14) * height} ${draftArrow.current[0] * width} ${draftArrow.current[1] * height}`
                : `M ${draftArrow.start[0] * width} ${draftArrow.start[1] * height} L ${draftArrow.current[0] * width} ${draftArrow.current[1] * height}`
            }
            fill="none"
            stroke={resolveAnnotationHex(activeColor)}
            strokeWidth={3}
            strokeDasharray={activeDashed ? '8 6' : undefined}
            markerEnd={`url(#arrowhead_${activeColor})`}
          />
        )}
      </svg>
    </div>
  );
};
