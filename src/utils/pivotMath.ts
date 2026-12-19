import * as THREE from 'three';
import type { GeometryComponent, TransformComponent } from '../store/useWorkstationStore';

export type Vec3 = [number, number, number];

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export function radToDeg(rad: number): number {
  return rad * RAD_TO_DEG;
}

export function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

function roundVec3(v: THREE.Vector3): Vec3 {
  const clean = (n: number) => {
    const r = Math.round(n * 1e6) / 1e6;
    return Object.is(r, -0) ? 0 : r;
  };
  return [clean(v.x), clean(v.y), clean(v.z)];
}

/**
 * Updates the local pivot offset while compensating `transform.position`
 * so that the mesh stays visually stationary in world space regardless of
 * current rotation and scale.
 *
 * Hierarchy invariant:
 *   Outer group position: pos + pivot
 *   Outer group rotation: R, scale: S
 *   Inner group position: -pivot
 *   World vertex: (pos + pivot) + R * (S * (v_local - pivot))
 */
export function setLocalPivotPreservingMesh(
  transform: TransformComponent,
  newLocalPivot: Vec3,
): TransformComponent {
  const oldPos = new THREE.Vector3(...transform.position);
  const oldPivot = new THREE.Vector3(...transform.pivot);
  const targetPivot = new THREE.Vector3(...newLocalPivot);

  const euler = new THREE.Euler(
    transform.rotation[0],
    transform.rotation[1],
    transform.rotation[2],
    'XYZ',
  );
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const scale = new THREE.Vector3(...transform.scale);

  const deltaLocal = targetPivot.clone().sub(oldPivot);
  const deltaWorld = deltaLocal.clone().multiply(scale).applyQuaternion(quat);

  const oldWorldPivot = oldPos.clone().add(oldPivot);
  const newWorldPivot = oldWorldPivot.add(deltaWorld);
  const newPos = newWorldPivot.sub(targetPivot);

  return {
    ...transform,
    position: roundVec3(newPos),
    pivot: roundVec3(targetPivot),
  };
}

/**
 * Moves the pivot to a specified world-space position while compensating
 * `pivot` and `position` so the 3D mesh stays visually stationary in world space.
 * Used during interactive `editPivot` gizmo dragging and the `Origin` preset.
 */
export function setWorldPivotPreservingMesh(
  transform: TransformComponent,
  newWorldPivotVec: Vec3,
): TransformComponent {
  const oldPos = new THREE.Vector3(...transform.position);
  const oldPivot = new THREE.Vector3(...transform.pivot);
  const newWorldPivot = new THREE.Vector3(...newWorldPivotVec);
  const oldWorldPivot = oldPos.clone().add(oldPivot);

  const euler = new THREE.Euler(
    transform.rotation[0],
    transform.rotation[1],
    transform.rotation[2],
    'XYZ',
  );
  const invQuat = new THREE.Quaternion().setFromEuler(euler).invert();

  const sx = Math.abs(transform.scale[0]) < 1e-5 ? 1e-5 : transform.scale[0];
  const sy = Math.abs(transform.scale[1]) < 1e-5 ? 1e-5 : transform.scale[1];
  const sz = Math.abs(transform.scale[2]) < 1e-5 ? 1e-5 : transform.scale[2];

  const deltaWorld = newWorldPivot.clone().sub(oldWorldPivot);
  const rotatedBack = deltaWorld.applyQuaternion(invQuat);
  const deltaLocal = new THREE.Vector3(
    rotatedBack.x / sx,
    rotatedBack.y / sy,
    rotatedBack.z / sz,
  );

  const newPivot = oldPivot.clone().add(deltaLocal);
  const newPos = newWorldPivot.clone().sub(newPivot);

  return {
    ...transform,
    position: roundVec3(newPos),
    pivot: roundVec3(newPivot),
  };
}

/**
 * Computes the local bottom-center pivot offset for a geometry kind.
 */
export function getBottomLocalPivot(geometry: GeometryComponent): Vec3 {
  const dims = geometry.dimensions ?? {};
  switch (geometry.kind) {
    case 'primitive_sphere':
      return [0, -(dims.radius ?? 0.75), 0];
    case 'particle':
      return [0, -(dims.radius ?? 0.25), 0];
    case 'primitive_box':
      return [0, -(dims.height ?? 1.5) / 2, 0];
    case 'primitive_ramp':
      return [0, -(dims.height ?? 1.5) / 2, 0];
    case 'primitive_plane':
      return [0, 0, 0];
    default:
      return [0, -0.5, 0];
  }
}
