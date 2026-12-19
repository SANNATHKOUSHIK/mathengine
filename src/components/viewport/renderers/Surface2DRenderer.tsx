import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import {
  useWorkstationStore,
  type SceneObject,
} from '../../../store/useWorkstationStore';
import { KatexFormula } from '../../math/KatexFormula';

interface Surface2DRendererProps {
  object: SceneObject;
  isSelected: boolean;
}

export function Surface2DRenderer({
  object,
  isSelected,
}: Surface2DRendererProps) {
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const [hovered, setHovered] = useState(false);

  const entry = mathGraph.entriesByObjectId[object.id];

  const surfaceGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    if (!entry || entry.error || !entry.evaluateScalar) {
      return geom;
    }

    const res = 50;
    const min = -5;
    const max = 5;
    const step = (max - min) / res;
    const isZHeight = entry.mode === 'explicit_2d_z';

    const positions = new Float32Array((res + 1) * (res + 1) * 3);
    const validGrid = new Uint8Array((res + 1) * (res + 1));

    for (let j = 0; j <= res; j++) {
      const v2 = min + j * step;
      for (let i = 0; i <= res; i++) {
        const u = min + i * step;
        const idx = j * (res + 1) + i;
        let outVal = NaN;
        try {
          outVal = isZHeight
            ? entry.evaluateScalar({ x: u, y: v2 })
            : entry.evaluateScalar({ x: u, z: v2 });
        } catch {
          outVal = NaN;
        }

        if (Number.isFinite(outVal) && Math.abs(outVal) <= 30) {
          validGrid[idx] = 1;
          if (isZHeight) {
            positions[idx * 3] = u;
            positions[idx * 3 + 1] = v2;
            positions[idx * 3 + 2] = outVal;
          } else {
            positions[idx * 3] = u;
            positions[idx * 3 + 1] = outVal;
            positions[idx * 3 + 2] = v2;
          }
        } else {
          validGrid[idx] = 0;
          positions[idx * 3] = u;
          positions[idx * 3 + 1] = 0;
          positions[idx * 3 + 2] = v2;
        }
      }
    }

    const indices: number[] = [];
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const a = j * (res + 1) + i;
        const b = a + 1;
        const c = (j + 1) * (res + 1) + i;
        const d = c + 1;

        if (validGrid[a] && validGrid[b] && validGrid[c]) {
          indices.push(a, c, b);
        }
        if (validGrid[b] && validGrid[c] && validGrid[d]) {
          indices.push(b, c, d);
        }
      }
    }

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }, [entry]);

  useEffect(() => {
    return () => {
      surfaceGeometry.dispose();
    };
  }, [surfaceGeometry]);

  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh geometry={surfaceGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          color={object.geometry.color}
          wireframe={object.geometry.wireframe}
          side={THREE.DoubleSide}
          roughness={0.38}
          metalness={0.12}
          emissive={hovered || isSelected ? object.geometry.color : '#000000'}
          emissiveIntensity={hovered ? 0.25 : isSelected ? 0.12 : 0}
        />
      </mesh>

      {hovered && (
        <Html position={[0, 1.5, 0]} center distanceFactor={14}>
          <div className="pointer-events-none rounded border border-slate-700 bg-slate-950/90 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-lg backdrop-blur">
            <div className="font-semibold text-purple-300">{object.name}</div>
            <KatexFormula equation={object.geometry.equation} className="text-[11px]" />
          </div>
        </Html>
      )}
    </group>
  );
}
