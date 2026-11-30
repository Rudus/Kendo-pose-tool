import { BoneName, MannequinPose, Vec3Tuple } from '../types/kendo';

export interface BoneDefinition {
  name: BoneName;
  label: string;
  parent: BoneName | null;
  /** Offset from parent joint origin in local space when parent has zero rotation */
  offset: Vec3Tuple;
  /** Visual bone vector from this joint origin to its child/end in zero rotation */
  endOffset: Vec3Tuple;
}

/**
 * 19+2 articulated Kendo skeleton (~1.75m adult practitioner).
 * Coordinate convention in Actor Local Space:
 *   +Y = Up
 *   +Z = Forward (facing direction)
 *   +X = Character's Left side
 *   -X = Character's Right side
 */
export const BONE_DEFINITIONS: Record<BoneName, BoneDefinition> = {
  pelvis: {
    name: 'pelvis',
    label: 'Pelvis (Koshi)',
    parent: null,
    offset: [0, 0.91, 0],
    endOffset: [0, 0.08, 0],
  },
  spineLower: {
    name: 'spineLower',
    label: 'Lower Spine (Hara)',
    parent: 'pelvis',
    offset: [0, 0.06, 0],
    endOffset: [0, 0.20, 0],
  },
  spineUpper: {
    name: 'spineUpper',
    label: 'Upper Torso (Mune)',
    parent: 'spineLower',
    offset: [0, 0.20, 0],
    endOffset: [0, 0.26, 0],
  },
  neck: {
    name: 'neck',
    label: 'Neck (Kubi / Nodo)',
    parent: 'spineUpper',
    offset: [0, 0.26, 0],
    endOffset: [0, 0.09, 0],
  },
  head: {
    name: 'head',
    label: 'Head (Men)',
    parent: 'neck',
    offset: [0, 0.09, 0],
    endOffset: [0, 0.22, 0],
  },

  // Left Arm (+X side)
  shoulderL: {
    name: 'shoulderL',
    label: 'Left Shoulder (Hidari-Kata)',
    parent: 'spineUpper',
    offset: [0.06, 0.23, 0],
    endOffset: [0.13, 0, 0],
  },
  upperArmL: {
    name: 'upperArmL',
    label: 'Left Upper Arm',
    parent: 'shoulderL',
    offset: [0.13, 0, 0],
    endOffset: [0, -0.30, 0],
  },
  forearmL: {
    name: 'forearmL',
    label: 'Left Forearm',
    parent: 'upperArmL',
    offset: [0, -0.30, 0],
    endOffset: [0, -0.27, 0],
  },
  handL: {
    name: 'handL',
    label: 'Left Hand / Wrist (Hidari-Kote)',
    parent: 'forearmL',
    offset: [0, -0.27, 0],
    endOffset: [0, -0.09, 0],
  },

  // Right Arm (-X side)
  shoulderR: {
    name: 'shoulderR',
    label: 'Right Shoulder (Migi-Kata)',
    parent: 'spineUpper',
    offset: [-0.06, 0.23, 0],
    endOffset: [-0.13, 0, 0],
  },
  upperArmR: {
    name: 'upperArmR',
    label: 'Right Upper Arm',
    parent: 'shoulderR',
    offset: [-0.13, 0, 0],
    endOffset: [0, -0.30, 0],
  },
  forearmR: {
    name: 'forearmR',
    label: 'Right Forearm',
    parent: 'upperArmR',
    offset: [0, -0.30, 0],
    endOffset: [0, -0.27, 0],
  },
  handR: {
    name: 'handR',
    label: 'Right Hand / Wrist (Migi-Kote)',
    parent: 'forearmR',
    offset: [0, -0.27, 0],
    endOffset: [0, -0.09, 0],
  },

  // Left Leg (+X side)
  thighL: {
    name: 'thighL',
    label: 'Left Thigh',
    parent: 'pelvis',
    offset: [0.10, 0, 0],
    endOffset: [0, -0.42, 0],
  },
  shinL: {
    name: 'shinL',
    label: 'Left Shin / Knee',
    parent: 'thighL',
    offset: [0, -0.42, 0],
    endOffset: [0, -0.41, 0],
  },
  footL: {
    name: 'footL',
    label: 'Left Ankle / Foot (Hidari-Ashi)',
    parent: 'shinL',
    offset: [0, -0.41, 0],
    endOffset: [0, -0.08, 0.13],
  },
  toeL: {
    name: 'toeL',
    label: 'Left Toes / Ball of Foot',
    parent: 'footL',
    offset: [0, -0.08, 0.13],
    endOffset: [0, 0, 0.08],
  },

  // Right Leg (-X side)
  thighR: {
    name: 'thighR',
    label: 'Right Thigh',
    parent: 'pelvis',
    offset: [-0.10, 0, 0],
    endOffset: [0, -0.42, 0],
  },
  shinR: {
    name: 'shinR',
    label: 'Right Shin / Knee',
    parent: 'thighR',
    offset: [0, -0.42, 0],
    endOffset: [0, -0.41, 0],
  },
  footR: {
    name: 'footR',
    label: 'Right Ankle / Foot (Migi-Ashi)',
    parent: 'shinR',
    offset: [0, -0.41, 0],
    endOffset: [0, -0.08, 0.13],
  },
  toeR: {
    name: 'toeR',
    label: 'Right Toes / Ball of Foot',
    parent: 'footR',
    offset: [0, -0.08, 0.13],
    endOffset: [0, 0, 0.08],
  },
};

export const BONE_ORDER: BoneName[] = [
  'pelvis',
  'spineLower',
  'spineUpper',
  'neck',
  'head',
  'shoulderL',
  'upperArmL',
  'forearmL',
  'handL',
  'shoulderR',
  'upperArmR',
  'forearmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'toeL',
  'thighR',
  'shinR',
  'footR',
  'toeR',
];

export const SEGMENT_LENGTHS = {
  upperArm: 0.30,
  forearm: 0.27,
  handGripOffset: 0.055,
  thigh: 0.42,
  shin: 0.41,
  ankleHeight: 0.08,
  ballForward: 0.13,
  // Shinai dimensions (Size 39 adult = 1.20m total; origin = left-hand grip at 0.04m from butt)
  shinaiTotalLength: 1.20,
  shinaiButtOffset: -0.04, // from left-hand grip origin
  shinaiRightGripOffset: 0.23, // 23cm above left hand center (just below tsuba)
  shinaiTsubaOffset: 0.29, // 33cm from butt
  shinaiNakayuiOffset: 0.86, // ~1/3 from tip
  shinaiTipOffset: 1.16, // 1.20m total from butt (-0.04 .. +1.16)
  bokutoTipOffset: 0.98, // ~1.02m total
  kodachiTipOffset: 0.56, // ~0.60m total
};

export function createZeroBones(): Record<BoneName, Vec3Tuple> {
  const rec = {} as Record<BoneName, Vec3Tuple>;
  for (const name of BONE_ORDER) {
    rec[name] = [0, 0, 0];
  }
  return rec;
}

export function clonePose(pose: MannequinPose): MannequinPose {
  const bones = {} as Record<BoneName, Vec3Tuple>;
  for (const name of BONE_ORDER) {
    bones[name] = [...pose.bones[name]] as Vec3Tuple;
  }
  return {
    pelvisPosition: [...pose.pelvisPosition] as Vec3Tuple,
    bones,
    handStateL: pose.handStateL,
    handStateR: pose.handStateR,
    weaponGripMode: pose.weaponGripMode,
    weaponTransform: {
      position: [...pose.weaponTransform.position] as Vec3Tuple,
      rotation: [...pose.weaponTransform.rotation] as Vec3Tuple,
    },
    elbowPoleL: pose.elbowPoleL,
    elbowPoleR: pose.elbowPoleR,
    legIkEnabled: pose.legIkEnabled,
    footTargetL: [...pose.footTargetL] as Vec3Tuple,
    footTargetR: [...pose.footTargetR] as Vec3Tuple,
    footYawL: pose.footYawL,
    footYawR: pose.footYawR,
    heelLiftL: pose.heelLiftL,
    heelLiftR: pose.heelLiftR,
  };
}
