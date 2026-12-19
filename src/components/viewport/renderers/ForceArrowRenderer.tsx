import { useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import type { ForceVector } from '../../../store/useWorkstationStore';

interface SingleArrowProps {
  direction: [number, number, number];
  color: string;
  label?: string;
  scaleFactor?: number;
}

function VectorArrow({
  direction,
  color,
  label,
  scaleFactor = 0.14,
}: SingleArrowProps) {
  const vec = useMemo(
    () => new THREE.Vector3(direction[0], direction[1], direction[2]),
    [direction[0], direction[1], direction[2]],
  );
  const rawMag = vec.length();

  const arrowTransform = useMemo(() => {
    if (rawMag < 1e-4) return null;
    const visualLength = Math.max(0.55, Math.min(4.2, rawMag * scaleFactor));
    const dir = vec.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir,
    );
    const headLen = Math.min(0.32, visualLength * 0.28);
    const shaftLen = Math.max(0.15, visualLength - headLen);
    return { quat, shaftLen, headLen, visualLength };
  }, [rawMag, scaleFactor, vec]);

  if (!arrowTransform) return null;

  const { quat, shaftLen, headLen, visualLength } = arrowTransform;

  return (
    <group quaternion={quat}>
      {/* Shaft */}
      <mesh position={[0, shaftLen / 2, 0]}>
        <cylinderGeometry args={[0.032, 0.032, shaftLen, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* Cone Tip */}
      <mesh position={[0, shaftLen + headLen / 2, 0]}>
        <coneGeometry args={[0.09, headLen, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {label && (
        <Html position={[0, visualLength + 0.22, 0]} center distanceFactor={14}>
          <div
            className="pointer-events-none rounded bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap shadow ring-1 ring-slate-700/80"
            style={{ color }}
          >
            {label}
          </div>
        </Html>
      )}
    </group>
  );
}

interface ForceArrowRendererProps {
  mass: number;
  gravity: number;
  bodyType: 'dynamic' | 'fixed' | 'kinematic';
  velocity: [number, number, number];
  forces: ForceVector[];
}

export function ForceArrowRenderer({
  mass,
  gravity,
  bodyType,
  velocity,
  forces,
}: ForceArrowRendererProps) {
  const showGravity = bodyType === 'dynamic' && mass > 0 && Math.abs(gravity) > 0.01;
  const speed = Math.hypot(velocity[0], velocity[1], velocity[2]);

  return (
    <group>
      {/* Gravity Force: mg */}
      {showGravity && (
        <VectorArrow
          direction={[0, -mass * gravity, 0]}
          color="#ef4444"
          label={`mg (${(mass * gravity).toFixed(1)}N)`}
          scaleFactor={0.08}
        />
      )}

      {/* Velocity Vector: v */}
      {speed > 0.05 && (
        <VectorArrow
          direction={velocity}
          color="#22c55e"
          label={`v (${speed.toFixed(1)}m/s)`}
          scaleFactor={0.22}
        />
      )}

      {/* Custom Applied Forces */}
      {forces.map((f) => {
        const mag = Math.hypot(f.vector[0], f.vector[1], f.vector[2]);
        if (mag < 0.01) return null;
        return (
          <VectorArrow
            key={f.id}
            direction={f.vector}
            color={f.color}
            label={`${f.name} (${mag.toFixed(1)}N)`}
            scaleFactor={0.14}
          />
        );
      })}
    </group>
  );
}
