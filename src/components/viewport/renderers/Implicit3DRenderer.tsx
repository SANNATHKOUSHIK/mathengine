import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import {
  useWorkstationStore,
  type SceneObject,
} from '../../../store/useWorkstationStore';
import { buildImplicitIsosurface } from '../../../utils/marchingCubes';
import { KatexFormula } from '../../math/KatexFormula';

interface Implicit3DRendererProps {
  object: SceneObject;
  isSelected: boolean;
}

export function Implicit3DRenderer({
  object,
  isSelected,
}: Implicit3DRendererProps) {
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const [hovered, setHovered] = useState(false);

  const entry = mathGraph.entriesByObjectId[object.id];

  const isoGeometry = useMemo(() => {
    if (!entry || entry.error || !entry.evaluateScalar) {
      return new THREE.BufferGeometry();
    }
    return buildImplicitIsosurface(entry.evaluateScalar, 4.5, 28);
  }, [entry]);

  useEffect(() => {
    return () => {
      isoGeometry.dispose();
    };
  }, [isoGeometry]);

  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh geometry={isoGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          color={object.geometry.color}
          wireframe={object.geometry.wireframe}
          side={THREE.DoubleSide}
          roughness={0.35}
          metalness={0.15}
          transparent
          opacity={object.geometry.wireframe ? 1 : 0.85}
          emissive={hovered || isSelected ? object.geometry.color : '#000000'}
          emissiveIntensity={hovered ? 0.28 : isSelected ? 0.14 : 0}
        />
      </mesh>

      {hovered && (
        <Html position={[0, 1.8, 0]} center distanceFactor={14}>
          <div className="pointer-events-none rounded border border-slate-700 bg-slate-950/90 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-lg backdrop-blur">
            <div className="font-semibold text-pink-300">{object.name}</div>
            <KatexFormula equation={object.geometry.equation} className="text-[11px]" />
          </div>
        </Html>
      )}
    </group>
  );
}
