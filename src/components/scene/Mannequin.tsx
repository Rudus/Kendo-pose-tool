import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import {
  AnchorTargetType,
  BoneName,
  MannequinActor,
  RenderStyle,
} from '../../types/kendo';
import { BONE_DEFINITIONS, BONE_ORDER } from '../../rig/skeleton';
import {
  computeForwardKinematics,
  getResolvedWeaponLocalTransform,
  solveMannequinIK,
} from '../../rig/ikSolver';
import { OutlinedMesh } from './materials';
import { WeaponMesh } from './equipment/Weapons';
import {
  BoguDo,
  BoguKoteCuff,
  BoguKoteMitten,
  BoguMen,
  BoguTare,
  DynamicHakama,
  DynamicKendogiSleeves,
  KendogiTorso,
} from './equipment/BoguAndAttire';
import { useStudioStore } from '../../store/useStudioStore';
import { gizmoInteractionState } from './interactionState';

interface MannequinProps {
  actor: MannequinActor;
  renderStyle: RenderStyle;
  outlineThickness: number;
  inkOrganic?: number;
  isSelected: boolean;
  showJoints: boolean;
  isGhost?: boolean;
  isExporting?: boolean;
  interactive?: boolean;
  onPlacePinOnTarget?: (actorId: string, target: AnchorTargetType) => void;
}

export const Mannequin: React.FC<MannequinProps> = ({
  actor,
  renderStyle,
  outlineThickness,
  inkOrganic = 0.7,
  isSelected,
  showJoints,
  isGhost = false,
  isExporting = false,
  interactive = true,
  onPlacePinOnTarget,
}) => {
  const activeTool = useStudioStore((s) => s.activeTool);
  const selectedBone = useStudioStore((s) => s.selectedBone);
  const gizmoTarget = useStudioStore((s) => s.gizmoTarget);
  const hoveredTarget = useStudioStore((s) => s.hoveredTarget);
  const selectActor = useStudioStore((s) => s.selectActor);
  const selectBoneForFk = useStudioStore((s) => s.selectBoneForFk);
  const setGizmoTarget = useStudioStore((s) => s.setGizmoTarget);
  const setHoveredTarget = useStudioStore((s) => s.setHoveredTarget);

  const solvedPose = useMemo(() => solveMannequinIK(actor.pose), [actor.pose]);
  const fk = useMemo(() => computeForwardKinematics(solvedPose), [solvedPose]);
  const weaponTf = useMemo(
    () => getResolvedWeaponLocalTransform(solvedPose, fk, actor.equipment.weaponType),
    [solvedPose, fk, actor.equipment.weaponType]
  );

  // Clean anatomical base geometries
  const bodyGeos = useMemo(() => {
    const pelvis = new THREE.CylinderGeometry(0.145, 0.135, 0.14, 12);
    pelvis.scale(1.06, 1, 0.78);

    const spineLower = new THREE.CylinderGeometry(0.138, 0.132, 0.21, 12);
    spineLower.scale(1.05, 1, 0.76);

    const spineUpper = new THREE.CylinderGeometry(0.158, 0.138, 0.27, 12);
    spineUpper.scale(1.08, 1, 0.78);

    const neck = new THREE.CylinderGeometry(0.052, 0.058, 0.11, 10);

    const head = new THREE.SphereGeometry(0.102, 14, 12);
    head.scale(0.88, 1.12, 0.98);

    const hairBack = new THREE.SphereGeometry(0.104, 12, 10);
    hairBack.scale(0.89, 1.06, 0.98);

    const upperArm = new THREE.CapsuleGeometry(0.044, 0.22, 6, 10);
    const forearm = new THREE.CapsuleGeometry(0.038, 0.20, 6, 10);

    const handFist = new THREE.BoxGeometry(0.068, 0.078, 0.048);
    const handOpen = new THREE.BoxGeometry(0.072, 0.125, 0.026);

    const thighPts = [
      new THREE.Vector2(0.0, -0.21),
      new THREE.Vector2(0.054, -0.20),
      new THREE.Vector2(0.064, -0.08),
      new THREE.Vector2(0.076, 0.08),
      new THREE.Vector2(0.072, 0.20),
      new THREE.Vector2(0.0, 0.21),
    ];
    const thigh = new THREE.LatheGeometry(thighPts, 16);
    thigh.computeVertexNormals();

    const shinPts = [
      new THREE.Vector2(0.0, -0.205),
      new THREE.Vector2(0.036, -0.195),
      new THREE.Vector2(0.044, -0.06),
      new THREE.Vector2(0.058, 0.08),
      new THREE.Vector2(0.050, 0.195),
      new THREE.Vector2(0.0, 0.205),
    ];
    const shin = new THREE.LatheGeometry(shinPts, 16);
    shin.computeVertexNormals();

    // Sculpted anatomical bare foot (rounded heel, sloped instep arch, tapered ball)
    const foot = new THREE.SphereGeometry(0.052, 18, 14);
    const fPos = foot.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      let x = fPos.getX(i) * 0.78;
      let y = fPos.getY(i);
      const z = fPos.getZ(i) * 1.95;
      if (y < -0.012) y = -0.012 + (y + 0.012) * 0.38;
      const tFwd = (z + 0.10) / 0.20;
      if (y > 0) {
        y *= 1.15 - tFwd * 0.45;
      }
      x *= 0.85 + tFwd * 0.25;
      fPos.setXYZ(i, x, y, z);
    }
    fPos.needsUpdate = true;
    foot.computeVertexNormals();

    // Sculpted forefoot/toes pad resting flat on the dojo floor
    const toe = new THREE.SphereGeometry(0.046, 16, 12);
    const tPos = toe.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i) * 0.92;
      let y = tPos.getY(i) * 0.48;
      const z = tPos.getZ(i) * 1.08;
      if (y < 0) y *= 0.65;
      if (z > 0.015 && y > 0) y *= 0.72;
      tPos.setXYZ(i, x, y, z);
    }
    tPos.needsUpdate = true;
    toe.computeVertexNormals();

    const jointDot = new THREE.SphereGeometry(0.024, 10, 10);
    const ikHandleRing = new THREE.TorusGeometry(0.055, 0.008, 8, 20);

    return {
      pelvis,
      spineLower,
      spineUpper,
      neck,
      head,
      hairBack,
      upperArm,
      forearm,
      handFist,
      handOpen,
      thigh,
      shin,
      foot,
      toe,
      jointDot,
      ikHandleRing,
    };
  }, []);

  const shouldIgnoreClick = (e: any) =>
    !interactive ||
    isGhost ||
    gizmoInteractionState.isDragging ||
    gizmoInteractionState.isHoveringGizmo ||
    performance.now() - gizmoInteractionState.lastDragEndTime < 260 ||
    (typeof e?.delta === 'number' && e.delta > 4);

  const isTargetHovered = (target: AnchorTargetType | 'foot_l' | 'foot_r') =>
    interactive &&
    !isGhost &&
    !isExporting &&
    hoveredTarget?.actorId === actor.id &&
    hoveredTarget?.target === target;

  const isWeaponHovered =
    interactive &&
    !isGhost &&
    !isExporting &&
    hoveredTarget?.actorId === actor.id &&
    (hoveredTarget.target === 'weapon_kensen' ||
      hoveredTarget.target === 'weapon_monouchi' ||
      hoveredTarget.target === 'weapon_tsuba' ||
      hoveredTarget.target === 'weapon_tsukagashira');

  const handleHoverOver = (
    e: any,
    target: AnchorTargetType | 'foot_l' | 'foot_r',
    label: string
  ) => {
    if (
      !interactive ||
      isGhost ||
      isExporting ||
      gizmoInteractionState.isDragging ||
      gizmoInteractionState.isHoveringGizmo
    ) {
      return;
    }
    e.stopPropagation();
    setHoveredTarget({ actorId: actor.id, actorName: actor.name, target, label });
  };

  const handleHoverOut = (e: any, target: AnchorTargetType | 'foot_l' | 'foot_r') => {
    if (!interactive || isGhost) return;
    e.stopPropagation();
    const cur = useStudioStore.getState().hoveredTarget;
    if (cur && cur.actorId === actor.id && cur.target === target) {
      setHoveredTarget(null);
    }
  };

  const handleBoneClick = (e: any, target: AnchorTargetType) => {
    if (shouldIgnoreClick(e)) return;
    e.stopPropagation();
    if (activeTool === 'place_body_pin' && onPlacePinOnTarget) {
      onPlacePinOnTarget(actor.id, target);
      return;
    }
    selectActor(actor.id);
    if (
      target === 'weapon_kensen' ||
      target === 'weapon_monouchi' ||
      target === 'weapon_tsuba' ||
      target === 'weapon_tsukagashira'
    ) {
      setGizmoTarget('weapon_ik');
    } else if (target === 'pelvis') {
      setGizmoTarget('pelvis');
    } else if (target === 'footL' && actor.pose.legIkEnabled) {
      setGizmoTarget('foot_l');
    } else if (target === 'footR' && actor.pose.legIkEnabled) {
      setGizmoTarget('foot_r');
    } else {
      selectBoneForFk(actor.id, target as BoneName);
    }
  };

  const eq = actor.equipment;
  const commonProps = {
    roleStyle: actor.roleStyle,
    renderStyle,
    outlineThickness,
    inkOrganic,
    isGhost,
  };

  return (
    <group
      position={actor.position}
      rotation={[0, actor.rotationY, 0]}
      scale={[actor.scale, actor.scale, actor.scale]}
    >
      {/* Selection floor halo in Studio view (never exported) */}
      {isSelected && !isGhost && !isExporting && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0.04]}>
          <ringGeometry args={[0.38, 0.415, 36]} />
          <meshBasicMaterial color="#2563eb" transparent opacity={0.55} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* PELVIS + TARE */}
      <group position={fk.positions.pelvis.toArray()} quaternion={fk.quaternions.pelvis}>
        <OutlinedMesh
          geometry={bodyGeos.pelvis}
          position={[0, 0.03, 0]}
          category={eq.kendogi ? 'cloth_primary' : 'skin'}
          {...commonProps}
          isHovered={isTargetHovered('pelvis')}
          onClick={(e) => handleBoneClick(e, 'pelvis')}
          onPointerOver={(e) => handleHoverOver(e, 'pelvis', 'Pelvis / Tare (Koshi)')}
          onPointerOut={(e) => handleHoverOut(e, 'pelvis')}
        />
        {eq.tare && (
          <group
            onClick={(e) => handleBoneClick(e, 'pelvis')}
            onPointerOver={(e) => handleHoverOver(e, 'pelvis', 'Pelvis / Tare (Koshi)')}
            onPointerOut={(e) => handleHoverOut(e, 'pelvis')}
          >
            <BoguTare {...commonProps} isHovered={isTargetHovered('pelvis')} />
          </group>
        )}
      </group>

      {/* SPINE LOWER */}
      <group position={fk.positions.spineLower.toArray()} quaternion={fk.quaternions.spineLower}>
        <OutlinedMesh
          geometry={bodyGeos.spineLower}
          position={[0, 0.10, 0]}
          category={eq.kendogi ? 'cloth_primary' : 'skin'}
          {...commonProps}
          isHovered={isTargetHovered('spineLower')}
          onClick={(e) => handleBoneClick(e, 'spineLower')}
          onPointerOver={(e) => handleHoverOver(e, 'spineLower', BONE_DEFINITIONS.spineLower.label)}
          onPointerOut={(e) => handleHoverOut(e, 'spineLower')}
        />
      </group>

      {/* SPINE UPPER + KENDOGI + DO */}
      <group position={fk.positions.spineUpper.toArray()} quaternion={fk.quaternions.spineUpper}>
        {eq.kendogi ? (
          <group
            onClick={(e) => handleBoneClick(e, 'spineUpper')}
            onPointerOver={(e) => handleHoverOver(e, 'spineUpper', 'Upper Torso / Do (Mune)')}
            onPointerOut={(e) => handleHoverOut(e, 'spineUpper')}
          >
            <KendogiTorso {...commonProps} isHovered={isTargetHovered('spineUpper')} />
          </group>
        ) : (
          <OutlinedMesh
            geometry={bodyGeos.spineUpper}
            position={[0, 0.13, 0]}
            category="skin"
            {...commonProps}
            isHovered={isTargetHovered('spineUpper')}
            onClick={(e) => handleBoneClick(e, 'spineUpper')}
            onPointerOver={(e) => handleHoverOver(e, 'spineUpper', 'Upper Torso / Do (Mune)')}
            onPointerOut={(e) => handleHoverOut(e, 'spineUpper')}
          />
        )}
        {eq.doArmor && (
          <group
            onClick={(e) => handleBoneClick(e, 'spineUpper')}
            onPointerOver={(e) => handleHoverOver(e, 'spineUpper', 'Upper Torso / Do (Mune)')}
            onPointerOut={(e) => handleHoverOut(e, 'spineUpper')}
          >
            <BoguDo {...commonProps} isHovered={isTargetHovered('spineUpper')} />
          </group>
        )}
      </group>

      {/* NECK */}
      <group position={fk.positions.neck.toArray()} quaternion={fk.quaternions.neck}>
        <OutlinedMesh
          geometry={bodyGeos.neck}
          position={[0, 0.045, 0]}
          category="skin"
          {...commonProps}
          isHovered={isTargetHovered('neck')}
          onClick={(e) => handleBoneClick(e, 'neck')}
          onPointerOver={(e) => handleHoverOver(e, 'neck', BONE_DEFINITIONS.neck.label)}
          onPointerOut={(e) => handleHoverOut(e, 'neck')}
        />
      </group>

      {/* HEAD / MEN */}
      <group position={fk.positions.head.toArray()} quaternion={fk.quaternions.head}>
        {eq.men ? (
          <group
            onClick={(e) => handleBoneClick(e, 'head')}
            onPointerOver={(e) => handleHoverOver(e, 'head', 'Head / Men')}
            onPointerOut={(e) => handleHoverOut(e, 'head')}
          >
            <BoguMen {...commonProps} isHovered={isTargetHovered('head')} />
          </group>
        ) : (
          <group
            onClick={(e) => handleBoneClick(e, 'head')}
            onPointerOver={(e) => handleHoverOver(e, 'head', 'Head (Men)')}
            onPointerOut={(e) => handleHoverOut(e, 'head')}
          >
            <OutlinedMesh
              geometry={bodyGeos.head}
              position={[0, 0.11, 0.01]}
              category="skin"
              {...commonProps}
              isHovered={isTargetHovered('head')}
            />
            <OutlinedMesh
              geometry={bodyGeos.hairBack}
              position={[0, 0.125, -0.012]}
              category="armor_lacquer"
              {...commonProps}
              isHovered={isTargetHovered('head')}
            />
          </group>
        )}
      </group>

      {/* LEFT & RIGHT ARMS */}
      {(['L', 'R'] as const).map((side) => {
        const upperName: BoneName = side === 'L' ? 'upperArmL' : 'upperArmR';
        const foreName: BoneName = side === 'L' ? 'forearmL' : 'forearmR';
        const handName: BoneName = side === 'L' ? 'handL' : 'handR';
        const hasKote = side === 'L' ? eq.koteL : eq.koteR;
        const handState = side === 'L' ? solvedPose.handStateL : solvedPose.handStateR;

        return (
          <React.Fragment key={side}>
            {eq.kendogi && (
              <DynamicKendogiSleeves
                fk={fk}
                side={side}
                {...commonProps}
                isHovered={isTargetHovered(upperName) || isTargetHovered(foreName)}
                onClick={(e) => handleBoneClick(e, upperName)}
                onPointerOver={(e) => handleHoverOver(e, upperName, BONE_DEFINITIONS[upperName].label)}
                onPointerOut={(e) => handleHoverOut(e, upperName)}
              />
            )}

            <group position={fk.positions[upperName].toArray()} quaternion={fk.quaternions[upperName]}>
              {!eq.kendogi && (
                <OutlinedMesh
                  geometry={bodyGeos.upperArm}
                  position={[0, -0.15, 0]}
                  category="skin"
                  {...commonProps}
                  isHovered={isTargetHovered(upperName)}
                  separateOnDark
                  onClick={(e) => handleBoneClick(e, upperName)}
                  onPointerOver={(e) => handleHoverOver(e, upperName, BONE_DEFINITIONS[upperName].label)}
                  onPointerOut={(e) => handleHoverOut(e, upperName)}
                />
              )}
            </group>

            <group position={fk.positions[foreName].toArray()} quaternion={fk.quaternions[foreName]}>
              {(!eq.kendogi || !hasKote) && (
                <OutlinedMesh
                  geometry={bodyGeos.forearm}
                  position={[0, -0.135, 0]}
                  category="skin"
                  {...commonProps}
                  isHovered={isTargetHovered(foreName)}
                  separateOnDark
                  onClick={(e) => handleBoneClick(e, foreName)}
                  onPointerOver={(e) => handleHoverOver(e, foreName, BONE_DEFINITIONS[foreName].label)}
                  onPointerOut={(e) => handleHoverOut(e, foreName)}
                />
              )}
              {hasKote && (
                <group
                  onClick={(e) => handleBoneClick(e, handName)}
                  onPointerOver={(e) => handleHoverOver(e, handName, BONE_DEFINITIONS[handName].label)}
                  onPointerOut={(e) => handleHoverOut(e, handName)}
                >
                  <BoguKoteCuff {...commonProps} isHovered={isTargetHovered(handName)} />
                </group>
              )}
            </group>

            <group position={fk.positions[handName].toArray()} quaternion={fk.quaternions[handName]}>
              {hasKote ? (
                <group
                  onClick={(e) => handleBoneClick(e, handName)}
                  onPointerOver={(e) => handleHoverOver(e, handName, BONE_DEFINITIONS[handName].label)}
                  onPointerOut={(e) => handleHoverOut(e, handName)}
                >
                  <BoguKoteMitten side={side} {...commonProps} isHovered={isTargetHovered(handName)} />
                </group>
              ) : (
                <OutlinedMesh
                  geometry={handState === 'grip' ? bodyGeos.handFist : bodyGeos.handOpen}
                  position={[0, handState === 'grip' ? -0.045 : -0.06, 0]}
                  category="skin"
                  {...commonProps}
                  isHovered={isTargetHovered(handName)}
                  separateOnDark
                  onClick={(e) => handleBoneClick(e, handName)}
                  onPointerOver={(e) => handleHoverOver(e, handName, BONE_DEFINITIONS[handName].label)}
                  onPointerOut={(e) => handleHoverOut(e, handName)}
                />
              )}
            </group>
          </React.Fragment>
        );
      })}

      {/* LEFT & RIGHT LEGS (Always rendered cleanly — visible below Hakama hem & inside X-Ray/Hidden Hakama!) */}
      {(['L', 'R'] as const).map((side) => {
        const thighName: BoneName = side === 'L' ? 'thighL' : 'thighR';
        const shinName: BoneName = side === 'L' ? 'shinL' : 'shinR';
        const footName: BoneName = side === 'L' ? 'footL' : 'footR';
        const toeName: BoneName = side === 'L' ? 'toeL' : 'toeR';

        return (
          <React.Fragment key={side}>
            <group position={fk.positions[thighName].toArray()} quaternion={fk.quaternions[thighName]}>
              <OutlinedMesh
                geometry={bodyGeos.thigh}
                position={[0, -0.21, 0]}
                category="skin"
                {...commonProps}
                isHovered={isTargetHovered(thighName)}
                onClick={(e) => handleBoneClick(e, thighName)}
                onPointerOver={(e) => handleHoverOver(e, thighName, BONE_DEFINITIONS[thighName].label)}
                onPointerOut={(e) => handleHoverOut(e, thighName)}
              />
            </group>

            <group position={fk.positions[shinName].toArray()} quaternion={fk.quaternions[shinName]}>
              <OutlinedMesh
                geometry={bodyGeos.shin}
                position={[0, -0.205, 0]}
                category="skin"
                {...commonProps}
                isHovered={isTargetHovered(shinName)}
                onClick={(e) => handleBoneClick(e, shinName)}
                onPointerOver={(e) => handleHoverOver(e, shinName, BONE_DEFINITIONS[shinName].label)}
                onPointerOut={(e) => handleHoverOut(e, shinName)}
              />
            </group>

            {/* Foot (Ankle to Ball of foot) */}
            <group position={fk.positions[footName].toArray()} quaternion={fk.quaternions[footName]}>
              <OutlinedMesh
                geometry={bodyGeos.foot}
                position={[0, -0.048, 0.048]}
                rotation={[0.12, 0, 0]}
                category="skin"
                {...commonProps}
                isHovered={isTargetHovered(footName)}
                onClick={(e) => handleBoneClick(e, footName)}
                onPointerOver={(e) => handleHoverOver(e, footName, BONE_DEFINITIONS[footName].label)}
                onPointerOut={(e) => handleHoverOut(e, footName)}
              />
            </group>

            {/* Articulated Ball/Toes (Stays flat on floor when heel lifts!) */}
            <group position={fk.positions[toeName].toArray()} quaternion={fk.quaternions[toeName]}>
              <OutlinedMesh
                geometry={bodyGeos.toe}
                position={[0, 0.016, 0.036]}
                category="skin"
                {...commonProps}
                isHovered={isTargetHovered(toeName)}
                onClick={(e) => handleBoneClick(e, toeName)}
                onPointerOver={(e) => handleHoverOver(e, toeName, BONE_DEFINITIONS[toeName].label)}
                onPointerOut={(e) => handleHoverOut(e, toeName)}
              />
            </group>
          </React.Fragment>
        );
      })}

      {/* DYNAMIC PLEATED HAKAMA */}
      <DynamicHakama fk={fk} hakamaMode={eq.hakamaMode} {...commonProps} />

      {/* WEAPON (Shinai / Bokuto / Kodachi) */}
      {eq.weaponType !== 'none' && (
        <group position={weaponTf.weaponPos.toArray()} quaternion={weaponTf.weaponQuat}>
          <WeaponMesh
            weaponType={eq.weaponType}
            {...commonProps}
            isHovered={isWeaponHovered}
            onPointerOver={(e) => handleHoverOver(e, 'weapon_tsuba', 'Shinai / Weapon IK')}
            onPointerOut={(e) => handleHoverOut(e, 'weapon_tsuba')}
            onClick={(e) => {
              if (shouldIgnoreClick(e)) return;
              if (activeTool === 'place_body_pin' && onPlacePinOnTarget) {
                e.stopPropagation();
                // Pick nearest anchor along weapon based on local Y hit point
                const localHit = e.object.worldToLocal(e.point.clone());
                const y = localHit.y;
                const target: AnchorTargetType =
                  y > 0.9 ? 'weapon_kensen' : y > 0.55 ? 'weapon_monouchi' : y > 0.18 ? 'weapon_tsuba' : 'weapon_tsukagashira';
                onPlacePinOnTarget(actor.id, target);
                return;
              }
              handleBoneClick(e, 'weapon_tsuba');
            }}
          />
        </group>
      )}

      {/* INTERACTIVE JOINT HANDLES (Studio Edit Mode or Non-Interactive 3D Preview) */}
      {(isSelected || !interactive) && showJoints && !isGhost && !isExporting && (
        <group>
          {BONE_ORDER.map((bName) => {
            const isSelectedJoint = gizmoTarget === 'bone_fk' && selectedBone === bName;
            const isHoveredJoint = isTargetHovered(bName);
            return (
              <mesh
                key={bName}
                geometry={bodyGeos.jointDot}
                position={fk.positions[bName].toArray()}
                scale={isHoveredJoint ? 1.5 : 1}
                onPointerOver={(e) => handleHoverOver(e, bName, BONE_DEFINITIONS[bName].label)}
                onPointerOut={(e) => handleHoverOut(e, bName)}
                onClick={(e) => {
                  if (shouldIgnoreClick(e)) return;
                  e.stopPropagation();
                  if (activeTool === 'place_body_pin' && onPlacePinOnTarget) {
                    onPlacePinOnTarget(actor.id, bName);
                    return;
                  }
                  selectBoneForFk(actor.id, bName);
                }}
              >
                <meshBasicMaterial
                  color={isHoveredJoint ? '#f59e0b' : isSelectedJoint ? '#ef4444' : '#3b82f6'}
                  depthTest={false}
                  transparent
                  opacity={isHoveredJoint ? 1.0 : isSelectedJoint ? 0.95 : 0.65}
                />
              </mesh>
            );
          })}

          {/* Foot IK Floor / Elevation Target Rings */}
          {actor.pose.legIkEnabled && (
            <>
              <mesh
                geometry={bodyGeos.ikHandleRing}
                position={[
                  actor.pose.footTargetL[0],
                  Math.max(0.01, actor.pose.footTargetL[1] + 0.01),
                  actor.pose.footTargetL[2],
                ]}
                rotation={[-Math.PI / 2, 0, 0]}
                scale={isTargetHovered('foot_l') ? 1.28 : 1}
                onPointerOver={(e) => handleHoverOver(e, 'foot_l', 'Left Foot IK')}
                onPointerOut={(e) => handleHoverOut(e, 'foot_l')}
                onClick={(e) => {
                  if (shouldIgnoreClick(e)) return;
                  e.stopPropagation();
                  setGizmoTarget('foot_l');
                }}
              >
                <meshBasicMaterial
                  color={
                    isTargetHovered('foot_l')
                      ? '#2563eb'
                      : gizmoTarget === 'foot_l'
                        ? '#ef4444'
                        : '#10b981'
                  }
                  depthTest={false}
                />
              </mesh>
              {actor.pose.footTargetL[1] > 0.015 && (
                <Line
                  points={[
                    [actor.pose.footTargetL[0], 0.005, actor.pose.footTargetL[2]],
                    [actor.pose.footTargetL[0], actor.pose.footTargetL[1], actor.pose.footTargetL[2]],
                  ]}
                  color="#64748b"
                  lineWidth={1.3}
                  dashed
                  dashSize={0.025}
                  gapSize={0.02}
                />
              )}

              <mesh
                geometry={bodyGeos.ikHandleRing}
                position={[
                  actor.pose.footTargetR[0],
                  Math.max(0.01, actor.pose.footTargetR[1] + 0.01),
                  actor.pose.footTargetR[2],
                ]}
                rotation={[-Math.PI / 2, 0, 0]}
                scale={isTargetHovered('foot_r') ? 1.28 : 1}
                onPointerOver={(e) => handleHoverOver(e, 'foot_r', 'Right Foot IK')}
                onPointerOut={(e) => handleHoverOut(e, 'foot_r')}
                onClick={(e) => {
                  if (shouldIgnoreClick(e)) return;
                  e.stopPropagation();
                  setGizmoTarget('foot_r');
                }}
              >
                <meshBasicMaterial
                  color={
                    isTargetHovered('foot_r')
                      ? '#2563eb'
                      : gizmoTarget === 'foot_r'
                        ? '#ef4444'
                        : '#f59e0b'
                  }
                  depthTest={false}
                />
              </mesh>
              {actor.pose.footTargetR[1] > 0.015 && (
                <Line
                  points={[
                    [actor.pose.footTargetR[0], 0.005, actor.pose.footTargetR[2]],
                    [actor.pose.footTargetR[0], actor.pose.footTargetR[1], actor.pose.footTargetR[2]],
                  ]}
                  color="#64748b"
                  lineWidth={1.3}
                  dashed
                  dashSize={0.025}
                  gapSize={0.02}
                />
              )}
            </>
          )}
        </group>
      )}
    </group>
  );
};
