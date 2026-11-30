import React, { useCallback, useEffect, useState } from 'react';
import { TopToolbar } from './components/ui/TopToolbar';
import { LeftSidebar } from './components/ui/LeftSidebar';
import { RightInspector } from './components/ui/RightInspector';
import { StepStrip } from './components/ui/StepStrip';
import { ExportModal } from './components/ui/ExportModal';
import { KendoViewport, ProjectedPinMap } from './components/scene/KendoViewport';
import { AnnotationOverlay } from './components/annotations/AnnotationOverlay';
import { useStudioStore } from './store/useStudioStore';
import { AnchorTargetType } from './types/kendo';
import { BONE_DEFINITIONS } from './rig/skeleton';

const TARGET_FRIENDLY_LABELS: Partial<Record<AnchorTargetType, string>> = {
  head: 'Men',
  neck: 'Tsuki',
  spineUpper: 'Do',
  handR: 'Migi-Kote',
  handL: 'Hidari-Kote',
  footL: 'Hidari-Ashi',
  footR: 'Migi-Ashi',
  pelvis: 'Koshi (Hips)',
  weapon_kensen: 'Kensen',
  weapon_monouchi: 'Monouchi',
  weapon_tsuba: 'Tsuba / Tenouchi',
  weapon_tsukagashira: 'Tsukagashira',
};

export const App: React.FC = () => {
  const [projectedPins, setProjectedPins] = useState<ProjectedPinMap>({});
  const [exportOpen, setExportOpen] = useState(false);

  const activeTool = useStudioStore((s) => s.activeTool);
  const activeColor = useStudioStore((s) => s.activeAnnotationColor);
  const selectedAnnotationId = useStudioStore((s) => s.selectedAnnotationId);
  const hoveredTarget = useStudioStore((s) => s.hoveredTarget);
  const isExporting = useStudioStore((s) => s.isExporting);
  const addAnnotation = useStudioStore((s) => s.addAnnotation);
  const deleteAnnotation = useStudioStore((s) => s.deleteAnnotation);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);

  const handlePlacePinOnTarget = useCallback(
    (actorId: string, target: AnchorTargetType) => {
      const defaultLabel =
        TARGET_FRIENDLY_LABELS[target] ??
        BONE_DEFINITIONS[target as keyof typeof BONE_DEFINITIONS]?.label ??
        target;
      addAnnotation({
        id: `pin_${Math.random().toString(36).slice(2, 9)}`,
        kind: 'body_pin',
        actorId,
        target,
        labelOffset: [0.07, -0.11],
        label: defaultLabel,
        symbol: 'target_ring',
        color: activeColor,
      });
      setActiveTool('select_pose');
    },
    [activeColor, addAnnotation, setActiveTool]
  );

  // Global keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete selected annotation, Escape tool)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationId) {
        e.preventDefault();
        deleteAnnotation(selectedAnnotationId);
      } else if (e.key === 'Escape') {
        setActiveTool('select_pose');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteAnnotation, redo, selectedAnnotationId, setActiveTool, undo]);

  return (
    <div className="studio-shell">
      <TopToolbar onOpenExportModal={() => setExportOpen(true)} />

      <div className="studio-workspace">
        <LeftSidebar />

        <main className="viewport-stage">
          {activeTool !== 'select_pose' && (
            <div className="viewport-tool-banner">
              {activeTool === 'place_body_pin' &&
                'Click any body part (Men, Kote, Do, Left Foot) or Shinai section to attach a 3D target callout • Esc to cancel'}
              {activeTool === 'draw_curved_arrow' &&
                'Click & drag across the frame to draw a curved swing arrow (drag orange handle afterward to adjust arc) • Esc to cancel'}
              {activeTool === 'draw_straight_arrow' &&
                'Click & drag to draw a straight direction or Maai line arrow • Esc to cancel'}
              {activeTool === 'place_badge' &&
                'Click anywhere on the frame to stamp a numbered badge • Esc to cancel'}
              {activeTool === 'place_note' &&
                'Click anywhere on the frame to place a text callout note • Esc to cancel'}
            </div>
          )}

          <div
            className="canvas-paper-frame"
            style={{
              cursor: hoveredTarget && activeTool === 'select_pose' ? 'pointer' : undefined,
            }}
          >
            <KendoViewport
              onProjectedPinsUpdate={setProjectedPins}
              onPlacePinOnTarget={handlePlacePinOnTarget}
            />
            <AnnotationOverlay projectedPins={projectedPins} />
          </div>

          {hoveredTarget && !isExporting && (
            <div className="viewport-hover-pill">
              <strong>{hoveredTarget.actorName}</strong>
              <span>•</span>
              <span>{hoveredTarget.label}</span>
            </div>
          )}
        </main>

        <RightInspector />
      </div>

      <StepStrip />

      {exportOpen && <ExportModal onClose={() => setExportOpen(false)} />}
    </div>
  );
};
