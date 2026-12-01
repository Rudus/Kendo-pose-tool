import * as THREE from 'three';
import { MannequinPose, Vec3Tuple } from '../types/kendo';
import { createChudanPose } from '../rig/presets';
import { BONE_DEFINITIONS, createZeroBones, SEGMENT_LENGTHS } from '../rig/skeleton';
import { computeForwardKinematics, solveMannequinIK } from '../rig/ikSolver';
import {
  KendoLandmarkId,
  KendoPhotoLandmarkMap,
  PhotoLandmarkPoint,
  PhotoPoseSolveResult,
  PhotoPoseSolverConfig,
  SubjectViewAngle,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function eulerFromQuaternionXYZ(q: THREE.Quaternion): Vec3Tuple {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [e.x, e.y, e.z];
}

export function getSuggestedRotationY(viewAngle: SubjectViewAngle): number {
  switch (viewAngle) {
    case 'profile_right':
      return Math.PI / 2;
    case 'three_quarter_right':
      return Math.PI / 4;
    case 'front':
      return 0;
    case 'three_quarter_left':
      return -Math.PI / 4;
    case 'profile_left':
      return -Math.PI / 2;
  }
}

/**
 * Solves analytic Two-Bone IK in Actor Local Space for free arms or kneeling legs.
 */
function solveSimpleTwoBoneLocal(
  rootPos: THREE.Vector3,
  parentQuat: THREE.Quaternion,
  midHintPos: THREE.Vector3,
  endTargetPos: THREE.Vector3,
  len1: number,
  len2: number,
  isKnee: boolean
): { localRot1: Vec3Tuple; localRot2: Vec3Tuple; quat2: THREE.Quaternion } {
  const diff = endTargetPos.clone().sub(rootPos);
  const rawDist = diff.length();
  const dist = clamp(rawDist, Math.abs(len1 - len2) + 0.015, len1 + len2 - 0.004);
  const u = rawDist > 1e-5 ? diff.divideScalar(rawDist) : new THREE.Vector3(0, -1, 0);

  const rawPole = midHintPos.clone().sub(rootPos);
  const poleProj = rawPole.addScaledVector(u, -rawPole.dot(u));
  if (poleProj.lengthSq() < 1e-5) {
    const fallback =
      Math.abs(u.z) < 0.9 ? new THREE.Vector3(0, 0, isKnee ? 1 : -1) : new THREE.Vector3(1, 0, 0);
    poleProj.copy(fallback).addScaledVector(u, -fallback.dot(u));
  }
  poleProj.normalize();

  const cosAlpha = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  const midPos = rootPos
    .clone()
    .addScaledVector(u, len1 * cosAlpha)
    .addScaledVector(poleProj, len1 * sinAlpha);
  const clampedTarget = rootPos.clone().addScaledVector(u, dist);

  const dir1 = midPos.clone().sub(rootPos).normalize();
  const dir2 = clampedTarget.clone().sub(midPos).normalize();

  const yAxis1 = dir1.clone().negate();
  const xAxis1 = isKnee
    ? new THREE.Vector3().crossVectors(poleProj, dir1).normalize()
    : new THREE.Vector3().crossVectors(dir1, poleProj).normalize();
  if (xAxis1.lengthSq() < 1e-6) xAxis1.set(1, 0, 0);
  const zAxis1 = new THREE.Vector3().crossVectors(xAxis1, yAxis1).normalize();

  const m1 = new THREE.Matrix4().makeBasis(xAxis1, yAxis1, zAxis1);
  const quat1 = new THREE.Quaternion().setFromRotationMatrix(m1);

  const yAxis2 = dir2.clone().negate();
  const xAxis2 = xAxis1.clone();
  const zAxis2 = new THREE.Vector3().crossVectors(xAxis2, yAxis2).normalize();
  const m2 = new THREE.Matrix4().makeBasis(xAxis2, yAxis2, zAxis2);
  const quat2 = new THREE.Quaternion().setFromRotationMatrix(m2);

  const localQ1 = parentQuat.clone().invert().multiply(quat1);
  const localQ2 = quat1.clone().invert().multiply(quat2);

  return {
    localRot1: eulerFromQuaternionXYZ(localQ1),
    localRot2: eulerFromQuaternionXYZ(localQ2),
    quat2,
  };
}

/**
 * Converts 2D Kendo photo landmarks (+ optional 3D depth hints) into a full native MannequinPose.
 * Runs in < 0.5 ms so dragging any point on the 2D photo updates the 3D mannequin at 60 FPS.
 */
export function solvePoseFromPhotoLandmarks(
  landmarks: KendoPhotoLandmarkMap,
  config: PhotoPoseSolverConfig
): PhotoPoseSolveResult {
  const aspect = clamp(config.imageAspect || 1, 0.25, 4.0);
  const yaw = getSuggestedRotationY(config.viewAngle);
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);

  // Convert normalized [u, v] into aspect-corrected 2D image plane (x right, y up)
  const toImg2D = (pt: PhotoLandmarkPoint) => ({
    x: pt.u * aspect,
    y: 1 - pt.v,
  });

  const pHead = toImg2D(landmarks.head);
  const pShL = toImg2D(landmarks.shoulderL);
  const pShR = toImg2D(landmarks.shoulderR);
  const pElL = toImg2D(landmarks.elbowL);
  const pElR = toImg2D(landmarks.elbowR);
  const pWrL = toImg2D(landmarks.wristL);
  const pWrR = toImg2D(landmarks.wristR);
  const pPelvis = toImg2D(landmarks.pelvis);
  const pKnL = toImg2D(landmarks.kneeL);
  const pKnR = toImg2D(landmarks.kneeR);
  const pAnkL = toImg2D(landmarks.ankleL);
  const pAnkR = toImg2D(landmarks.ankleR);
  const pGrip = toImg2D(landmarks.weaponGripL);
  const pTip = toImg2D(landmarks.weaponTip);

  const pShoulderMid = {
    x: (pShL.x + pShR.x) * 0.5,
    y: (pShL.y + pShR.y) * 0.5,
  };

  // 1. Metric scale calibration:
  // In Kendo 1.75m skeleton, pelvis (0.91) -> shoulder center (1.40) = 0.49m.
  const torso2DLen = Math.hypot(pShoulderMid.x - pPelvis.x, pShoulderMid.y - pPelvis.y);
  const legLenL =
    Math.hypot(pKnL.x - pPelvis.x, pKnL.y - pPelvis.y) +
    Math.hypot(pAnkL.x - pKnL.x, pAnkL.y - pKnL.y);
  const legLenR =
    Math.hypot(pKnR.x - pPelvis.x, pKnR.y - pPelvis.y) +
    Math.hypot(pAnkR.x - pKnR.x, pAnkR.y - pKnR.y);
  const maxLeg2D = Math.max(legLenL, legLenR);

  // Blend torso reference (0.49m) with leg reference (~0.80m projected) for stability when hunched
  const scaleFromTorso = torso2DLen > 0.03 ? 0.49 / torso2DLen : 2.2;
  const scaleFromLegs =
    config.stanceMode === 'standing_ik' && maxLeg2D > 0.08 ? 0.81 / maxLeg2D : scaleFromTorso;
  const metersPerUnit = clamp(scaleFromTorso * 0.72 + scaleFromLegs * 0.28, 0.6, 12.0);

  // 2. Floor level calibration in 2D image Y:
  // Ankles sit ~0.075m above the dojo floor in standing stances; knees touch floor in Seiza.
  const ankleFloorOffsetImg = 0.075 / metersPerUnit;
  const kneeFloorOffsetImg = 0.045 / metersPerUnit;
  const floorImgY =
    config.stanceMode === 'kneeling_seiza'
      ? Math.min(pKnL.y, pKnR.y, pAnkL.y, pAnkR.y) - kneeFloorOffsetImg
      : Math.min(pAnkL.y, pAnkR.y) - ankleFloorOffsetImg;

  const pelvisZHint = landmarks.pelvis.zHint ?? 0;

  /**
   * Maps a landmark to Actor Local Space [lx (+Left), ly (+Up from floor), lz (+Forward)]
   * relative to the pelvis horizontal anchor (with pelvis at lx=0, lz=0 initially).
   */
  const mapToActorLocal = (
    id: KendoLandmarkId,
    defaultLateralX: number,
    defaultForwardZ = 0
  ): THREE.Vector3 => {
    const pt = landmarks[id];
    const img = toImg2D(pt);
    const cx = (img.x - pPelvis.x) * metersPerUnit;
    const ly = (img.y - floorImgY) * metersPerUnit;

    // MediaPipe zHint is negative when closer to camera -> cameraZ positive toward viewer
    const hasZHint = typeof pt.zHint === 'number' && !pt.userAdjusted;
    const czHint = hasZHint ? clamp(-(pt.zHint! - pelvisZHint), -0.65, 0.65) : null;

    let lx = defaultLateralX;
    let lz = defaultForwardZ;

    if (Math.abs(sinYaw) > 0.85) {
      // Side profile (left or right): screen horizontal cx maps directly onto forward axis!
      lz = cx / sinYaw;
      if (czHint !== null) {
        // Actor +X (Left) projected onto camera +Z is -sinYaw (`profile_right` -> -Z_cam, `profile_left` -> +Z_cam)
        const lxFromHint = -czHint * sinYaw;
        lx = defaultLateralX * 0.65 + clamp(lxFromHint, -0.35, 0.35) * 0.35;
      }
    } else if (Math.abs(sinYaw) > 0.4) {
      // 3/4 diagonal view: combine lateral prior/hint with screen horizontal to recover forward reach
      if (czHint !== null) {
        const rawLx = cx * cosYaw - czHint * sinYaw;
        lx = defaultLateralX * 0.55 + clamp(rawLx, -0.4, 0.4) * 0.45;
      }
      lz = clamp((cx - lx * cosYaw) / sinYaw, -0.95, 1.45);
    } else {
      // Front view (facing camera, cosYaw ~ 1): screen horizontal cx maps directly to Actor +X (Left)
      lx = clamp(cx, -0.75, 0.75);
      if (czHint !== null) {
        lz = defaultForwardZ * 0.4 + clamp(czHint, -0.5, 0.9) * 0.6;
      } else {
        lz = defaultForwardZ;
      }
    }

    return new THREE.Vector3(lx, ly, lz);
  };

  // Start from clean Chudan baseline and overwrite solved channels
  const pose: MannequinPose = createChudanPose();
  pose.bones = createZeroBones();
  pose.weaponGripMode = config.weaponGripMode;

  // 3. Solve Feet & Center of Balance first so actor stays balanced over actor.position
  const rawFootL = mapToActorLocal('ankleL', 0.09, -0.16);
  const rawFootR = mapToActorLocal('ankleR', -0.09, 0.18);

  // In front view without Z hints, infer which foot is forward from vertical perspective lower-on-screen cue
  if (config.viewAngle === 'front' && landmarks.ankleR.zHint === undefined) {
    const vDiff = (landmarks.ankleR.v - landmarks.ankleL.v) * metersPerUnit;
    rawFootR.z = clamp(0.14 + vDiff * 1.4, -0.35, 0.45);
    rawFootL.z = clamp(-0.14 - vDiff * 1.4, -0.45, 0.35);
  }

  // Re-center horizontal Z around midpoint between pelvis and feet so the mannequin stays near local Z=0
  const stanceMidZ = clamp((rawFootL.z + rawFootR.z) * 0.5, -0.45, 0.45);

  const pelvisHeight = clamp(
    (pPelvis.y - floorImgY) * metersPerUnit,
    config.stanceMode === 'kneeling_seiza' ? 0.24 : 0.42,
    1.04
  );
  const pelvisLocalZ = clamp(-stanceMidZ * 0.65, -0.25, 0.32);
  pose.pelvisPosition = [0, pelvisHeight, pelvisLocalZ];

  // Shift helper so any point mapped relative to pelvis has consistent actor-local coordinates
  const shiftFromPelvis = (v: THREE.Vector3) =>
    new THREE.Vector3(v.x, v.y, v.z + pelvisLocalZ);

  const footPosL = shiftFromPelvis(rawFootL);
  const footPosR = shiftFromPelvis(rawFootR);

  // 4. Torso & Head (spineLower, spineUpper, neck, head)
  const shoulderCenterLocal = shiftFromPelvis(
    new THREE.Vector3(
      0,
      (pShoulderMid.y - floorImgY) * metersPerUnit,
      Math.abs(sinYaw) > 0.4
        ? ((pShoulderMid.x - pPelvis.x) * metersPerUnit) / sinYaw
        : 0.02
    )
  );
  if (config.viewAngle === 'front') {
    shoulderCenterLocal.x = clamp((pShoulderMid.x - pPelvis.x) * metersPerUnit, -0.22, 0.22);
  }

  const spineVec = shoulderCenterLocal
    .clone()
    .sub(new THREE.Vector3(...pose.pelvisPosition));
  const spineForwardPitch = clamp(Math.atan2(spineVec.z, Math.max(0.15, spineVec.y)), -0.45, 0.65);
  const spineSideLean = clamp(Math.atan2(-spineVec.x, Math.max(0.15, spineVec.y)), -0.35, 0.35);

  // Estimate upper-torso yaw twist from 2D shoulder span
  let torsoTwistY = 0;
  const shoulderSpan2D = (pShL.x - pShR.x) * metersPerUnit;
  if (Math.abs(sinYaw) > 0.85) {
    // In profile, visible horizontal separation between L and R shoulders signals chest open/turn
    torsoTwistY = clamp((-shoulderSpan2D * sinYaw) / 0.34, -0.42, 0.42);
  } else if (config.viewAngle === 'front' && landmarks.shoulderL.zHint !== undefined && landmarks.shoulderR.zHint !== undefined) {
    torsoTwistY = clamp((landmarks.shoulderL.zHint - landmarks.shoulderR.zHint) * 1.2, -0.42, 0.42);
  }

  pose.bones.spineLower = [spineForwardPitch * 0.45, torsoTwistY * 0.35, spineSideLean * 0.45];
  pose.bones.spineUpper = [spineForwardPitch * 0.55, torsoTwistY * 0.65, spineSideLean * 0.55];

  // Head / Men orientation
  const headLocal = shiftFromPelvis(mapToActorLocal('head', 0, spineVec.z * 1.15));
  const neckVec = headLocal.clone().sub(shoulderCenterLocal);
  const desiredHeadPitch = clamp(
    Math.atan2(neckVec.z, Math.max(0.08, neckVec.y)) - spineForwardPitch,
    -0.5,
    0.5
  );
  const desiredHeadSide = clamp(
    Math.atan2(-neckVec.x, Math.max(0.08, neckVec.y)) - spineSideLean,
    -0.35,
    0.35
  );
  pose.bones.neck = [desiredHeadPitch * 0.4, -torsoTwistY * 0.35, desiredHeadSide * 0.4];
  pose.bones.head = [desiredHeadPitch * 0.6, -torsoTwistY * 0.5, desiredHeadSide * 0.6];

  // 5. Legs: Standing IK vs Kneeling Seiza FK
  if (config.stanceMode === 'standing_ik') {
    pose.legIkEnabled = true;

    const footGroundLY = Math.max(0, footPosL.y - SEGMENT_LENGTHS.ankleHeight);
    const footGroundRY = Math.max(0, footPosR.y - SEGMENT_LENGTHS.ankleHeight);

    pose.footTargetL = [
      clamp(footPosL.x, -0.25, 0.42),
      footGroundLY < 0.025 ? 0 : clamp(footGroundLY, 0, 0.55),
      clamp(footPosL.z, -0.68, 0.68),
    ];
    pose.footTargetR = [
      clamp(footPosR.x, -0.42, 0.25),
      footGroundRY < 0.025 ? 0 : clamp(footGroundRY, 0, 0.55),
      clamp(footPosR.z, -0.68, 0.78),
    ];

    pose.footYawL = 0;
    pose.footYawR = 0;

    // Automatic Kendo heel lift on rear foot (or deep squat Sonkyo)
    if (config.rearHeelLiftAuto) {
      const isSonkyoSquat = pelvisHeight < 0.62;
      if (isSonkyoSquat) {
        pose.heelLiftL = (32 * Math.PI) / 180;
        pose.heelLiftR = (32 * Math.PI) / 180;
        pose.footYawL = (15 * Math.PI) / 180;
        pose.footYawR = (-15 * Math.PI) / 180;
      } else {
        const strideDiff = pose.footTargetR[2] - pose.footTargetL[2];
        if (strideDiff > 0.14) {
          // Right foot forward (standard Chudan / Men-uchi): left heel raised proportionally to stride
          pose.heelLiftL = clamp(0.24 + (strideDiff - 0.25) * 0.45, 0.18, 0.52);
          pose.heelLiftR = 0;
        } else if (strideDiff < -0.14) {
          // Left foot forward (Hidari-Jodan / Gyaku-Do): right heel raised
          pose.heelLiftR = clamp(0.22 + (-strideDiff - 0.25) * 0.45, 0.16, 0.48);
          pose.heelLiftL = 0;
        } else {
          pose.heelLiftL = 0;
          pose.heelLiftR = 0;
        }
      }
    } else {
      pose.heelLiftL = 0;
      pose.heelLiftR = 0;
    }
  } else {
    // Kneeling / Seiza FK mode using hip -> knee -> ankle landmarks
    pose.legIkEnabled = false;
    const fkTorso = computeForwardKinematics(pose);
    const pelvisQ = fkTorso.quaternions.pelvis;

    const kneeLocalL = shiftFromPelvis(mapToActorLocal('kneeL', 0.11, 0.24));
    const kneeLocalR = shiftFromPelvis(mapToActorLocal('kneeR', -0.11, 0.24));
    const ankLocalL = shiftFromPelvis(mapToActorLocal('ankleL', 0.10, -0.14));
    const ankLocalR = shiftFromPelvis(mapToActorLocal('ankleR', -0.10, -0.14));

    const chainL = solveSimpleTwoBoneLocal(
      fkTorso.positions.thighL,
      pelvisQ,
      kneeLocalL,
      ankLocalL,
      SEGMENT_LENGTHS.thigh,
      SEGMENT_LENGTHS.shin,
      true
    );
    const chainR = solveSimpleTwoBoneLocal(
      fkTorso.positions.thighR,
      pelvisQ,
      kneeLocalR,
      ankLocalR,
      SEGMENT_LENGTHS.thigh,
      SEGMENT_LENGTHS.shin,
      true
    );
    pose.bones.thighL = chainL.localRot1;
    pose.bones.shinL = chainL.localRot2;
    pose.bones.footL = [(58 * Math.PI) / 180, 0, 0];

    pose.bones.thighR = chainR.localRot1;
    pose.bones.shinR = chainR.localRot2;
    pose.bones.footR = [(58 * Math.PI) / 180, 0, 0];
  }

  // Recompute FK now that torso & pelvis are locked in so shoulder origins are exact
  const fkTorso = computeForwardKinematics(pose);
  const shoulderOriginL = fkTorso.positions.upperArmL.clone();
  const shoulderOriginR = fkTorso.positions.upperArmR.clone();
  const maxArmReach = SEGMENT_LENGTHS.upperArm + SEGMENT_LENGTHS.forearm - 0.015; // ~0.555m

  // 6. Solve Shinai & Arms
  if (config.weaponGripMode !== 'free') {
    const defaultGripX = config.weaponGripMode === 'left_only' ? 0.14 : config.weaponGripMode === 'right_only' ? -0.14 : 0.0;
    const rawGrip = shiftFromPelvis(mapToActorLocal('weaponGripL', defaultGripX, 0.24));
    let rawTip = shiftFromPelvis(mapToActorLocal('weaponTip', 0.0, 0.95));

    // In front view, recover foreshortened forward Z of Kensen from rigid 1.16m Shinai length
    if (config.viewAngle === 'front') {
      const dx = rawTip.x - rawGrip.x;
      const dy = rawTip.y - rawGrip.y;
      const forwardSpan = Math.sqrt(
        Math.max(0.04, SEGMENT_LENGTHS.shinaiTipOffset * SEGMENT_LENGTHS.shinaiTipOffset - dx * dx - dy * dy)
      );
      rawGrip.z = clamp(pose.pelvisPosition[2] + 0.24, 0.05, 0.55);
      rawTip = new THREE.Vector3(rawTip.x, rawTip.y, rawGrip.z + forwardSpan);
    }

    // Clamp left grip so left arm can physically reach it without detaching
    const gripVecFromShL = rawGrip.clone().sub(shoulderOriginL);
    if (
      (config.weaponGripMode === 'two_handed' || config.weaponGripMode === 'left_only') &&
      gripVecFromShL.length() > maxArmReach
    ) {
      gripVecFromShL.setLength(maxArmReach);
      rawGrip.copy(shoulderOriginL).add(gripVecFromShL);
    }

    // Blade unit direction from Grip (Tsukagashira) -> Tip (Kensen)
    const bladeDir = rawTip.clone().sub(rawGrip);
    if (bladeDir.lengthSq() < 1e-5) {
      bladeDir.set(0, Math.cos((64 * Math.PI) / 180), Math.sin((64 * Math.PI) / 180));
    } else {
      bladeDir.normalize();
    }

    // Also ensure right-hand grip on tsuka (+0.23m along blade) stays within right shoulder reach in two_handed mode
    if (config.weaponGripMode === 'two_handed') {
      const rightGripCandidate = rawGrip
        .clone()
        .addScaledVector(bladeDir, SEGMENT_LENGTHS.shinaiRightGripOffset);
      const distR = rightGripCandidate.distanceTo(shoulderOriginR);
      if (distR > maxArmReach) {
        const pullBack = rightGripCandidate
          .clone()
          .sub(shoulderOriginR)
          .setLength(maxArmReach)
          .add(shoulderOriginR)
          .sub(rightGripCandidate);
        rawGrip.add(pullBack);
      }
    }

    // Construct singularity-free weapon quaternion preserving Kendo cutting plane (hasuji)
    const yzLen = Math.hypot(bladeDir.y, bladeDir.z);
    const pitchX = yzLen > 1e-4 ? Math.atan2(bladeDir.z, bladeDir.y) : 0;
    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchX);
    const sagDir = new THREE.Vector3(0, 1, 0).applyQuaternion(qPitch);
    const qLateral = new THREE.Quaternion().setFromUnitVectors(sagDir, bladeDir);
    const weaponQuat = qLateral.multiply(qPitch);

    pose.weaponTransform = {
      position: [rawGrip.x, rawGrip.y, rawGrip.z],
      rotation: eulerFromQuaternionXYZ(weaponQuat),
    };

    // Optimize elbowPoleL & elbowPoleR so 3D IK elbows align with photo elbow landmarks!
    const targetElbowL = shiftFromPelvis(mapToActorLocal('elbowL', 0.22, 0.10));
    const targetElbowR = shiftFromPelvis(mapToActorLocal('elbowR', -0.22, 0.10));

    let bestPoleL = 0.12;
    let bestErrL = Infinity;
    for (let s = -1.05; s <= 1.05; s += 0.15) {
      pose.elbowPoleL = s;
      const solved = solveMannequinIK(pose);
      const fkTest = computeForwardKinematics(solved);
      const err = fkTest.positions.forearmL.distanceToSquared(targetElbowL);
      if (err < bestErrL) {
        bestErrL = err;
        bestPoleL = s;
      }
    }
    pose.elbowPoleL = bestPoleL;

    let bestPoleR = -0.15;
    let bestErrR = Infinity;
    for (let s = -1.05; s <= 1.05; s += 0.15) {
      pose.elbowPoleR = s;
      const solved = solveMannequinIK(pose);
      const fkTest = computeForwardKinematics(solved);
      const err = fkTest.positions.forearmR.distanceToSquared(targetElbowR);
      if (err < bestErrR) {
        bestErrR = err;
        bestPoleR = s;
      }
    }
    pose.elbowPoleR = bestPoleR;
  }

  // 7. Solve any non-gripping free arms (free mode, or off-hand in one-handed modes)
  if (config.weaponGripMode === 'free' || config.weaponGripMode === 'right_only') {
    const elL = shiftFromPelvis(mapToActorLocal('elbowL', 0.24, 0.06));
    const wrL = shiftFromPelvis(mapToActorLocal('wristL', 0.20, 0.22));
    const chainArmL = solveSimpleTwoBoneLocal(
      shoulderOriginL,
      fkTorso.quaternions.shoulderL,
      elL,
      wrL,
      SEGMENT_LENGTHS.upperArm,
      SEGMENT_LENGTHS.forearm,
      false
    );
    pose.bones.upperArmL = chainArmL.localRot1;
    pose.bones.forearmL = chainArmL.localRot2;
    pose.handStateL = 'open';
  }

  if (config.weaponGripMode === 'free' || config.weaponGripMode === 'left_only') {
    const elR = shiftFromPelvis(mapToActorLocal('elbowR', -0.24, 0.06));
    const wrR = shiftFromPelvis(mapToActorLocal('wristR', -0.20, 0.22));
    const chainArmR = solveSimpleTwoBoneLocal(
      shoulderOriginR,
      fkTorso.quaternions.shoulderR,
      elR,
      wrR,
      SEGMENT_LENGTHS.upperArm,
      SEGMENT_LENGTHS.forearm,
      false
    );
    pose.bones.upperArmR = chainArmR.localRot1;
    pose.bones.forearmR = chainArmR.localRot2;
    pose.handStateR = 'open';
  }

  if (config.weaponGripMode === 'free') {
    // Rest weapon neatly at side when hands are free (e.g. Seiza / Rei)
    pose.weaponTransform =
      config.stanceMode === 'kneeling_seiza'
        ? { position: [0.28, 0.04, 0.42], rotation: [(-90 * Math.PI) / 180, 0, 0] }
        : { position: [0.22, 0.84, 0.08], rotation: [(112 * Math.PI) / 180, 0, 0] };
  }

  return {
    pose,
    suggestedRotationY: yaw,
  };
}

/**
 * Swaps Left <-> Right leg landmarks (a 1-click lifesaver when AI confuses front/back foot under Hakama).
 */
export function swapLegLandmarksLR(map: KendoPhotoLandmarkMap): KendoPhotoLandmarkMap {
  return {
    ...map,
    kneeL: { ...map.kneeR, userAdjusted: true },
    kneeR: { ...map.kneeL, userAdjusted: true },
    ankleL: { ...map.ankleR, userAdjusted: true },
    ankleR: { ...map.ankleL, userAdjusted: true },
  };
}

/**
 * Swaps Left <-> Right arm & shoulder landmarks.
 */
export function swapArmLandmarksLR(map: KendoPhotoLandmarkMap): KendoPhotoLandmarkMap {
  return {
    ...map,
    shoulderL: { ...map.shoulderR, userAdjusted: true },
    shoulderR: { ...map.shoulderL, userAdjusted: true },
    elbowL: { ...map.elbowR, userAdjusted: true },
    elbowR: { ...map.elbowL, userAdjusted: true },
    wristL: { ...map.wristR, userAdjusted: true },
    wristR: { ...map.wristL, userAdjusted: true },
  };
}

/**
 * Creates a clean default 2D landmark template on an image when AI detects no person (e.g. line-art sketch).
 */
export function createDefaultLandmarkTemplate(
  viewAngle: SubjectViewAngle = 'profile_right'
): KendoPhotoLandmarkMap {
  const dir = viewAngle === 'profile_left' || viewAngle === 'three_quarter_left' ? -1 : 1;
  const cx = 0.46;

  if (viewAngle === 'front') {
    return {
      head: { u: 0.5, v: 0.18, confidence: 1, userAdjusted: true },
      shoulderL: { u: 0.58, v: 0.30, confidence: 1, userAdjusted: true },
      shoulderR: { u: 0.42, v: 0.30, confidence: 1, userAdjusted: true },
      elbowL: { u: 0.59, v: 0.44, confidence: 1, userAdjusted: true },
      elbowR: { u: 0.41, v: 0.42, confidence: 1, userAdjusted: true },
      wristL: { u: 0.51, v: 0.50, confidence: 1, userAdjusted: true },
      wristR: { u: 0.49, v: 0.46, confidence: 1, userAdjusted: true },
      pelvis: { u: 0.50, v: 0.53, confidence: 1, userAdjusted: true },
      kneeL: { u: 0.54, v: 0.70, confidence: 1, userAdjusted: true },
      kneeR: { u: 0.46, v: 0.71, confidence: 1, userAdjusted: true },
      ankleL: { u: 0.54, v: 0.86, confidence: 1, userAdjusted: true },
      ankleR: { u: 0.46, v: 0.88, confidence: 1, userAdjusted: true },
      weaponGripL: { u: 0.50, v: 0.49, confidence: 1, userAdjusted: true },
      weaponTip: { u: 0.50, v: 0.35, confidence: 0.5, userAdjusted: false },
    };
  }

  return {
    head: { u: cx + dir * 0.01, v: 0.18, confidence: 1, userAdjusted: true },
    shoulderL: { u: cx - dir * 0.02, v: 0.30, confidence: 1, userAdjusted: true },
    shoulderR: { u: cx + dir * 0.02, v: 0.30, confidence: 1, userAdjusted: true },
    elbowL: { u: cx + dir * 0.03, v: 0.44, confidence: 1, userAdjusted: true },
    elbowR: { u: cx + dir * 0.07, v: 0.43, confidence: 1, userAdjusted: true },
    wristL: { u: cx + dir * 0.10, v: 0.48, confidence: 1, userAdjusted: true },
    wristR: { u: cx + dir * 0.16, v: 0.45, confidence: 1, userAdjusted: true },
    pelvis: { u: cx, v: 0.53, confidence: 1, userAdjusted: true },
    kneeL: { u: cx - dir * 0.05, v: 0.70, confidence: 1, userAdjusted: true },
    kneeR: { u: cx + dir * 0.07, v: 0.69, confidence: 1, userAdjusted: true },
    ankleL: { u: cx - dir * 0.08, v: 0.87, confidence: 1, userAdjusted: true },
    ankleR: { u: cx + dir * 0.09, v: 0.87, confidence: 1, userAdjusted: true },
    weaponGripL: { u: cx + dir * 0.10, v: 0.48, confidence: 1, userAdjusted: true },
    weaponTip: { u: cx + dir * 0.38, v: 0.33, confidence: 0.45, userAdjusted: false },
  };
}
