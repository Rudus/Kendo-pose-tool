import { create } from 'zustand';
import {
  AnchorTargetType,
  AnnotationColor,
  AnnotationItem,
  BoneName,
  CustomPosePreset,
  DojoGuideSettings,
  EquipmentConfig,
  FootprintStamp,
  MannequinActor,
  MannequinPose,
  RenderStyle,
  RoleStyle,
  StudioFrame,
  StudioProjectFile,
  Vec3Tuple,
  WeaponGripMode,
} from '../types/kendo';

export interface HoveredSceneTarget {
  actorId: string;
  actorName: string;
  target: AnchorTargetType | 'foot_l' | 'foot_r';
  label: string;
}
import { clonePose } from '../rig/skeleton';
import { computeForwardKinematics, solveMannequinIK } from '../rig/ikSolver';
import { BUILTIN_KENDO_PRESETS, createChudanPose } from '../rig/presets';
import * as THREE from 'three';

const CUSTOM_PRESETS_STORAGE_KEY = 'kendo_pose_studio_custom_presets_v1';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadCustomPresetsFromStorage(): CustomPosePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomPresetsToStorage(presets: CustomPosePreset[]): void {
  try {
    localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

export function createDefaultEquipment(): EquipmentConfig {
  return {
    men: true,
    koteL: true,
    koteR: true,
    doArmor: true,
    tare: true,
    kendogi: true,
    hakamaMode: 'solid',
    weaponType: 'shinai',
  };
}

export function createActor(
  name: string,
  roleStyle: RoleStyle,
  position: Vec3Tuple,
  rotationY: number,
  pose?: MannequinPose
): MannequinActor {
  return {
    id: uid('actor'),
    name,
    roleStyle,
    position,
    rotationY,
    scale: 1,
    equipment: createDefaultEquipment(),
    pose: pose ? clonePose(pose) : createChudanPose(),
  };
}

function cloneActor(a: MannequinActor, newId = false): MannequinActor {
  return {
    ...a,
    id: newId ? uid('actor') : a.id,
    position: [...a.position] as Vec3Tuple,
    equipment: { ...a.equipment },
    pose: clonePose(a.pose),
  };
}

function cloneFrame(f: StudioFrame, newId = false): StudioFrame {
  return {
    ...f,
    id: newId ? uid('frame') : f.id,
    actors: f.actors.map((a) => cloneActor(a, false)),
    annotations: f.annotations.map((ann) => JSON.parse(JSON.stringify(ann)) as AnnotationItem),
    footprints: f.footprints.map((fp) => ({ ...fp, position: [...fp.position] as [number, number] })),
    cameraState: f.cameraState
      ? {
          position: [...f.cameraState.position] as Vec3Tuple,
          target: [...f.cameraState.target] as Vec3Tuple,
          zoom: f.cameraState.zoom,
        }
      : undefined,
  };
}

function createInitialFrames(): StudioFrame[] {
  const motodachi = createActor('Motodachi', 'motodachi_black', [-1.18, 0, 0], Math.PI / 2);
  const kakarite = createActor('Kakarite', 'kakarite_white', [1.18, 0, 0], -Math.PI / 2);

  return [
    {
      id: uid('frame'),
      title: 'Step 1 — Chudan-no-Kamae',
      actors: [motodachi, kakarite],
      annotations: [],
      footprints: [],
      showGhostPrevious: false,
    },
  ];
}

export type ActiveTool =
  | 'select_pose'
  | 'draw_curved_arrow'
  | 'draw_straight_arrow'
  | 'place_body_pin'
  | 'place_badge'
  | 'place_note';

export type GizmoModeTarget =
  | 'none'
  | 'actor_root'
  | 'weapon_ik'
  | 'shoulders'
  | 'pelvis'
  | 'foot_l'
  | 'foot_r'
  | 'bone_fk';

export type CameraPresetName = 'side' | 'three_quarter' | 'top' | 'front' | 'flip_side';

export interface ReferenceUnderlayState {
  dataUrl: string;
  opacity: number;
  visible: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface StudioState {
  projectName: string;
  renderStyle: RenderStyle;
  isOrthographic: boolean;
  outlineThickness: number;
  inkOrganic: number;
  showSkeletonJoints: boolean;
  dojoGuides: DojoGuideSettings;

  frames: StudioFrame[];
  currentFrameIndex: number;
  historyPast: StudioFrame[][];
  historyFuture: StudioFrame[][];

  selectedActorId: string | null;
  selectedBone: BoneName | null;
  gizmoTarget: GizmoModeTarget;
  weaponGizmoSpace: 'translate' | 'rotate';

  activeTool: ActiveTool;
  activeAnnotationColor: AnnotationColor;
  activeAnnotationDashed: boolean;
  selectedAnnotationId: string | null;

  customPresets: CustomPosePreset[];
  cameraPresetTrigger: { preset: CameraPresetName; nonce: number };
  isExporting: boolean;
  hoveredTarget: HoveredSceneTarget | null;
  referenceUnderlay: ReferenceUnderlayState | null;

  // Actions
  setProjectName: (name: string) => void;
  setRenderStyle: (style: RenderStyle) => void;
  setIsOrthographic: (ortho: boolean) => void;
  setOutlineThickness: (val: number) => void;
  setInkOrganic: (val: number) => void;
  setShowSkeletonJoints: (show: boolean) => void;
  updateDojoGuides: (partial: Partial<DojoGuideSettings>) => void;
  triggerCameraPreset: (preset: CameraPresetName) => void;
  setIsExporting: (exporting: boolean) => void;
  setHoveredTarget: (target: HoveredSceneTarget | null) => void;
  setReferenceUnderlay: (underlay: ReferenceUnderlayState | null) => void;
  updateReferenceUnderlay: (partial: Partial<ReferenceUnderlayState>) => void;

  // Selection & Tools
  selectActor: (actorId: string | null) => void;
  selectBoneForFk: (actorId: string, bone: BoneName) => void;
  setGizmoTarget: (target: GizmoModeTarget) => void;
  setWeaponGizmoSpace: (space: 'translate' | 'rotate') => void;
  setActiveTool: (tool: ActiveTool) => void;
  setActiveAnnotationColor: (color: AnnotationColor) => void;
  setActiveAnnotationDashed: (dashed: boolean) => void;
  selectAnnotation: (id: string | null) => void;

  // History
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Actors & Posing
  addActor: (role?: RoleStyle) => void;
  removeActor: (actorId: string) => void;
  resetPairToIssokuItto: () => void;
  updateActor: (actorId: string, partial: Partial<Omit<MannequinActor, 'id' | 'pose' | 'equipment'>>) => void;
  updateActorEquipment: (actorId: string, partial: Partial<EquipmentConfig>) => void;
  updateActorPose: (actorId: string, updater: (pose: MannequinPose) => void, recordHistory?: boolean) => void;
  applyPosePreset: (actorId: string, pose: MannequinPose) => void;
  applyPhotoPose: (actorId: string, pose: MannequinPose, rotationY?: number) => void;
  addActorFromPhoto: (
    name: string,
    roleStyle: RoleStyle,
    pose: MannequinPose,
    rotationY?: number
  ) => void;
  setWeaponGripModeSeamless: (actorId: string, mode: WeaponGripMode) => void;
  setLegIkSeamless: (actorId: string, enabled: boolean) => void;
  stampActorFootprints: (actorId: string, dashed?: boolean) => void;
  clearFootprints: () => void;

  // Frames / Steps
  selectFrame: (index: number) => void;
  duplicateCurrentFrame: () => void;
  addBlankFrame: () => void;
  deleteFrame: (index: number) => void;
  renameFrame: (index: number, title: string) => void;
  toggleFrameGhost: (index: number) => void;
  loadSampleFourStepDrill: () => void;

  // Annotations
  addAnnotation: (item: AnnotationItem) => void;
  updateAnnotation: (id: string, updater: (item: AnnotationItem) => AnnotationItem) => void;
  deleteAnnotation: (id: string) => void;
  clearAnnotations: () => void;

  // Custom Presets & Project I/O
  saveCustomPreset: (name: string, pose: MannequinPose) => void;
  deleteCustomPreset: (id: string) => void;
  exportProjectJson: () => StudioProjectFile;
  importProjectJson: (project: StudioProjectFile) => void;
}

export const useStudioStore = create<StudioState>((set, get) => {
  const initialFrames = createInitialFrames();
  const initialSelectedActor = initialFrames[0].actors[1]?.id ?? initialFrames[0].actors[0]?.id ?? null;

  return {
    projectName: 'Kendo Exercise Illustration',
    renderStyle: 'textbook_bw',
    isOrthographic: true,
    outlineThickness: 1.0,
    inkOrganic: 0.7,
    showSkeletonJoints: true,
    dojoGuides: {
      showGridInEdit: true,
      showCenterline: true,
      showMaaiMarkers: true,
      showFloorHorizon: false,
      exportGuides: false,
    },

    frames: initialFrames,
    currentFrameIndex: 0,
    historyPast: [],
    historyFuture: [],

    selectedActorId: initialSelectedActor,
    selectedBone: null,
    gizmoTarget: 'weapon_ik',
    weaponGizmoSpace: 'rotate',

    activeTool: 'select_pose',
    activeAnnotationColor: 'black',
    activeAnnotationDashed: false,
    selectedAnnotationId: null,

    customPresets: loadCustomPresetsFromStorage(),
    cameraPresetTrigger: { preset: 'side', nonce: 0 },
    isExporting: false,
    hoveredTarget: null,
    referenceUnderlay: null,

    setProjectName: (projectName) => set({ projectName }),
    setRenderStyle: (renderStyle) => set({ renderStyle }),
    setIsOrthographic: (isOrthographic) => set({ isOrthographic }),
    setOutlineThickness: (outlineThickness) => set({ outlineThickness }),
    setInkOrganic: (inkOrganic) => set({ inkOrganic }),
    setShowSkeletonJoints: (showSkeletonJoints) => set({ showSkeletonJoints }),
    updateDojoGuides: (partial) =>
      set((s) => ({ dojoGuides: { ...s.dojoGuides, ...partial } })),
    triggerCameraPreset: (preset) =>
      set((s) => ({ cameraPresetTrigger: { preset, nonce: s.cameraPresetTrigger.nonce + 1 } })),
    setIsExporting: (isExporting) =>
      set((s) => ({ isExporting, hoveredTarget: isExporting ? null : s.hoveredTarget })),
    setHoveredTarget: (hoveredTarget) => set({ hoveredTarget }),
    setReferenceUnderlay: (referenceUnderlay) => set({ referenceUnderlay }),
    updateReferenceUnderlay: (partial) =>
      set((s) => ({
        referenceUnderlay: s.referenceUnderlay
          ? { ...s.referenceUnderlay, ...partial }
          : null,
      })),

    selectActor: (actorId) => set({ selectedActorId: actorId }),
    selectBoneForFk: (actorId, bone) =>
      set({
        selectedActorId: actorId,
        selectedBone: bone,
        gizmoTarget: 'bone_fk',
        activeTool: 'select_pose',
      }),
    setGizmoTarget: (gizmoTarget) => set({ gizmoTarget, activeTool: 'select_pose' }),
    setWeaponGizmoSpace: (weaponGizmoSpace) => set({ weaponGizmoSpace }),
    setActiveTool: (activeTool) => set({ activeTool }),
    setActiveAnnotationColor: (activeAnnotationColor) => set({ activeAnnotationColor }),
    setActiveAnnotationDashed: (activeAnnotationDashed) => set({ activeAnnotationDashed }),
    selectAnnotation: (selectedAnnotationId) => set({ selectedAnnotationId }),

    pushHistory: () => {
      const { frames, historyPast } = get();
      const snapshot = frames.map((f) => cloneFrame(f, false));
      set({
        historyPast: [...historyPast.slice(-29), snapshot],
        historyFuture: [],
      });
    },

    undo: () => {
      const { historyPast, historyFuture, frames, currentFrameIndex } = get();
      if (historyPast.length === 0) return;
      const previous = historyPast[historyPast.length - 1];
      const currentSnapshot = frames.map((f) => cloneFrame(f, false));
      set({
        frames: previous,
        currentFrameIndex: Math.min(currentFrameIndex, previous.length - 1),
        historyPast: historyPast.slice(0, -1),
        historyFuture: [currentSnapshot, ...historyFuture.slice(0, 29)],
      });
    },

    redo: () => {
      const { historyPast, historyFuture, frames, currentFrameIndex } = get();
      if (historyFuture.length === 0) return;
      const next = historyFuture[0];
      const currentSnapshot = frames.map((f) => cloneFrame(f, false));
      set({
        frames: next,
        currentFrameIndex: Math.min(currentFrameIndex, next.length - 1),
        historyPast: [...historyPast.slice(-29), currentSnapshot],
        historyFuture: historyFuture.slice(1),
      });
    },

    addActor: (role) => {
      get().pushHistory();
      set((s) => {
        const frames = s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          const count = f.actors.length;
          const chosenRole: RoleStyle =
            role ?? (count % 2 === 0 ? 'motodachi_black' : 'kakarite_white');
          const offsetZ = count >= 2 ? (count - 1) * 0.65 : 0;
          const posX = count === 0 ? -1.18 : count === 1 ? 1.18 : 0;
          const rotY = posX <= 0 ? Math.PI / 2 : -Math.PI / 2;
          const label =
            chosenRole === 'motodachi_black'
              ? `Motodachi ${count > 1 ? count + 1 : ''}`.trim()
              : `Kakarite ${count > 1 ? count + 1 : ''}`.trim();
          const newActor = createActor(label, chosenRole, [posX, 0, offsetZ], rotY);
          return { ...f, actors: [...f.actors, newActor] };
        });
        const currentActors = frames[s.currentFrameIndex].actors;
        return {
          frames,
          selectedActorId: currentActors[currentActors.length - 1]?.id ?? s.selectedActorId,
        };
      });
    },

    removeActor: (actorId) => {
      get().pushHistory();
      set((s) => {
        const frames = s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          return {
            ...f,
            actors: f.actors.filter((a) => a.id !== actorId),
            annotations: f.annotations.filter(
              (ann) => !(ann.kind === 'body_pin' && ann.actorId === actorId)
            ),
          };
        });
        const remaining = frames[s.currentFrameIndex].actors;
        return {
          frames,
          selectedActorId:
            s.selectedActorId === actorId ? (remaining[0]?.id ?? null) : s.selectedActorId,
        };
      });
    },

    resetPairToIssokuItto: () => {
      get().pushHistory();
      set((s) => {
        const frames = s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          const nextActors = f.actors.map((a, aIdx) => {
            if (aIdx === 0) {
              return { ...a, position: [-1.18, 0, 0] as Vec3Tuple, rotationY: Math.PI / 2 };
            }
            if (aIdx === 1) {
              return { ...a, position: [1.18, 0, 0] as Vec3Tuple, rotationY: -Math.PI / 2 };
            }
            return a;
          });
          return { ...f, actors: nextActors };
        });
        return { frames };
      });
    },

    updateActor: (actorId, partial) => {
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : {
                ...f,
                actors: f.actors.map((a) => (a.id === actorId ? { ...a, ...partial } : a)),
              }
        ),
      }));
    },

    updateActorEquipment: (actorId, partial) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : {
                ...f,
                actors: f.actors.map((a) =>
                  a.id === actorId
                    ? { ...a, equipment: { ...a.equipment, ...partial } }
                    : a
                ),
              }
        ),
      }));
    },

    updateActorPose: (actorId, updater, recordHistory = false) => {
      if (recordHistory) get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          return {
            ...f,
            actors: f.actors.map((a) => {
              if (a.id !== actorId) return a;
              const nextPose = clonePose(a.pose);
              updater(nextPose);
              return { ...a, pose: nextPose };
            }),
          };
        }),
      }));
    },

    applyPosePreset: (actorId, pose) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : {
                ...f,
                actors: f.actors.map((a) =>
                  a.id === actorId ? { ...a, pose: clonePose(pose) } : a
                ),
              }
        ),
      }));
    },

    applyPhotoPose: (actorId, pose, rotationY) => {
      get().pushHistory();
      set((s) => ({
        selectedActorId: actorId,
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : {
                ...f,
                actors: f.actors.map((a) =>
                  a.id === actorId
                    ? {
                        ...a,
                        pose: clonePose(pose),
                        ...(rotationY !== undefined ? { rotationY } : {}),
                      }
                    : a
                ),
              }
        ),
      }));
    },

    addActorFromPhoto: (name, roleStyle, pose, rotationY) => {
      get().pushHistory();
      set((s) => {
        let addedActorId: string | null = null;
        const frames = s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          const count = f.actors.length;
          const posX = count === 0 ? -1.18 : count === 1 ? 1.18 : 0;
          const offsetZ = count >= 2 ? (count - 1) * 0.65 : 0;
          const finalRotY =
            rotationY !== undefined ? rotationY : posX <= 0 ? Math.PI / 2 : -Math.PI / 2;
          const finalName =
            name.trim() ||
            (roleStyle === 'motodachi_black'
              ? `Motodachi ${count + 1}`
              : `Kakarite ${count + 1}`);
          const newActor = createActor(
            finalName,
            roleStyle,
            [posX, 0, offsetZ],
            finalRotY,
            pose
          );
          addedActorId = newActor.id;
          return { ...f, actors: [...f.actors, newActor] };
        });
        return {
          frames,
          selectedActorId: addedActorId ?? s.selectedActorId,
          gizmoTarget: 'actor_root',
          activeTool: 'select_pose',
        };
      });
    },

    setWeaponGripModeSeamless: (actorId, mode) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          return {
            ...f,
            actors: f.actors.map((a) => {
              if (a.id !== actorId) return a;
              // Bake current IK arm angles into FK bones so unlocking never jumps
              const baked = solveMannequinIK(a.pose);
              baked.weaponGripMode = mode;
              return { ...a, pose: baked };
            }),
          };
        }),
      }));
    },

    setLegIkSeamless: (actorId, enabled) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          return {
            ...f,
            actors: f.actors.map((a) => {
              if (a.id !== actorId) return a;
              const baked = solveMannequinIK(a.pose);
              if (enabled && !a.pose.legIkEnabled) {
                const fk = computeForwardKinematics(baked);
                const rawLY = Math.max(0, fk.positions.footL.y - 0.08);
                const rawRY = Math.max(0, fk.positions.footR.y - 0.08);
                baked.footTargetL = [
                  fk.positions.footL.x,
                  rawLY < 0.02 ? 0 : Math.min(0.65, rawLY),
                  fk.positions.footL.z,
                ];
                baked.footTargetR = [
                  fk.positions.footR.x,
                  rawRY < 0.02 ? 0 : Math.min(0.65, rawRY),
                  fk.positions.footR.z,
                ];
              }
              baked.legIkEnabled = enabled;
              return { ...a, pose: baked };
            }),
          };
        }),
      }));
    },

    stampActorFootprints: (actorId, dashed = true) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) => {
          if (idx !== s.currentFrameIndex) return f;
          const actor = f.actors.find((a) => a.id === actorId);
          if (!actor) return f;
          const solved = solveMannequinIK(actor.pose);
          const fk = computeForwardKinematics(solved);
          const actorQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            actor.rotationY
          );
          const actorPos = new THREE.Vector3(...actor.position);

          const footWorldL = fk.positions.footL
            .clone()
            .multiplyScalar(actor.scale)
            .applyQuaternion(actorQuat)
            .add(actorPos);
          const footWorldR = fk.positions.footR
            .clone()
            .multiplyScalar(actor.scale)
            .applyQuaternion(actorQuat)
            .add(actorPos);

          const stamps: FootprintStamp[] = [
            {
              id: uid('fp'),
              position: [footWorldL.x, footWorldL.z],
              rotationY: actor.rotationY + solved.footYawL,
              side: 'L',
              roleStyle: actor.roleStyle,
              dashed,
            },
            {
              id: uid('fp'),
              position: [footWorldR.x, footWorldR.z],
              rotationY: actor.rotationY + solved.footYawR,
              side: 'R',
              roleStyle: actor.roleStyle,
              dashed,
            },
          ];

          return {
            ...f,
            footprints: [...f.footprints, ...stamps],
          };
        }),
      }));
    },

    clearFootprints: () => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex ? f : { ...f, footprints: [] }
        ),
      }));
    },

    selectFrame: (index) => {
      const { frames, selectedActorId } = get();
      if (index < 0 || index >= frames.length) return;
      const targetActors = frames[index].actors;
      const stillExists = targetActors.some((a) => a.id === selectedActorId);
      set({
        currentFrameIndex: index,
        selectedActorId: stillExists ? selectedActorId : (targetActors[0]?.id ?? null),
        selectedAnnotationId: null,
      });
    },

    duplicateCurrentFrame: () => {
      get().pushHistory();
      set((s) => {
        const current = s.frames[s.currentFrameIndex];
        const copy = cloneFrame(current, true);
        copy.title = `Step ${s.frames.length + 1}`;
        copy.annotations = []; // Fresh step annotations while preserving actors & footprints
        copy.showGhostPrevious = true;
        const nextFrames = [...s.frames];
        nextFrames.splice(s.currentFrameIndex + 1, 0, copy);
        return {
          frames: nextFrames,
          currentFrameIndex: s.currentFrameIndex + 1,
        };
      });
    },

    addBlankFrame: () => {
      get().pushHistory();
      set((s) => {
        const fresh = createInitialFrames()[0];
        fresh.title = `Step ${s.frames.length + 1}`;
        return {
          frames: [...s.frames, fresh],
          currentFrameIndex: s.frames.length,
          selectedActorId: fresh.actors[1]?.id ?? fresh.actors[0]?.id ?? null,
        };
      });
    },

    deleteFrame: (index) => {
      const { frames } = get();
      if (frames.length <= 1) return;
      get().pushHistory();
      set((s) => {
        const next = s.frames.filter((_, idx) => idx !== index);
        const nextIdx = Math.min(s.currentFrameIndex, next.length - 1);
        return {
          frames: next,
          currentFrameIndex: nextIdx,
          selectedActorId: next[nextIdx].actors[0]?.id ?? null,
        };
      });
    },

    renameFrame: (index, title) => {
      set((s) => ({
        frames: s.frames.map((f, idx) => (idx === index ? { ...f, title } : f)),
      }));
    },

    toggleFrameGhost: (index) => {
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx === index ? { ...f, showGhostPrevious: !f.showGhostPrevious } : f
        ),
      }));
    },

    loadSampleFourStepDrill: () => {
      get().pushHistory();
      const chudan = BUILTIN_KENDO_PRESETS.find((p) => p.id === 'chudan')!.pose;
      const furikaburi = BUILTIN_KENDO_PRESETS.find((p) => p.id === 'furikaburi')!.pose;
      const menUchi = BUILTIN_KENDO_PRESETS.find((p) => p.id === 'men_uchi')!.pose;

      const baseMoto = createActor('Motodachi', 'motodachi_black', [-1.15, 0, 0], Math.PI / 2, chudan);
      const baseKaka = createActor('Kakarite', 'kakarite_white', [1.15, 0, 0], -Math.PI / 2, chudan);

      // Step 1: Chudan Seme + Furikaburi windup arc
      const f1Actors = [cloneActor(baseMoto), cloneActor(baseKaka)];
      f1Actors[1].pose = clonePose(furikaburi);
      const frame1: StudioFrame = {
        id: uid('frame'),
        title: '1. Furikaburi (Wind-up)',
        actors: f1Actors,
        footprints: [],
        showGhostPrevious: false,
        annotations: [
          {
            id: uid('ann'),
            kind: 'curved_arrow',
            start: [0.46, 0.42],
            control: [0.64, 0.10],
            end: [0.76, 0.22],
            color: 'black',
            strokeWidth: 3.5,
          },
        ],
      };

      // Step 2: Seme / Hip drive forward
      const f2Actors = [cloneActor(baseMoto), cloneActor(baseKaka)];
      const midSwing = clonePose(furikaburi);
      midSwing.pelvisPosition = [0, 0.86, 0.14];
      midSwing.weaponTransform.rotation = [(-22 * Math.PI) / 180, 0, 0];
      midSwing.footTargetR = [-0.09, 0, 0.36];
      f2Actors[1].pose = midSwing;
      const frame2: StudioFrame = {
        id: uid('frame'),
        title: '2. Hip Drive & Initiation',
        actors: f2Actors,
        footprints: [],
        showGhostPrevious: false,
        annotations: [
          {
            id: uid('ann'),
            kind: 'curved_arrow',
            start: [0.75, 0.22],
            control: [0.65, 0.14],
            end: [0.56, 0.25],
            color: 'black',
            strokeWidth: 3.5,
          },
        ],
      };

      // Step 3: Downswing approaching Men
      const f3Actors = [cloneActor(baseMoto), cloneActor(baseKaka)];
      f3Actors[1].position = [0.96, 0, 0];
      const preImpact = clonePose(menUchi);
      preImpact.weaponTransform.rotation = [(46 * Math.PI) / 180, 0, 0];
      preImpact.weaponTransform.position = [0, 1.38, 0.48];
      f3Actors[1].pose = preImpact;
      const frame3: StudioFrame = {
        id: uid('frame'),
        title: '3. Downswing & Ashi-Sabaki',
        actors: f3Actors,
        footprints: [],
        showGhostPrevious: true,
        annotations: [
          {
            id: uid('ann'),
            kind: 'curved_arrow',
            start: [0.68, 0.18],
            control: [0.54, 0.15],
            end: [0.40, 0.26],
            color: 'black',
            strokeWidth: 3.5,
          },
        ],
      };

      // Step 4: Crisp Men-Uchi Impact with target pin on Motodachi's Shomen
      const f4Actors = [cloneActor(baseMoto), cloneActor(baseKaka)];
      f4Actors[1].position = [0.60, 0, 0];
      const impactMen = clonePose(menUchi);
      impactMen.weaponTransform.position = [0, 1.34, 0.64];
      impactMen.weaponTransform.rotation = [(79 * Math.PI) / 180, 0, 0];
      f4Actors[1].pose = impactMen;
      const frame4: StudioFrame = {
        id: uid('frame'),
        title: '4. Men-Uchi (Ki-Ken-Tai-Icchi)',
        actors: f4Actors,
        footprints: [],
        showGhostPrevious: false,
        annotations: [
          {
            id: uid('ann'),
            kind: 'body_pin',
            actorId: f4Actors[0].id,
            target: 'head',
            labelOffset: [-0.07, -0.14],
            label: 'Shomen Datotsu',
            symbol: 'target_ring',
            color: 'red',
          },
        ],
      };

      set({
        projectName: 'Shomen-Uchi — 4-Step Sequence',
        frames: [frame1, frame2, frame3, frame4],
        currentFrameIndex: 0,
        selectedActorId: f1Actors[1].id,
        renderStyle: 'textbook_bw',
        isOrthographic: true,
        cameraPresetTrigger: { preset: 'side', nonce: get().cameraPresetTrigger.nonce + 1 },
      });
    },

    addAnnotation: (item) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : { ...f, annotations: [...f.annotations, item] }
        ),
        selectedAnnotationId: item.id,
      }));
    },

    updateAnnotation: (id, updater) => {
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : {
                ...f,
                annotations: f.annotations.map((ann) => (ann.id === id ? updater(ann) : ann)),
              }
        ),
      }));
    },

    deleteAnnotation: (id) => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex
            ? f
            : { ...f, annotations: f.annotations.filter((ann) => ann.id !== id) }
        ),
        selectedAnnotationId: s.selectedAnnotationId === id ? null : s.selectedAnnotationId,
      }));
    },

    clearAnnotations: () => {
      get().pushHistory();
      set((s) => ({
        frames: s.frames.map((f, idx) =>
          idx !== s.currentFrameIndex ? f : { ...f, annotations: [] }
        ),
        selectedAnnotationId: null,
      }));
    },

    saveCustomPreset: (name, pose) => {
      const next: CustomPosePreset = {
        id: uid('preset'),
        name: name.trim() || 'Custom Pose',
        category: 'custom',
        pose: clonePose(pose),
      };
      set((s) => {
        const updated = [...s.customPresets, next];
        saveCustomPresetsToStorage(updated);
        return { customPresets: updated };
      });
    },

    deleteCustomPreset: (id) => {
      set((s) => {
        const updated = s.customPresets.filter((p) => p.id !== id);
        saveCustomPresetsToStorage(updated);
        return { customPresets: updated };
      });
    },

    exportProjectJson: () => {
      const s = get();
      return {
        version: 1,
        name: s.projectName,
        renderStyle: s.renderStyle,
        isOrthographic: s.isOrthographic,
        outlineThickness: s.outlineThickness,
        inkOrganic: s.inkOrganic,
        dojoGuides: { ...s.dojoGuides },
        frames: s.frames.map((f) => cloneFrame(f, false)),
        customPresets: s.customPresets,
      };
    },

    importProjectJson: (project) => {
      if (!project || !Array.isArray(project.frames) || project.frames.length === 0) return;
      saveCustomPresetsToStorage(project.customPresets ?? []);
      set({
        projectName: project.name || 'Imported Project',
        renderStyle: project.renderStyle ?? 'textbook_bw',
        isOrthographic: project.isOrthographic ?? true,
        outlineThickness: project.outlineThickness ?? 1.0,
        inkOrganic: project.inkOrganic ?? 0.7,
        dojoGuides: project.dojoGuides ?? get().dojoGuides,
        frames: project.frames.map((f) => cloneFrame(f, false)),
        currentFrameIndex: 0,
        selectedActorId: project.frames[0]?.actors[0]?.id ?? null,
        customPresets: project.customPresets ?? get().customPresets,
        historyPast: [],
        historyFuture: [],
      });
    },
  };
});
