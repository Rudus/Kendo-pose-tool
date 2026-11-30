import * as THREE from 'three';
import {
  AnchorTargetType,
  BoneName,
  MannequinActor,
  MannequinPose,
  Vec3Tuple,
  WeaponType,
} from '../types/kendo';
import { BONE_DEFINITIONS, BONE_ORDER, clonePose, SEGMENT_LENGTHS } from './skeleton';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mBasis = new THREE.Matrix4();

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function eulerFromQuaternionXYZ(q: THREE.Quaternion): Vec3Tuple {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [e.x, e.y, e.z];
}

function quaternionFromEulerXYZ(rot: Vec3Tuple): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
}

export interface JointTransformMap {
  positions: Record<BoneName, THREE.Vector3>;
  quaternions: Record<BoneName, THREE.Quaternion>;
  endPositions: Record<BoneName, THREE.Vector3>;
}

/**
 * Forward kinematics pass in Actor Local Space.
 */
export function computeForwardKinematics(pose: MannequinPose): JointTransformMap {
  const positions = {} as Record<BoneName, THREE.Vector3>;
  const quaternions = {} as Record<BoneName, THREE.Quaternion>;
  const endPositions = {} as Record<BoneName, THREE.Vector3>;

  for (const name of BONE_ORDER) {
    const def = BONE_DEFINITIONS[name];
    const localQ = quaternionFromEulerXYZ(pose.bones[name]);

    if (!def.parent) {
      positions[name] = new THREE.Vector3(...pose.pelvisPosition);
      quaternions[name] = localQ;
    } else {
      const parentPos = positions[def.parent];
      const parentQ = quaternions[def.parent];
      const offsetVec = new THREE.Vector3(...def.offset).applyQuaternion(parentQ);
      positions[name] = parentPos.clone().add(offsetVec);
      quaternions[name] = parentQ.clone().multiply(localQ);
    }

    const endOff = new THREE.Vector3(...def.endOffset).applyQuaternion(quaternions[name]);
    endPositions[name] = positions[name].clone().add(endOff);
  }

  return { positions, quaternions, endPositions };
}

/**
 * Solves analytic Two-Bone IK in Actor Local Space for segments extending along -Y in rest pose.
 * @param isKnee If true, pole points along +Z in rest pose (kneecap); if false (elbow), pole points along -Z in rest pose.
 */
function solveTwoBoneChain(
  rootPos: THREE.Vector3,
  parentQuat: THREE.Quaternion,
  targetPos: THREE.Vector3,
  poleHint: THREE.Vector3,
  len1: number,
  len2: number,
  isKnee: boolean
): {
  localRot1: Vec3Tuple;
  localRot2: Vec3Tuple;
  quat1: THREE.Quaternion;
  quat2: THREE.Quaternion;
} {
  const diff = _v1.copy(targetPos).sub(rootPos);
  const rawDist = diff.length();
  const minDist = Math.abs(len1 - len2) + 0.01;
  const maxDist = len1 + len2 - 0.003;
  const dist = clamp(rawDist, minDist, maxDist);

  const u = rawDist > 1e-5 ? diff.clone().divideScalar(rawDist) : new THREE.Vector3(0, -1, 0);

  // Project poleHint perpendicular to u
  const poleProj = poleHint.clone().addScaledVector(u, -poleHint.dot(u));
  if (poleProj.lengthSq() < 1e-6) {
    const fallback = Math.abs(u.z) < 0.9 ? new THREE.Vector3(0, 0, isKnee ? 1 : -1) : new THREE.Vector3(1, 0, 0);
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

  // Construct twist-free orthonormal basis for Segment 1
  const yAxis1 = dir1.clone().negate();
  const xAxis1 = isKnee
    ? _v2.crossVectors(poleProj, dir1).normalize()
    : _v2.crossVectors(dir1, poleProj).normalize();
  if (xAxis1.lengthSq() < 1e-6) {
    xAxis1.set(1, 0, 0);
  }
  const zAxis1 = _v3.crossVectors(xAxis1, yAxis1).normalize();

  _mBasis.makeBasis(xAxis1, yAxis1, zAxis1);
  const quat1 = new THREE.Quaternion().setFromRotationMatrix(_mBasis);

  // Segment 2 shares hinge axis xAxis1
  const yAxis2 = dir2.clone().negate();
  const xAxis2 = xAxis1.clone();
  const zAxis2 = new THREE.Vector3().crossVectors(xAxis2, yAxis2).normalize();
  _mBasis.makeBasis(xAxis2, yAxis2, zAxis2);
  const quat2 = new THREE.Quaternion().setFromRotationMatrix(_mBasis);

  const localQ1 = parentQuat.clone().invert().multiply(quat1);
  const localQ2 = quat1.clone().invert().multiply(quat2);

  return {
    localRot1: eulerFromQuaternionXYZ(localQ1),
    localRot2: eulerFromQuaternionXYZ(localQ2),
    quat1,
    quat2,
  };
}

/**
 * Returns solved MannequinPose with Two-Handed / One-Handed Weapon IK and Foot/Heel-Lift IK applied.
 * In weapon local space (when weaponTransform.rotation = [0, 0, 0]):
 *   +Y = along blade from tsukagashira towards kensen (tip)
 *   -Z = tsuru (top / back edge of shinai)
 *   +Z = cutting edge (ha)
 */
export function solveMannequinIK(inputPose: MannequinPose): MannequinPose {
  const pose = clonePose(inputPose);

  // First compute torso/shoulder/pelvis FK
  let fk = computeForwardKinematics(pose);

  // 1. Solve Leg IK (with realistic Kendo heel lift pivoting on ball of foot)
  if (pose.legIkEnabled) {
    const pelvisQ = fk.quaternions.pelvis;
    const legs: Array<{
      side: 'L' | 'R';
      thigh: BoneName;
      shin: BoneName;
      foot: BoneName;
      toe: BoneName;
      target: Vec3Tuple;
      yaw: number;
      heelLift: number;
    }> = [
      {
        side: 'L',
        thigh: 'thighL',
        shin: 'shinL',
        foot: 'footL',
        toe: 'toeL',
        target: pose.footTargetL,
        yaw: pose.footYawL,
        heelLift: pose.heelLiftL,
      },
      {
        side: 'R',
        thigh: 'thighR',
        shin: 'shinR',
        foot: 'footR',
        toe: 'toeR',
        target: pose.footTargetR,
        yaw: pose.footYawR,
        heelLift: pose.heelLiftR,
      },
    ];

    for (const leg of legs) {
      const hipPos = fk.positions[leg.thigh];
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), leg.yaw);
      const footForward = new THREE.Vector3(0, 0, 1).applyQuaternion(yawQ);

      const footY = Math.max(0, leg.target[1]);
      // Ball of foot stays at [target.x, footY, target.z] + ballForward
      const ballFloorPos = new THREE.Vector3(leg.target[0], footY, leg.target[2]).addScaledVector(
        footForward,
        SEGMENT_LENGTHS.ballForward
      );

      // Grounded feet stay >= 0 pitch with toes flat on floor; lifted feet allow dorsiflexion & relaxed toes
      const groundWeight = clamp(1 - footY / 0.02, 0, 1);
      const minPitch = groundWeight > 0.5 ? 0 : -0.45;
      const liftAngle = clamp(leg.heelLift, minPitch, 1.05);
      const localBallToAnkle = new THREE.Vector3(
        0,
        SEGMENT_LENGTHS.ankleHeight * Math.cos(liftAngle) +
          SEGMENT_LENGTHS.ballForward * Math.sin(liftAngle),
        -SEGMENT_LENGTHS.ballForward * Math.cos(liftAngle) +
          SEGMENT_LENGTHS.ankleHeight * Math.sin(liftAngle)
      ).applyQuaternion(yawQ);

      const ankleTarget = ballFloorPos.clone().add(localBallToAnkle);
      const kneePole = new THREE.Vector3(leg.side === 'L' ? 0.04 : -0.04, 0.1, 1.0).applyQuaternion(yawQ);

      const chain = solveTwoBoneChain(
        hipPos,
        pelvisQ,
        ankleTarget,
        kneePole,
        SEGMENT_LENGTHS.thigh,
        SEGMENT_LENGTHS.shin,
        true
      );

      pose.bones[leg.thigh] = chain.localRot1;
      pose.bones[leg.shin] = chain.localRot2;

      // Orient foot in actor space: yaw around Y, then pitch heel up (+X rotation pushes toes down / heel up)
      const pitchQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), liftAngle);
      const footWorldQ = yawQ.clone().multiply(pitchQ);
      const localFootQ = chain.quat2.clone().invert().multiply(footWorldQ);
      pose.bones[leg.foot] = eulerFromQuaternionXYZ(localFootQ);

      // Counter-bend toes when grounded so toes stay flat on the dojo floor; relax smoothly when airborne
      pose.bones[leg.toe] = [-Math.max(0, liftAngle) * groundWeight, 0, 0];
    }
  }

  // 2. Solve Weapon Arm IK
  const mode = pose.weaponGripMode;
  if (mode !== 'free') {
    fk = computeForwardKinematics(pose);
    const weaponPos = new THREE.Vector3(...pose.weaponTransform.position);
    const weaponQuat = quaternionFromEulerXYZ(pose.weaponTransform.rotation);

    // Weapon axis: +Y along blade, -Z tsuru (up/towards wielder), +Z ha (away/down)
    const bladeAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(weaponQuat);
    const weaponRight = new THREE.Vector3(-1, 0, 0).applyQuaternion(weaponQuat); // character right side

    const solveHandToGrip = (side: 'L' | 'R', gripPoint: THREE.Vector3, poleSwivel: number) => {
      const shoulderName: BoneName = side === 'L' ? 'shoulderL' : 'shoulderR';
      const upperName: BoneName = side === 'L' ? 'upperArmL' : 'upperArmR';
      const foreName: BoneName = side === 'L' ? 'forearmL' : 'forearmR';
      const handName: BoneName = side === 'L' ? 'handL' : 'handR';

      const shoulderQuat = fk.quaternions[shoulderName];
      const upperOrigin = fk.positions[upperName];

      // Align hand -Y (wrist->fist) forward/up along grip & forearm approach, and +Z (thumb/radial edge) toward tsuba (+Y_w) / tsuru (-Z_w)
      const tenouchiTilt = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          -Math.PI * 0.76,
          side === 'L' ? -0.16 : 0.16,
          side === 'L' ? 0.20 : -0.20,
          'XYZ'
        )
      );
      const targetHandQuat = weaponQuat.clone().multiply(tenouchiTilt);

      // Wrist sits slightly back from palm grip center along hand's +Y axis
      const wristOffsetFromGrip = new THREE.Vector3(
        side === 'L' ? 0.012 : -0.012,
        SEGMENT_LENGTHS.handGripOffset,
        0
      ).applyQuaternion(targetHandQuat);
      const wristTarget = gripPoint.clone().add(wristOffsetFromGrip);

      // Base elbow pole points downward, backward (-Z), and slightly outward (+X for L, -X for R), rotated around shoulder->wrist chord
      const chord = wristTarget.clone().sub(upperOrigin).normalize();
      const basePole = new THREE.Vector3(side === 'L' ? 0.48 : -0.48, -0.65, -0.65).normalize();
      const swivelQ = new THREE.Quaternion().setFromAxisAngle(chord, poleSwivel);
      const elbowPole = basePole.applyQuaternion(swivelQ);

      const chain = solveTwoBoneChain(
        upperOrigin,
        shoulderQuat,
        wristTarget,
        elbowPole,
        SEGMENT_LENGTHS.upperArm,
        SEGMENT_LENGTHS.forearm,
        false
      );

      pose.bones[upperName] = chain.localRot1;
      pose.bones[foreName] = chain.localRot2;

      const localHandQ = chain.quat2.clone().invert().multiply(targetHandQuat);
      pose.bones[handName] = eulerFromQuaternionXYZ(localHandQ);
    };

    if (mode === 'two_handed' || mode === 'left_only') {
      const leftGrip = weaponPos.clone();
      solveHandToGrip('L', leftGrip, pose.elbowPoleL);
      pose.handStateL = 'grip';
    }

    if (mode === 'two_handed' || mode === 'right_only') {
      const rightOffset = mode === 'right_only' ? 0.18 : SEGMENT_LENGTHS.shinaiRightGripOffset;
      const rightGrip = weaponPos
        .clone()
        .addScaledVector(bladeAxis, rightOffset)
        .addScaledVector(weaponRight, 0.005);
      solveHandToGrip('R', rightGrip, pose.elbowPoleR);
      pose.handStateR = 'grip';
    }
  }

  return pose;
}

/**
 * Computes world-space position of any bone or weapon anchor for 3D body pins & annotations.
 */
export function getActorAnchorWorldPosition(
  actor: MannequinActor,
  target: AnchorTargetType
): THREE.Vector3 {
  const solved = solveMannequinIK(actor.pose);
  const fk = computeForwardKinematics(solved);

  const actorQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), actor.rotationY);
  const actorPos = new THREE.Vector3(...actor.position);

  let localPt: THREE.Vector3;

  if (
    target === 'weapon_kensen' ||
    target === 'weapon_monouchi' ||
    target === 'weapon_tsuba' ||
    target === 'weapon_tsukagashira'
  ) {
    const { weaponPos, weaponQuat } = getResolvedWeaponLocalTransform(
      solved,
      fk,
      actor.equipment.weaponType
    );
    const tipDist = getWeaponTipOffset(actor.equipment.weaponType);
    let offsetAlong = 0;
    if (target === 'weapon_tsukagashira') offsetAlong = SEGMENT_LENGTHS.shinaiButtOffset;
    else if (target === 'weapon_tsuba') offsetAlong = SEGMENT_LENGTHS.shinaiTsubaOffset;
    else if (target === 'weapon_monouchi') offsetAlong = tipDist * 0.8;
    else offsetAlong = tipDist;

    localPt = weaponPos
      .clone()
      .add(new THREE.Vector3(0, offsetAlong, 0).applyQuaternion(weaponQuat));
  } else if (target === 'head') {
    // Shomen (forehead crown strike zone of the Men)
    localPt = fk.positions.head
      .clone()
      .add(new THREE.Vector3(0, 0.20, 0.075).applyQuaternion(fk.quaternions.head));
  } else {
    localPt = fk.positions[target]?.clone() ?? new THREE.Vector3(0, 1, 0);
  }

  return localPt.multiplyScalar(actor.scale).applyQuaternion(actorQuat).add(actorPos);
}

export function getWeaponTipOffset(weaponType: WeaponType): number {
  if (weaponType === 'bokuto') return SEGMENT_LENGTHS.bokutoTipOffset;
  if (weaponType === 'kodachi') return SEGMENT_LENGTHS.kodachiTipOffset;
  return SEGMENT_LENGTHS.shinaiTipOffset;
}

export function getResolvedWeaponLocalTransform(
  solvedPose: MannequinPose,
  fk: JointTransformMap,
  _weaponType: WeaponType
): { weaponPos: THREE.Vector3; weaponQuat: THREE.Quaternion } {
  // Even in 'free' mode, weaponTransform holds its actor-local position/rotation (e.g. resting on floor in zarei or hip in sonkyo)
  void fk;
  return {
    weaponPos: new THREE.Vector3(...solvedPose.weaponTransform.position),
    weaponQuat: quaternionFromEulerXYZ(solvedPose.weaponTransform.rotation),
  };
}
