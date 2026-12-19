import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Line, TransformControls } from '@react-three/drei';
import {
  RigidBody,
  type RapierRigidBody,
  type RigidBodyAutoCollider,
  type RigidBodyTypeString,
} from '@react-three/rapier';
import {
  useWorkstationStore,
  type SceneObject,
} from '../../store/useWorkstationStore';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import {
  clearLiveObjectWorldPosition,
  getLiveObjectWorldPosition,
  setLiveObjectWorldPosition,
} from '../../utils/liveTransforms';
import { degToRad } from '../../utils/pivotMath';
import { Curve1DRenderer } from './renderers/Curve1DRenderer';
import { Surface2DRenderer } from './renderers/Surface2DRenderer';
import { Implicit3DRenderer } from './renderers/Implicit3DRenderer';
import { ParticleRenderer } from './renderers/ParticleRenderer';
import { ForceArrowRenderer } from './renderers/ForceArrowRenderer';

interface SceneObjectNodeProps {
  object: SceneObject;
}

function createRampGeometry(
  width: number,
  height: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
  });
  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

function PivotCrosshair({ active }: { active: boolean }) {
  const size = active ? 0.55 : 0.35;
  return (
    <group>
      <mesh renderOrder={999}>
        <octahedronGeometry args={[active ? 0.11 : 0.075, 0]} />
        <meshBasicMaterial
          color={active ? '#facc15' : '#fbbf24'}
          depthTest={false}
          transparent
          opacity={0.95}
        />
      </mesh>
      <Line
        points={[
          [-size, 0, 0],
          [size, 0, 0],
        ]}
        color="#ef4444"
        lineWidth={active ? 2 : 1.2}
        depthTest={false}
        renderOrder={999}
      />
      <Line
        points={[
          [0, -size, 0],
          [0, size, 0],
        ]}
        color="#22c55e"
        lineWidth={active ? 2 : 1.2}
        depthTest={false}
        renderOrder={999}
      />
      <Line
        points={[
          [0, 0, -size],
          [0, 0, size],
        ]}
        color="#3b82f6"
        lineWidth={active ? 2 : 1.2}
        depthTest={false}
        renderOrder={999}
      />
    </group>
  );
}

function getColliderMode(kind: SceneObject['geometry']['kind']): RigidBodyAutoCollider {
  switch (kind) {
    case 'primitive_sphere':
    case 'particle':
      return 'ball';
    case 'primitive_box':
    case 'primitive_plane':
      return 'cuboid';
    case 'primitive_ramp':
    default:
      return 'hull';
  }
}

function mapBodyType(bodyType: SceneObject['physics']['bodyType']): RigidBodyTypeString {
  if (bodyType === 'fixed') return 'fixed';
  if (bodyType === 'kinematic') return 'kinematicPosition';
  return 'dynamic';
}

export function SceneObjectNode({ object }: SceneObjectNodeProps) {
  const selectedObjectId = useWorkstationStore((s) => s.selectedObjectId);
  const transformMode = useWorkstationStore((s) => s.transformMode);
  const snapEnabled = useWorkstationStore((s) => s.snapEnabled);
  const snapTranslate = useWorkstationStore((s) => s.snapTranslate);
  const snapRotateDeg = useWorkstationStore((s) => s.snapRotateDeg);
  const snapScale = useWorkstationStore((s) => s.snapScale);
  const isPlaying = useWorkstationStore((s) => s.isPlaying);
  const showFBD = useWorkstationStore((s) => s.showFBD);
  const gRaw = useWorkstationStore((s) => s.parameterScope.g);

  const selectObject = useWorkstationStore((s) => s.selectObject);
  const updateObjectTransform = useWorkstationStore((s) => s.updateObjectTransform);
  const applyWorldPivotDrag = useWorkstationStore((s) => s.applyWorldPivotDrag);
  const beginTransaction = useWorkstationStore((s) => s.beginTransaction);
  const commitTransaction = useWorkstationStore((s) => s.commitTransaction);

  const [outerGroup, setOuterGroup] = useState<THREE.Group | null>(null);
  const [gizmoProxy, setGizmoProxy] = useState<THREE.Group | null>(null);
  const [pivotProxy, setPivotProxy] = useState<THREE.Group | null>(null);

  const rbRef = useRef<RapierRigidBody | null>(null);
  const fbdGroupRef = useRef<THREE.Group | null>(null);
  const isDraggingPivotRef = useRef(false);
  const isDraggingGizmoRef = useRef(false);
  const lastVelUpdateRef = useRef(0);
  const [liveVelocity, setLiveVelocity] = useState<[number, number, number]>(
    object.physics.initialVelocity,
  );

  const isSelected = selectedObjectId === object.id;
  const gravity = typeof gRaw === 'number' && Number.isFinite(gRaw) ? gRaw : 9.81;
  const { position, rotation, scale, pivot } = object.transform;
  const worldPivotPos: [number, number, number] = [
    position[0] + pivot[0],
    position[1] + pivot[1],
    position[2] + pivot[2],
  ];

  // Sync pivotProxy when not actively dragged
  useEffect(() => {
    if (pivotProxy && !isDraggingPivotRef.current) {
      pivotProxy.position.set(worldPivotPos[0], worldPivotPos[1], worldPivotPos[2]);
    }
  }, [pivotProxy, worldPivotPos[0], worldPivotPos[1], worldPivotPos[2]]);

  // Sync gizmoProxy for physics-enabled objects when not actively dragged
  useEffect(() => {
    if (gizmoProxy && !isDraggingGizmoRef.current) {
      gizmoProxy.position.set(worldPivotPos[0], worldPivotPos[1], worldPivotPos[2]);
      gizmoProxy.rotation.set(rotation[0], rotation[1], rotation[2]);
      gizmoProxy.scale.set(scale[0], scale[1], scale[2]);
    }
  }, [
    gizmoProxy,
    worldPivotPos[0],
    worldPivotPos[1],
    worldPivotPos[2],
    rotation[0],
    rotation[1],
    rotation[2],
    scale[0],
    scale[1],
    scale[2],
  ]);

  // Keep Rapier RigidBody synced with authored transform & initialVelocity when paused at t = 0
  useEffect(() => {
    const rb = rbRef.current;
    if (!rb || !object.physics.enabled || isPlaying) return;
    const t = useWorkstationStore.getState().globalTime;
    if (t > 0.001) return;

    rb.setTranslation(
      { x: worldPivotPos[0], y: worldPivotPos[1], z: worldPivotPos[2] },
      true,
    );
    const quat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rotation[0], rotation[1], rotation[2], 'XYZ'),
    );
    rb.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
    if (object.physics.bodyType === 'dynamic') {
      const [vx, vy, vz] = object.physics.initialVelocity;
      rb.setLinvel({ x: vx, y: vy, z: vz }, true);
      rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      setLiveVelocity([vx, vy, vz]);
    } else {
      setLiveVelocity([0, 0, 0]);
    }
  }, [
    object.physics.enabled,
    object.physics.bodyType,
    object.physics.initialVelocity[0],
    object.physics.initialVelocity[1],
    object.physics.initialVelocity[2],
    isPlaying,
    worldPivotPos[0],
    worldPivotPos[1],
    worldPivotPos[2],
    rotation[0],
    rotation[1],
    rotation[2],
  ]);

  // Per-frame Rapier force application, FBD tracking, live measurement registry, and telemetry sampling
  useEffect(() => {
    return () => clearLiveObjectWorldPosition(object.id);
  }, [object.id]);

  useFrame((state) => {
    if (!object.visible) return;
    if (!object.physics.enabled) {
      if (object.geometry.kind !== 'particle') {
        setLiveObjectWorldPosition(object.id, worldPivotPos);
      }
      return;
    }
    const rb = rbRef.current;
    if (!rb) return;

    const pos = rb.translation();
    setLiveObjectWorldPosition(object.id, [pos.x, pos.y, pos.z]);
    if (fbdGroupRef.current) {
      fbdGroupRef.current.position.set(pos.x, pos.y, pos.z);
    }

    if (!isPlaying) return;

    if (object.physics.bodyType === 'dynamic') {
      rb.resetForces(true);
      if (object.physics.forces.length > 0) {
        let fx = 0;
        let fy = 0;
        let fz = 0;
        for (const f of object.physics.forces) {
          fx += f.vector[0];
          fy += f.vector[1];
          fz += f.vector[2];
        }
        if (Math.abs(fx) + Math.abs(fy) + Math.abs(fz) > 1e-5) {
          rb.addForce({ x: fx, y: fy, z: fz }, true);
        }
      }
    }

    const vel = rb.linvel();
    const speed = Math.hypot(vel.x, vel.y, vel.z);

    if (isSelected) {
      const t = useWorkstationStore.getState().globalTime;
      const mass = object.physics.mass;
      const ke = 0.5 * mass * speed * speed;
      const pe = mass * gravity * pos.y;
      useTelemetryStore.getState().pushSample(object.id, {
        t,
        y: pos.y,
        speed,
        ke,
        pe,
      });

      // Update FBD velocity arrow at ~20Hz to keep React overhead negligible
      if (showFBD && state.clock.elapsedTime - lastVelUpdateRef.current > 0.05) {
        lastVelUpdateRef.current = state.clock.elapsedTime;
        setLiveVelocity([vel.x, vel.y, vel.z]);
      }
    }
  });

  const rampGeometry = useMemo(() => {
    if (object.geometry.kind !== 'primitive_ramp') return null;
    const dims = object.geometry.dimensions ?? {};
    return createRampGeometry(
      dims.width ?? 4,
      dims.height ?? 2,
      dims.depth ?? 2,
    );
  }, [
    object.geometry.kind,
    object.geometry.dimensions?.width,
    object.geometry.dimensions?.height,
    object.geometry.dimensions?.depth,
  ]);

  useEffect(() => {
    return () => {
      rampGeometry?.dispose();
    };
  }, [rampGeometry]);

  if (!object.visible) return null;

  const dims = object.geometry.dimensions ?? {};
  const showTransformGizmo =
    isSelected && !isPlaying && transformMode !== 'select' && transformMode !== 'editPivot';
  const showPivotGizmo = isSelected && !isPlaying && transformMode === 'editPivot';

  const handleGroupTransformChange = (target: THREE.Group | null) => {
    if (!target) return;
    const nextPos: [number, number, number] = [
      target.position.x - pivot[0],
      target.position.y - pivot[1],
      target.position.z - pivot[2],
    ];
    const nextRot: [number, number, number] = [
      target.rotation.x,
      target.rotation.y,
      target.rotation.z,
    ];
    const nextScale: [number, number, number] = [
      Math.max(0.01, target.scale.x),
      Math.max(0.01, target.scale.y),
      Math.max(0.01, target.scale.z),
    ];
    updateObjectTransform(
      object.id,
      {
        position: nextPos,
        rotation: nextRot,
        scale: nextScale,
      },
      false,
    );
  };

  const handlePivotProxyChange = () => {
    if (!pivotProxy) return;
    applyWorldPivotDrag(object.id, [
      pivotProxy.position.x,
      pivotProxy.position.y,
      pivotProxy.position.z,
    ]);
  };

  const renderGeometryContent = () => {
    const { kind, color, wireframe } = object.geometry;
    const emissiveColor = isSelected ? color : '#000000';
    const emissiveIntensity = isSelected ? 0.14 : 0;

    switch (kind) {
      case 'primitive_sphere':
        return (
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[dims.radius ?? 0.75, 32, 24]} />
            <meshStandardMaterial
              color={color}
              wireframe={wireframe}
              roughness={0.35}
              metalness={0.15}
              emissive={emissiveColor}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        );
      case 'primitive_box':
        return (
          <mesh castShadow receiveShadow>
            <boxGeometry
              args={[dims.width ?? 1.5, dims.height ?? 1.5, dims.depth ?? 1.5]}
            />
            <meshStandardMaterial
              color={color}
              wireframe={wireframe}
              roughness={0.4}
              metalness={0.15}
              emissive={emissiveColor}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        );
      case 'primitive_ramp':
        return (
          <mesh geometry={rampGeometry ?? undefined} castShadow receiveShadow>
            <meshStandardMaterial
              color={color}
              wireframe={wireframe}
              roughness={0.45}
              metalness={0.15}
              emissive={emissiveColor}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        );
      case 'primitive_plane':
        return (
          <mesh receiveShadow>
            <boxGeometry args={[dims.width ?? 16, 0.08, dims.depth ?? 16]} />
            <meshStandardMaterial
              color={color}
              wireframe={wireframe}
              roughness={0.85}
              metalness={0.05}
              emissive={emissiveColor}
              emissiveIntensity={isSelected ? 0.08 : 0}
            />
          </mesh>
        );
      case 'equation_1d':
      case 'parametric':
        return <Curve1DRenderer object={object} isSelected={isSelected} />;
      case 'equation_2d':
        return <Surface2DRenderer object={object} isSelected={isSelected} />;
      case 'equation_3d':
        return <Implicit3DRenderer object={object} isSelected={isSelected} />;
      case 'particle':
        return <ParticleRenderer object={object} isSelected={isSelected} />;
    }
  };

  const handleObjectClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const state = useWorkstationStore.getState();
    if (state.measureMode) {
      const liveBase = getLiveObjectWorldPosition(object.id) ?? worldPivotPos;
      const snapCenter =
        object.geometry.kind === 'primitive_sphere' ||
        object.geometry.kind === 'primitive_box' ||
        object.geometry.kind === 'particle' ||
        object.geometry.kind === 'equation_3d';
      state.addMeasurePoint({
        point: [e.point.x, e.point.y, e.point.z],
        objectId: object.id,
        localOffset: snapCenter
          ? [0, 0, 0]
          : [
              e.point.x - liveBase[0],
              e.point.y - liveBase[1],
              e.point.z - liveBase[2],
            ],
      });
      return;
    }
    selectObject(object.id);
  };

  const colliderKey = `${object.id}_${object.physics.bodyType}_${scale[0]}_${scale[1]}_${scale[2]}_${dims.radius ?? ''}_${dims.width ?? ''}_${dims.height ?? ''}_${dims.depth ?? ''}`;

  return (
    <>
      {object.physics.enabled ? (
        <>
          {/* Rapier RigidBody driving physics simulation */}
          <RigidBody
            key={colliderKey}
            ref={rbRef}
            type={mapBodyType(object.physics.bodyType)}
            colliders={getColliderMode(object.geometry.kind)}
            position={worldPivotPos}
            rotation={rotation}
            mass={
              object.physics.bodyType === 'dynamic' && object.physics.mass > 0
                ? object.physics.mass
                : undefined
            }
            restitution={object.physics.restitution}
            friction={object.physics.friction}
            linearVelocity={
              object.physics.bodyType === 'dynamic'
                ? object.physics.initialVelocity
                : undefined
            }
          >
            <group
              scale={scale}
              onClick={handleObjectClick}
            >
              <group position={[-pivot[0], -pivot[1], -pivot[2]]}>
                {renderGeometryContent()}
              </group>
              {isSelected && !isPlaying && (
                <PivotCrosshair active={transformMode === 'editPivot'} />
              )}
            </group>
          </RigidBody>

          {/* World-aligned FBD Vector Arrows following the RigidBody */}
          {isSelected && showFBD && (
            <group ref={fbdGroupRef} position={worldPivotPos}>
              <ForceArrowRenderer
                mass={object.physics.mass}
                gravity={gravity}
                bodyType={object.physics.bodyType}
                velocity={liveVelocity}
                forces={object.physics.forces}
              />
            </group>
          )}

          {/* Transform Proxy used while paused */}
          {showTransformGizmo && (
            <group
              ref={setGizmoProxy}
              position={worldPivotPos}
              rotation={rotation}
              scale={scale}
            />
          )}
        </>
      ) : (
        /* Non-physics 2-Group Pivot Hierarchy */
        <group
          ref={setOuterGroup}
          position={worldPivotPos}
          rotation={rotation}
          scale={scale}
          onClick={handleObjectClick}
        >
          <group position={[-pivot[0], -pivot[1], -pivot[2]]}>
            {renderGeometryContent()}
          </group>
          {isSelected && (
            <PivotCrosshair active={transformMode === 'editPivot'} />
          )}
        </group>
      )}

      {/* World-space proxy for Edit Pivot mode */}
      {isSelected && !isPlaying && (
        <group ref={setPivotProxy} position={worldPivotPos} />
      )}

      {/* Move / Rotate / Scale Gizmo */}
      {showTransformGizmo &&
        (object.physics.enabled ? gizmoProxy : outerGroup) && (
          <TransformControls
            object={(object.physics.enabled ? gizmoProxy : outerGroup)!}
            mode={
              transformMode === 'rotate'
                ? 'rotate'
                : transformMode === 'scale'
                  ? 'scale'
                  : 'translate'
            }
            size={0.85}
            translationSnap={snapEnabled ? snapTranslate : undefined}
            rotationSnap={snapEnabled ? degToRad(snapRotateDeg) : undefined}
            scaleSnap={snapEnabled ? snapScale : undefined}
            onMouseDown={() => {
              isDraggingGizmoRef.current = true;
              beginTransaction();
            }}
            onObjectChange={() =>
              handleGroupTransformChange(
                object.physics.enabled ? gizmoProxy : outerGroup,
              )
            }
            onMouseUp={() => {
              isDraggingGizmoRef.current = false;
              commitTransaction();
            }}
          />
        )}

      {/* Edit Pivot Gizmo */}
      {showPivotGizmo && pivotProxy && (
        <TransformControls
          object={pivotProxy}
          mode="translate"
          size={0.75}
          translationSnap={snapEnabled ? snapTranslate : undefined}
          onMouseDown={() => {
            isDraggingPivotRef.current = true;
            beginTransaction();
          }}
          onObjectChange={handlePivotProxyChange}
          onMouseUp={() => {
            isDraggingPivotRef.current = false;
            commitTransaction();
          }}
        />
      )}
    </>
  );
}
