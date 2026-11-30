import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { BoneName, HakamaMode, RenderStyle, RoleStyle } from '../../../types/kendo';
import { JointTransformMap } from '../../../rig/ikSolver';
import { OutlinedMesh } from '../materials';

interface CommonStyleProps {
  roleStyle: RoleStyle;
  renderStyle: RenderStyle;
  outlineThickness: number;
  inkOrganic?: number;
  isGhost?: boolean;
  isHovered?: boolean;
}

/**
 * Helper: creates a softly beveled rounded-rectangle ExtrudeGeometry centered at origin.
 * Optionally curves gently around Y axis (for armor plates hugging torso/hips/shoulders).
 */
function createRoundedPlateGeometry(
  width: number,
  height: number,
  radius: number,
  depth: number,
  bevelSize: number,
  curveRadius = 0
): THREE.BufferGeometry {
  const w = width * 0.5;
  const h = height * 0.5;
  const r = Math.min(radius, w * 0.45, h * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();

  if (curveRadius !== 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = x / curveRadius;
      const rCur = curveRadius + z;
      pos.setXYZ(i, Math.sin(angle) * rCur, y, Math.cos(angle) * rCur - curveRadius);
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Kendo Men helmet: smooth sculpted Men-buton hood, Mengane face grill,
 * beveled curved Mendare shoulder drapes, Tsuki-dare throat guard, and flowing S-curved Men-himo ribbons.
 */
export const BoguMen: React.FC<CommonStyleProps> = ({
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geos = useMemo(() => {
    // 1. Sculpted Men-buton padded helmet hood (recessed face cavity + authentic Kendo arch & swept back)
    const menHood = new THREE.SphereGeometry(0.118, 28, 22);
    const posAttr = menHood.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i) * 0.89;
      let y = posAttr.getY(i) * 1.05;
      let z = posAttr.getZ(i) * 1.04;

      // Smoothly recess the front face cavity so Mengane cage always sits cleanly proud
      if (z > 0.02) {
        const f = Math.min(1, (z - 0.02) / 0.105);
        z = 0.02 + (z - 0.02) * (1.0 - 0.42 * f);
      }

      // Gently flatten upper dome into a classic Kendo Men-buton arch instead of a round ball
      if (y > 0.065) {
        y = 0.065 + (y - 0.065) * 0.72;
      }

      // Subtle brow overhang over top of Mengane bezel
      if (y > 0.055 && z > -0.01) {
        const browY = Math.sin(Math.min(1, (y - 0.055) / 0.065) * Math.PI);
        const browZ = Math.min(1, (z + 0.01) / 0.08);
        z += browY * browZ * 0.016;
      }

      // Swept-back upper rear Men-buton fold
      if (y > 0.01 && z < 0.01) {
        const backW = Math.max(0, -z / 0.123);
        const topW = Math.max(0, y / 0.125);
        z -= Math.pow(backW, 1.25) * Math.pow(topW, 0.75) * 0.056;
        y += Math.pow(backW, 1.3) * Math.pow(topW, 0.85) * 0.030;
      }

      // Tuck nape opening cleanly toward neck
      if (y < -0.04 && z < 0) {
        const tuck = Math.min(1, (-0.04 - y) / 0.08);
        z += tuck * 0.018;
        x *= 1 - tuck * 0.06;
      }

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
    menHood.computeVertexNormals();

    // 2. Prominent protruding oval Mengane backing dome (14 rings × 24 segments, +Z outward normals)
    const rx = 0.084;
    const ry = 0.095;
    const rz = 0.076;
    const RINGS = 14;
    const SEGS = 24;
    const domePos: number[] = [];
    const domeIdx: number[] = [];

    for (let r = 0; r <= RINGS; r++) {
      const t = r / RINGS;
      const zVal = rz * Math.sqrt(Math.max(0.02, 1 - t * t * 0.92));
      for (let i = 0; i < SEGS; i++) {
        const a = (i / SEGS) * Math.PI * 2;
        domePos.push(rx * t * Math.cos(a), ry * t * Math.sin(a), zVal);
      }
    }
    for (let r = 0; r < RINGS; r++) {
      for (let i = 0; i < SEGS; i++) {
        const iNext = (i + 1) % SEGS;
        const a = r * SEGS + i;
        const b = r * SEGS + iNext;
        const c = (r + 1) * SEGS + i;
        const d = (r + 1) * SEGS + iNext;
        domeIdx.push(a, c, d, a, d, b);
      }
    }
    const menganeDome = new THREE.BufferGeometry();
    menganeDome.setAttribute('position', new THREE.Float32BufferAttribute(domePos, 3));
    menganeDome.setIndex(domeIdx);
    menganeDome.computeVertexNormals();

    // 3. Oval Men-buchi bezel rim framing the Mengane
    const rimZ = rz * Math.sqrt(0.08);
    const rimPts: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      rimPts.push(new THREE.Vector3(rx * Math.cos(a), ry * Math.sin(a), rimZ));
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
    const menganeRim = new THREE.TubeGeometry(rimCurve, 36, 0.0085, 8, true);
    menganeRim.computeVertexNormals();

    // 4. Real 3D Curved Mengane Grill Bars (10 Yokogane horizontal + 1 central Tategane vertical)
    const rzBar = rz + 0.0045;
    const barGeos: THREE.BufferGeometry[] = [];
    const domePoint = (u: number, v: number) => {
      const t2 = Math.min(0.99, u * u + v * v);
      const z = rzBar * Math.sqrt(Math.max(0.02, 1 - t2 * 0.92));
      return new THREE.Vector3(rx * u, ry * v, z);
    };

    const yLevels = [-0.80, -0.64, -0.48, -0.32, -0.16, 0.0, 0.15, 0.34, 0.52, 0.70];
    for (const v of yLevels) {
      const uMax = Math.sqrt(Math.max(0, 1 - v * v)) * 0.98;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const u = -uMax + (2 * uMax * s) / 12;
        pts.push(domePoint(u, v));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      barGeos.push(new THREE.TubeGeometry(curve, 12, 0.0024, 5, false));
    }

    // Central vertical Tategane bar (thicker)
    const vPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 14; s++) {
      const v = -0.96 + (1.92 * s) / 14;
      vPts.push(domePoint(0, v));
    }
    barGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vPts), 16, 0.0032, 6, false));

    // Merge all bar TubeGeometries into one BufferGeometry
    const mergedPos: number[] = [];
    const mergedIdx: number[] = [];
    let vertOffset = 0;
    for (const bg of barGeos) {
      const pAttr = bg.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < pAttr.count; k++) {
        mergedPos.push(pAttr.getX(k), pAttr.getY(k), pAttr.getZ(k));
      }
      const idxAttr = bg.getIndex();
      if (idxAttr) {
        for (let k = 0; k < idxAttr.count; k++) {
          mergedIdx.push(idxAttr.getX(k) + vertOffset);
        }
      }
      vertOffset += pAttr.count;
      bg.dispose();
    }
    const menganeBars = new THREE.BufferGeometry();
    menganeBars.setAttribute('position', new THREE.Float32BufferAttribute(mergedPos, 3));
    menganeBars.setIndex(mergedIdx);
    menganeBars.computeVertexNormals();

    // 5. Beveled rounded Mendare shoulder flaps
    const mendare = createRoundedPlateGeometry(0.132, 0.205, 0.028, 0.014, 0.005, 0);
    mendare.rotateY(Math.PI / 2);
    const mPos = mendare.attributes.position;
    for (let i = 0; i < mPos.count; i++) {
      const mx = mPos.getX(i);
      const my = mPos.getY(i);
      const mz = mPos.getZ(i);
      const tBot = Math.max(0, (0.10 - my) / 0.21);
      mPos.setXYZ(i, mx, my, mz * (0.90 + tBot * 0.20));
    }
    mPos.needsUpdate = true;
    mendare.computeVertexNormals();

    // 6. Rounded Tsuki-dare throat guard
    const tsukidare = createRoundedPlateGeometry(0.088, 0.085, 0.024, 0.012, 0.004, 0.14);

    // 7. Flowing S-curved Men-himo ribbons trailing behind head
    const buildRibbon = (xDrift: number, zFlare: number) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.09, 0),
        new THREE.Vector3(xDrift * 0.4, 0.02, -0.045),
        new THREE.Vector3(xDrift * 0.9, -0.06, -0.075 - zFlare),
        new THREE.Vector3(xDrift * 1.1, -0.14, -0.115 - zFlare * 1.4),
      ]);
      const tube = new THREE.TubeGeometry(curve, 14, 0.0085, 6, false);
      tube.scale(1.1, 1, 0.38);
      tube.computeVertexNormals();
      return tube;
    };
    const himoL = buildRibbon(0.022, 0.0);
    const himoR = buildRibbon(-0.022, 0.018);

    return {
      menHood,
      menganeDome,
      menganeRim,
      menganeBars,
      mendare,
      tsukidare,
      himoL,
      himoR,
    };
  }, []);

  return (
    <group>
      {/* Smooth Sculpted Men-buton Hood (recessed behind Mengane) */}
      <OutlinedMesh
        geometry={geos.menHood}
        position={[0, 0.118, -0.016]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Prominent Oval Mengane Face Cage */}
      <OutlinedMesh
        geometry={geos.menganeDome}
        position={[0, 0.112, 0.066]}
        category="metal_grill"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.8}
        inkOrganic={inkOrganic * 0.4}
        isGhost={isGhost}
        isHovered={isHovered}
      />

      {/* Oval Men-buchi Bezel Rim */}
      <OutlinedMesh
        geometry={geos.menganeRim}
        position={[0, 0.112, 0.066]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.85}
        inkOrganic={inkOrganic * 0.5}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Real 3D Curved Yokogane & Tategane Mengane Bars */}
      <mesh geometry={geos.menganeBars} position={[0, 0.112, 0.066]} renderOrder={2}>
        <meshBasicMaterial
          color={isGhost ? '#94a3b8' : isHovered ? '#2563eb' : '#0f172a'}
          transparent={Boolean(isGhost)}
          opacity={isGhost ? 0.5 : 1}
        />
      </mesh>

      {/* Tsuki-dare (rounded throat flap) */}
      <OutlinedMesh
        geometry={geos.tsukidare}
        position={[0, 0.002, 0.098]}
        rotation={[-0.22, 0, 0]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Left & Right Mendare flaps (top tucked at temples, bottom flaring OUTWARD over shoulders) */}
      <OutlinedMesh
        geometry={geos.mendare}
        position={[0.115, 0.004, -0.004]}
        rotation={[0.06, 0.14, 0.35]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      <OutlinedMesh
        geometry={geos.mendare}
        position={[-0.115, 0.004, -0.004]}
        rotation={[0.06, -0.14, -0.35]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Flowing S-curved Men-himo ribbons at back of head */}
      <OutlinedMesh
        geometry={geos.himoL}
        position={[0.024, 0.02, -0.125]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.78}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
      />
      <OutlinedMesh
        geometry={geos.himoR}
        position={[-0.024, 0.02, -0.125]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.78}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
      />
    </group>
  );
};

/**
 * Kendo Do (lacquered curved torso shell + arched beveled Mune chestplate), attached to spineUpper.
 */
export const BoguDo: React.FC<CommonStyleProps> = ({
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geos = useMemo(() => {
    const dodai = new THREE.CylinderGeometry(
      0.166,
      0.158,
      0.22,
      24,
      1,
      false,
      -Math.PI * 0.65,
      Math.PI * 1.3
    );
    dodai.scale(1.05, 1, 0.86);

    // Traditional curved-crest Mune chestplate
    const mShape = new THREE.Shape();
    mShape.moveTo(-0.105, -0.062);
    mShape.lineTo(0.105, -0.062);
    mShape.quadraticCurveTo(0.118, 0.015, 0.095, 0.055);
    mShape.quadraticCurveTo(0.04, 0.038, 0.0, 0.052);
    mShape.quadraticCurveTo(-0.04, 0.038, -0.095, 0.055);
    mShape.quadraticCurveTo(-0.118, 0.015, -0.105, -0.062);

    const mune = new THREE.ExtrudeGeometry(mShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 3,
    });
    mune.center();
    // Curve Mune gently around torso
    const pos = mune.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = x / 0.24;
      const rCur = 0.24 + z;
      pos.setXYZ(i, Math.sin(angle) * rCur, y, Math.cos(angle) * rCur - 0.24);
    }
    pos.needsUpdate = true;
    mune.computeVertexNormals();

    return { dodai, mune };
  }, []);

  return (
    <group position={[0, 0.04, 0.01]}>
      <OutlinedMesh
        geometry={geos.dodai}
        position={[0, -0.04, 0.01]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        showCreaseEdges
        isGhost={isGhost}
        isHovered={isHovered}
        creaseThreshold={28}
        separateOnDark
      />
      <OutlinedMesh
        geometry={geos.mune}
        position={[0, 0.118, 0.125]}
        rotation={[-0.12, 0, 0]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
    </group>
  );
};

/**
 * Kendo Tare (beveled waistband + 5 rounded padded curved flaps standing proud of Hakama).
 */
export const BoguTare: React.FC<CommonStyleProps> = ({
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geos = useMemo(() => {
    const obi = new THREE.CylinderGeometry(0.178, 0.184, 0.068, 22);
    obi.scale(1.10, 1, 0.90);
    const odare = createRoundedPlateGeometry(0.118, 0.245, 0.022, 0.012, 0.005, 0.26);
    const kodare = createRoundedPlateGeometry(0.088, 0.205, 0.018, 0.011, 0.004, 0.24);
    return { obi, odare, kodare };
  }, []);

  return (
    <group position={[0, 0.02, 0]}>
      {/* Haraobi belt */}
      <OutlinedMesh
        geometry={geos.obi}
        position={[0, 0.02, 0]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Center O-dare (flared proud of Hakama) */}
      <OutlinedMesh
        geometry={geos.odare}
        position={[0, -0.115, 0.184]}
        rotation={[-0.22, 0, 0]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Left & Right Ko-dare */}
      <OutlinedMesh
        geometry={geos.kodare}
        position={[0.128, -0.10, 0.166]}
        rotation={[-0.20, 0.44, 0.14]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      <OutlinedMesh
        geometry={geos.kodare}
        position={[-0.128, -0.10, 0.166]}
        rotation={[-0.20, -0.44, -0.14]}
        category="armor_cloth"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />

      {/* Outer Left & Right Side O-dare (white contrast patch on Motodachi matching Screen #2, flared out!) */}
      <OutlinedMesh
        geometry={geos.odare}
        position={[0.208, -0.11, 0.03]}
        rotation={[0, Math.PI * 0.46, 0.24]}
        category={roleStyle === 'motodachi_black' && renderStyle === 'textbook_bw' ? 'leather_white' : 'armor_cloth'}
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      <OutlinedMesh
        geometry={geos.odare}
        position={[-0.208, -0.11, 0.03]}
        rotation={[0, -Math.PI * 0.46, -0.24]}
        category={roleStyle === 'motodachi_black' && renderStyle === 'textbook_bw' ? 'leather_white' : 'armor_cloth'}
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
    </group>
  );
};

/**
 * Kote Cuff (sculpted LatheGeometry with forearm flare & wrist constriction).
 */
export const BoguKoteCuff: React.FC<CommonStyleProps> = ({
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.072),
      new THREE.Vector2(0.045, -0.070),
      new THREE.Vector2(0.049, -0.042),
      new THREE.Vector2(0.056, 0.015),
      new THREE.Vector2(0.060, 0.062),
      new THREE.Vector2(0.052, 0.072),
      new THREE.Vector2(0.0, 0.072),
    ];
    const lathe = new THREE.LatheGeometry(pts, 18);
    lathe.computeVertexNormals();
    return lathe;
  }, []);

  return (
    <OutlinedMesh
      geometry={geo}
      position={[0, -0.198, 0]}
      category={roleStyle === 'motodachi_black' && renderStyle === 'textbook_bw' ? 'leather_white' : 'armor_cloth'}
      roleStyle={roleStyle}
      renderStyle={renderStyle}
      outlineThickness={outlineThickness}
      inkOrganic={inkOrganic}
      isGhost={isGhost}
      isHovered={isHovered}
      separateOnDark
    />
  );
};

export const BoguKoteMitten: React.FC<CommonStyleProps & { side: 'L' | 'R' }> = ({
  side,
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geos = useMemo(() => {
    const collar = new THREE.CylinderGeometry(0.044, 0.048, 0.028, 14);
    const fist = new THREE.SphereGeometry(0.052, 16, 14);
    fist.scale(0.88, 1.18, 1.02);
    const thumb = new THREE.CapsuleGeometry(0.017, 0.036, 6, 12);
    return { collar, fist, thumb };
  }, []);

  const thumbSign = side === 'L' ? -1 : 1;

  return (
    <group>
      {/* Wrist-first collar transition feeding seamlessly from forearm Kote cuff */}
      <OutlinedMesh
        geometry={geos.collar}
        position={[0, -0.008, 0]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.9}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      {/* Main Kote Fist / Mitten */}
      <OutlinedMesh
        geometry={geos.fist}
        position={[0, -0.048, 0]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      {/* Thumb attached near wrist, pointing forward toward tsuba (+Z / -Y) and curling slightly inward */}
      <OutlinedMesh
        geometry={geos.thumb}
        position={[thumbSign * 0.034, -0.045, 0.038]}
        rotation={[-0.36, 0, thumbSign * 0.22]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.9}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
    </group>
  );
};

/**
 * Kendogi Sculpted Torso & Overlapping V-neck Eri Collar.
 */
export const KendogiTorso: React.FC<CommonStyleProps> = ({
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
}) => {
  const geos = useMemo(() => {
    const profile = [
      new THREE.Vector2(0.0, -0.145),
      new THREE.Vector2(0.145, -0.145),
      new THREE.Vector2(0.142, -0.06),
      new THREE.Vector2(0.158, 0.04),
      new THREE.Vector2(0.172, 0.125),
      new THREE.Vector2(0.142, 0.148),
      new THREE.Vector2(0.0, 0.148),
    ];
    const chest = new THREE.LatheGeometry(profile, 22);
    chest.scale(1.08, 1, 0.80);
    chest.computeVertexNormals();

    const collar = createRoundedPlateGeometry(0.036, 0.215, 0.012, 0.014, 0.004, 0);
    return { chest, collar };
  }, []);

  return (
    <group position={[0, 0.13, 0]}>
      <OutlinedMesh
        geometry={geos.chest}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
      />
      {/* Overlapping V-neck Eri collar */}
      <OutlinedMesh
        geometry={geos.collar}
        position={[0.035, 0.05, 0.124]}
        rotation={[-0.08, 0.16, 0.26]}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.8}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
      <OutlinedMesh
        geometry={geos.collar}
        position={[-0.035, 0.05, 0.127]}
        rotation={[-0.08, -0.16, -0.26]}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.8}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
      />
    </group>
  );
};

/**
 * Continuous One-Piece Flowing Kendogi Sleeve (shoulder -> elbow -> mid-forearm)
 * with gravity under-arm cotton drape (tamoto), elbow crease ripples, and curated ink folds.
 */
export const DynamicKendogiSleeves: React.FC<
  CommonStyleProps & {
    fk: JointTransformMap;
    side: 'L' | 'R';
    onClick?: (e: any) => void;
    onPointerOver?: (e: any) => void;
    onPointerOut?: (e: any) => void;
  }
> = ({
  fk,
  side,
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
  isHovered = false,
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const { sleeveGeo, creaseLines } = useMemo(() => {
    const s = side === 'L' ? 1 : -1;
    const upperName: BoneName = side === 'L' ? 'upperArmL' : 'upperArmR';
    const foreName: BoneName = side === 'L' ? 'forearmL' : 'forearmR';
    const handName: BoneName = side === 'L' ? 'handL' : 'handR';

    const shoulderPos = fk.positions[upperName].clone();
    const elbowPos = fk.positions[foreName].clone();
    const wristPos = fk.positions[handName].clone();

    // Tuck start point slightly inward toward chest so sleeve merges cleanly into Kendogi torso
    const shoulderInward = new THREE.Vector3(-0.025 * s, 0, 0).applyQuaternion(
      fk.quaternions.spineUpper
    );
    const P0 = shoulderPos.clone().add(shoulderInward);
    const P1 = elbowPos.clone();
    const P2 = elbowPos.clone().lerp(wristPos, 0.54);

    const upperDir = P1.clone().sub(P0).normalize();
    const foreDir = P2.clone().sub(P1).normalize();
    const bendFactor = THREE.MathUtils.clamp((1 - upperDir.dot(foreDir)) * 0.5, 0, 1);

    const curve = new THREE.QuadraticBezierCurve3(P0, P1, P2);
    const RINGS = 11;
    const SEGS = 14;

    const ringPoints: THREE.Vector3[][] = [];
    const tangents: THREE.Vector3[] = [];
    for (let r = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1);
      tangents.push(curve.getTangent(t).normalize());
    }

    // Twist-free parallel transport frame along curve
    const refVec =
      Math.abs(tangents[0].z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    let sideVec = new THREE.Vector3().crossVectors(refVec, tangents[0]).normalize();
    let upVec = new THREE.Vector3().crossVectors(tangents[0], sideVec).normalize();

    const qStep = new THREE.Quaternion();
    const positions: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1);
      const center = curve.getPoint(t);
      if (r > 0) {
        qStep.setFromUnitVectors(tangents[r - 1], tangents[r]);
        sideVec = sideVec.clone().applyQuaternion(qStep).normalize();
        upVec = new THREE.Vector3().crossVectors(tangents[r], sideVec).normalize();
      }

      // Natural Japanese cotton sleeve width & subtle taper at cuff
      const baseR =
        0.072 * (1 - 0.14 * Math.pow(t, 1.4)) + 0.012 * Math.sin(t * Math.PI);
      const elbowEnv = Math.exp(-Math.pow((t - 0.5) / 0.14, 2));

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < SEGS; i++) {
        const theta = (i / SEGS) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const vertDir = sideVec
          .clone()
          .multiplyScalar(cosT)
          .addScaledVector(upVec, sinT)
          .normalize();

        // Subtle cloth fold modulation around elbow bend
        const wrinkle =
          1 + 0.068 * (0.3 + 0.7 * bendFactor) * elbowEnv * Math.sin(t * 32 + theta * 2);

        const p = center.clone().addScaledVector(vertDir, baseR * wrinkle);

        // Gravity under-arm cotton drape (tamoto) hanging downward
        const downAlign = Math.max(0, -vertDir.y);
        const drapeDrop = 0.048 * Math.sin(t * Math.PI) * Math.pow(downAlign, 1.35);
        p.y -= drapeDrop;

        pts.push(p);
        positions.push(p.x, p.y, p.z);
      }
      ringPoints.push(pts);
    }

    // Outward winding: cross(sideVec, upVec) === tangents[r]
    for (let r = 0; r < RINGS - 1; r++) {
      for (let i = 0; i < SEGS; i++) {
        const iNext = (i + 1) % SEGS;
        const a = r * SEGS + i;
        const b = r * SEGS + iNext;
        const c = (r + 1) * SEGS + i;
        const d = (r + 1) * SEGS + iNext;
        indices.push(a, b, d, a, d, c);
      }
    }

    // Cap shoulder & cuff ends cleanly so hull is watertight
    const startCenterIdx = positions.length / 3;
    const pStart = curve.getPoint(0);
    positions.push(pStart.x, pStart.y, pStart.z);
    for (let i = 0; i < SEGS; i++) {
      const iNext = (i + 1) % SEGS;
      indices.push(startCenterIdx, iNext, i);
    }

    const endCenterIdx = positions.length / 3;
    const pEnd = curve.getPoint(1);
    positions.push(pEnd.x, pEnd.y, pEnd.z);
    const lastBase = (RINGS - 1) * SEGS;
    for (let i = 0; i < SEGS; i++) {
      const iNext = (i + 1) % SEGS;
      indices.push(endCenterIdx, lastBase + i, lastBase + iNext);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // 2 curated elbow-crease ink strokes wrapping gently across the elbow fold
    const lines: [number, number, number][][] = [];
    for (const rIdx of [4, 6]) {
      const stroke: [number, number, number][] = [];
      for (let i = 2; i <= 8; i++) {
        const pt = ringPoints[rIdx][i % SEGS];
        stroke.push([pt.x, pt.y, pt.z]);
      }
      lines.push(stroke);
    }

    return { sleeveGeo: geo, creaseLines: lines };
  }, [fk, side]);

  const creaseColor =
    isHovered
      ? '#2563eb'
      : roleStyle === 'motodachi_black' && renderStyle === 'textbook_bw'
        ? '#ffffff'
        : '#0f172a';

  return (
    <group>
      <OutlinedMesh
        geometry={sleeveGeo}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        separateOnDark
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      />
      {!isGhost &&
        creaseLines.map((pts, idx) => (
          <Line key={idx} points={pts} color={creaseColor} lineWidth={1.15} />
        ))}
    </group>
  );
};

/**
 * Flowing Multi-Ring Organic Umanori Hakama (10 smooth rings × 20 segments)
 * with natural sinusoidal Hida pleats, flowing bottom hem undulation, and curated pleat ink lines.
 */
export const DynamicHakama: React.FC<
  CommonStyleProps & {
    fk: JointTransformMap;
    hakamaMode: HakamaMode;
  }
> = ({
  fk,
  hakamaMode,
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost,
}) => {
  const { leftLegGeo, rightLegGeo, bridgeGeo, koshiItaGeo, pleatLines } = useMemo(() => {
    const buildFlowingLeg = (side: 'L' | 'R') => {
      const s = side === 'L' ? 1 : -1;
      const pelvis = fk.positions.pelvis;
      const knee = side === 'L' ? fk.positions.shinL : fk.positions.shinR;
      const ankle = side === 'L' ? fk.positions.footL : fk.positions.footR;

      const waistPt = new THREE.Vector3(pelvis.x + s * 0.056, pelvis.y + 0.045, pelvis.z);
      const kneePt = new THREE.Vector3(
        THREE.MathUtils.lerp(waistPt.x, knee.x, 0.88) + s * 0.018,
        knee.y + 0.025,
        THREE.MathUtils.lerp(waistPt.z, knee.z, 0.88) + 0.012
      );
      const hemPt = new THREE.Vector3(
        THREE.MathUtils.lerp(kneePt.x, ankle.x, 0.88) + s * 0.016,
        Math.max(0.05, ankle.y + 0.012),
        THREE.MathUtils.lerp(kneePt.z, ankle.z, 0.84) + 0.024
      );
      const upperMid = waistPt.clone().lerp(kneePt, 0.45);
      const lowerMid = kneePt.clone().lerp(hemPt, 0.55);

      const curve = new THREE.CatmullRomCurve3([waistPt, upperMid, kneePt, lowerMid, hemPt]);

      const RINGS = 10;
      const SEGS = 20;
      const positions: number[] = [];
      const indices: number[] = [];
      const ringGrid: THREE.Vector3[][] = [];

      for (let r = 0; r < RINGS; r++) {
        const t = r / (RINGS - 1);
        const center = curve.getPoint(t);
        const rx = THREE.MathUtils.lerp(0.094, 0.212, Math.pow(t, 0.88));
        const rz = THREE.MathUtils.lerp(0.110, 0.275, Math.pow(t, 0.88));

        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < SEGS; i++) {
          const theta = (i / SEGS) * Math.PI * 2;
          // 5 smooth sinusoidal Hida pleat waves flaring gently down the leg
          const pleatWave = 1 + 0.068 * t * Math.sin(theta * 5 + 0.35);
          // Organic swaying bottom hem undulation
          const hemWave =
            Math.pow(t, 2) * 0.011 * (Math.sin(theta * 3 + 0.5) + 0.5 * Math.cos(theta * 2));

          const x = center.x + Math.cos(theta) * rx * pleatWave * s;
          const y = center.y + hemWave;
          const z = center.z + Math.sin(theta) * rz * pleatWave;
          const v = new THREE.Vector3(x, y, z);
          pts.push(v);
          positions.push(x, y, z);
        }
        ringGrid.push(pts);
      }

      // Outward winding verified for both Left (s = +1) and Right (s = -1)
      for (let r = 0; r < RINGS - 1; r++) {
        for (let i = 0; i < SEGS; i++) {
          const iNext = (i + 1) % SEGS;
          const a = r * SEGS + i;
          const b = r * SEGS + iNext;
          const c = (r + 1) * SEGS + i;
          const d = (r + 1) * SEGS + iNext;
          if (s > 0) {
            indices.push(a, b, d, a, d, c);
          } else {
            indices.push(a, d, b, a, c, d);
          }
        }
      }

      // Top waist cap (+Y normal)
      const topCenterIdx = positions.length / 3;
      positions.push(waistPt.x, waistPt.y, waistPt.z);
      for (let i = 0; i < SEGS; i++) {
        const iNext = (i + 1) % SEGS;
        if (s > 0) {
          indices.push(topCenterIdx, iNext, i);
        } else {
          indices.push(topCenterIdx, i, iNext);
        }
      }

      // Bottom hem cap (-Y normal)
      const botCenterIdx = positions.length / 3;
      positions.push(hemPt.x, hemPt.y, hemPt.z);
      const botBase = (RINGS - 1) * SEGS;
      for (let i = 0; i < SEGS; i++) {
        const iNext = (i + 1) % SEGS;
        if (s > 0) {
          indices.push(botCenterIdx, botBase + i, botBase + iNext);
        } else {
          indices.push(botCenterIdx, botBase + iNext, botBase + i);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      // Curated vertical Hida pleat strokes (front, outer-front, outer-side, back)
      const pleatIndices = [5, 2, 0, 15];
      const strokes: [number, number, number][][] = pleatIndices.map((segIdx) => {
        const line: [number, number, number][] = [];
        for (let r = 1; r < RINGS - 1; r++) {
          const p = ringGrid[r][segIdx];
          line.push([p.x, p.y, p.z]);
        }
        return line;
      });

      return { geo, strokes };
    };

    const left = buildFlowingLeg('L');
    const right = buildFlowingLeg('R');

    // Smooth closed upper-hip bridge so wide lunges leave no pelvic gap
    const pelvis = fk.positions.pelvis;
    const bridge = new THREE.CylinderGeometry(0.115, 0.145, 0.24, 16);
    bridge.scale(1.12, 1, 0.85);
    bridge.translate(pelvis.x, pelvis.y - 0.08, pelvis.z);
    bridge.computeVertexNormals();

    // Beveled rounded Koshi-ita backplate
    const koshi = createRoundedPlateGeometry(0.165, 0.095, 0.014, 0.016, 0.004, 0);

    return {
      leftLegGeo: left.geo,
      rightLegGeo: right.geo,
      bridgeGeo: bridge,
      koshiItaGeo: koshi,
      pleatLines: [...left.strokes, ...right.strokes],
    };
  }, [fk]);

  if (hakamaMode === 'hidden') return null;

  const isXray = hakamaMode === 'xray';
  const pelvisPos = fk.positions.pelvis;

  const pleatLineColor = isXray
    ? '#64748b'
    : isGhost
      ? '#94a3b8'
      : roleStyle === 'motodachi_black' && renderStyle === 'textbook_bw'
        ? '#ffffff'
        : '#0f172a';

  return (
    <group>
      <OutlinedMesh
        geometry={leftLegGeo}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isXray={isXray}
      />
      <OutlinedMesh
        geometry={rightLegGeo}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isXray={isXray}
      />
      <OutlinedMesh
        geometry={bridgeGeo}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness * 0.7}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isXray={isXray}
      />
      {/* Koshi-ita (rounded lower-back trapezoid of the Hakama) */}
      <OutlinedMesh
        geometry={koshiItaGeo}
        position={[pelvisPos.x, pelvisPos.y + 0.075, pelvisPos.z - 0.13]}
        rotation={[0.14, 0, 0]}
        category="cloth_primary"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isXray={isXray}
        separateOnDark
      />

      {/* Curated Hida pleat strokes */}
      {!isGhost &&
        pleatLines.map((pts, idx) => (
          <Line
            key={idx}
            points={pts}
            color={pleatLineColor}
            lineWidth={isXray ? 1.0 : 1.35}
            dashed={isXray}
            dashSize={0.035}
            gapSize={0.025}
          />
        ))}
    </group>
  );
};
