import React from 'react';
import { CopyPlus, Plus, Ghost, Trash2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';

export const StepStrip: React.FC = () => {
  const frames = useStudioStore((s) => s.frames);
  const currentFrameIndex = useStudioStore((s) => s.currentFrameIndex);
  const selectFrame = useStudioStore((s) => s.selectFrame);
  const duplicateCurrentFrame = useStudioStore((s) => s.duplicateCurrentFrame);
  const addBlankFrame = useStudioStore((s) => s.addBlankFrame);
  const deleteFrame = useStudioStore((s) => s.deleteFrame);
  const renameFrame = useStudioStore((s) => s.renameFrame);
  const toggleFrameGhost = useStudioStore((s) => s.toggleFrameGhost);

  return (
    <footer className="step-strip">
      <div className="step-strip-label">
        <strong>Sequence Steps</strong>
        <span>Build 1 → 2 → 3 → 4 panels</span>
      </div>

      <div className="step-cards-scroll">
        {frames.map((frame, idx) => {
          const isCurrent = idx === currentFrameIndex;
          return (
            <div
              key={frame.id}
              className={`step-card ${isCurrent ? 'active' : ''}`}
              onClick={() => selectFrame(idx)}
            >
              <div className="step-card-top">
                <span className="step-num">{idx + 1}</span>
                <input
                  className="step-title-input"
                  value={frame.title}
                  onChange={(e) => renameFrame(idx, e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                />
                {frames.length > 1 && (
                  <button
                    className="btn-mini danger"
                    title="Delete Step"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFrame(idx);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              <div className="step-card-meta">
                <span>{frame.actors.length} Kenshi</span>
                {frame.annotations.length > 0 && (
                  <span>• {frame.annotations.length} notes</span>
                )}
                {idx > 0 && (
                  <button
                    className={`ghost-pill ${frame.showGhostPrevious ? 'active' : ''}`}
                    title="Toggle dashed Ghost trace of previous step (Onion-skin)"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFrameGhost(idx);
                    }}
                  >
                    <Ghost size={11} />
                    <span>Ghost</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="step-strip-actions">
        <button
          className="btn btn-secondary"
          onClick={duplicateCurrentFrame}
          title="Clone current step as next step so you only adjust the next movement phase"
        >
          <CopyPlus size={15} />
          <span>Duplicate as Step {frames.length + 1}</span>
        </button>
        <button
          className="btn btn-subtle"
          onClick={addBlankFrame}
          title="Add fresh Chudan-no-Kamae step"
        >
          <Plus size={15} />
          <span>Blank</span>
        </button>
      </div>
    </footer>
  );
};
