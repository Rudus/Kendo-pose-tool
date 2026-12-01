import { MannequinPose, WeaponGripMode } from '../types/kendo';

export type KendoLandmarkId =
  | 'head'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'wristL'
  | 'wristR'
  | 'pelvis'
  | 'kneeL'
  | 'kneeR'
  | 'ankleL'
  | 'ankleR'
  | 'weaponGripL'
  | 'weaponTip';

export type LandmarkSideGroup = 'center' | 'left' | 'right' | 'weapon';

export interface PhotoLandmarkPoint {
  /** Normalized horizontal coordinate [0..1], left to right */
  u: number;
  /** Normalized vertical coordinate [0..1], top to bottom */
  v: number;
  /** Optional 3D depth hint in meters (camera-relative Z from MediaPipe worldLandmarks; negative = closer to camera) */
  zHint?: number;
  /** Detection confidence [0..1]; < 0.55 highlights pin as needing user check */
  confidence: number;
  /** True once dragged or manually confirmed by the user */
  userAdjusted?: boolean;
}

export type KendoPhotoLandmarkMap = Record<KendoLandmarkId, PhotoLandmarkPoint>;

export type SubjectViewAngle =
  | 'profile_right'
  | 'profile_left'
  | 'three_quarter_right'
  | 'three_quarter_left'
  | 'front';

export type StanceSolveMode = 'standing_ik' | 'kneeling_seiza';

export interface PhotoPoseSolverConfig {
  viewAngle: SubjectViewAngle;
  weaponGripMode: WeaponGripMode;
  stanceMode: StanceSolveMode;
  rearHeelLiftAuto: boolean;
  /** Photo width / height aspect ratio so metric angles are never squashed */
  imageAspect: number;
}

export interface DetectedPersonCandidate {
  id: string;
  label: string;
  landmarks: KendoPhotoLandmarkMap;
  suggestedViewAngle: SubjectViewAngle;
  suggestedStanceMode: StanceSolveMode;
  /** Bounding box [minU, minV, maxU, maxV] in normalized image coords */
  bbox: [number, number, number, number];
  averageConfidence: number;
}

export interface PhotoPoseSolveResult {
  pose: MannequinPose;
  /** Suggested actor world rotationY so the 3D mannequin faces matching direction */
  suggestedRotationY: number;
}

export interface LandmarkMetaInfo {
  id: KendoLandmarkId;
  shortLabel: string;
  fullLabel: string;
  group: LandmarkSideGroup;
  color: string;
}

export const KENDO_LANDMARK_META: Record<KendoLandmarkId, LandmarkMetaInfo> = {
  head: {
    id: 'head',
    shortLabel: 'Men',
    fullLabel: 'Men / Head',
    group: 'center',
    color: '#f8fafc',
  },
  shoulderL: {
    id: 'shoulderL',
    shortLabel: 'L Shldr',
    fullLabel: 'Left Shoulder (Hidari-Kata)',
    group: 'left',
    color: '#38bdf8',
  },
  shoulderR: {
    id: 'shoulderR',
    shortLabel: 'R Shldr',
    fullLabel: 'Right Shoulder (Migi-Kata)',
    group: 'right',
    color: '#fb7185',
  },
  elbowL: {
    id: 'elbowL',
    shortLabel: 'L Elbow',
    fullLabel: 'Left Elbow',
    group: 'left',
    color: '#38bdf8',
  },
  elbowR: {
    id: 'elbowR',
    shortLabel: 'R Elbow',
    fullLabel: 'Right Elbow',
    group: 'right',
    color: '#fb7185',
  },
  wristL: {
    id: 'wristL',
    shortLabel: 'L Hand',
    fullLabel: 'Left Hand (Hidari-Kote)',
    group: 'left',
    color: '#38bdf8',
  },
  wristR: {
    id: 'wristR',
    shortLabel: 'R Hand',
    fullLabel: 'Right Hand (Migi-Kote)',
    group: 'right',
    color: '#fb7185',
  },
  pelvis: {
    id: 'pelvis',
    shortLabel: 'Koshi',
    fullLabel: 'Hips / Belt (Koshi)',
    group: 'center',
    color: '#f8fafc',
  },
  kneeL: {
    id: 'kneeL',
    shortLabel: 'L Knee',
    fullLabel: 'Left Knee',
    group: 'left',
    color: '#38bdf8',
  },
  kneeR: {
    id: 'kneeR',
    shortLabel: 'R Knee',
    fullLabel: 'Right Knee',
    group: 'right',
    color: '#fb7185',
  },
  ankleL: {
    id: 'ankleL',
    shortLabel: 'L Foot',
    fullLabel: 'Left Foot (Hidari-Ashi)',
    group: 'left',
    color: '#38bdf8',
  },
  ankleR: {
    id: 'ankleR',
    shortLabel: 'R Foot',
    fullLabel: 'Right Foot (Migi-Ashi)',
    group: 'right',
    color: '#fb7185',
  },
  weaponGripL: {
    id: 'weaponGripL',
    shortLabel: 'Tsuka',
    fullLabel: 'Tsukagashira / Grip',
    group: 'weapon',
    color: '#fbbf24',
  },
  weaponTip: {
    id: 'weaponTip',
    shortLabel: 'Kensen',
    fullLabel: 'Kensen (Shinai Tip)',
    group: 'weapon',
    color: '#f59e0b',
  },
};

/**
 * Returns the active subset of landmarks that should be displayed & editable on the photo
 * given the selected weapon grip mode (~12 pins cleanly visible).
 */
export function getVisibleLandmarkIds(weaponGripMode: WeaponGripMode): KendoLandmarkId[] {
  const base: KendoLandmarkId[] = [
    'head',
    'shoulderL',
    'shoulderR',
    'elbowL',
    'elbowR',
    'pelvis',
    'kneeL',
    'kneeR',
    'ankleL',
    'ankleR',
  ];

  if (weaponGripMode === 'two_handed') {
    return [...base, 'weaponGripL', 'weaponTip'];
  }
  if (weaponGripMode === 'left_only') {
    return [...base, 'wristR', 'weaponGripL', 'weaponTip'];
  }
  if (weaponGripMode === 'right_only') {
    return [...base, 'wristL', 'weaponGripL', 'weaponTip'];
  }
  // 'free' (no weapon / hands independent)
  return [...base, 'wristL', 'wristR'];
}
