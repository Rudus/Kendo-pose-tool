import { useStudioStore } from '../store/useStudioStore';
import { drawAnnotationsOnCanvas2D } from '../components/annotations/AnnotationOverlay';

export type ExportLayoutMode = 'single' | 'grid_2x2' | 'strip_horizontal' | 'strip_vertical';

export interface ExportOptions {
  layout: ExportLayoutMode;
  transparentBg: boolean;
  scaleMultiplier: 1 | 2 | 3;
  showPanelNumbers: boolean;
  showPanelDividers: boolean;
}

function waitNextFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Renders either the active frame OR all frames (1..N) into a crisp composite PNG Blob
 * (including 3D-projected pins, curved Bézier arrows, and Screen #2 style step numbers/dividers).
 */
export async function renderIllustrationBlob(options: ExportOptions): Promise<Blob> {
  const handle = window.__kendoViewportHandle;
  if (!handle) {
    throw new Error('3D Viewport is not ready yet.');
  }

  const store = useStudioStore.getState();
  const originalFrameIdx = store.currentFrameIndex;
  const totalFrames = store.frames.length;

  store.setIsExporting(true);
  await waitNextFrames(2);

  try {
    const frameIndices =
      options.layout === 'single'
        ? [originalFrameIdx]
        : Array.from({ length: totalFrames }, (_, i) => i);

    const aspect = handle.getCanvasAspect();
    const panelW = Math.round(960 * options.scaleMultiplier);
    const panelH = Math.round(panelW / Math.max(0.8, Math.min(2.2, aspect)));

    let cols = 1;
    let rows = 1;
    if (options.layout === 'grid_2x2') {
      cols = Math.min(2, frameIndices.length);
      rows = Math.ceil(frameIndices.length / 2);
    } else if (options.layout === 'strip_horizontal') {
      cols = frameIndices.length;
      rows = 1;
    } else if (options.layout === 'strip_vertical') {
      cols = 1;
      rows = frameIndices.length;
    }

    const gap = frameIndices.length > 1 ? Math.round(18 * options.scaleMultiplier) : 0;
    const outerPad = frameIndices.length > 1 ? Math.round(20 * options.scaleMultiplier) : 0;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cols * panelW + (cols - 1) * gap + outerPad * 2;
    outCanvas.height = rows * panelH + (rows - 1) * gap + outerPad * 2;

    const ctx = outCanvas.getContext('2d')!;
    if (!options.transparentBg) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    }

    for (let i = 0; i < frameIndices.length; i++) {
      const fIdx = frameIndices[i];
      if (useStudioStore.getState().currentFrameIndex !== fIdx) {
        useStudioStore.getState().selectFrame(fIdx);
        await waitNextFrames(3);
      } else {
        await waitNextFrames(2);
      }

      const dataUrl = await handle.captureCurrentCanvasDataUrl(
        options.transparentBg,
        options.scaleMultiplier
      );
      const img = await loadImage(dataUrl);
      const pins = handle.getProjectedPins();
      const frame = useStudioStore.getState().frames[fIdx];

      // Composite this panel on its own sub-canvas so annotations clip cleanly to panel bounds
      const panelCanvas = document.createElement('canvas');
      panelCanvas.width = panelW;
      panelCanvas.height = panelH;
      const pCtx = panelCanvas.getContext('2d')!;

      pCtx.drawImage(img, 0, 0, panelW, panelH);
      drawAnnotationsOnCanvas2D(pCtx, panelW, panelH, frame.annotations, pins);

      // Classic Screen #2 panel step number in top-right corner
      if (options.showPanelNumbers && frameIndices.length > 1) {
        const fontSize = Math.round(28 * options.scaleMultiplier);
        pCtx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
        pCtx.fillStyle = '#0f172a';
        pCtx.textAlign = 'right';
        pCtx.textBaseline = 'top';
        pCtx.fillText(
          String(i + 1),
          panelW - Math.round(18 * options.scaleMultiplier),
          Math.round(14 * options.scaleMultiplier)
        );
      }

      const col = i % cols;
      const row = Math.floor(i / cols);
      const destX = outerPad + col * (panelW + gap);
      const destY = outerPad + row * (panelH + gap);
      ctx.drawImage(panelCanvas, destX, destY);
    }

    // Draw classic textbook dotted/stippled dividers between multi-panel rows/cols (like Screen #2!)
    if (options.showPanelDividers && frameIndices.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(2, 2.5 * options.scaleMultiplier);
      ctx.setLineDash([4 * options.scaleMultiplier, 4 * options.scaleMultiplier]);

      for (let r = 1; r < rows; r++) {
        const y = outerPad + r * panelH + (r - 0.5) * gap;
        ctx.beginPath();
        ctx.moveTo(outerPad, y);
        ctx.lineTo(outCanvas.width - outerPad, y);
        ctx.stroke();
      }
      for (let c = 1; c < cols; c++) {
        const x = outerPad + c * panelW + (c - 0.5) * gap;
        ctx.beginPath();
        ctx.moveTo(x, outerPad);
        ctx.lineTo(x, outCanvas.height - outerPad);
        ctx.stroke();
      }
      ctx.restore();
    }

    return await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))),
        'image/png'
      );
    });
  } finally {
    if (useStudioStore.getState().currentFrameIndex !== originalFrameIdx) {
      useStudioStore.getState().selectFrame(originalFrameIdx);
    }
    useStudioStore.getState().setIsExporting(false);
  }
}

export async function copyIllustrationToClipboard(options: ExportOptions): Promise<void> {
  const blob = await renderIllustrationBlob(options);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export async function downloadIllustrationPng(
  options: ExportOptions,
  filenameBase: string
): Promise<void> {
  const blob = await renderIllustrationBlob(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = filenameBase.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'kendo_drill';
  a.href = url;
  a.download = `${safeName}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
