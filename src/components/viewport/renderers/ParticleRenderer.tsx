import { useEffect, useMemo, useState } from 'react';
import { Html, Line } from '@react-three/drei';
import {
  useWorkstationStore,
  type SceneObject,
} from '../../../store/useWorkstationStore';
import { setLiveObjectWorldPosition } from '../../../utils/liveTransforms';
import { formatNumeric } from '../../../utils/mathEval';

interface ParticleRendererProps {
  object: SceneObject;
  isSelected: boolean;
}

export function ParticleRenderer({
  object,
  isSelected,
}: ParticleRendererProps) {
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const globalTime = useWorkstationStore((s) => s.globalTime);
  const maxTime = useWorkstationStore((s) => s.maxTime);
  const [hovered, setHovered] = useState(false);

  const entry = mathGraph.entriesByObjectId[object.id];
  const radius = object.geometry.dimensions?.radius ?? 0.25;

  const fullTrail = useMemo(() => {
    if (!entry || entry.error || !entry.evaluateVector) return [];
    const pts: [number, number, number][] = [];
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * maxTime;
      try {
        const [x, y, z] = entry.evaluateVector({ t });
        if (
          Number.isFinite(x) &&
          Number.isFinite(y) &&
          Number.isFinite(z) &&
          Math.abs(x) < 60 &&
          Math.abs(y) < 60 &&
          Math.abs(z) < 60
        ) {
          pts.push([x, y, z]);
        }
      } catch {
        // Skip invalid sample
      }
    }
    return pts;
  }, [entry, maxTime]);

  const elapsedTrail = useMemo(() => {
    if (!entry || entry.error || !entry.evaluateVector || globalTime <= 0.01) {
      return [];
    }
    const pts: [number, number, number][] = [];
    const steps = Math.max(8, Math.ceil((globalTime / maxTime) * 140));
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * globalTime;
      try {
        const [x, y, z] = entry.evaluateVector({ t });
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          pts.push([x, y, z]);
        }
      } catch {
        // Skip
      }
    }
    return pts;
  }, [entry, globalTime, maxTime]);

  const currentPos = useMemo<[number, number, number]>(() => {
    if (!entry || entry.error || !entry.evaluateVector) return [0, 0, 0];
    try {
      const [x, y, z] = entry.evaluateVector({ t: globalTime });
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        return [x, y, z];
      }
    } catch {
      // Fallback
    }
    return [0, 0, 0];
  }, [entry, globalTime]);

  useEffect(() => {
    const [px, py, pz] = object.transform.position;
    setLiveObjectWorldPosition(object.id, [
      px + currentPos[0],
      py + currentPos[1],
      pz + currentPos[2],
    ]);
  }, [
    object.id,
    object.transform.position[0],
    object.transform.position[1],
    object.transform.position[2],
    currentPos[0],
    currentPos[1],
    currentPos[2],
  ]);

  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Full trajectory guide */}
      {fullTrail.length >= 2 && (
        <Line
          points={fullTrail}
          color={object.geometry.color}
          lineWidth={1.2}
          transparent
          opacity={0.35}
          dashed
          dashSize={0.25}
          gapSize={0.18}
        />
      )}

      {/* Active elapsed trail */}
      {elapsedTrail.length >= 2 && (
        <Line
          points={elapsedTrail}
          color={object.geometry.color}
          lineWidth={2.6}
        />
      )}

      {/* Time-driven particle sphere */}
      <mesh position={currentPos} castShadow>
        <sphereGeometry args={[radius, 24, 24]} />
        <meshStandardMaterial
          color={object.geometry.color}
          emissive={object.geometry.color}
          emissiveIntensity={hovered || isSelected ? 0.7 : 0.4}
          roughness={0.25}
        />
      </mesh>

      {hovered && (
        <Html position={currentPos} center distanceFactor={14}>
          <div className="pointer-events-none rounded border border-slate-700 bg-slate-950/90 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-lg backdrop-blur">
            <div className="font-semibold text-amber-300">{object.name}</div>
            <div className="font-mono text-[10px] text-slate-300">
              t={formatNumeric(globalTime, 2)}s → ({formatNumeric(currentPos[0], 2)},{' '}
              {formatNumeric(currentPos[1], 2)}, {formatNumeric(currentPos[2], 2)})
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
