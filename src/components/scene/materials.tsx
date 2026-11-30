import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import { RenderStyle, RoleStyle } from '../../types/kendo';

export type SurfaceCategory =
  | 'cloth_primary' // Kendogi & Hakama
  | 'armor_lacquer' // Do & Men-buchi dark trim
  | 'armor_cloth'   // Tare, Men-buton, Kote-buton
  | 'leather_white' // Tsuka, Sakigawa, Nakayui
  | 'bamboo'        // Shinai staves / Bokuto
  | 'metal_grill'   // Mengane
  | 'skin';         // Mannequin body / bare feet / hands

let cachedInkGradient: THREE.DataTexture | null = null;
function getInkToonGradient(): THREE.DataTexture {
  if (cachedInkGradient) return cachedInkGradient;
  const data = new Uint8Array([
    16, 16, 16, 255,
    16, 16, 16, 255,
    255, 255, 255, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  cachedInkGradient = tex;
  return tex;
}

const smoothOutlineGeoCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Welds coincident vertex normals so BackSide extrusion never splits at hard creases.
 */
function getSmoothOutlineGeometry(sourceGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const cached = smoothOutlineGeoCache.get(sourceGeo);
  if (cached) return cached;

  const outlineGeo = sourceGeo.clone();
  const posAttr = outlineGeo.getAttribute('position') as THREE.BufferAttribute;
  const normalAttr = outlineGeo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const index = outlineGeo.getIndex();

  const accumMap = new Map<string, THREE.Vector3>();
  const keyFor = (idx: number) =>
    `${Math.round(posAttr.getX(idx) * 10000)},${Math.round(posAttr.getY(idx) * 10000)},${Math.round(posAttr.getZ(idx) * 10000)}`;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();

  const addTri = (iA: number, iB: number, iC: number) => {
    vA.fromBufferAttribute(posAttr, iA);
    vB.fromBufferAttribute(posAttr, iB);
    vC.fromBufferAttribute(posAttr, iC);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    faceN.crossVectors(e1, e2); // area-weighted normal
    for (const idx of [iA, iB, iC]) {
      const k = keyFor(idx);
      let acc = accumMap.get(k);
      if (!acc) {
        acc = new THREE.Vector3();
        accumMap.set(k, acc);
      }
      acc.add(faceN);
    }
  };

  if (index) {
    const arr = index.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      addTri(arr[i], arr[i + 1], arr[i + 2]);
    }
  } else {
    for (let i = 0; i + 2 < posAttr.count; i += 3) {
      addTri(i, i + 1, i + 2);
    }
  }

  const outNormals = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const acc = accumMap.get(keyFor(i));
    if (acc && acc.lengthSq() > 1e-10) {
      faceN.copy(acc).normalize();
    } else if (normalAttr) {
      faceN.fromBufferAttribute(normalAttr, i).normalize();
    } else {
      faceN.set(0, 1, 0);
    }
    outNormals[i * 3] = faceN.x;
    outNormals[i * 3 + 1] = faceN.y;
    outNormals[i * 3 + 2] = faceN.z;
  }

  outlineGeo.setAttribute('aOutlineNormal', new THREE.Float32BufferAttribute(outNormals, 3));
  smoothOutlineGeoCache.set(sourceGeo, outlineGeo);
  return outlineGeo;
}

const CALLIGRAPHIC_VERT = /* glsl */ `
  attribute vec3 aOutlineNormal;
  uniform float uThickness;
  uniform float uOrganic;
  uniform vec3 uLightDir;

  void main() {
    vec3 worldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 worldNorm = normalize(mat3(modelMatrix) * aOutlineNormal);

    float ndl = dot(worldNorm, uLightDir);
    float calligWeight = mix(1.42, 0.72, smoothstep(-0.6, 0.75, ndl));

    float n1 = sin(worldPos.x * 22.0 + worldPos.y * 29.0 + worldPos.z * 17.0);
    float n2 = cos(worldPos.x * 41.0 - worldPos.y * 37.0 + worldPos.z * 31.0);
    float brushNoise = 1.0 + uOrganic * (0.28 * n1 + 0.14 * n2);
    float wobble = uOrganic * 0.0014 * n1;

    float extrude = uThickness * calligWeight * brushNoise + wobble;
    vec3 displaced = position + aOutlineNormal * max(0.0006, extrude);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const CALLIGRAPHIC_FRAG = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
  }
`;

interface CalligraphicOutlineProps {
  geometry: THREE.BufferGeometry;
  color: string;
  thickness: number;
  inkOrganic: number;
}

const CalligraphicOutlineMesh: React.FC<CalligraphicOutlineProps> = ({
  geometry,
  color,
  thickness,
  inkOrganic,
}) => {
  const outlineGeo = useMemo(() => getSmoothOutlineGeometry(geometry), [geometry]);

  const shaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CALLIGRAPHIC_VERT,
        fragmentShader: CALLIGRAPHIC_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uThickness: { value: thickness },
          uOrganic: { value: inkOrganic },
          uLightDir: { value: new THREE.Vector3(0.45, 0.85, 0.45).normalize() },
        },
        side: THREE.BackSide,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    shaderMat.uniforms.uColor.value.set(color);
    shaderMat.uniforms.uThickness.value = thickness;
    shaderMat.uniforms.uOrganic.value = inkOrganic;
  }, [shaderMat, color, thickness, inkOrganic]);

  useEffect(() => {
    return () => {
      shaderMat.dispose();
    };
  }, [shaderMat]);

  return <mesh geometry={outlineGeo} material={shaderMat} />;
};

interface OutlinedMeshProps {
  geometry: THREE.BufferGeometry;
  category: SurfaceCategory;
  roleStyle: RoleStyle;
  renderStyle: RenderStyle;
  outlineThickness: number;
  inkOrganic?: number;
  showCreaseEdges?: boolean;
  isGhost?: boolean;
  isXray?: boolean;
  isHovered?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  creaseThreshold?: number;
  /** If true, adds a crisp white separating halo when black-on-black parts overlap on Motodachi */
  separateOnDark?: boolean;
  onClick?: (e: any) => void;
  onPointerOver?: (e: any) => void;
  onPointerOut?: (e: any) => void;
}

export const OutlinedMesh: React.FC<OutlinedMeshProps> = ({
  geometry,
  category,
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  showCreaseEdges = false,
  isGhost = false,
  isXray = false,
  isHovered = false,
  position,
  rotation,
  scale,
  creaseThreshold = 26,
  separateOnDark = false,
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const toonGradient = useMemo(() => getInkToonGradient(), []);

  if (isGhost) {
    return (
      <mesh
        geometry={geometry}
        position={position}
        rotation={rotation}
        scale={scale}
        renderOrder={-2}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.22}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={6}
          polygonOffsetUnits={6}
        />
        <Edges
          threshold={22}
          color="#64748b"
          dashed
          dashSize={0.032}
          gapSize={0.024}
        />
      </mesh>
    );
  }

  if (isXray) {
    return (
      <mesh
        geometry={geometry}
        position={position}
        rotation={rotation}
        scale={scale}
      >
        <meshBasicMaterial
          color="#f8fafc"
          transparent
          opacity={0.14}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
        <Edges
          threshold={14}
          color="#475569"
          dashed
          dashSize={0.038}
          gapSize={0.028}
        />
      </mesh>
    );
  }

  const isMotodachi = roleStyle === 'motodachi_black';

  let fillColor = '#ffffff';
  let outerOutlineColor = '#0a0a0a';
  let innerEdgeColor = '#0a0a0a';
  let useUnlit = true;
  let useToon = false;

  if (renderStyle === 'pure_line') {
    fillColor = '#ffffff';
    outerOutlineColor = '#0f172a';
    innerEdgeColor = '#0f172a';
    useUnlit = true;
  } else if (renderStyle === 'textbook_bw') {
    useUnlit = true;
    if (isMotodachi) {
      if (category === 'cloth_primary' || category === 'armor_lacquer' || category === 'armor_cloth') {
        fillColor = '#111111';
        outerOutlineColor = separateOnDark ? '#ffffff' : '#0a0a0a';
        innerEdgeColor = '#ffffff';
      } else if (category === 'metal_grill') {
        fillColor = '#ffffff';
        outerOutlineColor = '#0a0a0a';
        innerEdgeColor = '#0a0a0a';
      } else {
        fillColor = '#ffffff';
        outerOutlineColor = '#0a0a0a';
        innerEdgeColor = '#0a0a0a';
      }
    } else {
      if (category === 'armor_lacquer') {
        fillColor = '#141414';
        outerOutlineColor = '#0a0a0a';
        innerEdgeColor = '#ffffff';
      } else {
        fillColor = '#ffffff';
        outerOutlineColor = '#0a0a0a';
        innerEdgeColor = '#0a0a0a';
      }
    }
  } else if (renderStyle === 'ink_shadow') {
    useUnlit = false;
    useToon = true;
    if (isMotodachi && (category === 'cloth_primary' || category === 'armor_lacquer')) {
      fillColor = '#1f2937';
      outerOutlineColor = separateOnDark ? '#ffffff' : '#000000';
      innerEdgeColor = '#ffffff';
    } else if (category === 'armor_lacquer') {
      fillColor = '#1e293b';
      outerOutlineColor = '#000000';
      innerEdgeColor = '#ffffff';
    } else {
      fillColor = '#ffffff';
      outerOutlineColor = '#000000';
      innerEdgeColor = '#000000';
    }
  } else {
    // 'shaded_3d' Studio View
    useUnlit = false;
    useToon = false;
    outerOutlineColor = '#0f172a';
    innerEdgeColor = '#1e293b';
    switch (category) {
      case 'cloth_primary':
        fillColor = isMotodachi ? '#1d2d44' : '#f1f5f9';
        innerEdgeColor = isMotodachi ? '#64748b' : '#475569';
        break;
      case 'armor_cloth':
        fillColor = isMotodachi ? '#17253b' : '#cbd5e1';
        innerEdgeColor = isMotodachi ? '#94a3b8' : '#334155';
        break;
      case 'armor_lacquer':
        fillColor = isMotodachi ? '#111827' : '#3b0d11';
        innerEdgeColor = '#94a3b8';
        break;
      case 'leather_white':
        fillColor = '#f5f0e6';
        break;
      case 'bamboo':
        fillColor = '#dfb874';
        break;
      case 'metal_grill':
        fillColor = '#cbd5e1';
        break;
      case 'skin':
        fillColor = '#e2d5c4';
        break;
    }
  }

  const hullThickness = Math.max(0.0015, 0.0046 * outlineThickness);

  if (isHovered && !isGhost && !isXray) {
    const isDarkFill =
      fillColor === '#111111' ||
      fillColor === '#141414' ||
      fillColor === '#1f2937' ||
      fillColor === '#1e293b' ||
      fillColor === '#1d2d44' ||
      fillColor === '#17253b' ||
      fillColor === '#111827' ||
      fillColor === '#3b0d11';
    fillColor = isDarkFill ? '#1e40af' : '#dbeafe';
    outerOutlineColor = '#2563eb';
    innerEdgeColor = '#2563eb';
  }

  const effectiveHullThickness = isHovered ? hullThickness * 1.45 : hullThickness;

  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={onClick}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      castShadow={renderStyle === 'shaded_3d'}
      receiveShadow={renderStyle === 'shaded_3d'}
    >
      {useUnlit ? (
        <meshBasicMaterial
          color={fillColor}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      ) : useToon ? (
        <meshToonMaterial
          color={fillColor}
          gradientMap={toonGradient}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      ) : (
        <meshStandardMaterial
          color={fillColor}
          roughness={category === 'armor_lacquer' ? 0.25 : 0.72}
          metalness={category === 'metal_grill' ? 0.65 : 0.05}
        />
      )}

      {outlineThickness > 0.05 && (
        <CalligraphicOutlineMesh
          geometry={geometry}
          color={outerOutlineColor}
          thickness={effectiveHullThickness}
          inkOrganic={inkOrganic}
        />
      )}

      {outlineThickness > 0.05 && showCreaseEdges && (
        <Edges threshold={creaseThreshold} color={innerEdgeColor} />
      )}
    </mesh>
  );
};
