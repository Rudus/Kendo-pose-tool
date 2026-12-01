import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  DetectedPersonCandidate,
  KendoPhotoLandmarkMap,
  PhotoLandmarkPoint,
  StanceSolveMode,
  SubjectViewAngle,
} from './types';

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Lazily initializes MediaPipe PoseLandmarker from 100% local assets in /public/mediapipe/.
 */
export async function getLocalPoseLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const base =
        (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
      const wasmRoot = `${base.replace(/\/$/, '')}/mediapipe/wasm`;
      const modelPath = `${base.replace(/\/$/, '')}/mediapipe/pose_landmarker_full.task`;

      const vision = await FilesetResolver.forVisionTasks(wasmRoot);
      try {
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          numPoses: 3,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
        });
      } catch {
        // Fallback to CPU delegate if WebGL delegate is unavailable in current browser environment
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numPoses: 3,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
        });
      }
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

/**
 * Refines initial Shinai tip angle by scanning image edge/contrast rays near the hand-to-hand line.
 */
function refineShinaiTipWithImageEdges(
  img: HTMLImageElement,
  gripU: number,
  gripV: number,
  baseAngleRad: number,
  baseRadiusNorm: number
): { u: number; v: number; foundStrongRay: boolean } {
  try {
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(32, Math.round((img.naturalWidth || 320) * scale));
    const h = Math.max(32, Math.round((img.naturalHeight || 240) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        u: clamp(gripU + Math.cos(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
        v: clamp(gripV + Math.sin(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
        foundStrongRay: false,
      };
    }

    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    const lumaAt = (px: number, py: number): number => {
      const ix = clamp(Math.round(px), 0, w - 1);
      const iy = clamp(Math.round(py), 0, h - 1);
      const idx = (iy * w + ix) * 4;
      return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    };

    const gx = gripU * w;
    const gy = gripV * h;
    const rayPixLen = baseRadiusNorm * Math.hypot(w, h) * 0.68;
    if (rayPixLen < 18) {
      return {
        u: clamp(gripU + Math.cos(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
        v: clamp(gripV + Math.sin(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
        foundStrongRay: false,
      };
    }

    let bestAngle = baseAngleRad;
    let bestScore = -1;
    let totalScore = 0;
    let count = 0;

    // Scan +/- 20 degrees around initial tsuka vector for crisp linear gradient perpendicular to blade
    for (let degOff = -20; degOff <= 20; degOff += 2.5) {
      const ang = baseAngleRad + (degOff * Math.PI) / 180;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const nx = -dy;
      const ny = dx;

      let rayContrast = 0;
      const samples = 18;
      for (let s = 4; s <= samples; s++) {
        const t = (s / samples) * rayPixLen;
        const sx = gx + dx * t;
        const sy = gy + dy * t;
        if (sx < 3 || sx >= w - 3 || sy < 3 || sy >= h - 3) continue;

        const cCenter = lumaAt(sx, sy);
        const cLeft = lumaAt(sx + nx * 2.5, sy + ny * 2.5);
        const cRight = lumaAt(sx - nx * 2.5, sy - ny * 2.5);
        // Bamboo/line ridge score: center differs symmetrically from both sides
        const ridge = Math.abs(cCenter - 0.5 * (cLeft + cRight)) + 0.35 * Math.abs(cLeft - cRight);
        rayContrast += ridge;
      }

      // Gentle prior favoring the wristL -> wristR alignment
      const priorWeight = 1 - Math.abs(degOff) / 65;
      const score = rayContrast * priorWeight;
      totalScore += score;
      count++;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = ang;
      }
    }

    const avgScore = count > 0 ? totalScore / count : 1;
    const foundStrongRay = bestScore > avgScore * 1.28;
    const finalAngle = foundStrongRay ? bestAngle : baseAngleRad;

    const aspectW = w / Math.max(w, h);
    const aspectH = h / Math.max(w, h);
    const tipU = clamp(gripU + (Math.cos(finalAngle) * baseRadiusNorm) / Math.max(0.55, aspectW), 0.03, 0.97);
    const tipV = clamp(gripV + (Math.sin(finalAngle) * baseRadiusNorm) / Math.max(0.55, aspectH), 0.03, 0.97);

    return { u: tipU, v: tipV, foundStrongRay };
  } catch {
    return {
      u: clamp(gripU + Math.cos(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
      v: clamp(gripV + Math.sin(baseAngleRad) * baseRadiusNorm, 0.03, 0.97),
      foundStrongRay: false,
    };
  }
}

/**
 * Detects up to 3 human silhouettes in an image and maps each to Kendo 2D/3D landmarks + Shinai hints.
 */
export async function detectKendoPosesInImage(
  img: HTMLImageElement
): Promise<DetectedPersonCandidate[]> {
  const landmarker = await getLocalPoseLandmarker();
  const result = landmarker.detect(img);
  if (!result.landmarks || result.landmarks.length === 0) {
    return [];
  }

  const aspect = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);

  const candidates: Array<DetectedPersonCandidate & { sortScore: number }> = result.landmarks.map(
    (lm, idx) => {
      const wlm = result.worldLandmarks?.[idx];

      const pick = (i: number): PhotoLandmarkPoint => {
        const p = lm[i];
        const wp = wlm?.[i];
        return {
          u: clamp(p?.x ?? 0.5, 0.01, 0.99),
          v: clamp(p?.y ?? 0.5, 0.01, 0.99),
          zHint: wp ? wp.z : undefined,
          confidence: clamp(p?.visibility ?? 0.65, 0, 1),
          userAdjusted: false,
        };
      };

      // Head / Men center: blend ears (7, 8) and nose (0) shifted slightly up toward crown
      const nose = pick(0);
      const earL = pick(7);
      const earR = pick(8);
      const shL = pick(11);
      const shR = pick(12);
      const elL = pick(13);
      const elR = pick(14);
      const wrL = pick(15);
      const wrR = pick(16);
      const idxL = pick(19);
      const idxR = pick(20);
      const hipL = pick(23);
      const hipR = pick(24);
      const knL = pick(25);
      const knR = pick(26);
      const ankL = pick(27);
      const ankR = pick(28);
      const toeL = pick(31);
      const toeR = pick(32);

      const headU = nose.u * 0.4 + ((earL.u + earR.u) * 0.5) * 0.6;
      const headV = clamp(Math.min(nose.v, (earL.v + earR.v) * 0.5) - 0.015, 0.02, 0.98);
      const headPt: PhotoLandmarkPoint = {
        u: headU,
        v: headV,
        zHint: nose.zHint,
        confidence: Math.max(nose.confidence, (earL.confidence + earR.confidence) * 0.5),
      };

      const pelvisPt: PhotoLandmarkPoint = {
        u: (hipL.u + hipR.u) * 0.5,
        v: (hipL.v + hipR.v) * 0.5,
        zHint:
          hipL.zHint !== undefined && hipR.zHint !== undefined
            ? (hipL.zHint + hipR.zHint) * 0.5
            : undefined,
        confidence: (hipL.confidence + hipR.confidence) * 0.5,
      };

      // Palm grip centers (shifted from wrist joint slightly toward index knuckle where tsuka sits)
      const palmLU = wrL.u * 0.65 + idxL.u * 0.35;
      const palmLV = wrL.v * 0.65 + idxL.v * 0.35;
      const palmRU = wrR.u * 0.65 + idxR.u * 0.35;
      const palmRV = wrR.v * 0.65 + idxR.v * 0.35;

      // Estimate facing angle from nose, hands, toes, and shoulder span
      const shMidU = (shL.u + shR.u) * 0.5;
      const shMidV = (shL.v + shR.v) * 0.5;
      const earMidU = (earL.u + earR.u) * 0.5;
      const handsMidU = (palmLU + palmRU) * 0.5;
      const toesDeltaU = (toeL.u + toeR.u) * 0.5 - (ankL.u + ankR.u) * 0.5;

      const forwardScore =
        (nose.u - earMidU) * 1.4 +
        (handsMidU - shMidU) * 0.9 +
        toesDeltaU * 0.8;
      const dirSign = forwardScore >= 0 ? 1 : -1;

      const shSpanMetric = Math.abs(shL.u - shR.u) * aspect;
      const torsoLenMetric = Math.max(
        0.06,
        Math.hypot((shMidU - pelvisPt.u) * aspect, shMidV - pelvisPt.v)
      );
      const widthRatio = shSpanMetric / torsoLenMetric;

      let suggestedViewAngle: SubjectViewAngle;
      if (widthRatio >= 0.58 && shL.u > shR.u) {
        suggestedViewAngle = 'front';
      } else if (widthRatio >= 0.35) {
        suggestedViewAngle = dirSign >= 0 ? 'three_quarter_right' : 'three_quarter_left';
      } else {
        suggestedViewAngle = dirSign >= 0 ? 'profile_right' : 'profile_left';
      }

      // Detect kneeling Seiza heuristic: knees sit very low near or below ankles and pelvis is close to knees
      const lowestKneeV = Math.max(knL.v, knR.v);
      const lowestAnkV = Math.max(ankL.v, ankR.v);
      const hipToKneeV = lowestKneeV - pelvisPt.v;
      const suggestedStanceMode: StanceSolveMode =
        lowestKneeV >= lowestAnkV - 0.035 && hipToKneeV < torsoLenMetric * 0.65
          ? 'kneeling_seiza'
          : 'standing_ik';

      // Initial Shinai Tsuka + Kensen estimation:
      // Left hand grips tsukagashira; right hand grips below tsuba (~0.23m along 1.16m blade -> ratio ~4.8x)
      const gripVecX = (palmRU - palmLU) * aspect;
      const gripVecY = palmRV - palmLV;
      const gripSep = Math.hypot(gripVecX, gripVecY);

      const estShinaiNormLen = clamp((torsoLenMetric / 0.49) * 1.08, 0.16, 0.55);
      let initBladeAngle: number;
      if (gripSep > 0.028) {
        initBladeAngle = Math.atan2(gripVecY, gripVecX / Math.max(0.5, aspect));
      } else {
        // Default Chudan ~26 deg above horizontal in facing direction
        initBladeAngle = dirSign >= 0 ? (-26 * Math.PI) / 180 : (-154 * Math.PI) / 180;
      }

      const refinedTip = refineShinaiTipWithImageEdges(
        img,
        palmLU,
        palmLV,
        initBladeAngle,
        estShinaiNormLen / Math.max(0.75, aspect * 0.85)
      );

      // Lower confidence slightly on Hakama-occluded ankles & heuristic Kensen so user sees helpful pulse ring
      const hakamaPenalty = 0.82;
      const mapped: KendoPhotoLandmarkMap = {
        head: headPt,
        shoulderL: shL,
        shoulderR: shR,
        elbowL: elL,
        elbowR: elR,
        wristL: { ...wrL, u: palmLU, v: palmLV },
        wristR: { ...wrR, u: palmRU, v: palmRV },
        pelvis: pelvisPt,
        kneeL: { ...knL, confidence: knL.confidence * hakamaPenalty },
        kneeR: { ...knR, confidence: knR.confidence * hakamaPenalty },
        ankleL: {
          ...ankL,
          u: ankL.u * 0.75 + toeL.u * 0.25,
          v: Math.max(ankL.v, toeL.v * 0.98),
          confidence: ankL.confidence * hakamaPenalty,
        },
        ankleR: {
          ...ankR,
          u: ankR.u * 0.75 + toeR.u * 0.25,
          v: Math.max(ankR.v, toeR.v * 0.98),
          confidence: ankR.confidence * hakamaPenalty,
        },
        weaponGripL: {
          u: palmLU,
          v: palmLV,
          zHint: wrL.zHint,
          confidence: Math.min(wrL.confidence, 0.78),
        },
        weaponTip: {
          u: refinedTip.u,
          v: refinedTip.v,
          confidence: refinedTip.foundStrongRay ? 0.58 : 0.42,
          userAdjusted: false,
        },
      };

      let minU = 1,
        minV = 1,
        maxU = 0,
        maxV = 0;
      let confSum = 0;
      let confCount = 0;
      for (const p of lm) {
        minU = Math.min(minU, p.x);
        minV = Math.min(minV, p.y);
        maxU = Math.max(maxU, p.x);
        maxV = Math.max(maxV, p.y);
        confSum += p.visibility ?? 0.5;
        confCount++;
      }

      const area = Math.max(0.01, (maxU - minU) * (maxV - minV));
      const centerDist = Math.hypot((minU + maxU) * 0.5 - 0.5, (minV + maxV) * 0.5 - 0.5);
      const sortScore = area * (1.2 - centerDist * 0.5);

      return {
        id: `person_${idx + 1}`,
        label: '',
        landmarks: mapped,
        suggestedViewAngle,
        suggestedStanceMode,
        bbox: [clamp(minU, 0, 1), clamp(minV, 0, 1), clamp(maxU, 0, 1), clamp(maxV, 0, 1)],
        averageConfidence: confCount > 0 ? confSum / confCount : 0.5,
        sortScore,
      };
    }
  );

  // Sort primarily from left-to-right if two comparable fighters stand facing each other, else largest first
  candidates.sort((a, b) => b.sortScore - a.sortScore);
  const top = candidates.slice(0, 3);
  if (top.length === 2 && Math.min(top[0].sortScore, top[1].sortScore) / Math.max(top[0].sortScore, top[1].sortScore) > 0.35) {
    top.sort((a, b) => (a.bbox[0] + a.bbox[2]) - (b.bbox[0] + b.bbox[2]));
  }

  return top.map((c, i) => {
    const posSide =
      top.length >= 2
        ? i === 0
          ? ' (Left)'
          : i === top.length - 1
            ? ' (Right)'
            : ''
        : '';
    return {
      id: `person_${i + 1}`,
      label: `Person #${i + 1}${posSide}`,
      landmarks: c.landmarks,
      suggestedViewAngle: c.suggestedViewAngle,
      suggestedStanceMode: c.suggestedStanceMode,
      bbox: c.bbox,
      averageConfidence: c.averageConfidence,
    };
  });
}
