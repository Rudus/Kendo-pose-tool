import React, { useState } from 'react';
import { X, Copy, Download, Check } from 'lucide-react';
import {
  copyIllustrationToClipboard,
  downloadIllustrationPng,
  ExportLayoutMode,
  ExportOptions,
} from '../../export/exporter';
import { useStudioStore } from '../../store/useStudioStore';

interface ExportModalProps {
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ onClose }) => {
  const framesCount = useStudioStore((s) => s.frames.length);
  const projectName = useStudioStore((s) => s.projectName);

  const [layout, setLayout] = useState<ExportLayoutMode>(
    framesCount > 1 ? 'grid_2x2' : 'single'
  );
  const [transparentBg, setTransparentBg] = useState(false);
  const [scaleMultiplier, setScaleMultiplier] = useState<1 | 2 | 3>(2);
  const [showPanelNumbers, setShowPanelNumbers] = useState(true);
  const [showPanelDividers, setShowPanelDividers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const opts: ExportOptions = {
    layout,
    transparentBg,
    scaleMultiplier,
    showPanelNumbers,
    showPanelDividers,
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadIllustrationPng(opts, projectName);
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    setBusy(true);
    try {
      await copyIllustrationToClipboard(opts);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      alert('Clipboard access unavailable — use Download PNG instead.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Export Textbook Illustration</h3>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-row">
            <label>Panel Layout</label>
            <select
              value={layout}
              onChange={(e) => setLayout(e.target.value as ExportLayoutMode)}
            >
              <option value="single">Current Step Only (Single Image)</option>
              <option value="grid_2x2">
                2x2 Textbook Grid — All {framesCount} Step(s) (Screen #2 Style)
              </option>
              <option value="strip_horizontal">
                Horizontal Sequence Strip (1 × {framesCount})
              </option>
              <option value="strip_vertical">
                Vertical Sequence Column ({framesCount} × 1)
              </option>
            </select>
          </div>

          <div className="field-row">
            <label>Print Resolution</label>
            <select
              value={scaleMultiplier}
              onChange={(e) => setScaleMultiplier(Number(e.target.value) as 1 | 2 | 3)}
            >
              <option value={1}>1x Standard (960px per panel)</option>
              <option value={2}>2x High-DPI Docs / Print (1920px per panel)</option>
              <option value={3}>3x Ultra-Sharp Publication (2880px per panel)</option>
            </select>
          </div>

          <div className="checkbox-grid mt-xs">
            <label>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>Transparent Background (unchecked = crisp white paper)</span>
            </label>

            {layout !== 'single' && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={showPanelNumbers}
                    onChange={(e) => setShowPanelNumbers(e.target.checked)}
                  />
                  <span>Stamp Step Numbers (1, 2, 3, 4) in Top-Right Corners</span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={showPanelDividers}
                    onChange={(e) => setShowPanelDividers(e.target.checked)}
                  />
                  <span>Draw Dotted Textbook Panel Dividers</span>
                </label>
              </>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={handleCopy} disabled={busy}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? 'Copied to Clipboard!' : 'Copy to Clipboard (Ctrl+V)'}</span>
          </button>
          <button className="btn btn-primary" onClick={handleDownload} disabled={busy}>
            <Download size={15} />
            <span>{busy ? 'Rendering...' : 'Download PNG'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
