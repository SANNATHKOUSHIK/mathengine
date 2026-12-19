import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  GizmoHelper,
  GizmoViewport,
  Grid,
  Line,
  OrbitControls,
} from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useWorkstationStore } from '../../store/useWorkstationStore';
import { SceneObjectNode } from './SceneObjectNode';
import { PhysicsWorld } from './PhysicsWorld';
import { ExportBridge } from './ExportBridge';
import { MeasurementTool } from './MeasurementTool';
import { ErrorBoundary } from '../ui/ErrorBoundary';

function CameraController() {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cameraRequest = useWorkstationStore((s) => s.cameraRequest);
  const { camera } = useThree();

  const animatingRef = useRef(false);
  const desiredPosRef = useRef(new THREE.Vector3(12, 10, 12));
  const desiredTargetRef = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    if (!cameraRequest) return;
    const controls = controlsRef.current;
    const currentTarget = controls
      ? controls.target.clone()
      : new THREE.Vector3(0, 0, 0);
    const currentDist = Math.max(
      1.5,
      camera.position.distanceTo(currentTarget),
    );

    let dir = new THREE.Vector3(1, 0.833, 1).normalize();

    if (cameraRequest.to2D === true) {
      dir = new THREE.Vector3(0, 0, 1);
    } else if (cameraRequest.to2D === false) {
      dir = new THREE.Vector3(1, 0.833, 1).normalize();
    } else if (cameraRequest.preset === 'front') {
      dir = new THREE.Vector3(0, 0, 1);
    } else if (cameraRequest.preset === 'top') {
      dir = new THREE.Vector3(0, 1, 0.001).normalize();
    } else if (cameraRequest.preset === 'right') {
      dir = new THREE.Vector3(1, 0, 0);
    } else if (cameraRequest.preset === 'iso') {
      dir = new THREE.Vector3(1, 0.833, 1).normalize();
    }

    desiredTargetRef.current.copy(currentTarget);
    desiredPosRef.current.copy(currentTarget).addScaledVector(dir, currentDist);
    animatingRef.current = true;
  }, [cameraRequest, camera]);

  useFrame((_, delta) => {
    if (!animatingRef.current) return;
    const controls = controlsRef.current;
    const alpha = 1 - Math.exp(-10 * Math.min(delta, 0.1));

    camera.position.lerp(desiredPosRef.current, alpha);
    if (controls) {
      controls.target.lerp(desiredTargetRef.current, alpha);
      controls.update();
    }

    if (camera.position.distanceTo(desiredPosRef.current) < 0.02) {
      camera.position.copy(desiredPosRef.current);
      if (controls) {
        controls.target.copy(desiredTargetRef.current);
        controls.update();
      }
      animatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxDistance={5000}
      minDistance={0.1}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

function SimulationClockDriver() {
  const isPlaying = useWorkstationStore((s) => s.isPlaying);
  const advanceGlobalTime = useWorkstationStore((s) => s.advanceGlobalTime);

  useFrame((_, delta) => {
    if (isPlaying) {
      advanceGlobalTime(Math.min(delta, 0.05));
    }
  });

  return null;
}

function CameraFovSync({ fov }: { fov: number }) {
  const { camera } = useThree();
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, [camera, fov]);
  return null;
}

function WorldAxes() {
  return (
    <group>
      <Line
        points={[
          [0, 0.002, 0],
          [10, 0.002, 0],
        ]}
        color="#ef4444"
        lineWidth={1.6}
      />
      <Line
        points={[
          [0, 0, 0],
          [0, 10, 0],
        ]}
        color="#22c55e"
        lineWidth={1.6}
      />
      <Line
        points={[
          [0, 0.002, 0],
          [0, 0.002, 10],
        ]}
        color="#3b82f6"
        lineWidth={1.6}
      />
    </group>
  );
}

export function ViewportCanvas() {
  const objects = useWorkstationStore((s) => s.objects);
  const showGrid = useWorkstationStore((s) => s.showGrid);
  const showAxes = useWorkstationStore((s) => s.showAxes);
  const selectObject = useWorkstationStore((s) => s.selectObject);
  const measureMode = useWorkstationStore((s) => s.measureMode);
  const pendingMeasureStart = useWorkstationStore((s) => s.pendingMeasureStart);
  const setMeasureMode = useWorkstationStore((s) => s.setMeasureMode);
  const preferences = useWorkstationStore((s) => s.preferences);

  const themePalette =
    preferences.theme === 'obsidian'
      ? { bg: '#070709', cell: '#18181b', section: '#27272a', hemiGround: '#111114' }
      : preferences.theme === 'slate'
        ? { bg: '#0f172a', cell: '#1e293b', section: '#334155', hemiGround: '#1e293b' }
        : { bg: '#121215', cell: '#27272a', section: '#3f3f46', hemiGround: '#18181b' };

  return (
    <div className="relative h-full w-full flex-1 bg-[var(--cad-viewport)]">
      {measureMode && (
        <div className="pointer-events-auto absolute top-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-cyan-500/50 bg-zinc-950/90 px-3 py-1 text-xs text-cyan-200 shadow-lg backdrop-blur">
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
          <span>
            {pendingMeasureStart
              ? 'Measure Mode: Click Point B or second object'
              : 'Measure Mode: Click Point A or first object'}
          </span>
          <button
            type="button"
            onClick={() => setMeasureMode(false)}
            className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:bg-zinc-700 hover:text-white"
          >
            Esc
          </button>
        </div>
      )}

      <ErrorBoundary fallbackTitle="3D Viewport Render Error">
        <Canvas
          shadows
          dpr={preferences.highDpiViewport ? [1, 2] : 1}
          camera={{
            position: [12, 10, 12],
            fov: preferences.cameraFov,
            near: 0.1,
            far: 5000,
          }}
          onPointerMissed={() => {
            if (!measureMode) selectObject(null);
          }}
        >
          <color attach="background" args={[themePalette.bg]} />
          <fog attach="fog" args={[themePalette.bg, 150, 2500]} />

          {/* Lighting */}
          <ambientLight intensity={0.55} />
          <hemisphereLight args={['#d4d4d8', themePalette.hemiGround, 0.45]} />
          <directionalLight
            position={[14, 22, 12]}
            intensity={1.35}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-near={0.5}
            shadow-camera-far={100}
            shadow-camera-left={-20}
            shadow-camera-right={20}
            shadow-camera-top={20}
            shadow-camera-bottom={-20}
          />

          {/* Infinite CAD Grid & Axes */}
          {showGrid && (
            <Grid
              infiniteGrid
              position={[0, -0.002, 0]}
              cellSize={1}
              cellThickness={0.55}
              cellColor={themePalette.cell}
              sectionSize={5}
              sectionThickness={1.1}
              sectionColor={themePalette.section}
              fadeDistance={180}
              fadeStrength={2.2}
            />
          )}
          {showAxes && <WorldAxes />}

          {/* Scene Objects wrapped in Rapier PhysicsWorld */}
          <PhysicsWorld>
            {objects.map((obj) => (
              <SceneObjectNode key={obj.id} object={obj} />
            ))}
          </PhysicsWorld>

          {/* Interactive 3D Measurement Lines */}
          <MeasurementTool />

          {/* OrbitControls, Clock, FOV Sync, and Media ExportBridge */}
          <CameraController />
          <CameraFovSync fov={preferences.cameraFov} />
          <SimulationClockDriver />
          <ExportBridge />

          {/* Fusion-style ViewCube / GizmoHelper */}
          <GizmoHelper alignment="bottom-right" margin={[72, 72]}>
            <GizmoViewport
              axisColors={['#ef4444', '#22c55e', '#3b82f6']}
              labelColor="#f8fafc"
            />
          </GizmoHelper>
        </Canvas>
      </ErrorBoundary>
    </div>
  );
}
