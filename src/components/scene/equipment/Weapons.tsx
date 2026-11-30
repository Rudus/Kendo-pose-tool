import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { RenderStyle, RoleStyle, WeaponType } from '../../../types/kendo';
import { SEGMENT_LENGTHS } from '../../../rig/skeleton';
import { OutlinedMesh } from '../materials';

interface WeaponMeshProps {
  weaponType: WeaponType;
  roleStyle: RoleStyle;
  renderStyle: RenderStyle;
  outlineThickness: number;
  inkOrganic?: number;
  isGhost?: boolean;
  isHovered?: boolean;
  onClick?: (e: any) => void;
  onPointerOver?: (e: any) => void;
  onPointerOut?: (e: any) => void;
}

/**
 * Renders an authentic Kendo Shinai (with Tsuka, Tsuba, Tsubadome, 4-stave tapered Take,
 * Nakayui leather strap, Sakigawa tip, and Tsuru string on the -Z back edge!),
 * or curved Bokuto / Kodachi for Kendo Kata.
 *
 * Origin (0, 0, 0) = Left-hand grip center (0.04m above Tsukagashira butt).
 * +Y = Blade direction towards Kensen (tip).
 * -Z = Tsuru / Mune (back edge of blade).
 * +Z = Ha (cutting edge).
 */
export const WeaponMesh: React.FC<WeaponMeshProps> = ({
  weaponType,
  roleStyle,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isGhost = false,
  isHovered = false,
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const geometries = useMemo(() => {
    // Shinai geometries
    const tsukaLen = 0.33; // -0.04 .. +0.29
    const tsukaGeo = new THREE.CylinderGeometry(0.0155, 0.0145, tsukaLen, 10);

    const tsubaGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.008, 16);
    const tsubadomeGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.014, 12);

    // Tapered shinai bamboo body (+0.29 .. +1.12)
    const takeLen = 0.83;
    const takeGeo = new THREE.CylinderGeometry(0.0115, 0.0175, takeLen, 8);

    // Nakayui strap around +0.86
    const nakayuiGeo = new THREE.CylinderGeometry(0.0145, 0.0145, 0.022, 10);

    // Sakigawa leather tip cap (+1.11 .. +1.16)
    const sakigawaGeo = new THREE.CylinderGeometry(0.010, 0.013, 0.055, 10);

    // Bokuto / Kodachi curved wooden blade via Extrude / Tube
    const buildWoodenBlade = (bladeLen: number, sori: number) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.26, 0),
        new THREE.Vector3(0, 0.26 + bladeLen * 0.52, sori * 0.35),
        new THREE.Vector3(0, 0.26 + bladeLen, -sori)
      );
      return new THREE.TubeGeometry(curve, 16, 0.0135, 6, false);
    };

    const bokutoBladeGeo = buildWoodenBlade(0.73, 0.026);
    const bokutoTsukaGeo = new THREE.CylinderGeometry(0.015, 0.014, 0.29, 8);
    const kodachiBladeGeo = buildWoodenBlade(0.42, 0.016);
    const kodachiTsukaGeo = new THREE.CylinderGeometry(0.0145, 0.014, 0.18, 8);

    return {
      tsukaGeo,
      tsubaGeo,
      tsubadomeGeo,
      takeGeo,
      nakayuiGeo,
      sakigawaGeo,
      bokutoBladeGeo,
      bokutoTsukaGeo,
      kodachiBladeGeo,
      kodachiTsukaGeo,
    };
  }, []);

  if (weaponType === 'none') return null;

  if (weaponType === 'bokuto' || weaponType === 'kodachi') {
    const isShort = weaponType === 'kodachi';
    const tsukaY = isShort ? 0.09 : 0.115;
    const tsubaY = isShort ? 0.18 : 0.26;
    return (
      <group onClick={onClick} onPointerOver={onPointerOver} onPointerOut={onPointerOut}>
        <OutlinedMesh
          geometry={isShort ? geometries.kodachiTsukaGeo : geometries.bokutoTsukaGeo}
          position={[0, tsukaY, 0]}
          category="leather_white"
          roleStyle={roleStyle}
          renderStyle={renderStyle}
          outlineThickness={outlineThickness}
          inkOrganic={inkOrganic}
          isGhost={isGhost}
          isHovered={isHovered}
        />
        <OutlinedMesh
          geometry={geometries.tsubaGeo}
          position={[0, tsubaY, 0]}
          category="armor_lacquer"
          roleStyle={roleStyle}
          renderStyle={renderStyle}
          outlineThickness={outlineThickness}
          inkOrganic={inkOrganic}
          showCreaseEdges
          isGhost={isGhost}
          isHovered={isHovered}
        />
        <OutlinedMesh
          geometry={isShort ? geometries.kodachiBladeGeo : geometries.bokutoBladeGeo}
          position={[0, isShort ? -0.08 : 0, 0]}
          category="bamboo"
          roleStyle={roleStyle}
          renderStyle={renderStyle}
          outlineThickness={outlineThickness}
          inkOrganic={inkOrganic}
          isGhost={isGhost}
          isHovered={isHovered}
          creaseThreshold={20}
        />
      </group>
    );
  }

  // Standard Size-39 Shinai
  const tsubaY = SEGMENT_LENGTHS.shinaiTsubaOffset; // 0.29
  const nakayuiY = SEGMENT_LENGTHS.shinaiNakayuiOffset; // 0.86
  const tipY = SEGMENT_LENGTHS.shinaiTipOffset; // 1.16

  // Tsuru (taut yellow/black string running along the -Z top edge from tsuka leather to sakigawa)
  const tsuruPoints: [number, number, number][] = [
    [0, tsubaY + 0.02, -0.017],
    [0, nakayuiY, -0.016],
    [0, tipY - 0.03, -0.013],
  ];

  return (
    <group onClick={onClick} onPointerOver={onPointerOver} onPointerOut={onPointerOut}>
      {/* Tsuka (leather handle) */}
      <OutlinedMesh
        geometry={geometries.tsukaGeo}
        position={[0, 0.125, 0]}
        category="leather_white"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
      />

      {/* Tsuba & Tsubadome */}
      <OutlinedMesh
        geometry={geometries.tsubaGeo}
        position={[0, tsubaY, 0]}
        category="leather_white"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        showCreaseEdges
        isGhost={isGhost}
        isHovered={isHovered}
        creaseThreshold={20}
      />
      <OutlinedMesh
        geometry={geometries.tsubadomeGeo}
        position={[0, tsubaY + 0.011, 0]}
        category="armor_lacquer"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        showCreaseEdges
        isGhost={isGhost}
        isHovered={isHovered}
      />

      {/* 4-stave Bamboo Blade */}
      <OutlinedMesh
        geometry={geometries.takeGeo}
        position={[0, tsubaY + 0.415, 0]}
        category="bamboo"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
        creaseThreshold={35}
      />

      {/* Nakayui (leather tie ~1/3 from tip) */}
      <OutlinedMesh
        geometry={geometries.nakayuiGeo}
        position={[0, nakayuiY, 0]}
        category="leather_white"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        showCreaseEdges
        isGhost={isGhost}
        isHovered={isHovered}
      />

      {/* Sakigawa (leather tip) */}
      <OutlinedMesh
        geometry={geometries.sakigawaGeo}
        position={[0, tipY - 0.025, 0]}
        category="leather_white"
        roleStyle={roleStyle}
        renderStyle={renderStyle}
        outlineThickness={outlineThickness}
        inkOrganic={inkOrganic}
        isGhost={isGhost}
        isHovered={isHovered}
      />

      {/* Tsuru string along back (-Z) edge */}
      <Line
        points={tsuruPoints}
        color={isGhost ? '#94a3b8' : '#1e293b'}
        lineWidth={isGhost ? 1 : 1.5}
        dashed={isGhost}
        dashSize={0.03}
        gapSize={0.02}
      />
    </group>
  );
};
