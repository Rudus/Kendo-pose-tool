import React, { useEffect } from 'react';
import { Camera, Sliders, X } from 'lucide-react';

interface StartupModeModalProps {
  onChoosePhoto: () => void;
  onChooseManual: () => void;
}

export const StartupModeModal: React.FC<StartupModeModalProps> = ({
  onChoosePhoto,
  onChooseManual,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onChooseManual();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onChooseManual]);

  return (
    <div className="startup-popup-backdrop" onClick={onChooseManual}>
      <div
        className="startup-popup-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="startup-mode-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="startup-popup-top">
          <div className="startup-brand-row">
            <span className="brand-badge">剣道</span>
            <span className="startup-brand-label">Kendo Pose Studio</span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onChooseManual}
            title="Dismiss and pose manually (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        <h2 id="startup-mode-title" className="startup-title">
          How would you like to pose your Kenshi?
        </h2>
        <p className="startup-subtitle">
          Choose an AI-assisted photo workflow or start posing directly in 3D.
        </p>

        <div className="startup-choice-grid">
          <button
            type="button"
            className="startup-choice-card primary-choice"
            onClick={onChoosePhoto}
          >
            <div className="choice-icon-wrap photo-icon">
              <Camera size={22} />
            </div>
            <div className="choice-body">
              <strong>Pose from Photo</strong>
              <span>
                Upload or paste (Ctrl+V) a reference photo and refine 2D joints &amp; Shinai pins with live 3D preview.
              </span>
            </div>
          </button>

          <button
            type="button"
            className="startup-choice-card"
            onClick={onChooseManual}
          >
            <div className="choice-icon-wrap manual-icon">
              <Sliders size={22} />
            </div>
            <div className="choice-body">
              <strong>Pose Manually</strong>
              <span>
                Use 3D Shinai IK, footwork gizmos, and built-in Kendo stance presets directly on the canvas.
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
