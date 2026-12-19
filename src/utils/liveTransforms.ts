/**
 * Lightweight mutable registry storing live 60fps world positions of scene
 * objects (e.g., Rapier rigid bodies and time-driven particles) so 3D
 * measurement lines can track moving objects without triggering React renders.
 */
const liveWorldPositions = new Map<string, [number, number, number]>();

export function setLiveObjectWorldPosition(
  id: string,
  pos: [number, number, number],
): void {
  liveWorldPositions.set(id, pos);
}

export function getLiveObjectWorldPosition(
  id: string,
): [number, number, number] | undefined {
  return liveWorldPositions.get(id);
}

export function clearLiveObjectWorldPosition(id: string): void {
  liveWorldPositions.delete(id);
}
