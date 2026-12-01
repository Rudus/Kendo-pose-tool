import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TopToolbar } from './components/ui/TopToolbar';
import { LeftSidebar } from './components/ui/LeftSidebar';
import { RightInspector } from './components/ui/RightInspector';
import { StepStrip } from './components/ui/StepStrip';
import { ExportModal } from './components/ui/ExportModal';
import { PhotoPoseModal, PhotoPoseModalMode } from './components/ui/PhotoPoseModal';
import { StartupModeModal } from './components/ui/StartupModeModal';
import {
  GizmoScreenPos,
  KendoViewport,
  ProjectedPinMap,
} from './components/scene/KendoViewport';
import { AnnotationOverlay } from './components/annotations/AnnotationOverlay';
import { GizmoModeTarget, useStudioStore } from './store/useStudioStore';
import { AnchorTargetType } from './types/kendo';
import { BONE_DEFINITIONS } from './rig/skeleton';
import { Eye, EyeOff, Layers, Move, RotateCw, X } from 'lucide-react';

const GIZMO_SHORT_LABELS: Partial<Record<GizmoModeTarget, string>> = {
  weapon_ik: 'Shinai IK',
  shoulders: 'Shoulders',
  pelvis: 'Hips',
  actor_root: 'Floor Pos',
  foot_l: 'L-Foot',
  foot_r: 'R-Foot',
};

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
  const [gizmoScreenPos, setGizmoScreenPos] = useState<GizmoScreenPos | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const paperFrameRef = useRef<HTMLDivElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [photoPoseMode, setPhotoPoseMode] = useState<PhotoPoseModalMode | null>(null);
  const [showStartupPrompt, setShowStartupPrompt] = useState(true);

  const activeTool = useStudioStore((s) => s.activeTool);
  const activeColor = useStudioStore((s) => s.activeAnnotationColor);
  const selectedAnnotationId = useStudioStore((s) => s.selectedAnnotationId);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const selectedBone = useStudioStore((s) => s.selectedBone);
  const gizmoTarget = useStudioStore((s) => s.gizmoTarget);
  const weaponGizmoSpace = useStudioStore((s) => s.weaponGizmoSpace);
  const hoveredTarget = useStudioStore((s) => s.hoveredTarget);
  const isExporting = useStudioStore((s) => s.isExporting);
  const referenceUnderlay = useStudioStore((s) => s.referenceUnderlay);
  const updateReferenceUnderlay = useStudioStore((s) => s.updateReferenceUnderlay);
  const setReferenceUnderlay = useStudioStore((s) => s.setReferenceUnderlay);
  const addAnnotation = useStudioStore((s) => s.addAnnotation);
  const deleteAnnotation = useStudioStore((s) => s.deleteAnnotation);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setWeaponGizmoSpace = useStudioStore((s) => s.setWeaponGizmoSpace);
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
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !exportOpen &&
        !photoPoseMode &&
        !showStartupPrompt &&
        activeTool === 'select_pose' &&
        gizmoTarget !== 'none'
      ) {
        const k = e.key.toLowerCase();
        if (k === 'r') {
          setWeaponGizmoSpace('rotate');
        } else if (k === 'm' || k === 'g') {
          setWeaponGizmoSpace('translate');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    deleteAnnotation,
    exportOpen,
    gizmoTarget,
    photoPoseMode,
    redo,
    selectedAnnotationId,
    setActiveTool,
    setWeaponGizmoSpace,
    showStartupPrompt,
    undo,
  ]);

  const activeGizmoLabel =
    gizmoTarget === 'bone_fk' && selectedBone
      ? (TARGET_FRIENDLY_LABELS[selectedBone] ?? BONE_DEFINITIONS[selectedBone]?.label ?? selectedBone)
      : (GIZMO_SHORT_LABELS[gizmoTarget] ?? 'Gizmo');

  useEffect(() => {
    const el = paperFrameRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setFrameSize({ w: rect.width, h: rect.height });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showFloatingGizmoSwitcher =
    gizmoScreenPos !== null &&
    !isExporting &&
    activeTool === 'select_pose' &&
    gizmoTarget !== 'none' &&
    selectedActorId !== null &&
    frameSize.w > 0 &&
    frameSize.h > 0;

  let gizmoAnchorX = 0;
  let gizmoAnchorY = 0;
  let gizmoPillX = 0;
  let gizmoPillY = 0;

  if (showFloatingGizmoSwitcher && gizmoScreenPos) {
    gizmoAnchorX = gizmoScreenPos.x * frameSize.w;
    gizmoAnchorY = gizmoScreenPos.y * frameSize.h;

    const horizDir = gizmoScreenPos.x >= 0.5 ? 1 : -1;
    const horizPush = Math.min(165, Math.max(95, frameSize.w * 0.16));
    let rawPillX = gizmoAnchorX + horizDir * horizPush;
    let rawPillY: number;

    if (gizmoScreenPos.y < 0.24) {
      rawPillY = gizmoAnchorY + 150;
    } else if (gizmoScreenPos.y < 0.58) {
      rawPillY = Math.min(gizmoAnchorY - 170, frameSize.h * 0.16);
    } else if (frameSize.h - gizmoAnchorY >= 120) {
      rawPillY = Math.max(gizmoAnchorY + 125, frameSize.h * 0.78);
    } else {
      rawPillY = gizmoAnchorY - 120;
      rawPillX = gizmoAnchorX + horizDir * Math.max(175, frameSize.w * 0.22);
    }

    const padX = 108;
    const padY = 28;
    gizmoPillX = Math.max(padX, Math.min(frameSize.w - padX, rawPillX));
    gizmoPillY = Math.max(padY, Math.min(frameSize.h - padY, rawPillY));
  }

  return (
    <div className="studio-shell">
      <TopToolbar
        onOpenExportModal={() => setExportOpen(true)}
        onOpenPhotoPoseModal={() => setPhotoPoseMode('pose_existing')}
      />

      <div className="studio-workspace">
        <LeftSidebar
          onOpenPhotoPoseModal={() => setPhotoPoseMode('pose_existing')}
          onAddKenshiFromPhoto={() => setPhotoPoseMode('add_new')}
        />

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

          {referenceUnderlay && !isExporting && (
            <div className="reference-underlay-bar">
              <Layers size={13} />
              <span>Reference Underlay</span>
              <button
                className="btn-mini"
                onClick={() => updateReferenceUnderlay({ visible: !referenceUnderlay.visible })}
                title={referenceUnderlay.visible ? 'Hide underlay' : 'Show underlay'}
              >
                {referenceUnderlay.visible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              {referenceUnderlay.visible && (
                <input
                  type="range"
                  min={0.08}
                  max={0.75}
                  step={0.04}
                  value={referenceUnderlay.opacity}
                  onChange={(e) =>
                    updateReferenceUnderlay({ opacity: Number(e.target.value) })
                  }
                  title="Reference photo opacity"
                />
              )}
              <button
                className="btn-mini"
                onClick={() => setPhotoPoseMode('pose_existing')}
                title="Open Photo-to-Pose editor"
              >
                Edit
              </button>
              <button
                className="btn-mini danger"
                onClick={() => setReferenceUnderlay(null)}
                title="Remove reference underlay"
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div
            ref={paperFrameRef}
            className="canvas-paper-frame"
            style={{
              cursor: hoveredTarget && activeTool === 'select_pose' ? 'pointer' : undefined,
            }}
          >
            {referenceUnderlay && referenceUnderlay.visible && !isExporting && (
              <img
                src={referenceUnderlay.dataUrl}
                alt=""
                className="main-viewport-underlay-img"
                style={{ opacity: referenceUnderlay.opacity }}
                draggable={false}
              />
            )}
            <KendoViewport
              onProjectedPinsUpdate={setProjectedPins}
              onPlacePinOnTarget={handlePlacePinOnTarget}
              onGizmoScreenPosUpdate={setGizmoScreenPos}
            />
            <AnnotationOverlay projectedPins={projectedPins} />

            {showFloatingGizmoSwitcher && gizmoScreenPos && (
              <>
                <svg
                  className={`gizmo-leader-svg ${gizmoScreenPos.isDragging ? 'is-dragging' : ''}`}
                  width={frameSize.w}
                  height={frameSize.h}
                  viewBox={`0 0 ${frameSize.w} ${frameSize.h}`}
                >
                  <line
                    x1={gizmoAnchorX}
                    y1={gizmoAnchorY}
                    x2={gizmoPillX}
                    y2={gizmoPillY}
                    stroke="rgba(100, 116, 139, 0.36)"
                    strokeWidth={1.35}
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={gizmoAnchorX}
                    cy={gizmoAnchorY}
                    r={4.5}
                    fill="rgba(59, 130, 246, 0.18)"
                    stroke="rgba(59, 130, 246, 0.45)"
                    strokeWidth={1.25}
                  />
                </svg>

                <div
                  className={`gizmo-floating-switcher ${gizmoScreenPos.isDragging ? 'is-dragging' : ''}`}
                  style={{
                    left: `${gizmoPillX}px`,
                    top: `${gizmoPillY}px`,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="gizmo-floating-label" title="Selected Gizmo Target">
                    {activeGizmoLabel}
                  </span>
                  <div className="gizmo-floating-pills">
                    <button
                      type="button"
                      className={weaponGizmoSpace === 'rotate' ? 'active' : ''}
                      onClick={() => setWeaponGizmoSpace('rotate')}
                      title="Rotate mode (R)"
                    >
                      <RotateCw size={12} />
                      <span>Rotate</span>
                    </button>
                    <button
                      type="button"
                      className={weaponGizmoSpace === 'translate' ? 'active' : ''}
                      onClick={() => setWeaponGizmoSpace('translate')}
                      title="Move / Translate mode (M)"
                    >
                      <Move size={12} />
                      <span>Move</span>
                    </button>
                  </div>
                </div>
              </>
            )}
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
      {photoPoseMode && (
        <PhotoPoseModal
          mode={photoPoseMode}
          onClose={() => setPhotoPoseMode(null)}
        />
      )}
      {showStartupPrompt && (
        <StartupModeModal
          onChoosePhoto={() => {
            setShowStartupPrompt(false);
            setPhotoPoseMode('pose_existing');
          }}
          onChooseManual={() => setShowStartupPrompt(false)}
        />
      )}
    </div>
  );
};
