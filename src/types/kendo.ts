export type BoneName =
  | 'pelvis'
  | 'spineLower'
  | 'spineUpper'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'shoulderR'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'toeL'
  | 'thighR'
  | 'shinR'
  | 'footR'
  | 'toeR';

export type Vec3Tuple = [number, number, number];

export type WeaponType = 'shinai' | 'bokuto' | 'kodachi' | 'none';
export type WeaponGripMode = 'two_handed' | 'left_only' | 'right_only' | 'free';
export type HandState = 'grip' | 'open';
export type RoleStyle = 'kakarite_white' | 'motodachi_black';
export type HakamaMode = 'solid' | 'xray' | 'hidden';
export type RenderStyle = 'textbook_bw' | 'pure_line' | 'ink_shadow' | 'shaded_3d';

export interface EquipmentConfig {
  men: boolean;
  koteL: boolean;
  koteR: boolean;
  doArmor: boolean;
  tare: boolean;
  kendogi: boolean;
  hakamaMode: HakamaMode;
  weaponType: WeaponType;
}

export interface MannequinPose {
  pelvisPosition: Vec3Tuple;
  bones: Record<BoneName, Vec3Tuple>;
  handStateL: HandState;
  handStateR: HandState;
  weaponGripMode: WeaponGripMode;
  /** Position of the left-hand grip pivot (tsukagashira) & Euler XYZ rotation in actor local space */
  weaponTransform: {
    position: Vec3Tuple;
    rotation: Vec3Tuple;
  };
  elbowPoleL: number;
  elbowPoleR: number;
  legIkEnabled: boolean;
  /** Ankle-projection floor targets [x, 0, z] in actor local space */
  footTargetL: Vec3Tuple;
  footTargetR: Vec3Tuple;
  footYawL: number;
  footYawR: number;
  heelLiftL: number;
  heelLiftR: number;
}

export interface MannequinActor {
  id: string;
  name: string;
  roleStyle: RoleStyle;
  /** World position on floor [x, y, z] */
  position: Vec3Tuple;
  /** World yaw in radians (facing direction; +PI/2 faces +X right, -PI/2 faces -X left) */
  rotationY: number;
  scale: number;
  equipment: EquipmentConfig;
  pose: MannequinPose;
}

export type AnchorTargetType =
  | BoneName
  | 'weapon_kensen'
  | 'weapon_monouchi'
  | 'weapon_tsuba'
  | 'weapon_tsukagashira';

export type AnnotationColor = 'black' | 'red' | 'gray';

export type AnnotationItem =
  | {
      id: string;
      kind: 'curved_arrow';
      /** Normalized viewport coordinates [0..1, 0..1] */
      start: [number, number];
      control: [number, number];
      end: [number, number];
      color: AnnotationColor;
      dashed?: boolean;
      strokeWidth?: number;
      label?: string;
    }
  | {
      id: string;
      kind: 'straight_arrow';
      start: [number, number];
      end: [number, number];
      color: AnnotationColor;
      dashed?: boolean;
      doubleHeaded?: boolean;
      strokeWidth?: number;
      label?: string;
    }
  | {
      id: string;
      kind: 'body_pin';
      actorId: string;
      target: AnchorTargetType;
      /** Offset in normalized screen space for the callout label */
      labelOffset: [number, number];
      label: string;
      symbol: 'target_ring' | 'dot' | 'cross';
      color: AnnotationColor;
    }
  | {
      id: string;
      kind: 'badge';
      position: [number, number];
      text: string;
      color: AnnotationColor;
    }
  | {
      id: string;
      kind: 'note';
      position: [number, number];
      text: string;
      color: AnnotationColor;
    };

export interface FootprintStamp {
  id: string;
  position: [number, number]; // world [x, z]
  rotationY: number;
  side: 'L' | 'R';
  roleStyle: RoleStyle;
  dashed?: boolean;
}

export interface StudioFrame {
  id: string;
  title: string;
  actors: MannequinActor[];
  annotations: AnnotationItem[];
  footprints: FootprintStamp[];
  showGhostPrevious: boolean;
  cameraState?: {
    position: Vec3Tuple;
    target: Vec3Tuple;
    zoom: number;
  };
}

export interface DojoGuideSettings {
  showGridInEdit: boolean;
  showCenterline: boolean;
  showMaaiMarkers: boolean;
  showFloorHorizon: boolean;
  exportGuides: boolean;
}

export interface CustomPosePreset {
  id: string;
  name: string;
  category: 'kamae' | 'attack' | 'defense' | 'etiquette' | 'custom';
  description?: string;
  pose: MannequinPose;
}

export interface StudioProjectFile {
  version: 1;
  name: string;
  renderStyle: RenderStyle;
  isOrthographic: boolean;
  outlineThickness: number;
  inkOrganic?: number;
  dojoGuides: DojoGuideSettings;
  frames: StudioFrame[];
  customPresets: CustomPosePreset[];
}
