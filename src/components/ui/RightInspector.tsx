import React from 'react';
import { Trash2 } from 'lucide-react';
import { GizmoModeTarget, useStudioStore } from '../../store/useStudioStore';
import { BONE_DEFINITIONS, BONE_ORDER } from '../../rig/skeleton';
import {
  AnnotationColor,
  BoneName,
  HakamaMode,
  WeaponGripMode,
  WeaponType,
} from '../../types/kendo';

function radToDeg(r: number): number {
  return Math.round((r * 180) / Math.PI);
}
function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

export const RightInspector: React.FC = () => {
  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const selectedBone = useStudioStore((s) => s.selectedBone);
  const gizmoTarget = useStudioStore((s) => s.gizmoTarget);
  const weaponGizmoSpace = useStudioStore((s) => s.weaponGizmoSpace);
  const selectedAnnotationId = useStudioStore((s) => s.selectedAnnotationId);
  const outlineThickness = useStudioStore((s) => s.outlineThickness);
  const inkOrganic = useStudioStore((s) => s.inkOrganic);
  const showSkeletonJoints = useStudioStore((s) => s.showSkeletonJoints);

  const setGizmoTarget = useStudioStore((s) => s.setGizmoTarget);
  const setWeaponGizmoSpace = useStudioStore((s) => s.setWeaponGizmoSpace);
  const selectBoneForFk = useStudioStore((s) => s.selectBoneForFk);
  const updateActor = useStudioStore((s) => s.updateActor);
  const updateActorEquipment = useStudioStore((s) => s.updateActorEquipment);
  const updateActorPose = useStudioStore((s) => s.updateActorPose);
  const setWeaponGripModeSeamless = useStudioStore((s) => s.setWeaponGripModeSeamless);
  const setLegIkSeamless = useStudioStore((s) => s.setLegIkSeamless);
  const setOutlineThickness = useStudioStore((s) => s.setOutlineThickness);
  const setInkOrganic = useStudioStore((s) => s.setInkOrganic);
  const setShowSkeletonJoints = useStudioStore((s) => s.setShowSkeletonJoints);
  const updateAnnotation = useStudioStore((s) => s.updateAnnotation);
  const deleteAnnotation = useStudioStore((s) => s.deleteAnnotation);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const selectedActor = currentFrame?.actors.find((a) => a.id === selectedActorId) ?? null;
  const selectedAnnotation =
    currentFrame?.annotations.find((ann) => ann.id === selectedAnnotationId) ?? null;

  const gizmoTargets: Array<{ id: GizmoModeTarget; label: string }> = [
    { id: 'weapon_ik', label: 'Shinai IK' },
    { id: 'shoulders', label: 'Shoulders' },
    { id: 'pelvis', label: 'Hips (Koshi)' },
    { id: 'actor_root', label: 'Floor Pos' },
    { id: 'foot_l', label: 'L-Foot' },
    { id: 'foot_r', label: 'R-Foot' },
    { id: 'bone_fk', label: 'Bone FK' },
    { id: 'none', label: 'Hide Gizmo' },
  ];

  const activeBoneName: BoneName = selectedBone ?? 'spineUpper';

  return (
    <aside className="sidebar right-inspector">
      {/* SELECTED ANNOTATION INSPECTOR (when clicked) */}
      {selectedAnnotation && (
        <section className="panel-section highlight-panel">
          <div className="section-header">
            <h3>Selected Annotation</h3>
            <button
              className="btn-mini danger"
              onClick={() => deleteAnnotation(selectedAnnotation.id)}
              title="Delete Annotation"
            >
              <Trash2 size={13} />
            </button>
          </div>

          <div className="field-row">
            <label>Text / Label</label>
            <input
              type="text"
              value={
                selectedAnnotation.kind === 'badge' || selectedAnnotation.kind === 'note'
                  ? selectedAnnotation.text
                  : (selectedAnnotation.label ?? '')
              }
              onChange={(e) => {
                const val = e.target.value;
                updateAnnotation(selectedAnnotation.id, (ann) => {
                  if (ann.kind === 'badge' || ann.kind === 'note') {
                    return { ...ann, text: val };
                  }
                  return { ...ann, label: val };
                });
              }}
            />
          </div>

          <div className="field-row">
            <label>Ink Color</label>
            <select
              value={selectedAnnotation.color}
              onChange={(e) =>
                updateAnnotation(selectedAnnotation.id, (ann) => ({
                  ...ann,
                  color: e.target.value as AnnotationColor,
                }))
              }
            >
              <option value="black">Textbook Black</option>
              <option value="red">Vermilion Red (Target / Key Action)</option>
              <option value="gray">Subtle Gray</option>
            </select>
          </div>

          {selectedAnnotation.kind === 'body_pin' && (
            <div className="field-row">
              <label>Marker Style</label>
              <select
                value={selectedAnnotation.symbol}
                onChange={(e) =>
                  updateAnnotation(selectedAnnotation.id, (ann) =>
                    ann.kind === 'body_pin'
                      ? { ...ann, symbol: e.target.value as 'target_ring' | 'dot' | 'cross' }
                      : ann
                  )
                }
              >
                <option value="target_ring">Datotsu Target Ring</option>
                <option value="dot">Solid Point</option>
                <option value="cross">Crosshair</option>
              </select>
            </div>
          )}

          {(selectedAnnotation.kind === 'curved_arrow' ||
            selectedAnnotation.kind === 'straight_arrow') && (
            <div className="checkbox-grid">
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(selectedAnnotation.dashed)}
                  onChange={(e) =>
                    updateAnnotation(selectedAnnotation.id, (ann) =>
                      ann.kind === 'curved_arrow' || ann.kind === 'straight_arrow'
                        ? { ...ann, dashed: e.target.checked }
                        : ann
                    )
                  }
                />
                <span>Dashed Line</span>
              </label>
              {selectedAnnotation.kind === 'straight_arrow' && (
                <label>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedAnnotation.doubleHeaded)}
                    onChange={(e) =>
                      updateAnnotation(selectedAnnotation.id, (ann) =>
                        ann.kind === 'straight_arrow'
                          ? { ...ann, doubleHeaded: e.target.checked }
                          : ann
                      )
                    }
                  />
                  <span>Double-Headed (Maai)</span>
                </label>
              )}
            </div>
          )}
        </section>
      )}

      {!selectedActor ? (
        <section className="panel-section">
          <p className="muted-note">Select a Kenshi mannequin to edit pose and Bogu.</p>
        </section>
      ) : (
        <>
          {/* ACTOR IDENTITY & ROLE */}
          <section className="panel-section">
            <div className="section-header">
              <h3>{selectedActor.name} — Pose & IK</h3>
            </div>

            <div className="field-row">
              <label>Name</label>
              <input
                type="text"
                value={selectedActor.name}
                onChange={(e) => updateActor(selectedActor.id, { name: e.target.value })}
              />
            </div>

            <div className="field-row">
              <label>Textbook Role</label>
              <select
                value={selectedActor.roleStyle}
                onChange={(e) =>
                  updateActor(selectedActor.id, {
                    roleStyle: e.target.value as 'kakarite_white' | 'motodachi_black',
                  })
                }
              >
                <option value="kakarite_white">Kakarite / Shidachi (White Fill)</option>
                <option value="motodachi_black">Motodachi / Uchitachi (Black Fill)</option>
              </select>
            </div>

            <div className="slider-row">
              <span>Floor X (Maai)</span>
              <input
                type="range"
                min={-2.5}
                max={2.5}
                step={0.02}
                value={selectedActor.position[0]}
                onChange={(e) =>
                  updateActor(selectedActor.id, {
                    position: [
                      parseFloat(e.target.value),
                      0,
                      selectedActor.position[2],
                    ],
                  })
                }
              />
              <span className="val-tag">{selectedActor.position[0].toFixed(2)}m</span>
            </div>

            <div className="slider-row">
              <span>Floor Z (Side)</span>
              <input
                type="range"
                min={-1.8}
                max={1.8}
                step={0.02}
                value={selectedActor.position[2]}
                onChange={(e) =>
                  updateActor(selectedActor.id, {
                    position: [
                      selectedActor.position[0],
                      0,
                      parseFloat(e.target.value),
                    ],
                  })
                }
              />
              <span className="val-tag">{selectedActor.position[2].toFixed(2)}m</span>
            </div>

            <div className="slider-row">
              <span>Facing Yaw</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={radToDeg(selectedActor.rotationY)}
                onChange={(e) =>
                  updateActor(selectedActor.id, {
                    rotationY: degToRad(parseFloat(e.target.value)),
                  })
                }
              />
              <span className="val-tag">{radToDeg(selectedActor.rotationY)}°</span>
            </div>
          </section>

          {/* 3D GIZMO SELECTOR + WEAPON IK */}
          <section className="panel-section">
            <div className="section-header">
              <h3>3D Gizmo Control</h3>
              <div className="segmented-mini">
                <button
                  className={weaponGizmoSpace === 'rotate' ? 'active' : ''}
                  onClick={() => setWeaponGizmoSpace('rotate')}
                >
                  Rotate
                </button>
                <button
                  className={weaponGizmoSpace === 'translate' ? 'active' : ''}
                  onClick={() => setWeaponGizmoSpace('translate')}
                >
                  Move
                </button>
              </div>
            </div>

            <div className="gizmo-grid">
              {gizmoTargets.map((gt) => (
                <button
                  key={gt.id}
                  className={`gizmo-pill ${gizmoTarget === gt.id ? 'active' : ''}`}
                  onClick={() => setGizmoTarget(gt.id)}
                >
                  {gt.label}
                </button>
              ))}
            </div>

            {/* Weapon Grip Mode */}
            <div className="field-row mt-xs">
              <label>Shinai Grip</label>
              <select
                value={selectedActor.pose.weaponGripMode}
                onChange={(e) =>
                  setWeaponGripModeSeamless(
                    selectedActor.id,
                    e.target.value as WeaponGripMode
                  )
                }
              >
                <option value="two_handed">Two-Handed IK (Morote)</option>
                <option value="left_only">Left Hand Only (Katate / Sageto)</option>
                <option value="right_only">Right Hand Only</option>
                <option value="free">Unlocked / Resting (FK Arms)</option>
              </select>
            </div>

            {selectedActor.pose.weaponGripMode !== 'free' && (
              <>
                <div className="slider-row">
                  <span>Swing Angle</span>
                  <input
                    type="range"
                    min={-85}
                    max={135}
                    step={1}
                    value={radToDeg(selectedActor.pose.weaponTransform.rotation[0])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.weaponTransform.rotation[0] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.weaponTransform.rotation[0])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>L-Elbow Pole</span>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    step={1}
                    value={radToDeg(selectedActor.pose.elbowPoleL)}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.elbowPoleL = rad;
                      });
                    }}
                  />
                  <span className="val-tag">{radToDeg(selectedActor.pose.elbowPoleL)}°</span>
                </div>

                <div className="slider-row">
                  <span>R-Elbow Pole</span>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    step={1}
                    value={radToDeg(selectedActor.pose.elbowPoleR)}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.elbowPoleR = rad;
                      });
                    }}
                  />
                  <span className="val-tag">{radToDeg(selectedActor.pose.elbowPoleR)}°</span>
                </div>
              </>
            )}

            {/* Shoulder Girdle (Obręcz barkowa) Inspector */}
            {gizmoTarget === 'shoulders' && (
              <div className="fk-subbox">
                <div className="slider-row">
                  <span>Chest Lean X</span>
                  <input
                    type="range"
                    min={-45}
                    max={55}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.spineUpper[0])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.spineUpper[0] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.spineUpper[0])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>Chest Twist Y</span>
                  <input
                    type="range"
                    min={-75}
                    max={75}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.spineUpper[1])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.spineUpper[1] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.spineUpper[1])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>Chest Tilt Z</span>
                  <input
                    type="range"
                    min={-35}
                    max={35}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.spineUpper[2])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.spineUpper[2] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.spineUpper[2])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>L-Sh. Shrug</span>
                  <input
                    type="range"
                    min={-25}
                    max={35}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.shoulderL[2])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.shoulderL[2] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.shoulderL[2])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>R-Sh. Shrug</span>
                  <input
                    type="range"
                    min={-35}
                    max={25}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.shoulderR[2])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.shoulderR[2] = rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.shoulderR[2])}°
                  </span>
                </div>

                <div className="slider-row">
                  <span>Sh. Protract</span>
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    step={1}
                    value={radToDeg(selectedActor.pose.bones.shoulderL[1])}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.bones.shoulderL[1] = rad;
                        p.bones.shoulderR[1] = -rad;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {radToDeg(selectedActor.pose.bones.shoulderL[1])}°
                  </span>
                </div>
              </div>
            )}

            {/* Direct Bone FK Inspector */}
            {gizmoTarget === 'bone_fk' && (
              <div className="fk-subbox">
                <div className="field-row">
                  <label>Bone</label>
                  <select
                    value={activeBoneName}
                    onChange={(e) =>
                      selectBoneForFk(selectedActor.id, e.target.value as BoneName)
                    }
                  >
                    {BONE_ORDER.map((b) => (
                      <option key={b} value={b}>
                        {BONE_DEFINITIONS[b].label}
                      </option>
                    ))}
                  </select>
                </div>
                {(['Pitch X', 'Yaw Y', 'Roll Z'] as const).map((axisLabel, axisIdx) => (
                  <div className="slider-row" key={axisLabel}>
                    <span>{axisLabel}</span>
                    <input
                      type="range"
                      min={-160}
                      max={160}
                      step={1}
                      value={radToDeg(selectedActor.pose.bones[activeBoneName][axisIdx])}
                      onChange={(e) => {
                        const rad = degToRad(parseFloat(e.target.value));
                        updateActorPose(selectedActor.id, (p) => {
                          p.bones[activeBoneName][axisIdx] = rad;
                        });
                      }}
                    />
                    <span className="val-tag">
                      {radToDeg(selectedActor.pose.bones[activeBoneName][axisIdx])}°
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* FOOTWORK (ASHI-SABAKI) & HEEL LIFT */}
          <section className="panel-section">
            <div className="section-header">
              <h3>Ashi-Sabaki (Footwork)</h3>
              <div className="row-gap-xs">
                {selectedActor.pose.legIkEnabled &&
                  (selectedActor.pose.footTargetL[1] > 0.001 ||
                    selectedActor.pose.footTargetR[1] > 0.001) && (
                    <button
                      className="btn-mini"
                      title="Snap both feet cleanly back onto the dojo floor (Y = 0)"
                      onClick={() =>
                        updateActorPose(
                          selectedActor.id,
                          (p) => {
                            p.footTargetL[1] = 0;
                            p.footTargetR[1] = 0;
                            if (p.heelLiftL < 0) p.heelLiftL = 0;
                            if (p.heelLiftR < 0) p.heelLiftR = 0;
                          },
                          true
                        )
                      }
                    >
                      Plant Feet
                    </button>
                  )}
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={selectedActor.pose.legIkEnabled}
                    onChange={(e) => setLegIkSeamless(selectedActor.id, e.target.checked)}
                  />
                  <span>Floor IK</span>
                </label>
              </div>
            </div>

            <div className="slider-row">
              <span>Hip Height</span>
              <input
                type="range"
                min={0.28}
                max={0.96}
                step={0.01}
                value={selectedActor.pose.pelvisPosition[1]}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  updateActorPose(selectedActor.id, (p) => {
                    p.pelvisPosition[1] = val;
                  });
                }}
              />
              <span className="val-tag">{selectedActor.pose.pelvisPosition[1].toFixed(2)}m</span>
            </div>

            {selectedActor.pose.legIkEnabled && (
              <>
                <div className="slider-row">
                  <span>R-Foot Lift (Y)</span>
                  <input
                    type="range"
                    min={0}
                    max={0.55}
                    step={0.01}
                    value={selectedActor.pose.footTargetR[1]}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updateActorPose(selectedActor.id, (p) => {
                        p.footTargetR[1] = val;
                        if (val <= 0.015 && p.heelLiftR < 0) p.heelLiftR = 0;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {Math.round(selectedActor.pose.footTargetR[1] * 100)} cm
                  </span>
                </div>

                <div className="slider-row">
                  <span>L-Foot Lift (Y)</span>
                  <input
                    type="range"
                    min={0}
                    max={0.55}
                    step={0.01}
                    value={selectedActor.pose.footTargetL[1]}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updateActorPose(selectedActor.id, (p) => {
                        p.footTargetL[1] = val;
                        if (val <= 0.015 && p.heelLiftL < 0) p.heelLiftL = 0;
                      });
                    }}
                  />
                  <span className="val-tag">
                    {Math.round(selectedActor.pose.footTargetL[1] * 100)} cm
                  </span>
                </div>

                <div className="slider-row">
                  <span>L-Heel / Pitch</span>
                  <input
                    type="range"
                    min={selectedActor.pose.footTargetL[1] > 0.015 ? -25 : 0}
                    max={48}
                    step={1}
                    value={radToDeg(selectedActor.pose.heelLiftL)}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.heelLiftL = rad;
                      });
                    }}
                  />
                  <span className="val-tag">{radToDeg(selectedActor.pose.heelLiftL)}°</span>
                </div>

                <div className="slider-row">
                  <span>R-Heel / Pitch</span>
                  <input
                    type="range"
                    min={selectedActor.pose.footTargetR[1] > 0.015 ? -25 : 0}
                    max={48}
                    step={1}
                    value={radToDeg(selectedActor.pose.heelLiftR)}
                    onChange={(e) => {
                      const rad = degToRad(parseFloat(e.target.value));
                      updateActorPose(selectedActor.id, (p) => {
                        p.heelLiftR = rad;
                      });
                    }}
                  />
                  <span className="val-tag">{radToDeg(selectedActor.pose.heelLiftR)}°</span>
                </div>
              </>
            )}
          </section>

          {/* EQUIPMENT: BOGU, HAKAMA X-RAY & WEAPON */}
          <section className="panel-section">
            <div className="section-header">
              <h3>Bogu, Hakama & Weapon</h3>
            </div>

            <div className="field-row">
              <label>Weapon</label>
              <select
                value={selectedActor.equipment.weaponType}
                onChange={(e) =>
                  updateActorEquipment(selectedActor.id, {
                    weaponType: e.target.value as WeaponType,
                  })
                }
              >
                <option value="shinai">Shinai (with Tsuru & Nakayui)</option>
                <option value="bokuto">Bokuto (Tachi — Kata)</option>
                <option value="kodachi">Kodachi (Short — Kata)</option>
                <option value="none">Unarmed (Reiho)</option>
              </select>
            </div>

            <div className="field-row">
              <label>Hakama View</label>
              <select
                value={selectedActor.equipment.hakamaMode}
                onChange={(e) =>
                  updateActorEquipment(selectedActor.id, {
                    hakamaMode: e.target.value as HakamaMode,
                  })
                }
              >
                <option value="solid">Full Pleated Hakama</option>
                <option value="xray">X-Ray / Dashed (Show Knees & Feet!)</option>
                <option value="hidden">Hidden (Bare Legs)</option>
              </select>
            </div>

            <div className="checkbox-grid two-col">
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.men}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { men: e.target.checked })
                  }
                />
                <span>Men</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.doArmor}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { doArmor: e.target.checked })
                  }
                />
                <span>Do</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.koteL}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { koteL: e.target.checked })
                  }
                />
                <span>Hidari-Kote (L)</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.koteR}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { koteR: e.target.checked })
                  }
                />
                <span>Migi-Kote (R)</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.tare}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { tare: e.target.checked })
                  }
                />
                <span>Tare</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selectedActor.equipment.kendogi}
                  onChange={(e) =>
                    updateActorEquipment(selectedActor.id, { kendogi: e.target.checked })
                  }
                />
                <span>Kendogi</span>
              </label>
            </div>

            <hr className="subtle-divider" />

            <div className="slider-row">
              <span>Ink Line Weight</span>
              <input
                type="range"
                min={0.3}
                max={2.2}
                step={0.1}
                value={outlineThickness}
                onChange={(e) => setOutlineThickness(parseFloat(e.target.value))}
              />
              <span className="val-tag">{outlineThickness.toFixed(1)}x</span>
            </div>

            <div className="slider-row">
              <span>Ink Brush Feel</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={inkOrganic}
                onChange={(e) => setInkOrganic(parseFloat(e.target.value))}
              />
              <span className="val-tag">{Math.round(inkOrganic * 100)}%</span>
            </div>

            <label className="inline-check mt-xs">
              <input
                type="checkbox"
                checked={showSkeletonJoints}
                onChange={(e) => setShowSkeletonJoints(e.target.checked)}
              />
              <span>Show Interactive Joint Dots in Viewport</span>
            </label>
          </section>
        </>
      )}
    </aside>
  );
};
