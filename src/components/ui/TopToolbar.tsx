import React, { useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Copy,
  Download,
  FolderOpen,
  Save,
  MousePointer,
  Spline,
  MoveUpRight,
  Crosshair,
  Hash,
  StickyNote,
  Sparkles,
  Check,
  Camera,
} from 'lucide-react';
import { ActiveTool, useStudioStore } from '../../store/useStudioStore';
import { AnnotationColor, RenderStyle, StudioProjectFile } from '../../types/kendo';
import { copyIllustrationToClipboard } from '../../export/exporter';

interface TopToolbarProps {
  onOpenExportModal: () => void;
  onOpenPhotoPoseModal: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onOpenExportModal,
  onOpenPhotoPoseModal,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copying' | 'copied'>('idle');

  const projectName = useStudioStore((s) => s.projectName);
  const renderStyle = useStudioStore((s) => s.renderStyle);
  const isOrthographic = useStudioStore((s) => s.isOrthographic);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeColor = useStudioStore((s) => s.activeAnnotationColor);
  const activeDashed = useStudioStore((s) => s.activeAnnotationDashed);
  const historyPastLen = useStudioStore((s) => s.historyPast.length);
  const historyFutureLen = useStudioStore((s) => s.historyFuture.length);

  const setProjectName = useStudioStore((s) => s.setProjectName);
  const setRenderStyle = useStudioStore((s) => s.setRenderStyle);
  const setIsOrthographic = useStudioStore((s) => s.setIsOrthographic);
  const triggerCameraPreset = useStudioStore((s) => s.triggerCameraPreset);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setActiveColor = useStudioStore((s) => s.setActiveAnnotationColor);
  const setActiveDashed = useStudioStore((s) => s.setActiveAnnotationDashed);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const loadSampleFourStepDrill = useStudioStore((s) => s.loadSampleFourStepDrill);
  const exportProjectJson = useStudioStore((s) => s.exportProjectJson);
  const importProjectJson = useStudioStore((s) => s.importProjectJson);

  const handleQuickCopy = async () => {
    try {
      setCopyStatus('copying');
      await copyIllustrationToClipboard({
        layout: 'single',
        transparentBg: false,
        scaleMultiplier: 2,
        showPanelNumbers: false,
        showPanelDividers: false,
      });
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2200);
    } catch (err) {
      console.error(err);
      setCopyStatus('idle');
      alert('Clipboard write failed in this browser context — use Export PNG instead.');
    }
  };

  const handleSaveJson = () => {
    const data = exportProjectJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectName || 'kendo_project').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as StudioProjectFile;
        importProjectJson(parsed);
      } catch {
        alert('Invalid Kendo Studio .json project file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toolButtons: Array<{ id: ActiveTool; label: string; icon: React.ReactNode; tip: string }> = [
    { id: 'select_pose', label: 'Pose', icon: <MousePointer size={15} />, tip: 'Pose & Orbit 3D Scene' },
    { id: 'draw_curved_arrow', label: 'Arc', icon: <Spline size={15} />, tip: 'Draw Curved Swing Trajectory Arrow' },
    { id: 'draw_straight_arrow', label: 'Arrow', icon: <MoveUpRight size={15} />, tip: 'Draw Straight / Maai Line Arrow' },
    { id: 'place_body_pin', label: '3D Pin', icon: <Crosshair size={15} />, tip: 'Click any Bone or Shinai Point to Anchor Callout' },
    { id: 'place_badge', label: '1,2,3', icon: <Hash size={15} />, tip: 'Place Numbered Step Badge' },
    { id: 'place_note', label: 'Note', icon: <StickyNote size={15} />, tip: 'Place Text Callout Note' },
  ];

  return (
    <header className="top-toolbar">
      {/* Brand + Project Title */}
      <div className="toolbar-group">
        <div className="brand-badge">剣道</div>
        <input
          className="project-title-input"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          title="Exercise / Document Title"
        />
        <button
          className="btn btn-subtle"
          onClick={loadSampleFourStepDrill}
          title="Load ready-made 4-step Shomen-Uchi sequence (Screen #2 layout)"
        >
          <Sparkles size={14} />
          <span>4-Step Demo</span>
        </button>
        <button
          className="btn btn-accent-outline"
          onClick={onOpenPhotoPoseModal}
          title="Pose the selected Kenshi from an imported photo (AI detection + manual joint & Shinai pins)"
        >
          <Camera size={14} />
          <span>Pose from Photo</span>
        </button>
      </div>

      {/* Undo / Redo */}
      <div className="toolbar-group">
        <button
          className="btn-icon"
          onClick={undo}
          disabled={historyPastLen === 0}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={16} />
        </button>
        <button
          className="btn-icon"
          onClick={redo}
          disabled={historyFutureLen === 0}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 size={16} />
        </button>
      </div>

      {/* Filter Style & Camera */}
      <div className="toolbar-group">
        <select
          className="toolbar-select"
          value={renderStyle}
          onChange={(e) => setRenderStyle(e.target.value as RenderStyle)}
          title="Illustration Filter Style"
        >
          <option value="textbook_bw">Textbook B&W (Screen #2)</option>
          <option value="pure_line">Pure Line-Art (Screen #1)</option>
          <option value="ink_shadow">Ink Shadow (Screen #3)</option>
          <option value="shaded_3d">3D Studio Shaded</option>
        </select>

        <div className="segmented-mini">
          <button
            className={isOrthographic ? 'active' : ''}
            onClick={() => setIsOrthographic(true)}
            title="Flat Textbook Orthographic Projection"
          >
            Ortho
          </button>
          <button
            className={!isOrthographic ? 'active' : ''}
            onClick={() => setIsOrthographic(false)}
            title="3D Perspective Camera"
          >
            Persp
          </button>
        </div>

        <div className="segmented-mini">
          <button onClick={() => triggerCameraPreset('side')} title="Classic Side Profile View">
            Side
          </button>
          <button onClick={() => triggerCameraPreset('three_quarter')} title="3/4 Diagonal Angle">
            3/4
          </button>
          <button onClick={() => triggerCameraPreset('top')} title="Top-Down Footwork / Hiraki-ashi View">
            Top
          </button>
          <button onClick={() => triggerCameraPreset('flip_side')} title="Opposite Side View">
            Flip
          </button>
        </div>
      </div>

      {/* Annotation Tools */}
      <div className="toolbar-group">
        <div className="segmented-mini">
          {toolButtons.map((tb) => (
            <button
              key={tb.id}
              className={activeTool === tb.id ? 'active' : ''}
              onClick={() => setActiveTool(tb.id)}
              title={tb.tip}
            >
              {tb.icon}
              <span>{tb.label}</span>
            </button>
          ))}
        </div>

        {/* Annotation Ink Color & Dashed */}
        <div className="color-swatches" title="Annotation Ink Color (Black / Vermilion Accent / Gray)">
          {([
            { id: 'black', hex: '#0f172a' },
            { id: 'red', hex: '#dc2626' },
            { id: 'gray', hex: '#64748b' },
          ] as Array<{ id: AnnotationColor; hex: string }>).map((sw) => (
            <button
              key={sw.id}
              className={`color-dot ${activeColor === sw.id ? 'selected' : ''}`}
              style={{ backgroundColor: sw.hex }}
              onClick={() => setActiveColor(sw.id)}
            />
          ))}
          <label className="dashed-toggle" title="Dashed Arrow Line">
            <input
              type="checkbox"
              checked={activeDashed}
              onChange={(e) => setActiveDashed(e.target.checked)}
            />
            <span>Dash</span>
          </label>
        </div>
      </div>

      {/* Clipboard, Export & Save/Load */}
      <div className="toolbar-group right-actions">
        <button
          className={`btn ${copyStatus === 'copied' ? 'btn-success' : 'btn-secondary'}`}
          onClick={handleQuickCopy}
          disabled={copyStatus === 'copying'}
          title="Copy current illustration to clipboard (Paste straight into Word / Google Docs with Ctrl+V)"
        >
          {copyStatus === 'copied' ? <Check size={15} /> : <Copy size={15} />}
          <span>{copyStatus === 'copied' ? 'Copied!' : 'Copy Frame'}</span>
        </button>

        <button
          className="btn btn-primary"
          onClick={onOpenExportModal}
          title="Export Single Frame or Multi-Step Grid (2x2 / Strip) as High-DPI PNG"
        >
          <Download size={15} />
          <span>Export PNG / Grid</span>
        </button>

        <button className="btn-icon" onClick={handleSaveJson} title="Save Project (.json)">
          <Save size={16} />
        </button>
        <button
          className="btn-icon"
          onClick={() => fileInputRef.current?.click()}
          title="Open Project (.json)"
        >
          <FolderOpen size={16} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={handleLoadJson}
        />
      </div>
    </header>
  );
};
