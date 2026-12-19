import { useMemo, useState } from 'react';
import { Html, Line } from '@react-three/drei';
import {
  useWorkstationStore,
  type SceneObject,
} from '../../../store/useWorkstationStore';
import type { CompiledMathEntry } from '../../../utils/mathDependencyGraph';
import { KatexFormula } from '../../math/KatexFormula';

interface Curve1DRendererProps {
  object: SceneObject;
  isSelected: boolean;
}

function sampleEntrySegments(
  entry: CompiledMathEntry | undefined,
  modeOverride?: '1d' | 'parametric',
): [number, number, number][][] {
  if (!entry || entry.error) return [];

  const segments: [number, number, number][][] = [];
  let current: [number, number, number][] = [];

  const isParametric =
    modeOverride === 'parametric' ||
    entry.mode === 'parametric' ||
    entry.mode === 'particle';

  if (isParametric && entry.evaluateVector) {
    const steps = 260;
    const sMax = Math.PI * 6;
    const varName = entry.mode === 'particle' ? 't' : 's';

    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * sMax;
      try {
        const [x, y, z] = entry.evaluateVector({ [varName]: s });
        const valid =
          Number.isFinite(x) &&
          Number.isFinite(y) &&
          Number.isFinite(z) &&
          Math.abs(x) < 60 &&
          Math.abs(y) < 60 &&
          Math.abs(z) < 60;

        if (!valid) {
          if (current.length >= 2) segments.push(current);
          current = [];
          continue;
        }
        current.push([x, y, z]);
      } catch {
        if (current.length >= 2) segments.push(current);
        current = [];
      }
    }
    if (current.length >= 2) segments.push(current);
    return segments;
  }

  if (entry.evaluateScalar) {
    const steps = 240;
    const xMin = -8;
    const xMax = 8;
    let prevY: number | null = null;

    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      try {
        const y = entry.evaluateScalar({ x });
        const valid = Number.isFinite(y) && Math.abs(y) <= 30;
        const jump = prevY !== null && Math.abs(y - prevY) > 10;

        if (!valid || jump) {
          if (current.length >= 2) segments.push(current);
          current = [];
          prevY = valid ? y : null;
          if (valid) current.push([x, y, 0]);
          continue;
        }

        current.push([x, y, 0]);
        prevY = y;
      } catch {
        if (current.length >= 2) segments.push(current);
        current = [];
        prevY = null;
      }
    }
    if (current.length >= 2) segments.push(current);
  }

  return segments;
}

export function Curve1DRenderer({ object, isSelected }: Curve1DRendererProps) {
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const [hovered, setHovered] = useState(false);

  const entry = mathGraph.entriesByObjectId[object.id];
  const segments = useMemo(() => sampleEntrySegments(entry), [entry]);

  const derivedSegments = useMemo(() => {
    return object.derived
      .filter((d) => d.visible)
      .map((d) => {
        const dEntry = mathGraph.entriesByDerivedId[d.id];
        return {
          id: d.id,
          label: d.label,
          segments: sampleEntrySegments(dEntry),
        };
      });
  }, [object.derived, mathGraph.entriesByDerivedId]);

  const anchorPoint = useMemo<[number, number, number]>(() => {
    const firstSeg = segments[0];
    if (!firstSeg || firstSeg.length === 0) return [0, 0, 0];
    return firstSeg[Math.floor(firstSeg.length / 2)];
  }, [segments]);

  const lineWidth = hovered || isSelected ? 4 : 2.5;
  const displayColor = hovered ? '#facc15' : object.geometry.color;

  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {segments.map((pts, idx) => (
        <Line
          key={`seg_${idx}`}
          points={pts}
          color={displayColor}
          lineWidth={lineWidth}
        />
      ))}

      {/* Derived overlay curves (derivatives, tangent lines) */}
      {derivedSegments.map((der, dIdx) =>
        der.segments.map((pts, sIdx) => (
          <Line
            key={`der_${der.id}_${sIdx}`}
            points={pts}
            color={dIdx % 2 === 0 ? '#a855f7' : '#f59e0b'}
            lineWidth={2}
            dashed
            dashSize={0.25}
            gapSize={0.12}
          />
        )),
      )}

      {/* Subtle anchor handle so curve is easy to pick & pivot */}
      <mesh position={anchorPoint}>
        <sphereGeometry args={[0.16, 12, 12]} />
        <meshStandardMaterial
          color={displayColor}
          transparent
          opacity={hovered || isSelected ? 0.8 : 0.35}
        />
      </mesh>

      {hovered && (
        <Html position={anchorPoint} center distanceFactor={14}>
          <div className="pointer-events-none rounded border border-slate-700 bg-slate-950/90 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-lg backdrop-blur">
            <div className="font-semibold text-sky-300">{object.name}</div>
            <KatexFormula equation={object.geometry.equation} className="text-[11px]" />
          </div>
        </Html>
      )}
    </group>
  );
}
