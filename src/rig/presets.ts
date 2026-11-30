import { CustomPosePreset, MannequinPose } from '../types/kendo';
import { createZeroBones } from './skeleton';

function deg(d: number): number {
  return (d * Math.PI) / 180;
}

/**
 * Weapon rotation convention in Actor Local Space (origin = left hand grip / tsukagashira):
 * At rotation [0, 0, 0]: blade points straight UP (+Y), tsuru faces -Z (back toward wielder).
 * Rotating +X tilts the blade tip FORWARD (+Z):
 *   rx = deg(0)   -> vertical straight up
 *   rx = deg(64)  -> classic Chudan (~26° above horizontal, tip at throat height!)
 *   rx = deg(90)  -> horizontal straight ahead (Tsuki / Men extension)
 *   rx = deg(102) -> Gedan (angled slightly below horizontal)
 *   rx = deg(-42) -> Jodan / Furikaburi (angled back over the head!)
 */
export function createChudanPose(): MannequinPose {
  const bones = createZeroBones();
  bones.spineLower = [deg(2), 0, 0];
  bones.spineUpper = [deg(2), 0, 0];
  bones.neck = [deg(-3), 0, 0];

  return {
    pelvisPosition: [0, 0.87, 0],
    bones,
    handStateL: 'grip',
    handStateR: 'grip',
    weaponGripMode: 'two_handed',
    weaponTransform: {
      position: [0.0, 0.96, 0.22],
      rotation: [deg(64), 0, 0],
    },
    elbowPoleL: 0.08,
    elbowPoleR: -0.12,
    legIkEnabled: true,
    footTargetL: [0.09, 0, -0.18],
    footTargetR: [-0.09, 0, 0.19],
    footYawL: 0,
    footYawR: 0,
    heelLiftL: deg(18),
    heelLiftR: 0,
  };
}

export const BUILTIN_KENDO_PRESETS: CustomPosePreset[] = [
  {
    id: 'chudan',
    name: 'Chudan-no-Kamae',
    category: 'kamae',
    description: 'Standard middle stance: kensen aimed at throat, left heel slightly raised.',
    pose: createChudanPose(),
  },
  {
    id: 'jodan',
    name: 'Jodan-no-Kamae (Hidari)',
    category: 'kamae',
    description: 'High overhead stance with left foot forward, hands above forehead.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.88, 0];
      p.bones.spineUpper = [deg(-3), deg(-8), 0];
      p.bones.head = [deg(4), deg(8), 0];
      p.weaponTransform = {
        position: [0.03, 1.66, 0.14],
        rotation: [deg(-38), deg(-8), deg(-6)],
      };
      p.elbowPoleL = 0.45;
      p.elbowPoleR = -0.55;
      p.footTargetL = [0.10, 0, 0.20];
      p.footTargetR = [-0.10, 0, -0.18];
      p.heelLiftL = 0;
      p.heelLiftR = deg(16);
      return p;
    })(),
  },
  {
    id: 'gedan',
    name: 'Gedan-no-Kamae',
    category: 'kamae',
    description: 'Low stance with kensen lowered just below opponent’s kneecaps.',
    pose: (() => {
      const p = createChudanPose();
      p.weaponTransform = {
        position: [0.0, 0.92, 0.22],
        rotation: [deg(104), 0, 0],
      };
      return p;
    })(),
  },
  {
    id: 'furikaburi',
    name: 'Furikaburi (Big Wind-Up)',
    category: 'attack',
    description: 'Overhead backswing preparing for Men-uchi (Step 1 / Step 2 motion).',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.88, 0.04];
      p.bones.spineUpper = [deg(-5), 0, 0];
      p.bones.head = [deg(5), 0, 0];
      p.weaponTransform = {
        position: [0.0, 1.64, 0.12],
        rotation: [deg(-52), 0, 0],
      };
      p.elbowPoleL = 0.42;
      p.elbowPoleR = -0.42;
      p.footTargetL = [0.09, 0, -0.18];
      p.footTargetR = [-0.09, 0, 0.25];
      p.heelLiftL = deg(24);
      return p;
    })(),
  },
  {
    id: 'men_uchi',
    name: 'Men-Uchi (Fumikomi Strike)',
    category: 'attack',
    description: 'Full Men strike with right foot fumikomi lunge and extended arms.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.83, 0.26];
      p.bones.spineLower = [deg(5), 0, 0];
      p.bones.spineUpper = [deg(4), 0, 0];
      p.bones.head = [deg(-6), 0, 0];
      p.weaponTransform = {
        position: [0.0, 1.32, 0.62],
        rotation: [deg(76), 0, 0],
      };
      p.elbowPoleL = 0.12;
      p.elbowPoleR = -0.12;
      p.footTargetL = [0.09, 0, -0.12];
      p.footTargetR = [-0.09, 0, 0.54];
      p.heelLiftL = deg(26);
      p.heelLiftR = 0;
      return p;
    })(),
  },
  {
    id: 'kote_uchi',
    name: 'Kote-Uchi',
    category: 'attack',
    description: 'Crisp wrist strike targeting opponent’s right kote.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.84, 0.20];
      p.bones.spineUpper = [deg(4), 0, 0];
      p.weaponTransform = {
        position: [0.0, 1.06, 0.52],
        rotation: [deg(88), deg(-4), 0],
      };
      p.footTargetL = [0.09, 0, -0.12];
      p.footTargetR = [-0.09, 0, 0.46];
      p.heelLiftL = deg(22);
      return p;
    })(),
  },
  {
    id: 'do_uchi',
    name: 'Migi-Do Uchi',
    category: 'attack',
    description: 'Diagonal torso cut across opponent’s right do with hiraki-ashi step.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0.08, 0.82, 0.24];
      p.bones.spineUpper = [deg(6), deg(14), 0];
      p.bones.head = [0, deg(-12), 0];
      p.weaponTransform = {
        position: [0.08, 1.12, 0.52],
        rotation: [deg(88), deg(-22), deg(58)],
      };
      p.elbowPoleL = 0.25;
      p.elbowPoleR = -0.35;
      p.footTargetL = [0.15, 0, -0.10];
      p.footTargetR = [0.02, 0, 0.50];
      p.heelLiftL = deg(24);
      return p;
    })(),
  },
  {
    id: 'tsuki',
    name: 'Morote-Tsuki',
    category: 'attack',
    description: 'Two-handed throat thrust powered from the hips.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.84, 0.22];
      p.bones.spineUpper = [deg(3), 0, 0];
      p.weaponTransform = {
        position: [0.0, 1.12, 0.56],
        rotation: [deg(82), 0, 0],
      };
      p.footTargetL = [0.09, 0, -0.10];
      p.footTargetR = [-0.09, 0, 0.48];
      p.heelLiftL = deg(22);
      return p;
    })(),
  },
  {
    id: 'kaeshi_receive',
    name: 'Men-Kaeshi / Suriage Block',
    category: 'defense',
    description: 'Receiving an incoming Men cut overhead on the shinogi to parry into Do/Men.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0.05, 0.85, 0.06];
      p.bones.spineUpper = [deg(2), deg(10), 0];
      p.weaponTransform = {
        position: [-0.08, 1.48, 0.34],
        rotation: [deg(42), deg(28), deg(-48)],
      };
      p.elbowPoleL = 0.35;
      p.elbowPoleR = -0.65;
      p.footTargetL = [0.12, 0, -0.14];
      p.footTargetR = [-0.04, 0, 0.26];
      p.heelLiftL = deg(18);
      return p;
    })(),
  },
  {
    id: 'tsubazeriai',
    name: 'Tsubazeriai (Close Guard)',
    category: 'defense',
    description: 'Close-range guard locking tsuba-to-tsuba with high kensen and low hips.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.85, 0.04];
      p.bones.spineUpper = [deg(3), 0, 0];
      p.weaponTransform = {
        position: [0.0, 1.02, 0.22],
        rotation: [deg(28), deg(-6), deg(-8)],
      };
      p.footTargetL = [0.09, 0, -0.12];
      p.footTargetR = [-0.09, 0, 0.18];
      p.heelLiftL = deg(14);
      return p;
    })(),
  },
  {
    id: 'sonkyo',
    name: 'Sonkyo (Crouched Bow)',
    category: 'etiquette',
    description: 'Deep upright squat on balls of feet with upright spine and shinai ready.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.50, -0.02];
      p.bones.spineLower = [0, 0, 0];
      p.bones.spineUpper = [0, 0, 0];
      p.weaponTransform = {
        position: [0.0, 0.68, 0.22],
        rotation: [deg(56), 0, 0],
      };
      p.footTargetL = [0.08, 0, -0.08];
      p.footTargetR = [-0.08, 0, 0.08];
      p.footYawL = deg(18);
      p.footYawR = deg(-18);
      p.heelLiftL = deg(36);
      p.heelLiftR = deg(36);
      return p;
    })(),
  },
  {
    id: 'seiza',
    name: 'Seiza (Seated Etiquette)',
    category: 'etiquette',
    description: 'Formal kneeling posture with shinai resting on left side and hands on thighs.',
    pose: (() => {
      const bones = createZeroBones();
      bones.thighL = [deg(-85), deg(6), 0];
      bones.shinL = [deg(152), 0, 0];
      bones.footL = [deg(65), 0, 0];
      bones.thighR = [deg(-85), deg(-6), 0];
      bones.shinR = [deg(152), 0, 0];
      bones.footR = [deg(65), 0, 0];

      bones.upperArmL = [deg(-24), deg(8), deg(12)];
      bones.forearmL = [deg(-52), deg(-18), 0];
      bones.handL = [deg(18), 0, 0];

      bones.upperArmR = [deg(-24), deg(-8), deg(-12)];
      bones.forearmR = [deg(-52), deg(18), 0];
      bones.handR = [deg(18), 0, 0];

      return {
        pelvisPosition: [0, 0.28, -0.06],
        bones,
        handStateL: 'open',
        handStateR: 'open',
        weaponGripMode: 'free',
        weaponTransform: {
          position: [0.28, 0.04, 0.42],
          rotation: [deg(-90), 0, 0],
        },
        elbowPoleL: 0,
        elbowPoleR: 0,
        legIkEnabled: false,
        footTargetL: [0.10, 0, -0.10],
        footTargetR: [-0.10, 0, -0.10],
        footYawL: 0,
        footYawR: 0,
        heelLiftL: 0,
        heelLiftR: 0,
      };
    })(),
  },
  {
    id: 'sageto',
    name: 'Sage-to / Taito (Standing Etiquette)',
    category: 'etiquette',
    description: 'Upright standing posture holding shinai in left hand at hip level.',
    pose: (() => {
      const p = createChudanPose();
      p.pelvisPosition = [0, 0.90, 0];
      p.weaponGripMode = 'left_only';
      p.handStateR = 'open';
      p.bones.upperArmR = [deg(-4), 0, deg(-6)];
      p.bones.forearmR = [deg(-10), 0, 0];
      p.weaponTransform = {
        position: [0.18, 0.86, 0.08],
        rotation: [deg(118), deg(4), 0],
      };
      p.footTargetL = [0.09, 0, 0];
      p.footTargetR = [-0.09, 0, 0];
      p.heelLiftL = 0;
      p.heelLiftR = 0;
      return p;
    })(),
  },
];
