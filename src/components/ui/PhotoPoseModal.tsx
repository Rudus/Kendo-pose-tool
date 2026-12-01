import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { Grid, Line, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Eye,
  ImagePlus,
  Layers,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createDefaultEquipment, useStudioStore } from '../../store/useStudioStore';
import {
  HakamaMode,
  MannequinActor,
  RenderStyle,
  RoleStyle,
  WeaponGripMode,
} from '../../types/kendo';
import { Mannequin } from '../scene/Mannequin';
import {
  DetectedPersonCandidate,
  getVisibleLandmarkIds,
  KENDO_LANDMARK_META,
  KendoLandmarkId,
  KendoPhotoLandmarkMap,
  StanceSolveMode,
  SubjectViewAngle,
} from '../../poseEstimation/types';
import { detectKendoPosesInImage } from '../../poseEstimation/mediaPipeDetector';
import {
  createDefaultLandmarkTemplate,
  solvePoseFromPhotoLandmarks,
  swapArmLandmarksLR,
  swapLegLandmarksLR,
} from '../../poseEstimation/photoPoseSolver';

export type PhotoPoseModalMode = 'pose_existing' | 'add_new';

interface PhotoPoseModalProps {
  mode?: PhotoPoseModalMode;
  onClose: () => void;
}

type PreviewCameraPreset = 'match_photo' | 'side' | 'three_quarter' | 'front' | 'top';

interface PreviewCameraRigProps {
  preset: PreviewCameraPreset;
  nonce: number;
}

const PreviewCameraRig: React.FC<PreviewCameraRigProps> = ({ preset, nonce }) => {
  const { camera } = useThree();
  const orbitRef = useRef<any>(null);

  useEffect(() => {
    if (!orbitRef.current) return;
    const controls = orbitRef.current;
    const target = new THREE.Vector3(0, 0.92, 0);
    const pos = new THREE.Vector3(0, 1.02, 3.85);

    switch (preset) {
      case 'match_photo':
        // Because previewActor uses suggestedRotationY relative to +Z camera, +Z matches photo plane!
        pos.set(0, 1.0, 3.85);
        break;
      case 'side':
        pos.set(0, 1.0, 3.85);
        break;
      case 'three_quarter':
        pos.set(2.35, 1.55, 3.25);
        break;
      case 'front':
        pos.set(3.75, 1.05, 0.02);
        break;
      case 'top':
        pos.set(0, 4.4, 0.02);
        target.set(0, 0, 0);
        break;
    }

    camera.position.copy(pos);
    controls.target.copy(target);
    controls.update();
  }, [camera, preset, nonce]);

  return (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      target={[0, 0.92, 0]}
      enableDamping
      dampingFactor={0.12}
    />
  );
};

const SKELETON_CONNECTIONS_BASE: Array<{
  from: KendoLandmarkId;
  to: KendoLandmarkId;
  color: string;
  dashed?: boolean;
}> = [
  // Center spine
  { from: 'head', to: 'pelvis', color: 'rgba(248, 250, 252, 0.72)', dashed: true },
  // Left side (Blue)
  { from: 'shoulderL', to: 'elbowL', color: '#38bdf8' },
  { from: 'pelvis', to: 'kneeL', color: '#38bdf8' },
  { from: 'kneeL', to: 'ankleL', color: '#38bdf8' },
  // Right side (Coral)
  { from: 'shoulderR', to: 'elbowR', color: '#fb7185' },
  { from: 'pelvis', to: 'kneeR', color: '#fb7185' },
  { from: 'kneeR', to: 'ankleR', color: '#fb7185' },
  // Shoulder girdle
  { from: 'shoulderL', to: 'shoulderR', color: 'rgba(248, 250, 252, 0.65)' },
];

export const PhotoPoseModal: React.FC<PhotoPoseModalProps> = ({
  mode = 'pose_existing',
  onClose,
}) => {
  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const studioRenderStyle = useStudioStore((s) => s.renderStyle);
  const outlineThickness = useStudioStore((s) => s.outlineThickness);
  const inkOrganic = useStudioStore((s) => s.inkOrganic);

  const applyPhotoPose = useStudioStore((s) => s.applyPhotoPose);
  const addActorFromPhoto = useStudioStore((s) => s.addActorFromPhoto);
  const setReferenceUnderlay = useStudioStore((s) => s.setReferenceUnderlay);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const actors = currentFrame?.actors ?? [];

  const [targetActorId, setTargetActorId] = useState<string>(
    selectedActorId ?? actors[0]?.id ?? ''
  );
  const [newActorName, setNewActorName] = useState<string>(
    () => `Kenshi ${actors.length + 1}`
  );
  const [newActorRole, setNewActorRole] = useState<RoleStyle>(() =>
    actors.length % 2 === 0 ? 'motodachi_black' : 'kakarite_white'
  );

  // Loaded image state
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageNaturalSize, setImageNaturalSize] = useState<{ w: number; h: number }>({
    w: 1200,
    h: 900,
  });
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI detection & editable landmarks state
  const [aiStatus, setAiStatus] = useState<'idle' | 'detecting' | 'detected' | 'manual' | 'error'>(
    'idle'
  );
  const [aiMessage, setAiMessage] = useState<string>('Upload a photo or paste from clipboard (Ctrl+V)');
  const [candidates, setCandidates] = useState<DetectedPersonCandidate[]>([]);
  const [activeCandidateIdx, setActiveCandidateIdx] = useState<number>(0);

  const [landmarks, setLandmarks] = useState<KendoPhotoLandmarkMap>(() =>
    createDefaultLandmarkTemplate('profile_right')
  );

  // Solver controls
  const [viewAngle, setViewAngle] = useState<SubjectViewAngle>('profile_right');
  const [weaponGripMode, setWeaponGripMode] = useState<WeaponGripMode>('two_handed');
  const [stanceMode, setStanceMode] = useState<StanceSolveMode>('standing_ik');
  const [rearHeelLiftAuto, setRearHeelLiftAuto] = useState<boolean>(true);

  // 2D Editor controls (Zoom / Pan / Dragging pin)
  const [zoom2D, setZoom2D] = useState<number>(1);
  const [pan2D, setPan2D] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showPinLabels, setShowPinLabels] = useState<boolean>(true);
  const [draggingPin, setDraggingPin] = useState<KendoLandmarkId | null>(null);
  const [hoveredPin, setHoveredPin] = useState<KendoLandmarkId | null>(null);
  const isPanning2DRef = useRef<boolean>(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; origX: number; origY: number }>({
    clientX: 0,
    clientY: 0,
    origX: 0,
    origY: 0,
  });
  const imageBoxRef = useRef<HTMLDivElement>(null);
  const stage2DRef = useRef<HTMLDivElement>(null);

  // Right 3D Live Preview controls
  const [previewCam, setPreviewCam] = useState<{ preset: PreviewCameraPreset; nonce: number }>({
    preset: 'match_photo',
    nonce: 0,
  });
  const [previewHakamaMode, setPreviewHakamaMode] = useState<HakamaMode>('xray');
  const [previewRenderStyle, setPreviewRenderStyle] = useState<RenderStyle>(
    studioRenderStyle === 'shaded_3d' ? 'shaded_3d' : 'shaded_3d'
  );
  const [previewShowJoints, setPreviewShowJoints] = useState<boolean>(true);
  const [previewShowUnderlay, setPreviewShowUnderlay] = useState<boolean>(false);
  const [previewUnderlayOpacity, setPreviewUnderlayOpacity] = useState<number>(0.32);

  // Apply options
  const [syncSceneRotationY, setSyncSceneRotationY] = useState<boolean>(mode === 'add_new');
  const [keepMainUnderlay, setKeepMainUnderlay] = useState<boolean>(false);

  const targetActor: MannequinActor | null =
    actors.find((a) => a.id === targetActorId) ?? actors[0] ?? null;

  const runDetectionOnImage = useCallback(async (img: HTMLImageElement) => {
    setAiStatus('detecting');
    setAiMessage('Analyzing silhouette with local AI (MediaPipe)...');
    try {
      const detected = await detectKendoPosesInImage(img);
      if (detected.length > 0) {
        setCandidates(detected);
        setActiveCandidateIdx(0);
        const first = detected[0];
        setLandmarks(first.landmarks);
        setViewAngle(first.suggestedViewAngle);
        setStanceMode(first.suggestedStanceMode);
        setAiStatus('detected');
        setAiMessage(
          detected.length > 1
            ? `Detected ${detected.length} people — align the gold Kensen tip and check feet`
            : 'Silhouette detected — align the gold Kensen tip and check feet'
        );
      } else {
        setCandidates([]);
        setLandmarks(createDefaultLandmarkTemplate('profile_right'));
        setAiStatus('manual');
        setAiMessage('AI could not detect a silhouette — position pins manually on the photo');
      }
    } catch (err) {
      console.error('MediaPipe pose detection error:', err);
      setCandidates([]);
      setLandmarks(createDefaultLandmarkTemplate('profile_right'));
      setAiStatus('error');
      setAiMessage('Manual mode (position joint pins directly on the photo)');
    }
  }, []);

  const loadImageFromDataUrl = useCallback(
    (dataUrl: string) => {
      const img = new Image();
      img.onload = () => {
        loadedImageRef.current = img;
        setImageNaturalSize({
          w: img.naturalWidth || 1200,
          h: img.naturalHeight || 900,
        });
        setImageDataUrl(dataUrl);
        setZoom2D(1);
        setPan2D({ x: 0, y: 0 });
        setPreviewCam((c) => ({ preset: 'match_photo', nonce: c.nonce + 1 }));
        void runDetectionOnImage(img);
      };
      img.src = dataUrl;
    },
    [runDetectionOnImage]
  );

  const loadFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          loadImageFromDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    },
    [loadImageFromDataUrl]
  );

  // Support Ctrl+V clipboard image paste & Escape to close
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            loadFile(blob);
            return;
          }
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [loadFile, onClose]);

  // Switch detected person candidate (#1 / #2)
  const handleSelectCandidate = (idx: number) => {
    const cand = candidates[idx];
    if (!cand) return;
    setActiveCandidateIdx(idx);
    setLandmarks(cand.landmarks);
    setViewAngle(cand.suggestedViewAngle);
    setStanceMode(cand.suggestedStanceMode);
  };

  // Dragging 2D landmarks & panning 2D stage
  useEffect(() => {
    if (!draggingPin) return;

    const onPointerMove = (e: PointerEvent) => {
      const box = imageBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return;

      const u = Math.max(0.005, Math.min(0.995, (e.clientX - rect.left) / rect.width));
      const v = Math.max(0.005, Math.min(0.995, (e.clientY - rect.top) / rect.height));

      setLandmarks((prev) => {
        const next: KendoPhotoLandmarkMap = {
          ...prev,
          [draggingPin]: {
            ...prev[draggingPin],
            u,
            v,
            confidence: 1,
            userAdjusted: true,
          },
        };
        // Keep wristL synced when user drags weaponGripL in two_handed/left_only mode
        if (
          draggingPin === 'weaponGripL' &&
          (weaponGripMode === 'two_handed' || weaponGripMode === 'left_only')
        ) {
          next.wristL = { ...next.wristL, u, v, confidence: 1, userAdjusted: true };
        }
        return next;
      });
    };

    const onPointerUp = () => {
      setDraggingPin(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [draggingPin, weaponGripMode]);

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imageDataUrl) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    setZoom2D((z) => Math.max(0.85, Math.min(4.5, Number((z * factor).toFixed(3)))));
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Middle click or Alt+Left click or right click pans the zoomed 2D image
    if (e.button === 1 || e.button === 2 || (e.button === 0 && (e.altKey || e.shiftKey))) {
      e.preventDefault();
      isPanning2DRef.current = true;
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origX: pan2D.x,
        origY: pan2D.y,
      };

      const onMove = (ev: PointerEvent) => {
        if (!isPanning2DRef.current) return;
        setPan2D({
          x: panStartRef.current.origX + (ev.clientX - panStartRef.current.clientX),
          y: panStartRef.current.origY + (ev.clientY - panStartRef.current.clientY),
        });
      };
      const onUp = () => {
        isPanning2DRef.current = false;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  // Real-time 3D pose solve (< 0.5 ms)
  const solvedResult = useMemo(() => {
    const aspect = imageNaturalSize.w / Math.max(1, imageNaturalSize.h);
    return solvePoseFromPhotoLandmarks(landmarks, {
      viewAngle,
      weaponGripMode,
      stanceMode,
      rearHeelLiftAuto,
      imageAspect: aspect,
    });
  }, [imageNaturalSize.h, imageNaturalSize.w, landmarks, rearHeelLiftAuto, stanceMode, viewAngle, weaponGripMode]);

  // Build preview actor centered at [0, 0, 0] facing matching angle for 1:1 visual comparison
  const previewActor: MannequinActor | null = useMemo(() => {
    if (mode === 'add_new') {
      return {
        id: 'photo_preview_actor',
        name: newActorName.trim() || 'New Kenshi',
        roleStyle: newActorRole,
        position: [0, 0, 0],
        rotationY: solvedResult.suggestedRotationY,
        scale: 1,
        equipment: {
          ...createDefaultEquipment(),
          hakamaMode: previewHakamaMode,
        },
        pose: solvedResult.pose,
      };
    }
    if (!targetActor) return null;
    return {
      ...targetActor,
      id: 'photo_preview_actor',
      position: [0, 0, 0],
      rotationY: solvedResult.suggestedRotationY,
      scale: 1,
      equipment: {
        ...targetActor.equipment,
        hakamaMode: previewHakamaMode,
      },
      pose: solvedResult.pose,
    };
  }, [
    mode,
    newActorName,
    newActorRole,
    previewHakamaMode,
    solvedResult.pose,
    solvedResult.suggestedRotationY,
    targetActor,
  ]);

  const visibleLandmarkIds = useMemo(
    () => getVisibleLandmarkIds(weaponGripMode),
    [weaponGripMode]
  );

  // Build dynamic 2D bone lines for current weaponGripMode
  const activeConnections = useMemo(() => {
    const list = [...SKELETON_CONNECTIONS_BASE];
    if (weaponGripMode === 'two_handed') {
      list.push({ from: 'elbowL', to: 'weaponGripL', color: '#38bdf8' });
      // Tsuba right-hand point sits ~20% of the way from Tsuka to Kensen!
    } else if (weaponGripMode === 'left_only') {
      list.push({ from: 'elbowL', to: 'weaponGripL', color: '#38bdf8' });
      list.push({ from: 'elbowR', to: 'wristR', color: '#fb7185' });
    } else if (weaponGripMode === 'right_only') {
      list.push({ from: 'elbowR', to: 'weaponGripL', color: '#fb7185' });
      list.push({ from: 'elbowL', to: 'wristL', color: '#38bdf8' });
    } else {
      list.push({ from: 'elbowL', to: 'wristL', color: '#38bdf8' });
      list.push({ from: 'elbowR', to: 'wristR', color: '#fb7185' });
    }
    return list;
  }, [weaponGripMode]);

  const handleApplyToStudio = () => {
    if (mode === 'add_new') {
      addActorFromPhoto(
        newActorName,
        newActorRole,
        solvedResult.pose,
        syncSceneRotationY ? solvedResult.suggestedRotationY : undefined
      );
    } else {
      if (!targetActor) return;
      applyPhotoPose(
        targetActor.id,
        solvedResult.pose,
        syncSceneRotationY ? solvedResult.suggestedRotationY : undefined
      );
    }

    if (keepMainUnderlay && imageDataUrl) {
      setReferenceUnderlay({
        dataUrl: imageDataUrl,
        opacity: 0.32,
        visible: true,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      });
    }
    onClose();
  };

  const activePinInfo = hoveredPin
    ? KENDO_LANDMARK_META[hoveredPin]
    : draggingPin
      ? KENDO_LANDMARK_META[draggingPin]
      : null;

  // Compute Tsuba marker (~20% from Tsuka toward Kensen) on 2D weapon line
  const tsuba2D = useMemo(() => {
    const g = landmarks.weaponGripL;
    const t = landmarks.weaponTip;
    const ratio = 0.23 / 1.16;
    return {
      u: g.u + (t.u - g.u) * ratio,
      v: g.v + (t.v - g.v) * ratio,
    };
  }, [landmarks.weaponGripL, landmarks.weaponTip]);

  return (
    <div className="modal-backdrop photo-pose-backdrop" onClick={onClose}>
      <div className="photo-pose-modal" onClick={(e) => e.stopPropagation()}>
        {/* TOP HEADER BAR */}
        <header className="photo-pose-header">
          <div className="row-gap-sm">
            <div className="photo-modal-badge">
              <Camera size={15} />
              <span>{mode === 'add_new' ? 'Add Kenshi from Photo' : 'Photo → 3D Pose'}</span>
            </div>

            <button
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
              title="Choose an image file from disk (JPG, PNG, WebP)"
            >
              <Upload size={14} />
              <span>{imageDataUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = '';
              }}
            />

            {mode === 'add_new' ? (
              <div className="photo-target-select">
                <span>New Kenshi:</span>
                <input
                  type="text"
                  className="photo-new-actor-input"
                  value={newActorName}
                  onChange={(e) => setNewActorName(e.target.value)}
                  placeholder="Kenshi name..."
                />
                <select
                  value={newActorRole}
                  onChange={(e) => setNewActorRole(e.target.value as RoleStyle)}
                >
                  <option value="kakarite_white">Kakarite (White)</option>
                  <option value="motodachi_black">Motodachi (Black)</option>
                </select>
              </div>
            ) : (
              <div className="photo-target-select">
                <span>Mannequin:</span>
                <select
                  value={targetActor?.id ?? ''}
                  onChange={(e) => setTargetActorId(e.target.value)}
                >
                  {actors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.roleStyle === 'motodachi_black' ? 'Black' : 'White'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {candidates.length > 1 && (
              <div className="segmented-mini" title="AI detected more than one person in the image">
                {candidates.map((c, idx) => (
                  <button
                    key={c.id}
                    className={activeCandidateIdx === idx ? 'active' : ''}
                    onClick={() => handleSelectCandidate(idx)}
                  >
                    <UserCheck size={12} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="row-gap-sm">
            <span className={`ai-status-pill status-${aiStatus}`}>
              <Sparkles size={13} />
              <span>{aiMessage}</span>
            </span>

            <button className="btn-icon" onClick={onClose} title="Close (Esc)">
              <X size={18} />
            </button>
          </div>
        </header>

        {/* MAIN SPLIT-VIEW BODY: FULL 2D PHOTO PANE (LEFT) + FULL 3D LIVE PREVIEW PANE (RIGHT) */}
        <div className="photo-pose-split">
          {/* ==================== PANE 1 (LEFT): FULL 2D PHOTO & LANDMARK EDITOR ==================== */}
          <section className="photo-pane photo-pane-left">
            <div className="pane-toolbar">
              <div className="pane-title">
                <span className="pane-step-num">1</span>
                <strong>2D View: Photo & Kendo Landmarks</strong>
              </div>

              {imageDataUrl && (
                <div className="pane-controls">
                  <button
                    className="btn btn-xs btn-secondary"
                    onClick={() => setLandmarks((m) => swapLegLandmarksLR(m))}
                    title="Swap Left and Right legs (useful when AI confuses legs under Hakama)"
                  >
                    <ArrowLeftRight size={12} />
                    <span>Legs L↔R</span>
                  </button>
                  <button
                    className="btn btn-xs btn-subtle"
                    onClick={() => setLandmarks((m) => swapArmLandmarksLR(m))}
                    title="Swap Left and Right arms/shoulders"
                  >
                    <ArrowLeftRight size={12} />
                    <span>Arms L↔R</span>
                  </button>
                  <button
                    className="btn btn-xs btn-subtle"
                    onClick={() => {
                      if (loadedImageRef.current) void runDetectionOnImage(loadedImageRef.current);
                    }}
                    disabled={aiStatus === 'detecting'}
                    title="Re-run automatic AI detection on the photo"
                  >
                    <RefreshCw size={12} />
                    <span>AI Reset</span>
                  </button>

                  <div className="zoom-bar">
                    <button
                      className="btn-mini"
                      onClick={() => setZoom2D((z) => Math.max(0.85, Number((z / 1.2).toFixed(2))))}
                      title="Zoom out photo"
                    >
                      <ZoomOut size={12} />
                    </button>
                    <span className="zoom-readout">{Math.round(zoom2D * 100)}%</span>
                    <button
                      className="btn-mini"
                      onClick={() => setZoom2D((z) => Math.min(4.5, Number((z * 1.2).toFixed(2))))}
                      title="Zoom in photo (mouse wheel)"
                    >
                      <ZoomIn size={12} />
                    </button>
                    {(zoom2D !== 1 || pan2D.x !== 0 || pan2D.y !== 0) && (
                      <button
                        className="btn-mini"
                        onClick={() => {
                          setZoom2D(1);
                          setPan2D({ x: 0, y: 0 });
                        }}
                        title="Reset photo zoom & pan"
                      >
                        <RotateCcw size={11} />
                      </button>
                    )}
                  </div>

                  <label className="mini-check" title="Show joint labels next to pins">
                    <input
                      type="checkbox"
                      checked={showPinLabels}
                      onChange={(e) => setShowPinLabels(e.target.checked)}
                    />
                    <span>Labels</span>
                  </label>
                </div>
              )}
            </div>

            <div
              ref={stage2DRef}
              className="photo-2d-stage"
              onWheel={handleStageWheel}
              onPointerDown={handleStagePointerDown}
              onContextMenu={(e) => e.preventDefault()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) loadFile(file);
              }}
            >
              {!imageDataUrl ? (
                <div
                  className="photo-dropzone"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="dropzone-icon">
                    <ImagePlus size={36} />
                  </div>
                  <h4>Drop a Kendo photo here or paste with Ctrl+V</h4>
                  <p>
                    Supports shiai photos, YouTube screenshots, and textbook illustrations.
                  </p>
                  <div className="dropzone-legend">
                    <span><i style={{ background: '#38bdf8' }} /> Left side (L)</span>
                    <span><i style={{ background: '#fb7185' }} /> Right side (R)</span>
                    <span><i style={{ background: '#fbbf24' }} /> Shinai (Tsuka → Kensen)</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-subtle mt-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      // Allow testing interactive 2D->3D right away even before picking a photo
                      const blankCanvas = document.createElement('canvas');
                      blankCanvas.width = 960;
                      blankCanvas.height = 720;
                      const ctx = blankCanvas.getContext('2d');
                      if (ctx) {
                        ctx.fillStyle = '#162032';
                        ctx.fillRect(0, 0, 960, 720);
                        ctx.strokeStyle = '#293956';
                        ctx.lineWidth = 1;
                        for (let x = 0; x <= 960; x += 60) {
                          ctx.beginPath();
                          ctx.moveTo(x, 0);
                          ctx.lineTo(x, 720);
                          ctx.stroke();
                        }
                        for (let y = 0; y <= 720; y += 60) {
                          ctx.beginPath();
                          ctx.moveTo(0, y);
                          ctx.lineTo(960, y);
                          ctx.stroke();
                        }
                      }
                      setImageNaturalSize({ w: 960, h: 720 });
                      setImageDataUrl(blankCanvas.toDataURL('image/png'));
                      setLandmarks(createDefaultLandmarkTemplate(viewAngle));
                      setAiStatus('manual');
                      setAiMessage('2D Test Grid — drag pins or upload a photo');
                    }}
                  >
                    Or try on a test grid without a photo
                  </button>
                </div>
              ) : (
                <div
                  className="photo-2d-transform"
                  style={{
                    transform: `translate(${pan2D.x}px, ${pan2D.y}px) scale(${zoom2D})`,
                  }}
                >
                  <div
                    ref={imageBoxRef}
                    className="photo-image-wrapper"
                    style={{
                      aspectRatio: `${imageNaturalSize.w} / ${imageNaturalSize.h}`,
                    }}
                  >
                    <img
                      src={imageDataUrl}
                      alt="Kendo Reference"
                      className="photo-ref-img"
                      draggable={false}
                    />

                    {/* SVG SKELETON & SHINAI OVERLAY */}
                    <svg
                      className="photo-landmarks-svg"
                      viewBox="0 0 1000 1000"
                      preserveAspectRatio="none"
                    >
                      {/* Bone chains */}
                      {activeConnections.map((conn, idx) => {
                        const a = landmarks[conn.from];
                        const b = landmarks[conn.to];
                        return (
                          <line
                            key={idx}
                            x1={a.u * 1000}
                            y1={a.v * 1000}
                            x2={b.u * 1000}
                            y2={b.v * 1000}
                            stroke={conn.color}
                            strokeWidth={conn.dashed ? 2.2 : 3.2}
                            strokeDasharray={conn.dashed ? '8 6' : undefined}
                            strokeLinecap="round"
                          />
                        );
                      })}

                      {/* Right forearm to Tsuba visual helper in two_handed mode */}
                      {weaponGripMode === 'two_handed' && (
                        <line
                          x1={landmarks.elbowR.u * 1000}
                          y1={landmarks.elbowR.v * 1000}
                          x2={tsuba2D.u * 1000}
                          y2={tsuba2D.v * 1000}
                          stroke="#fb7185"
                          strokeWidth={3.0}
                          strokeLinecap="round"
                        />
                      )}

                      {/* Golden Shinai vector (Tsuka -> Kensen) */}
                      {weaponGripMode !== 'free' && (
                        <g>
                          <line
                            x1={landmarks.weaponGripL.u * 1000}
                            y1={landmarks.weaponGripL.v * 1000}
                            x2={landmarks.weaponTip.u * 1000}
                            y2={landmarks.weaponTip.v * 1000}
                            stroke="#fbbf24"
                            strokeWidth={4.5}
                            strokeLinecap="round"
                          />
                          {/* Tsuba / Right-hand marker tick along blade */}
                          {weaponGripMode === 'two_handed' && (
                            <circle
                              cx={tsuba2D.u * 1000}
                              cy={tsuba2D.v * 1000}
                              r={5}
                              fill="#fb7185"
                              stroke="#fbbf24"
                              strokeWidth={2}
                            />
                          )}
                        </g>
                      )}
                    </svg>

                    {/* DRAGGABLE HTML PINS (scale-compensated so pins stay crisp even when zoomed!) */}
                    {visibleLandmarkIds.map((id) => {
                      const pt = landmarks[id];
                      const meta = KENDO_LANDMARK_META[id];
                      const needsReview = pt.confidence < 0.56 && !pt.userAdjusted;
                      const isActive = draggingPin === id || hoveredPin === id;
                      const invScale = 1 / Math.sqrt(Math.max(1, zoom2D));

                      return (
                        <div
                          key={id}
                          className={`landmark-pin ${needsReview ? 'needs-review' : ''} ${
                            isActive ? 'active' : ''
                          } group-${meta.group}`}
                          style={{
                            left: `${pt.u * 100}%`,
                            top: `${pt.v * 100}%`,
                            transform: `translate(-50%, -50%) scale(${invScale})`,
                          }}
                          onPointerDown={(e) => {
                            if (e.button !== 0 || e.altKey || e.shiftKey) return;
                            e.stopPropagation();
                            setDraggingPin(id);
                          }}
                          onPointerEnter={() => setHoveredPin(id)}
                          onPointerLeave={() =>
                            setHoveredPin((cur) => (cur === id ? null : cur))
                          }
                        >
                          <span
                            className="pin-dot"
                            style={{ backgroundColor: meta.color }}
                          />
                          {showPinLabels && (
                            <span className="pin-tag">{meta.shortLabel}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Floating helper banner in 2D pane */}
              {imageDataUrl && (
                <div className="pane-bottom-hint">
                  {activePinInfo ? (
                    <>
                      <span
                        className="legend-dot"
                        style={{ backgroundColor: activePinInfo.color }}
                      />
                      <strong>{activePinInfo.fullLabel}</strong>
                      <span>— drag to adjust</span>
                    </>
                  ) : (
                    <span>
                      Mouse wheel = Zoom • Alt+Drag = Pan • Pulsing rings = check manually
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* ==================== PANE 2 (RIGHT): FULL INTERACTIVE 3D MANNEQUIN VIEW ==================== */}
          <section className="photo-pane photo-pane-right">
            <div className="pane-toolbar">
              <div className="pane-title">
                <span className="pane-step-num">2</span>
                <strong>3D View: Live Mannequin Preview</strong>
              </div>

              <div className="pane-controls">
                <div className="segmented-mini" title="3D preview camera presets (you can also orbit freely with the mouse)">
                  {(
                    [
                      { id: 'match_photo', label: 'Match Photo' },
                      { id: 'three_quarter', label: '3/4' },
                      { id: 'front', label: 'Side/Front' },
                      { id: 'top', label: 'Top' },
                    ] as Array<{ id: PreviewCameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      className={previewCam.preset === cam.id ? 'active' : ''}
                      onClick={() =>
                        setPreviewCam((c) => ({ preset: cam.id, nonce: c.nonce + 1 }))
                      }
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>

                <select
                  className="mini-select"
                  value={previewHakamaMode}
                  onChange={(e) => setPreviewHakamaMode(e.target.value as HakamaMode)}
                  title="Preview Hakama transparency (makes knees and feet easy to inspect)"
                >
                  <option value="xray">Hakama: X-Ray</option>
                  <option value="solid">Hakama: Solid</option>
                  <option value="hidden">Hakama: Hidden</option>
                </select>

                <select
                  className="mini-select"
                  value={previewRenderStyle}
                  onChange={(e) => setPreviewRenderStyle(e.target.value as RenderStyle)}
                  title="3D preview shading style"
                >
                  <option value="shaded_3d">3D Studio</option>
                  <option value="textbook_bw">Textbook B&W</option>
                  <option value="ink_shadow">Ink Shadow</option>
                  <option value="pure_line">Pure Line</option>
                </select>

                <label className="mini-check" title="Show helper joint dots on the 3D mannequin">
                  <input
                    type="checkbox"
                    checked={previewShowJoints}
                    onChange={(e) => setPreviewShowJoints(e.target.checked)}
                  />
                  <span>Joints</span>
                </label>

                {imageDataUrl && (
                  <label
                    className="mini-check highlight-mini"
                    title="Show semi-transparent photo underlay behind the 3D preview"
                  >
                    <input
                      type="checkbox"
                      checked={previewShowUnderlay}
                      onChange={(e) => setPreviewShowUnderlay(e.target.checked)}
                    />
                    <Layers size={12} />
                    <span>Underlay</span>
                  </label>
                )}
              </div>
            </div>

            <div
              className={`photo-3d-stage ${
                previewRenderStyle === 'shaded_3d' ? 'bg-studio-3d' : 'bg-paper-3d'
              }`}
            >
              {/* Optional semi-transparent photo onion-skin behind the 3D mannequin */}
              {imageDataUrl && previewShowUnderlay && (
                <img
                  src={imageDataUrl}
                  alt=""
                  className="preview-3d-underlay"
                  style={{ opacity: previewUnderlayOpacity }}
                  draggable={false}
                />
              )}

              <Canvas
                flat={previewRenderStyle !== 'shaded_3d'}
                dpr={[1, 2]}
                gl={{ antialias: true, alpha: true }}
                style={{ width: '100%', height: '100%', display: 'block' }}
              >
                <PerspectiveCamera makeDefault position={[0, 1.02, 3.85]} fov={35} near={0.1} far={40} />
                <PreviewCameraRig preset={previewCam.preset} nonce={previewCam.nonce} />

                <ambientLight intensity={0.68} />
                <directionalLight position={[3.2, 5.4, 3.8]} intensity={1.15} />
                <directionalLight position={[-2.5, 2.2, -2.0]} intensity={0.4} />

                <Grid
                  position={[0, -0.002, 0]}
                  args={[8, 8]}
                  cellSize={0.25}
                  cellThickness={0.5}
                  cellColor="#64748b"
                  sectionSize={1.0}
                  sectionThickness={1.0}
                  sectionColor="#475569"
                  fadeDistance={7}
                  fadeStrength={1}
                />

                {/* Floor Seichusen axis indicator */}
                <Line
                  points={[
                    [-1.6, 0.003, 0],
                    [1.6, 0.003, 0],
                  ]}
                  color="#3b82f6"
                  lineWidth={1.5}
                  dashed
                  dashSize={0.06}
                  gapSize={0.04}
                />

                {previewActor && (
                  <Mannequin
                    actor={previewActor}
                    renderStyle={previewRenderStyle}
                    outlineThickness={outlineThickness}
                    inkOrganic={inkOrganic}
                    isSelected={false}
                    showJoints={previewShowJoints}
                    interactive={false}
                  />
                )}
              </Canvas>

              {imageDataUrl && previewShowUnderlay && (
                <div className="preview-underlay-slider">
                  <Eye size={12} />
                  <span>Underlay opacity:</span>
                  <input
                    type="range"
                    min={0.1}
                    max={0.75}
                    step={0.05}
                    value={previewUnderlayOpacity}
                    onChange={(e) => setPreviewUnderlayOpacity(Number(e.target.value))}
                  />
                </div>
              )}

              <div className="pane-bottom-hint">
                <span>
                  Left-drag = Orbit 360° • Scroll = Zoom • Right-drag = Pan
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* BOTTOM CONTROLS & APPLY FOOTER */}
        <footer className="photo-pose-footer">
          <div className="solver-options-row">
            <div className="footer-field">
              <label>Subject View Angle</label>
              <select
                value={viewAngle}
                onChange={(e) => setViewAngle(e.target.value as SubjectViewAngle)}
              >
                <option value="profile_right">Profile Right (→)</option>
                <option value="profile_left">Profile Left (←)</option>
                <option value="three_quarter_right">3/4 Right (↘)</option>
                <option value="three_quarter_left">3/4 Left (↙)</option>
                <option value="front">Front (Facing Camera)</option>
              </select>
            </div>

            <div className="footer-field">
              <label>Shinai Grip</label>
              <select
                value={weaponGripMode}
                onChange={(e) => setWeaponGripMode(e.target.value as WeaponGripMode)}
              >
                <option value="two_handed">Two-Handed (Chudan / Jodan / Uchi)</option>
                <option value="left_only">Left Hand Only (Sage-to / Katate)</option>
                <option value="right_only">Right Hand Only</option>
                <option value="free">No Weapon / Free Hands</option>
              </select>
            </div>

            <div className="footer-field">
              <label>Leg Mode</label>
              <select
                value={stanceMode}
                onChange={(e) => setStanceMode(e.target.value as StanceSolveMode)}
              >
                <option value="standing_ik">Standing / Lunge / Sonkyo (IK)</option>
                <option value="kneeling_seiza">Formal Kneeling (Seiza FK)</option>
              </select>
            </div>

            {stanceMode === 'standing_ik' && (
              <label className="footer-check" title="Automatically lifts the rear heel in accordance with Kendo footwork">
                <input
                  type="checkbox"
                  checked={rearHeelLiftAuto}
                  onChange={(e) => setRearHeelLiftAuto(e.target.checked)}
                />
                <span>Auto rear heel lift</span>
              </label>
            )}
          </div>

          <div className="apply-actions-row">
            <label
              className="footer-check"
              title="By default the mannequin keeps its current facing toward its partner; check to also match the photo facing direction on the floor"
            >
              <input
                type="checkbox"
                checked={syncSceneRotationY}
                onChange={(e) => setSyncSceneRotationY(e.target.checked)}
              />
              <span>Also rotate mannequin on floor</span>
            </label>

            {imageDataUrl && (
              <label
                className="footer-check"
                title="Keep the semi-transparent reference photo in the main studio viewport (automatically hidden during PNG export)"
              >
                <input
                  type="checkbox"
                  checked={keepMainUnderlay}
                  onChange={(e) => setKeepMainUnderlay(e.target.checked)}
                />
                <span>Keep photo underlay in main view</span>
              </label>
            )}

            <button className="btn btn-subtle" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={mode === 'pose_existing' && !targetActor}
              onClick={handleApplyToStudio}
            >
              <Check size={15} />
              <span>
                {mode === 'add_new'
                  ? `Add ${newActorName.trim() || 'Kenshi'} to Scene`
                  : `Apply Pose to ${targetActor?.name ?? 'Kenshi'}`}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
