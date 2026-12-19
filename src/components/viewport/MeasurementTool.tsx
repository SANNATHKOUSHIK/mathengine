import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  useWorkstationStore,
  type MeasurementItem,
  type MeasurementPoint,
  type SceneObject,
} from '../../store/useWorkstationStore';
import { getLiveObjectWorldPosition } from '../../utils/liveTransforms';

function resolvePoint(
  mp: MeasurementPoint,
  objectsById: Map<string, SceneObject>,
): [number, number, number] {
  if (mp.objectId) {
    const live = getLiveObjectWorldPosition(mp.objectId);
    const base =
      live ?? objectsById.get(mp.objectId)?.transform.position ?? mp.point;
    const off = mp.localOffset ?? [0, 0, 0];
    return [base[0] + off[0], base[1] + off[1], base[2] + off[2]];
  }
  return mp.point;
}

function LiveMeasurementLine({
  item,
  objectsById,
}: {
  item: MeasurementItem;
  objectsById: Map<string, SceneObject>;
}) {
  const markerARef = useRef<THREE.Mesh>(null);
  const markerBRef = useRef<THREE.Mesh>(null);
  const midpointRef = useRef<THREE.Group>(null);
  const distSpanRef = useRef<HTMLSpanElement>(null);
  const deltaSpanRef = useRef<HTMLSpanElement>(null);

  const lineObj = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(6), 3),
    );
    const mat = new THREE.LineDashedMaterial({
      color: '#22d3ee',
      dashSize: 0.25,
      gapSize: 0.14,
    });
    return new THREE.Line(geom, mat);
  }, []);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineObj]);

  useFrame(() => {
    const pA = resolvePoint(item.a, objectsById);
    const pB = resolvePoint(item.b, objectsById);

    if (markerARef.current) markerARef.current.position.set(pA[0], pA[1], pA[2]);
    if (markerBRef.current) markerBRef.current.position.set(pB[0], pB[1], pB[2]);

    const attr = lineObj.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    attr.setXYZ(0, pA[0], pA[1], pA[2]);
    attr.setXYZ(1, pB[0], pB[1], pB[2]);
    attr.needsUpdate = true;
    lineObj.computeLineDistances();

    const dx = pB[0] - pA[0];
    const dy = pB[1] - pA[1];
    const dz = pB[2] - pA[2];
    const dist = Math.hypot(dx, dy, dz);

    if (midpointRef.current) {
      midpointRef.current.position.set(
        (pA[0] + pB[0]) / 2,
        (pA[1] + pB[1]) / 2 + 0.28,
        (pA[2] + pB[2]) / 2,
      );
    }

    if (distSpanRef.current) {
      distSpanRef.current.textContent = `d = ${dist.toFixed(3)} m`;
    }
    if (deltaSpanRef.current) {
      deltaSpanRef.current.textContent = `Δ(${dx.toFixed(2)}, ${dy.toFixed(2)}, ${dz.toFixed(2)})`;
    }
  });

  const initA = resolvePoint(item.a, objectsById);
  const initB = resolvePoint(item.b, objectsById);
  const initMid: [number, number, number] = [
    (initA[0] + initB[0]) / 2,
    (initA[1] + initB[1]) / 2 + 0.28,
    (initA[2] + initB[2]) / 2,
  ];

  return (
    <group>
      <mesh ref={markerARef} position={initA}>
        <sphereGeometry args={[0.09, 14, 14]} />
        <meshBasicMaterial color="#22d3ee" depthTest={false} />
      </mesh>
      <mesh ref={markerBRef} position={initB}>
        <sphereGeometry args={[0.09, 14, 14]} />
        <meshBasicMaterial color="#22d3ee" depthTest={false} />
      </mesh>
      <primitive object={lineObj} />
      <group ref={midpointRef} position={initMid}>
        <Html center distanceFactor={14}>
          <div className="pointer-events-none flex flex-col items-center rounded border border-cyan-500/50 bg-slate-950/90 px-2 py-0.5 text-center whitespace-nowrap shadow-lg backdrop-blur">
            <span
              ref={distSpanRef}
              className="font-mono text-[11px] font-semibold text-cyan-300"
            >
              d = 0.000 m
            </span>
            <span
              ref={deltaSpanRef}
              className="font-mono text-[9px] text-slate-400"
            >
              Δ(0.00, 0.00, 0.00)
            </span>
          </div>
        </Html>
      </group>
    </group>
  );
}

export function MeasurementTool() {
  const measurements = useWorkstationStore((s) => s.measurements);
  const pendingMeasureStart = useWorkstationStore((s) => s.pendingMeasureStart);
  const measureMode = useWorkstationStore((s) => s.measureMode);
  const addMeasurePoint = useWorkstationStore((s) => s.addMeasurePoint);
  const objects = useWorkstationStore((s) => s.objects);

  const objectsById = useMemo(
    () => new Map(objects.map((o) => [o.id, o])),
    [objects],
  );

  const pendingPos = pendingMeasureStart
    ? resolvePoint(pendingMeasureStart, objectsById)
    : null;

  return (
    <group>
      {/* Invisible ground plane catcher when Measure mode is active */}
      {measureMode && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.001, 0]}
          onClick={(e) => {
            e.stopPropagation();
            addMeasurePoint({
              point: [e.point.x, e.point.y, e.point.z],
            });
          }}
        >
          <planeGeometry args={[400, 400]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {/* Pending Point A indicator */}
      {pendingPos && (
        <mesh position={pendingPos}>
          <sphereGeometry args={[0.11, 16, 16]} />
          <meshBasicMaterial color="#facc15" depthTest={false} />
        </mesh>
      )}

      {/* Completed live-updating measurement lines */}
      {measurements.map((item) => (
        <LiveMeasurementLine
          key={item.id}
          item={item}
          objectsById={objectsById}
        />
      ))}
    </group>
  );
}
