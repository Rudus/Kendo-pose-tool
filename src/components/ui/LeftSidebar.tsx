import React, { useState } from 'react';
import {
  UserPlus,
  ArrowLeftRight,
  RotateCcw,
  Trash2,
  BookmarkPlus,
  Footprints,
  Camera,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { BUILTIN_KENDO_PRESETS } from '../../rig/presets';
import { CustomPosePreset, HakamaMode, WeaponType } from '../../types/kendo';

interface LeftSidebarProps {
  onOpenPhotoPoseModal: () => void;
  onAddKenshiFromPhoto: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  onOpenPhotoPoseModal,
  onAddKenshiFromPhoto,
}) => {
  const [poseLibraryOpen, setPoseLibraryOpen] = useState(false);
  const [dojoGuidesOpen, setDojoGuidesOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(true);
  const [presetCategory, setPresetCategory] = useState<
    'all' | 'kamae' | 'attack' | 'defense' | 'etiquette' | 'custom'
  >('all');
  const [customPoseName, setCustomPoseName] = useState('');

  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const dojoGuides = useStudioStore((s) => s.dojoGuides);
  const customPresets = useStudioStore((s) => s.customPresets);
  const outlineThickness = useStudioStore((s) => s.outlineThickness);
  const inkOrganic = useStudioStore((s) => s.inkOrganic);
  const showSkeletonJoints = useStudioStore((s) => s.showSkeletonJoints);

  const selectActor = useStudioStore((s) => s.selectActor);
  const addActor = useStudioStore((s) => s.addActor);
  const removeActor = useStudioStore((s) => s.removeActor);
  const updateActor = useStudioStore((s) => s.updateActor);
  const updateActorEquipment = useStudioStore((s) => s.updateActorEquipment);
  const resetPairToIssokuItto = useStudioStore((s) => s.resetPairToIssokuItto);
  const applyPosePreset = useStudioStore((s) => s.applyPosePreset);
  const saveCustomPreset = useStudioStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = useStudioStore((s) => s.deleteCustomPreset);
  const updateDojoGuides = useStudioStore((s) => s.updateDojoGuides);
  const stampActorFootprints = useStudioStore((s) => s.stampActorFootprints);
  const clearFootprints = useStudioStore((s) => s.clearFootprints);
  const setOutlineThickness = useStudioStore((s) => s.setOutlineThickness);
  const setInkOrganic = useStudioStore((s) => s.setInkOrganic);
  const setShowSkeletonJoints = useStudioStore((s) => s.setShowSkeletonJoints);

  const currentFrame = frames[currentFrameIndex] ?? frames[0];
  const actors = currentFrame?.actors ?? [];
  const selectedActor = actors.find((a) => a.id === selectedActorId) ?? null;

  const allPresets: CustomPosePreset[] = [...BUILTIN_KENDO_PRESETS, ...customPresets];
  const filteredPresets =
    presetCategory === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === presetCategory);

  const handleSavePose = () => {
    if (!selectedActor) return;
    const title = customPoseName.trim() || `${selectedActor.name} Pose`;
    saveCustomPreset(title, selectedActor.pose);
    setCustomPoseName('');
  };

  return (
    <aside className="sidebar left-sidebar">
      {/* SECTION 1: PRACTITIONERS (KENSHI) */}
      <section className="panel-section">
        <div className="section-header">
          <h3>Practitioners (Kenshi)</h3>
          <div className="row-gap-xs">
            <button
              className="btn btn-xs btn-secondary"
              onClick={() => addActor()}
              title="Spawn another Kenshi mannequin"
            >
              <UserPlus size={13} />
              <span>Add</span>
            </button>
            <button
              className="btn btn-xs btn-subtle"
              onClick={resetPairToIssokuItto}
              title="Snap pair facing each other at Issoku-itto-no-maai"
            >
              <ArrowLeftRight size={13} />
              <span>Maai</span>
            </button>
          </div>
        </div>

        <div className="actor-list">
          {actors.map((actor) => {
            const isSel = actor.id === selectedActorId;
            const isBlack = actor.roleStyle === 'motodachi_black';
            return (
              <div
                key={actor.id}
                className={`actor-card ${isSel ? 'selected' : ''}`}
                onClick={() => selectActor(actor.id)}
              >
                <div className="actor-card-main">
                  <span
                    className={`role-swatch ${isBlack ? 'swatch-black' : 'swatch-white'}`}
                    title={isBlack ? 'Motodachi (Black Textbook Fill)' : 'Kakarite (White Textbook Fill)'}
                  />
                  <span className="actor-name">{actor.name}</span>
                </div>
                <div className="actor-card-actions">
                  <button
                    className="btn-mini"
                    title="Toggle Black (Motodachi) / White (Kakarite) textbook contrast"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateActor(actor.id, {
                        roleStyle: isBlack ? 'kakarite_white' : 'motodachi_black',
                      });
                    }}
                  >
                    {isBlack ? 'Black' : 'White'}
                  </button>
                  <button
                    className="btn-mini"
                    title="Turn 180°"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateActor(actor.id, { rotationY: actor.rotationY + Math.PI });
                    }}
                  >
                    <RotateCcw size={12} />
                  </button>
                  {actors.length > 1 && (
                    <button
                      className="btn-mini danger"
                      title="Remove Kenshi"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeActor(actor.id);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PROMINENT ADD KENSHI FROM PHOTO CTA */}
      <section className="panel-section sidebar-cta-section">
        <button
          type="button"
          className="btn-add-kenshi-photo"
          onClick={onAddKenshiFromPhoto}
          title="Import a photo and append a newly posed Kenshi onto the current scene"
        >
          <span className="cta-photo-icon">
            <Camera size={20} />
          </span>
          <span className="cta-photo-copy">
            <strong>Add Kenshi from Photo</strong>
            <span>Import photo &amp; add onto current scene</span>
          </span>
        </button>
      </section>

      {/* SECTION 2: KENDO POSE PRESETS (COLLAPSIBLE, COLLAPSED BY DEFAULT) */}
      <section
        className={`panel-section ${poseLibraryOpen ? 'flex-grow-section' : 'collapsed-section'}`}
      >
        <div className="section-header collapsible-row">
          <button
            type="button"
            className="collapsible-header-btn"
            aria-expanded={poseLibraryOpen}
            onClick={() => setPoseLibraryOpen((v) => !v)}
          >
            {poseLibraryOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <h3>Kendo Pose Library</h3>
            <span className="section-count-pill">{allPresets.length}</span>
          </button>
          <button
            className="btn btn-xs btn-accent-outline"
            onClick={onOpenPhotoPoseModal}
            title="Import a reference photo and pose selected Kenshi"
          >
            <Camera size={12} />
            <span>From Photo</span>
          </button>
        </div>

        {poseLibraryOpen && (
          <>
            <div className="category-pills">
              {(['all', 'kamae', 'attack', 'defense', 'etiquette', 'custom'] as const).map((cat) => (
                <button
                  key={cat}
                  className={presetCategory === cat ? 'active' : ''}
                  onClick={() => setPresetCategory(cat)}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>

            <div className="preset-list">
              {filteredPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="preset-item"
                  onClick={() => {
                    if (selectedActor) applyPosePreset(selectedActor.id, preset.pose);
                  }}
                  title={preset.description || 'Click to apply pose to selected Kenshi'}
                >
                  <div>
                    <div className="preset-title">{preset.name}</div>
                    {preset.description && <div className="preset-desc">{preset.description}</div>}
                  </div>
                  {preset.category === 'custom' && (
                    <button
                      className="btn-mini danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomPreset(preset.id);
                      }}
                      title="Delete saved pose"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Save Custom Pose */}
            <div className="save-pose-row">
              <input
                type="text"
                placeholder="Save current pose as..."
                value={customPoseName}
                onChange={(e) => setCustomPoseName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSavePose()}
              />
              <button
                className="btn btn-xs btn-secondary"
                onClick={handleSavePose}
                disabled={!selectedActor}
                title="Save selected Kenshi's current pose to browser library"
              >
                <BookmarkPlus size={14} />
              </button>
            </div>
          </>
        )}
      </section>

      {/* SECTION 3: DOJO FLOOR & SPATIAL GUIDES (COLLAPSIBLE, COLLAPSED BY DEFAULT) */}
      <section className={`panel-section ${dojoGuidesOpen ? '' : 'collapsed-section'}`}>
        <div className="section-header collapsible-row">
          <button
            type="button"
            className="collapsible-header-btn"
            aria-expanded={dojoGuidesOpen}
            onClick={() => setDojoGuidesOpen((v) => !v)}
          >
            {dojoGuidesOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <h3>Dojo Spatial Guides</h3>
          </button>
        </div>

        {dojoGuidesOpen && (
          <>
            <div className="checkbox-grid">
              <label>
                <input
                  type="checkbox"
                  checked={dojoGuides.showCenterline}
                  onChange={(e) => updateDojoGuides({ showCenterline: e.target.checked })}
                />
                <span>Centerline (Seichusen)</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dojoGuides.showMaaiMarkers}
                  onChange={(e) => updateDojoGuides({ showMaaiMarkers: e.target.checked })}
                />
                <span>Maai Distance Ticks</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dojoGuides.showFloorHorizon}
                  onChange={(e) => updateDojoGuides({ showFloorHorizon: e.target.checked })}
                />
                <span>Side Floor Baseline</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dojoGuides.showGridInEdit}
                  onChange={(e) => updateDojoGuides({ showGridInEdit: e.target.checked })}
                />
                <span>3D Studio Grid</span>
              </label>
              <label className="highlight-check">
                <input
                  type="checkbox"
                  checked={dojoGuides.exportGuides}
                  onChange={(e) => updateDojoGuides({ exportGuides: e.target.checked })}
                />
                <span>Include Centerline/Maai in Export</span>
              </label>
            </div>

            <div className="row-gap-xs mt-xs">
              <button
                className="btn btn-xs btn-secondary flex-1"
                disabled={!selectedActor}
                onClick={() => selectedActor && stampActorFootprints(selectedActor.id, true)}
                title="Stamp L/R footprints on floor at selected Kenshi's current foot position"
              >
                <Footprints size={13} />
                <span>Stamp Footprints</span>
              </button>
              {currentFrame?.footprints.length > 0 && (
                <button className="btn btn-xs btn-subtle" onClick={clearFootprints}>
                  Clear ({currentFrame.footprints.length})
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* SECTION 4: BOGU, HAKAMA & WEAPON (MOVED FROM RIGHT INSPECTOR) */}
      {selectedActor && (
        <section className={`panel-section ${equipmentOpen ? '' : 'collapsed-section'}`}>
          <div className="section-header collapsible-row">
            <button
              type="button"
              className="collapsible-header-btn"
              aria-expanded={equipmentOpen}
              onClick={() => setEquipmentOpen((v) => !v)}
            >
              {equipmentOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <h3>Bogu, Hakama &amp; Weapon</h3>
              <span className="section-count-pill">{selectedActor.name}</span>
            </button>
          </div>

          {equipmentOpen && (
            <>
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
                  <option value="shinai">Shinai (with Tsuru &amp; Nakayui)</option>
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
                  <option value="xray">X-Ray / Dashed (Show Knees &amp; Feet!)</option>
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
            </>
          )}
        </section>
      )}
    </aside>
  );
};
