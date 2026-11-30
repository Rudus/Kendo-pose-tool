import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Line, Text } from '@react-three/drei';
import { DojoGuideSettings, FootprintStamp } from '../../types/kendo';

interface DojoGuidesProps {
  settings: DojoGuideSettings;
  footprints: FootprintStamp[];
  isExporting: boolean;
}

/**
 * Renders Dojo spatial helpers on the floor (Y = 0):
 * - Studio edit grid (hidden on export unless exportGuides is checked)
 * - Seichusen / Enbu-sen Centerline (essential for explaining off-line stepping like Hiraki-ashi!)
 * - Maai distance ticks (Chika-ma, Issoku-itto-no-maai, To-ma)
 * - Stamped left/right footprints showing starting vs ending footwork
 */
export const DojoGuides: React.FC<DojoGuidesProps> = ({
  settings,
  footprints,
  isExporting,
}) => {
  const hideGuidesNow = isExporting && !settings.exportGuides;

  const footOutlinePoints = useMemo<[number, number, number][]>(() => {
    // Realistic bare-foot outline in local XZ (ankle at [0,0], toes towards +Z)
    return [
      [-0.042, 0.003, -0.05],
      [0.042, 0.003, -0.05],
      [0.050, 0.003, 0.08],
      [0.046, 0.003, 0.18],
      [0.015, 0.003, 0.21],
      [-0.032, 0.003, 0.195],
      [-0.046, 0.003, 0.09],
      [-0.042, 0.003, -0.05],
    ];
  }, []);

  return (
    <group>
      {/* Subtle Studio Grid (never exported unless user explicitly enables exportGuides) */}
      {settings.showGridInEdit && !isExporting && (
        <gridHelper args={[8, 16, '#cbd5e1', '#e2e8f0']} position={[0, -0.002, 0]} />
      )}

      {/* Optional subtle ground horizon baseline for side-profile textbook panels */}
      {settings.showFloorHorizon && (
        <Line
          points={[
            [-3.2, 0.001, 0],
            [3.2, 0.001, 0],
          ]}
          color="#94a3b8"
          lineWidth={1.2}
          dashed
          dashSize={0.05}
          gapSize={0.04}
        />
      )}

      {!hideGuidesNow && settings.showCenterline && (
        <group>
          {/* Enbu-sen / Centerline along X axis connecting Motodachi & Kakarite */}
          <Line
            points={[
              [-2.8, 0.002, 0],
              [2.8, 0.002, 0],
            ]}
            color="#334155"
            lineWidth={1.6}
            dashed
            dashSize={0.08}
            gapSize={0.05}
          />
          {/* Center cross mark at X = 0 */}
          <Line
            points={[
              [0, 0.002, -0.35],
              [0, 0.002, 0.35],
            ]}
            color="#334155"
            lineWidth={1.6}
          />
        </group>
      )}

      {!hideGuidesNow && settings.showMaaiMarkers && (
        <group>
          {/* Issoku-itto-no-maai starting lines (~ ±1.18m from center) */}
          {[-1.18, 1.18].map((xPos, idx) => (
            <group key={idx} position={[xPos, 0.002, 0]}>
              <Line
                points={[
                  [0, 0, -0.45],
                  [0, 0, 0.45],
                ]}
                color="#0f172a"
                lineWidth={1.8}
              />
              {!isExporting && (
                <Text
                  position={[0, 0.01, 0.56]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  fontSize={0.075}
                  color="#475569"
                  anchorX="center"
                  anchorY="middle"
                >
                  Issoku-itto
                </Text>
              )}
            </group>
          ))}

          {/* Chika-ma (~ ±0.78m) & To-ma (~ ±1.55m) subtle ticks */}
          {[-1.55, -0.78, 0.78, 1.55].map((xPos, idx) => (
            <Line
              key={idx}
              points={[
                [xPos, 0.002, -0.22],
                [xPos, 0.002, 0.22],
              ]}
              color="#64748b"
              lineWidth={1.2}
              dashed
              dashSize={0.04}
              gapSize={0.03}
            />
          ))}
        </group>
      )}

      {/* Stamped Footprints on the floor (always visible when stamped so footwork drills export cleanly!) */}
      {footprints.map((fp) => (
        <group
          key={fp.id}
          position={[fp.position[0], 0.003, fp.position[1]]}
          rotation={[0, fp.rotationY, 0]}
          scale={[fp.side === 'L' ? 1 : -1, 1, 1]}
        >
          <Line
            points={footOutlinePoints}
            color={fp.roleStyle === 'motodachi_black' ? '#0f172a' : '#334155'}
            lineWidth={2}
            dashed={fp.dashed}
            dashSize={0.025}
            gapSize={0.02}
          />
          <Text
            position={[0, 0.004, 0.06]}
            rotation={[-Math.PI / 2, 0, fp.side === 'L' ? 0 : Math.PI]}
            fontSize={0.055}
            color="#0f172a"
            anchorX="center"
            anchorY="middle"
          >
            {fp.side}
          </Text>
        </group>
      ))}
    </group>
  );
};
