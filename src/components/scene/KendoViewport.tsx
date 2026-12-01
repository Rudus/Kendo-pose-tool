import React, { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
  TransformControls,
} from '@react-three/drei';
import { useStudioStore } from '../../store/useStudioStore';
import { Mannequin } from './Mannequin';
import { DojoGuides } from './DojoGuides';
import {
  computeForwardKinematics,
  getActorAnchorWorldPosition,
  solveMannequinIK,
} from '../../rig/ikSolver';
import { AnchorTargetType, Vec3Tuple } from '../../types/kendo';
import { gizmoInteractionState } from './interactionState';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const GIZMO_BASE_COLORS: Record<string, string> = {
  X: '#dc2626',
  Y: '#16a34a',
  Z: '#2563eb',
  E: '#d97706',
  XY: '#ca8a04',
  YZ: '#0891b2',
  XZ: '#c026d3',
  XYZ: '#475569',
  XYZE: '#475569',
};

const GIZMO_ACTIVE_COLORS: Record<string, string> = {
  X: '#ff0000',
  Y: '#00a63e',
  Z: '#0044ff',
  E: '#ea580c',
  XY: '#ea580c',
  YZ: '#0284c7',
  XZ: '#a21caf',
  XYZ: '#0f172a',
  XYZE: '#0f172a',
};

export interface ProjectedPinMap {
  [annotationId: string]: [number, number]; // normalized [0..1, 0..1]
}

export interface GizmoScreenPos {
  /** Normalized [0..1, 0..1] viewport coordinates of the active gizmo pivot */
  x: number;
  y: number;
  isDragging: boolean;
}

export interface ViewportCaptureHandle {
  captureCurrentCanvasDataUrl: (transparentBg: boolean, pixelRatio?: number) => Promise<string>;
  getProjectedPins: () => ProjectedPinMap;
  getCanvasAspect: () => number;
}

declare global {
  interface Window {
    __kendoViewportHandle?: ViewportCaptureHandle;
  }
}

interface SceneControllerProps {
  onProjectedPinsUpdate: (pins: ProjectedPinMap) => void;
  onPlacePinOnTarget: (actorId: string, target: AnchorTargetType) => void;
  onGizmoScreenPosUpdate?: (pos: GizmoScreenPos | null) => void;
}

const _gizmoProjVec = new THREE.Vector3();

const SceneController: React.FC<SceneControllerProps> = ({
  onProjectedPinsUpdate,
  onPlacePinOnTarget,
  onGizmoScreenPosUpdate,
}) => {
  const { gl, scene, camera, size } = useThree();
  const orbitRef = useRef<any>(null);
  const transformRef = useRef<any>(null);
  const proxyRef = useRef<THREE.Object3D>(new THREE.Object3D());
  const isDraggingGizmoRef = useRef(false);
  const dragStartStateRef = useRef<{
    proxyLocalPos: THREE.Vector3;
    pelvisPosition: Vec3Tuple;
    spineUpper: Vec3Tuple;
    shoulderL: Vec3Tuple;
    shoulderR: Vec3Tuple;
  } | null>(null);
  const lastProjectedJsonRef = useRef('');
  const lastGizmoPosKeyRef = useRef('null');

  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const renderStyle = useStudioStore((s) => s.renderStyle);
  const isOrthographic = useStudioStore((s) => s.isOrthographic);
  const outlineThickness = useStudioStore((s) => s.outlineThickness);
  const inkOrganic = useStudioStore((s) => s.inkOrganic);
  const showSkeletonJoints = useStudioStore((s) => s.showSkeletonJoints);
  const dojoGuides = useStudioStore((s) => s.dojoGuides);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const selectedBone = useStudioStore((s) => s.selectedBone);
  const gizmoTarget = useStudioStore((s) => s.gizmoTarget);
  const weaponGizmoSpace = useStudioStore((s) => s.weaponGizmoSpace);
  const activeTool = useStudioStore((s) => s.activeTool);
  const cameraPresetTrigger = useStudioStore((s) => s.cameraPresetTrigger);
  const isExporting = useStudioStore((s) => s.isExporting);
  const referenceUnderlay = useStudioStore((s) => s.referenceUnderlay);

  const pushHistory = useStudioStore((s) => s.pushHistory);
  const updateActor = useStudioStore((s) => s.updateActor);
  const updateActorPose = useStudioStore((s) => s.updateActorPose);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const prevFrame = currentFrameIndex > 0 ? frames[currentFrameIndex - 1] : null;
  const selectedActor = currentFrame?.actors.find((a) => a.id === selectedActorId) ?? null;

  // Respond to quick camera angle presets
  useEffect(() => {
    if (!orbitRef.current) return;
    const controls = orbitRef.current;
    const target = new THREE.Vector3(0, 0.92, 0);
    let pos = new THREE.Vector3(0, 0.96, 5.2);

    switch (cameraPresetTrigger.preset) {
      case 'side':
        pos.set(0, 0.96, 5.2);
        break;
      case 'flip_side':
        pos.set(0, 0.96, -5.2);
        break;
      case 'three_quarter':
        pos.set(2.9, 1.85, 4.3);
        break;
      case 'front':
        pos.set(5.0, 1.05, 0.01);
        break;
      case 'top':
        pos.set(0, 5.6, 0.01);
        target.set(0, 0, 0);
        break;
    }

    camera.position.copy(pos);
    controls.target.copy(target);
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const ortho = camera as THREE.OrthographicCamera;
      ortho.zoom = Math.max(120, Math.min(size.width / 3.8, size.height / 2.35));
      ortho.updateProjectionMatrix();
    }
    controls.update();
  }, [cameraPresetTrigger, camera, isOrthographic, size.height, size.width]);

  const syncProxyToState = useCallback(() => {
    if (!selectedActor || !proxyRef.current) return;
    const proxy = proxyRef.current;
    const actorQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      selectedActor.rotationY
    );
    const actorPos = new THREE.Vector3(...selectedActor.position);
    const solved = solveMannequinIK(selectedActor.pose);
    const fk = computeForwardKinematics(solved);

    if (gizmoTarget === 'actor_root') {
      proxy.position.copy(actorPos);
      proxy.quaternion.copy(actorQuat);
    } else if (gizmoTarget === 'weapon_ik') {
      const localWPos = new THREE.Vector3(...selectedActor.pose.weaponTransform.position)
        .multiplyScalar(selectedActor.scale)
        .applyQuaternion(actorQuat)
        .add(actorPos);
      const localWQ = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(...selectedActor.pose.weaponTransform.rotation, 'XYZ')
      );
      proxy.position.copy(localWPos);
      proxy.quaternion.copy(actorQuat).multiply(localWQ);
    } else if (gizmoTarget === 'shoulders') {
      const shoulderCenterLocal = fk.positions.spineUpper
        .clone()
        .add(new THREE.Vector3(0, 0.23, 0).applyQuaternion(fk.quaternions.spineUpper));
      const shoulderWorld = shoulderCenterLocal
        .multiplyScalar(selectedActor.scale)
        .applyQuaternion(actorQuat)
        .add(actorPos);
      proxy.position.copy(shoulderWorld);
      proxy.quaternion.copy(actorQuat).multiply(fk.quaternions.spineUpper);
    } else if (gizmoTarget === 'pelvis') {
      const pWorld = new THREE.Vector3(...selectedActor.pose.pelvisPosition)
        .multiplyScalar(selectedActor.scale)
        .applyQuaternion(actorQuat)
        .add(actorPos);
      proxy.position.copy(pWorld);
      proxy.quaternion.copy(actorQuat).multiply(fk.quaternions.pelvis);
    } else if (gizmoTarget === 'foot_l' || gizmoTarget === 'foot_r') {
      const ft =
        gizmoTarget === 'foot_l' ? selectedActor.pose.footTargetL : selectedActor.pose.footTargetR;
      const yaw =
        gizmoTarget === 'foot_l' ? selectedActor.pose.footYawL : selectedActor.pose.footYawR;
      const lift =
        gizmoTarget === 'foot_l' ? selectedActor.pose.heelLiftL : selectedActor.pose.heelLiftR;
      const ftWorld = new THREE.Vector3(...ft)
        .multiplyScalar(selectedActor.scale)
        .applyQuaternion(actorQuat)
        .add(actorPos);
      const footLocalQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(lift, yaw, 0, 'YXZ'));
      proxy.position.copy(ftWorld);
      proxy.quaternion.copy(actorQuat).multiply(footLocalQ);
    } else if (gizmoTarget === 'bone_fk' && selectedBone) {
      const bPos = fk.positions[selectedBone]
        .clone()
        .multiplyScalar(selectedActor.scale)
        .applyQuaternion(actorQuat)
        .add(actorPos);
      const bWorldQ = actorQuat.clone().multiply(fk.quaternions[selectedBone]);
      proxy.position.copy(bPos);
      proxy.quaternion.copy(bWorldQ);
    }
  }, [selectedActor, gizmoTarget, selectedBone]);

  // Sync gizmo proxy object with selected actor/target when not actively dragging
  useEffect(() => {
    if (isDraggingGizmoRef.current) return;
    syncProxyToState();
  }, [syncProxyToState, currentFrame]);

  // Compute projected 2D screen coordinates for all 3D body pins
  const computeCurrentProjectedPins = (): ProjectedPinMap => {
    const map: ProjectedPinMap = {};
    if (!currentFrame) return map;
    for (const ann of currentFrame.annotations) {
      if (ann.kind !== 'body_pin') continue;
      const actor = currentFrame.actors.find((a) => a.id === ann.actorId);
      if (!actor) continue;
      const worldPt = getActorAnchorWorldPosition(actor, ann.target);
      const ndc = worldPt.project(camera);
      const nx = (ndc.x + 1) * 0.5;
      const ny = (1 - ndc.y) * 0.5;
      map[ann.id] = [nx, ny];
    }
    return map;
  };

  useFrame(() => {
    const pins = computeCurrentProjectedPins();
    const serialized = JSON.stringify(pins);
    if (serialized !== lastProjectedJsonRef.current) {
      lastProjectedJsonRef.current = serialized;
      onProjectedPinsUpdate(pins);
    }

    if (onGizmoScreenPosUpdate) {
      if (showGizmo && proxyRef.current) {
        _gizmoProjVec.copy(proxyRef.current.position).project(camera);
        const nx = (_gizmoProjVec.x + 1) * 0.5;
        const ny = (1 - _gizmoProjVec.y) * 0.5;
        const dragging = isDraggingGizmoRef.current;
        const key = `${nx.toFixed(3)},${ny.toFixed(3)},${dragging ? 1 : 0}`;
        if (key !== lastGizmoPosKeyRef.current) {
          lastGizmoPosKeyRef.current = key;
          onGizmoScreenPosUpdate({ x: nx, y: ny, isDragging: dragging });
        }
      } else if (lastGizmoPosKeyRef.current !== 'null') {
        lastGizmoPosKeyRef.current = 'null';
        onGizmoScreenPosUpdate(null);
      }
    }
  });

  // Expose high-DPI WebGL capture handle for Exporter / Clipboard
  useEffect(() => {
    window.__kendoViewportHandle = {
      captureCurrentCanvasDataUrl: async (transparentBg: boolean, pixelRatio = 2) => {
        const prevDpr = gl.getPixelRatio();
        const prevClearColor = gl.getClearColor(new THREE.Color());
        const prevClearAlpha = gl.getClearAlpha();

        gl.setPixelRatio(pixelRatio);
        if (transparentBg) {
          scene.background = null;
          gl.setClearColor(0xffffff, 0);
        } else {
          scene.background = new THREE.Color('#ffffff');
          gl.setClearColor('#ffffff', 1);
        }

        gl.render(scene, camera);
        const dataUrl = gl.domElement.toDataURL('image/png');

        scene.background = new THREE.Color('#ffffff');
        gl.setClearColor(prevClearColor, prevClearAlpha);
        gl.setPixelRatio(prevDpr);
        gl.render(scene, camera);
        return dataUrl;
      },
      getProjectedPins: computeCurrentProjectedPins,
      getCanvasAspect: () => (size.height > 0 ? size.width / size.height : 1.5),
    };
  });

  const gizmoMode: 'translate' | 'rotate' = weaponGizmoSpace;

  const showGizmo =
    !isExporting &&
    activeTool === 'select_pose' &&
    gizmoTarget !== 'none' &&
    selectedActor !== null;

  // High-contrast gizmo hover & active highlighting on white textbook canvas
  useEffect(() => {
    if (!showGizmo) {
      gizmoInteractionState.isHoveringGizmo = false;
      gizmoInteractionState.isDragging = false;
      return;
    }

    const tc = transformRef.current;
    if (!tc) return;

    const gizmoObj =
      tc.gizmo ??
      tc.children?.find((c: any) => c.isTransformControlsGizmo || c.type === 'TransformControlsGizmo');
    if (!gizmoObj) return;

    // Clone materials once per handle so mutating color/opacity never leaks across axes
    const modeGroups = [
      gizmoObj.gizmo?.translate,
      gizmoObj.gizmo?.rotate,
      gizmoObj.gizmo?.scale,
    ].filter(Boolean);

    for (const group of modeGroups) {
      for (const handle of group.children ?? []) {
        if (handle.material && !handle.userData.__clonedMat) {
          handle.material = handle.material.clone();
          handle.userData.__clonedMat = true;
        }
      }
    }

    // Shrink XYZE free-trackball picker sphere so hovering near X/Y/Z rings locks onto the axis ring cleanly
    const rotatePicker = gizmoObj.picker?.rotate;
    if (rotatePicker) {
      for (const child of rotatePicker.children ?? []) {
        if (child.name === 'XYZE' && !child.userData.__scaledPicker) {
          child.scale.setScalar(0.48);
          child.userData.__scaledPicker = true;
        }
      }
    }

    if (!gizmoObj.__kendoPatched) {
      const origUpdate = gizmoObj.updateMatrixWorld;
      gizmoObj.__kendoPatched = true;
      gizmoObj.updateMatrixWorld = function (force?: boolean) {
        origUpdate.call(this, force);
        const activeAxis: string | null = this.axis ?? null;
        gizmoInteractionState.isHoveringGizmo = activeAxis !== null;
        if (activeAxis !== null && useStudioStore.getState().hoveredTarget !== null) {
          useStudioStore.getState().setHoveredTarget(null);
        }
        const activeGroup = this.gizmo?.[this.mode];
        if (!activeGroup) return;

        for (const handle of activeGroup.children ?? []) {
          const mat = handle.material;
          if (!mat || !mat.color) continue;

          const baseHex = GIZMO_BASE_COLORS[handle.name] ?? '#334155';
          const activeHex = GIZMO_ACTIVE_COLORS[handle.name] ?? '#0f172a';
          const isSubtleHelper =
            handle.name === 'E' ||
            handle.name === 'XYZE' ||
            handle.name === 'XYZ' ||
            handle.name.length === 2;

          const isActive =
            activeAxis !== null &&
            (handle.name === activeAxis ||
              (activeAxis.length === 2 &&
                (handle.name === activeAxis[0] || handle.name === activeAxis[1])));

          if (!this.enabled) {
            mat.color.set('#94a3b8');
            mat.opacity = 0.25;
          } else if (activeAxis === null) {
            mat.color.set(baseHex);
            mat.opacity = isSubtleHelper ? 0.42 : 0.88;
          } else if (isActive) {
            mat.color.set(activeHex);
            mat.opacity = 1.0;
          } else {
            mat.color.set('#94a3b8');
            mat.opacity = 0.14;
          }
        }
      };
    }
  }, [showGizmo, gizmoMode, gizmoTarget]);

  const handleGizmoObjectChange = () => {
    if (!selectedActor || !proxyRef.current) return;
    const proxy = proxyRef.current;
    const actorQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      selectedActor.rotationY
    );
    const invActorQuat = actorQuat.clone().invert();
    const actorPos = new THREE.Vector3(...selectedActor.position);

    if (gizmoTarget === 'actor_root') {
      if (gizmoMode === 'rotate') {
        const e = new THREE.Euler().setFromQuaternion(proxy.quaternion, 'YXZ');
        updateActor(selectedActor.id, { rotationY: e.y });
      } else {
        updateActor(selectedActor.id, {
          position: [proxy.position.x, 0, proxy.position.z],
        });
        proxy.position.y = 0;
      }
      return;
    }

    const toActorLocalPos = (worldV: THREE.Vector3): Vec3Tuple => {
      const v = worldV
        .clone()
        .sub(actorPos)
        .applyQuaternion(invActorQuat)
        .divideScalar(selectedActor.scale);
      return [v.x, v.y, v.z];
    };

    if (gizmoTarget === 'weapon_ik') {
      const localPos = toActorLocalPos(proxy.position);
      const localQuat = invActorQuat.clone().multiply(proxy.quaternion);
      const e = new THREE.Euler().setFromQuaternion(localQuat, 'XYZ');
      updateActorPose(selectedActor.id, (p) => {
        if (gizmoMode === 'translate') {
          p.weaponTransform.position = localPos;
        } else {
          p.weaponTransform.rotation = [e.x, e.y, e.z];
        }
      });
    } else if (gizmoTarget === 'shoulders') {
      if (gizmoMode === 'rotate') {
        const solved = solveMannequinIK(selectedActor.pose);
        const fk = computeForwardKinematics(solved);
        const actorSpaceQ = invActorQuat.clone().multiply(proxy.quaternion);
        const localSpineQ = fk.quaternions.spineLower.clone().invert().multiply(actorSpaceQ);
        const e = new THREE.Euler().setFromQuaternion(localSpineQ, 'XYZ');
        updateActorPose(selectedActor.id, (p) => {
          p.bones.spineUpper = [
            clamp(e.x, -0.85, 1.0),
            clamp(e.y, -1.35, 1.35),
            clamp(e.z, -0.65, 0.65),
          ];
        });
      } else {
        const curLocal = toActorLocalPos(proxy.position);
        const start = dragStartStateRef.current;
        if (start) {
          const dx = curLocal[0] - start.proxyLocalPos.x;
          const dy = curLocal[1] - start.proxyLocalPos.y;
          const dz = curLocal[2] - start.proxyLocalPos.z;
          updateActorPose(selectedActor.id, (p) => {
            p.bones.shoulderL[2] = clamp(start.shoulderL[2] + dy * 2.4, -0.45, 0.65);
            p.bones.shoulderR[2] = clamp(start.shoulderR[2] - dy * 2.4, -0.65, 0.45);
            p.bones.spineUpper[0] = clamp(start.spineUpper[0] + dz * 2.2, -0.8, 1.0);
            p.bones.spineUpper[2] = clamp(start.spineUpper[2] - dx * 2.2, -0.6, 0.6);
          });
        }
      }
    } else if (gizmoTarget === 'pelvis') {
      if (gizmoMode === 'translate') {
        const localPos = toActorLocalPos(proxy.position);
        localPos[1] = clamp(localPos[1], 0.22, 1.15);
        updateActorPose(selectedActor.id, (p) => {
          p.pelvisPosition = localPos;
        });
      } else {
        const actorSpaceQ = invActorQuat.clone().multiply(proxy.quaternion);
        const e = new THREE.Euler().setFromQuaternion(actorSpaceQ, 'XYZ');
        updateActorPose(selectedActor.id, (p) => {
          p.bones.pelvis = [e.x, e.y, e.z];
        });
      }
    } else if (gizmoTarget === 'foot_l' || gizmoTarget === 'foot_r') {
      if (gizmoMode === 'translate') {
        const localPos = toActorLocalPos(proxy.position);
        const rawY = localPos[1];
        const snappedY = rawY < 0.018 ? 0 : clamp(rawY, 0, 0.65);
        localPos[1] = snappedY;
        proxy.position.y = actorPos.y + snappedY * selectedActor.scale;
        updateActorPose(selectedActor.id, (p) => {
          if (gizmoTarget === 'foot_l') {
            p.footTargetL = localPos;
            if (snappedY === 0 && p.heelLiftL < 0) p.heelLiftL = 0;
          } else {
            p.footTargetR = localPos;
            if (snappedY === 0 && p.heelLiftR < 0) p.heelLiftR = 0;
          }
        });
      } else {
        const actorSpaceQ = invActorQuat.clone().multiply(proxy.quaternion);
        const e = new THREE.Euler().setFromQuaternion(actorSpaceQ, 'YXZ');
        updateActorPose(selectedActor.id, (p) => {
          if (gizmoTarget === 'foot_l') {
            const minPitch = p.footTargetL[1] > 0.015 ? -0.45 : 0;
            p.footYawL = e.y;
            p.heelLiftL = clamp(e.x, minPitch, 0.95);
          } else {
            const minPitch = p.footTargetR[1] > 0.015 ? -0.45 : 0;
            p.footYawR = e.y;
            p.heelLiftR = clamp(e.x, minPitch, 0.95);
          }
        });
      }
    } else if (gizmoTarget === 'bone_fk' && selectedBone) {
      if (gizmoMode === 'translate') {
        const localPos = toActorLocalPos(proxy.position);
        updateActorPose(selectedActor.id, (p) => {
          if (selectedBone === 'pelvis') {
            localPos[1] = clamp(localPos[1], 0.22, 1.15);
            p.pelvisPosition = localPos;
          } else if (
            (selectedBone === 'handL' || selectedBone === 'handR') &&
            p.weaponGripMode !== 'free'
          ) {
            p.weaponTransform.position = localPos;
          } else if (selectedBone === 'footL' && p.legIkEnabled) {
            const snappedY = localPos[1] < 0.018 ? 0 : clamp(localPos[1], 0, 0.65);
            localPos[1] = snappedY;
            proxy.position.y = actorPos.y + snappedY * selectedActor.scale;
            p.footTargetL = localPos;
            if (snappedY === 0 && p.heelLiftL < 0) p.heelLiftL = 0;
          } else if (selectedBone === 'footR' && p.legIkEnabled) {
            const snappedY = localPos[1] < 0.018 ? 0 : clamp(localPos[1], 0, 0.65);
            localPos[1] = snappedY;
            proxy.position.y = actorPos.y + snappedY * selectedActor.scale;
            p.footTargetR = localPos;
            if (snappedY === 0 && p.heelLiftR < 0) p.heelLiftR = 0;
          } else if (dragStartStateRef.current) {
            const dx = localPos[0] - dragStartStateRef.current.proxyLocalPos.x;
            const dy = localPos[1] - dragStartStateRef.current.proxyLocalPos.y;
            const dz = localPos[2] - dragStartStateRef.current.proxyLocalPos.z;
            p.pelvisPosition = [
              dragStartStateRef.current.pelvisPosition[0] + dx,
              clamp(dragStartStateRef.current.pelvisPosition[1] + dy, 0.22, 1.15),
              dragStartStateRef.current.pelvisPosition[2] + dz,
            ];
          }
        });
        return;
      }

      const solved = solveMannequinIK(selectedActor.pose);
      const fk = computeForwardKinematics(solved);
      const parentBone =
        selectedBone === 'pelvis'
          ? null
          : ({
              spineLower: 'pelvis',
              spineUpper: 'spineLower',
              neck: 'spineUpper',
              head: 'neck',
              shoulderL: 'spineUpper',
              upperArmL: 'shoulderL',
              forearmL: 'upperArmL',
              handL: 'forearmL',
              shoulderR: 'spineUpper',
              upperArmR: 'shoulderR',
              forearmR: 'upperArmR',
              handR: 'forearmR',
              thighL: 'pelvis',
              shinL: 'thighL',
              footL: 'shinL',
              toeL: 'footL',
              thighR: 'pelvis',
              shinR: 'thighR',
              footR: 'shinR',
              toeR: 'footR',
            } as const)[selectedBone];

      const actorSpaceQ = invActorQuat.clone().multiply(proxy.quaternion);
      const parentQ = parentBone ? fk.quaternions[parentBone] : new THREE.Quaternion();
      const localBoneQ = parentQ.clone().invert().multiply(actorSpaceQ);
      const e = new THREE.Euler().setFromQuaternion(localBoneQ, 'XYZ');

      updateActorPose(selectedActor.id, (p) => {
        // Automatically unlock limb IK if user rotates an IK-driven bone directly
        if (
          (selectedBone === 'upperArmL' || selectedBone === 'forearmL' || selectedBone === 'handL') &&
          (p.weaponGripMode === 'two_handed' || p.weaponGripMode === 'left_only')
        ) {
          const baked = solveMannequinIK(p);
          p.bones = baked.bones;
          p.weaponGripMode = p.weaponGripMode === 'two_handed' ? 'right_only' : 'free';
        }
        if (
          (selectedBone === 'upperArmR' || selectedBone === 'forearmR' || selectedBone === 'handR') &&
          (p.weaponGripMode === 'two_handed' || p.weaponGripMode === 'right_only')
        ) {
          const baked = solveMannequinIK(p);
          p.bones = baked.bones;
          p.weaponGripMode = p.weaponGripMode === 'two_handed' ? 'left_only' : 'free';
        }
        if (
          (selectedBone === 'thighL' ||
            selectedBone === 'shinL' ||
            selectedBone === 'footL' ||
            selectedBone === 'toeL' ||
            selectedBone === 'thighR' ||
            selectedBone === 'shinR' ||
            selectedBone === 'footR' ||
            selectedBone === 'toeR') &&
          p.legIkEnabled
        ) {
          const baked = solveMannequinIK(p);
          p.bones = baked.bones;
          p.legIkEnabled = false;
        }
        p.bones[selectedBone] = [e.x, e.y, e.z];
      });
    }
  };

  const hasActorMovedSignificantly = (ghost: typeof selectedActor) => {
    if (!ghost || !currentFrame) return false;
    const live = currentFrame.actors.find((a) => a.id === ghost.id);
    if (!live) return true;
    const posDiff =
      Math.abs(live.position[0] - ghost.position[0]) +
      Math.abs(live.position[2] - ghost.position[2]) +
      Math.abs(live.pose.pelvisPosition[1] - ghost.pose.pelvisPosition[1]) +
      Math.abs(live.pose.pelvisPosition[2] - ghost.pose.pelvisPosition[2]) +
      Math.abs(live.pose.weaponTransform.rotation[0] - ghost.pose.weaponTransform.rotation[0]);
    return posDiff > 0.025;
  };

  return (
    <>
      {(!referenceUnderlay?.visible || isExporting) && (
        <color attach="background" args={['#ffffff']} />
      )}

      {isOrthographic ? (
        <OrthographicCamera
          makeDefault
          position={[0, 0.96, 5.2]}
          zoom={220}
          near={-20}
          far={40}
        />
      ) : (
        <PerspectiveCamera makeDefault position={[0, 1.15, 4.4]} fov={36} near={0.1} far={50} />
      )}

      <OrbitControls
        ref={orbitRef}
        makeDefault
        target={[0, 0.92, 0]}
        enableDamping
        dampingFactor={0.12}
      />

      {/* Crisp directional light for Ink Shadow & Shaded 3D modes */}
      <ambientLight intensity={0.62} />
      <directionalLight position={[3.2, 5.4, 3.8]} intensity={1.15} />
      <directionalLight position={[-2.5, 2.2, -2.0]} intensity={0.35} />

      <DojoGuides
        settings={dojoGuides}
        footprints={currentFrame?.footprints ?? []}
        isExporting={isExporting}
      />

      {/* Ghost / Onion-skin overlay of the previous step (only for actors that moved!) */}
      {currentFrame?.showGhostPrevious &&
        prevFrame &&
        prevFrame.actors
          .filter((ghostActor) => hasActorMovedSignificantly(ghostActor))
          .map((ghostActor) => (
            <Mannequin
              key={`ghost_${ghostActor.id}`}
              actor={ghostActor}
              renderStyle={renderStyle}
              outlineThickness={outlineThickness}
              inkOrganic={inkOrganic}
              isSelected={false}
              showJoints={false}
              isGhost
              isExporting={isExporting}
            />
          ))}

      {/* Active step actors */}
      {currentFrame?.actors.map((actor) => (
        <Mannequin
          key={actor.id}
          actor={actor}
          renderStyle={renderStyle}
          outlineThickness={outlineThickness}
          inkOrganic={inkOrganic}
          isSelected={actor.id === selectedActorId}
          showJoints={showSkeletonJoints}
          isExporting={isExporting}
          onPlacePinOnTarget={onPlacePinOnTarget}
        />
      ))}

      {/* Gizmo proxy & TransformControls */}
      <primitive object={proxyRef.current} />
      {showGizmo && (
        <TransformControls
          ref={transformRef}
          object={proxyRef.current}
          mode={gizmoMode}
          space={gizmoTarget === 'bone_fk' || gizmoMode === 'rotate' ? 'local' : 'world'}
          size={0.72}
          onMouseDown={() => {
            isDraggingGizmoRef.current = true;
            gizmoInteractionState.isDragging = true;
            useStudioStore.getState().setHoveredTarget(null);
            if (orbitRef.current) orbitRef.current.enabled = false;
            if (selectedActor && proxyRef.current) {
              const actorQuat = new THREE.Quaternion().setFromAxisAngle(
                new THREE.Vector3(0, 1, 0),
                selectedActor.rotationY
              );
              const invActorQuat = actorQuat.clone().invert();
              const actorPos = new THREE.Vector3(...selectedActor.position);
              const localProxyPos = proxyRef.current.position
                .clone()
                .sub(actorPos)
                .applyQuaternion(invActorQuat)
                .divideScalar(selectedActor.scale);
              dragStartStateRef.current = {
                proxyLocalPos: localProxyPos,
                pelvisPosition: [...selectedActor.pose.pelvisPosition] as Vec3Tuple,
                spineUpper: [...selectedActor.pose.bones.spineUpper] as Vec3Tuple,
                shoulderL: [...selectedActor.pose.bones.shoulderL] as Vec3Tuple,
                shoulderR: [...selectedActor.pose.bones.shoulderR] as Vec3Tuple,
              };
            }
            pushHistory();
          }}
          onMouseUp={() => {
            isDraggingGizmoRef.current = false;
            gizmoInteractionState.isDragging = false;
            gizmoInteractionState.lastDragEndTime = performance.now();
            dragStartStateRef.current = null;
            if (orbitRef.current) orbitRef.current.enabled = true;
            syncProxyToState();
          }}
          onObjectChange={handleGizmoObjectChange}
        />
      )}
    </>
  );
};

interface KendoViewportProps {
  onProjectedPinsUpdate: (pins: ProjectedPinMap) => void;
  onPlacePinOnTarget: (actorId: string, target: AnchorTargetType) => void;
  onGizmoScreenPosUpdate?: (pos: GizmoScreenPos | null) => void;
}

export const KendoViewport: React.FC<KendoViewportProps> = ({
  onProjectedPinsUpdate,
  onPlacePinOnTarget,
  onGizmoScreenPosUpdate,
}) => {
  return (
    <Canvas
      flat
      gl={{ preserveDrawingBuffer: true, antialias: true, alpha: true }}
      dpr={[1, 2]}
      style={{ width: '100%', height: '100%', display: 'block' }}
      onPointerMissed={() => useStudioStore.getState().setHoveredTarget(null)}
    >
      <SceneController
        onProjectedPinsUpdate={onProjectedPinsUpdate}
        onPlacePinOnTarget={onPlacePinOnTarget}
        onGizmoScreenPosUpdate={onGizmoScreenPosUpdate}
      />
    </Canvas>
  );
};
