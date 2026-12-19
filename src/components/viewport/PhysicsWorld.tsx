import type { ReactNode } from 'react';
import { Physics } from '@react-three/rapier';
import { useWorkstationStore } from '../../store/useWorkstationStore';

interface PhysicsWorldProps {
  children: ReactNode;
}

export function PhysicsWorld({ children }: PhysicsWorldProps) {
  const gRaw = useWorkstationStore((s) => s.parameterScope.g);
  const isPlaying = useWorkstationStore((s) => s.isPlaying);
  const simResetKey = useWorkstationStore((s) => s.simResetKey);

  const g = typeof gRaw === 'number' && Number.isFinite(gRaw) ? gRaw : 9.81;

  return (
    <Physics
      key={simResetKey}
      gravity={[0, -g, 0]}
      paused={!isPlaying}
      timeStep="vary"
    >
      {children}
    </Physics>
  );
}
