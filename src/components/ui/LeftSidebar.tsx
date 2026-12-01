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
import { CustomPosePreset } from '../../types/kendo';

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
  const [presetCategory, setPresetCategory] = useState<
    'all' | 'kamae' | 'attack' | 'defense' | 'etiquette' | 'custom'
  >('all');
  const [customPoseName, setCustomPoseName] = useState('');

  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const dojoGuides = useStudioStore((s) => s.dojoGuides);
  const customPresets = useStudioStore((s) => s.customPresets);

  const selectActor = useStudioStore((s) => s.selectActor);
  const addActor = useStudioStore((s) => s.addActor);
  const removeActor = useStudioStore((s) => s.removeActor);
  const updateActor = useStudioStore((s) => s.updateActor);
  const resetPairToIssokuItto = useStudioStore((s) => s.resetPairToIssokuItto);
  const applyPosePreset = useStudioStore((s) => s.applyPosePreset);
  const saveCustomPreset = useStudioStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = useStudioStore((s) => s.deleteCustomPreset);
  const updateDojoGuides = useStudioStore((s) => s.updateDojoGuides);
  const stampActorFootprints = useStudioStore((s) => s.stampActorFootprints);
  const clearFootprints = useStudioStore((s) => s.clearFootprints);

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
    </aside>
  );
};
