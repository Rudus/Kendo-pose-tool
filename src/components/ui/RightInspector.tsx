import React from 'react';
import { EyeOff, Footprints, Move, Move3d, RotateCw, Sliders, Trash2 } from 'lucide-react';
import { GizmoModeTarget, useStudioStore } from '../../store/useStudioStore';
import { BONE_DEFINITIONS, BONE_ORDER } from '../../rig/skeleton';
import {
  AnnotationColor,
  BoneName,
  WeaponGripMode,
} from '../../types/kendo';

function radToDeg(r: number): number {
  return Math.round((r * 180) / Math.PI);
}
function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

function renderGizmoPictogram(id: GizmoModeTarget): React.ReactNode {
  switch (id) {
    case 'weapon_ik':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19L19 5" />
          <path d="M7.5 13.5L10.5 16.5" />
          <path d="M3.8 18.2L5.8 20.2" strokeWidth="2.4" />
          <circle cx="19" cy="5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'shoulders':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5.5" r="2.2" />
          <path d="M4.5 12.5C6.2 9.8 8.8 9 12 9C15.2 9 17.8 9.8 19.5 12.5" />
          <circle cx="5.5" cy="13" r="1.8" fill="currentColor" />
          <circle cx="18.5" cy="13" r="1.8" fill="currentColor" />
          <path d="M8.5 11.5L10 19.5H14L15.5 11.5" opacity="0.55" />
        </svg>
      );
    case 'pelvis':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 7.5H17.5L19 14.5C16.5 16 14 16.5 12 16.5C10 16.5 7.5 16 5 14.5L6.5 7.5Z" />
          <path d="M5.5 10.5H18.5" />
          <circle cx="12" cy="13" r="2" fill="currentColor" stroke="none" />
          <path d="M8.5 16.5L7.5 20.5M15.5 16.5L16.5 20.5" opacity="0.55" />
        </svg>
      );
    case 'actor_root':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4L20 12L12 20L4 12Z" opacity="0.5" />
          <path d="M12 6.5V17.5M6.5 12H17.5" />
          <path d="M10.2 8.2L12 6.2L13.8 8.2" />
          <path d="M10.2 15.8L12 17.8L13.8 15.8" />
        </svg>
      );
    case 'foot_l':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 4.5C10.8 4.5 12 6.6 11.7 9.6C11.4 12.2 10.8 13.8 11.3 16.6C11.6 18.4 10.2 20 8.5 20C6.8 20 5.7 18.6 6 16.5C6.3 13.8 5.6 11.5 5.6 8.8C5.6 6.2 6.7 4.5 8.5 4.5Z" />
          <path d="M15.5 15V20H18.8" strokeWidth="1.8" />
        </svg>
      );
    case 'foot_r':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15.5 4.5C13.2 4.5 12 6.6 12.3 9.6C12.6 12.2 13.2 13.8 12.7 16.6C12.4 18.4 13.8 20 15.5 20C17.2 20 18.3 18.6 18 16.5C17.7 13.8 18.4 11.5 18.4 8.8C18.4 6.2 17.3 4.5 15.5 4.5Z" />
          <path d="M5.2 20V15H7.6C8.5 15 9 15.6 9 16.3C9 17 8.5 17.6 7.6 17.6H5.2M7.3 17.6L9.1 20" strokeWidth="1.65" />
        </svg>
      );
    case 'bone_fk':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 5.5L10.5 12L17.5 17" strokeWidth="2.4" />
          <circle cx="10.5" cy="12" r="2.6" fill="#0f172a" stroke="currentColor" strokeWidth="1.8" />
          <path d="M15.5 7.5A6.5 6.5 0 0 1 18.5 12" opacity="0.7" />
          <path d="M17.2 11.2L18.6 12.5L19.8 10.9" opacity="0.7" />
        </svg>
      );
    case 'none':
      return <EyeOff size={18} />;
  }
}

export const RightInspector: React.FC = () => {
  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const selectedBone = useStudioStore((s) => s.selectedBone);
  const gizmoTarget = useStudioStore((s) => s.gizmoTarget);
  const weaponGizmoSpace = useStudioStore((s) => s.weaponGizmoSpace);
  const selectedAnnotationId = useStudioStore((s) => s.selectedAnnotationId);

  const setGizmoTarget = useStudioStore((s) => s.setGizmoTarget);
  const setWeaponGizmoSpace = useStudioStore((s) => s.setWeaponGizmoSpace);
  const selectBoneForFk = useStudioStore((s) => s.selectBoneForFk);
  const updateActor = useStudioStore((s) => s.updateActor);
  const updateActorPose = useStudioStore((s) => s.updateActorPose);
  const setWeaponGripModeSeamless = useStudioStore((s) => s.setWeaponGripModeSeamless);
  const setLegIkSeamless = useStudioStore((s) => s.setLegIkSeamless);
  const updateAnnotation = useStudioStore((s) => s.updateAnnotation);
  const deleteAnnotation = useStudioStore((s) => s.deleteAnnotation);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const selectedActor = currentFrame?.actors.find((a) => a.id === selectedActorId) ?? null;
  const selectedAnnotation =
    currentFrame?.annotations.find((ann) => ann.id === selectedAnnotationId) ?? null;

  const gizmoTargets: Array<{ id: GizmoModeTarget; label: string; tip: string }> = [
    { id: 'weapon_ik', label: 'Shinai IK', tip: 'Control Shinai & both hands via Weapon IK' },
    { id: 'shoulders', label: 'Shoulders', tip: 'Rotate or shift upper torso & shoulder girdle' },
    { id: 'pelvis', label: 'Hips', tip: 'Adjust Koshi (hip height & pelvis tilt)' },
    { id: 'actor_root', label: 'Floor Pos', tip: 'Move or rotate Kenshi on the dojo floor' },
    { id: 'foot_l', label: 'L-Foot', tip: 'Position Left Foot (Hidari-Ashi) & heel lift' },
    { id: 'foot_r', label: 'R-Foot', tip: 'Position Right Foot (Migi-Ashi) & heel lift' },
    { id: 'bone_fk', label: 'Bone FK', tip: 'Direct Forward Kinematics rotation per bone' },
    { id: 'none', label: 'Hide', tip: 'Hide 3D gizmo handles' },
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
          {/* SECTION 1: 3D GIZMO CONTROL */}
          <section className="panel-section gizmo-control-section">
            <div className="gizmo-hero-header">
              <div className="gizmo-hero-title-wrap">
                <div className="gizmo-hero-icon">
                  <Move3d size={15} />
                </div>
                <div>
                  <h3 className="gizmo-hero-title">3D Gizmo Control</h3>
                  <div className="gizmo-hero-sub">Pick joint to pose in 3D</div>
                </div>
              </div>
              <div className="segmented-mini">
                <button
                  className={weaponGizmoSpace === 'rotate' ? 'active' : ''}
                  onClick={() => setWeaponGizmoSpace('rotate')}
                  title="Rotate mode (R)"
                >
                  <RotateCw size={11} />
                  <span>Rotate</span>
                </button>
                <button
                  className={weaponGizmoSpace === 'translate' ? 'active' : ''}
                  onClick={() => setWeaponGizmoSpace('translate')}
                  title="Move mode (M)"
                >
                  <Move size={11} />
                  <span>Move</span>
                </button>
              </div>
            </div>

            <div className="gizmo-grid">
              {gizmoTargets.map((gt) => (
                <button
                  key={gt.id}
                  type="button"
                  title={gt.tip}
                  className={`gizmo-tile ${gizmoTarget === gt.id ? 'active' : ''} ${
                    gt.id === 'none' ? 'is-hide-tile' : ''
                  }`}
                  onClick={() => setGizmoTarget(gt.id)}
                >
                  <span className="gizmo-tile-icon">{renderGizmoPictogram(gt.id)}</span>
                  <span className="gizmo-tile-label">{gt.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* SECTION 2: DYNAMIC ACTIVE JOINT INSPECTOR (SHINAI GRIP / SHOULDERS / HIPS / BONE FK) */}
          <section className="panel-section dynamic-inspector-section">
            {gizmoTarget === 'shoulders' ? (
              <>
                <div className="gizmo-hero-header">
                  <div className="gizmo-hero-title-wrap">
                    <div className="gizmo-hero-icon">{renderGizmoPictogram('shoulders')}</div>
                    <div>
                      <h3 className="gizmo-hero-title">Shoulders &amp; Chest</h3>
                      <div className="gizmo-hero-sub">Upper torso &amp; clavicle</div>
                    </div>
                  </div>
                  <span className="hero-mode-badge">Dynamic</span>
                </div>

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
              </>
            ) : gizmoTarget === 'pelvis' ? (
              <>
                <div className="gizmo-hero-header">
                  <div className="gizmo-hero-title-wrap">
                    <div className="gizmo-hero-icon">{renderGizmoPictogram('pelvis')}</div>
                    <div>
                      <h3 className="gizmo-hero-title">Hips (Koshi)</h3>
                      <div className="gizmo-hero-sub">Pelvis orientation &amp; height</div>
                    </div>
                  </div>
                  <span className="hero-mode-badge">Dynamic</span>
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

                {(
                  [
                    { label: 'Pelvis Pitch X', idx: 0, min: -45, max: 45 },
                    { label: 'Pelvis Yaw Y', idx: 1, min: -75, max: 75 },
                    { label: 'Pelvis Roll Z', idx: 2, min: -35, max: 35 },
                  ] as const
                ).map((ax) => (
                  <div className="slider-row" key={ax.label}>
                    <span>{ax.label}</span>
                    <input
                      type="range"
                      min={ax.min}
                      max={ax.max}
                      step={1}
                      value={radToDeg(selectedActor.pose.bones.pelvis[ax.idx])}
                      onChange={(e) => {
                        const rad = degToRad(parseFloat(e.target.value));
                        updateActorPose(selectedActor.id, (p) => {
                          p.bones.pelvis[ax.idx] = rad;
                        });
                      }}
                    />
                    <span className="val-tag">
                      {radToDeg(selectedActor.pose.bones.pelvis[ax.idx])}°
                    </span>
                  </div>
                ))}
              </>
            ) : gizmoTarget === 'bone_fk' ? (
              <>
                <div className="gizmo-hero-header">
                  <div className="gizmo-hero-title-wrap">
                    <div className="gizmo-hero-icon">{renderGizmoPictogram('bone_fk')}</div>
                    <div>
                      <h3 className="gizmo-hero-title">Bone FK</h3>
                      <div className="gizmo-hero-sub">Direct per-bone rotation</div>
                    </div>
                  </div>
                  <span className="hero-mode-badge">Dynamic</span>
                </div>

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
              </>
            ) : (
              <>
                <div className="gizmo-hero-header">
                  <div className="gizmo-hero-title-wrap">
                    <div className="gizmo-hero-icon">{renderGizmoPictogram('weapon_ik')}</div>
                    <div>
                      <h3 className="gizmo-hero-title">Shinai Grip</h3>
                      <div className="gizmo-hero-sub">Weapon IK &amp; elbow poles</div>
                    </div>
                  </div>
                  {gizmoTarget === 'weapon_ik' && (
                    <span className="hero-mode-badge">Shinai IK</span>
                  )}
                </div>

                <div className="field-row">
                  <label>Grip Mode</label>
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
              </>
            )}
          </section>

          {/* SECTION 3: ASHI-SABAKI (FOOTWORK & HEEL LIFT) */}
          <section
            className={`panel-section ${
              gizmoTarget === 'foot_l' || gizmoTarget === 'foot_r' ? 'is-focused-section' : ''
            }`}
          >
            <div className="gizmo-hero-header">
              <div className="gizmo-hero-title-wrap">
                <div className="gizmo-hero-icon">
                  <Footprints size={15} />
                </div>
                <div>
                  <h3 className="gizmo-hero-title">Ashi-Sabaki</h3>
                  <div className="gizmo-hero-sub">Footwork &amp; heel lift</div>
                </div>
              </div>
              <div className="hero-header-right">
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
                      Plant
                    </button>
                  )}
                <label className="inline-check hero-check">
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

          {/* SECTION 4: GENERAL CONTROLS (IDENTITY, FLOOR POSITION & FACING YAW) */}
          <section
            className={`panel-section ${
              gizmoTarget === 'actor_root' ? 'is-focused-section' : ''
            }`}
          >
            <div className="gizmo-hero-header">
              <div className="gizmo-hero-title-wrap">
                <div className="gizmo-hero-icon">
                  <Sliders size={15} />
                </div>
                <div>
                  <h3 className="gizmo-hero-title">General Controls</h3>
                  <div className="gizmo-hero-sub">{selectedActor.name} • Floor &amp; yaw</div>
                </div>
              </div>
              {gizmoTarget === 'actor_root' && (
                <span className="hero-mode-badge">Floor Pos</span>
              )}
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
        </>
      )}
    </aside>
  );
};
