import type {
  Parameter,
  SceneObject,
} from '../store/useWorkstationStore';

export const LOCAL_STORAGE_KEY = 'stemcad_workstation_v1';

export interface StemCadDocument {
  version: 1;
  app: 'STEM CAD Workstation';
  savedAt: string;
  parameters: Parameter[];
  objects: SceneObject[];
  globalTime: number;
  timeScale: number;
  showGrid: boolean;
  showAxes: boolean;
  is2DMode: boolean;
}

function isVec3(val: unknown): val is [number, number, number] {
  return (
    Array.isArray(val) &&
    val.length === 3 &&
    val.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function sanitizeSceneObject(raw: unknown, index: number): SceneObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;

  const geom = (obj.geometry ?? {}) as Record<string, unknown>;
  const trans = (obj.transform ?? {}) as Record<string, unknown>;
  const phys = (obj.physics ?? {}) as Record<string, unknown>;
  const derivedRaw = Array.isArray(obj.derived) ? obj.derived : [];
  const forcesRaw = Array.isArray(phys.forces) ? phys.forces : [];

  return {
    id: obj.id || `obj_${index}_${Date.now()}`,
    name: obj.name || `Object ${index + 1}`,
    visible: typeof obj.visible === 'boolean' ? obj.visible : true,
    expanded: typeof obj.expanded === 'boolean' ? obj.expanded : false,
    geometry: {
      kind: (typeof geom.kind === 'string'
        ? geom.kind
        : 'primitive_box') as SceneObject['geometry']['kind'],
      equation: typeof geom.equation === 'string' ? geom.equation : '',
      dimensions:
        geom.dimensions && typeof geom.dimensions === 'object'
          ? (geom.dimensions as SceneObject['geometry']['dimensions'])
          : undefined,
      color: typeof geom.color === 'string' ? geom.color : '#38bdf8',
      wireframe: typeof geom.wireframe === 'boolean' ? geom.wireframe : false,
    },
    transform: {
      position: isVec3(trans.position) ? trans.position : [0, 0, 0],
      rotation: isVec3(trans.rotation) ? trans.rotation : [0, 0, 0],
      scale: isVec3(trans.scale) ? trans.scale : [1, 1, 1],
      pivot: isVec3(trans.pivot) ? trans.pivot : [0, 0, 0],
    },
    physics: {
      enabled: typeof phys.enabled === 'boolean' ? phys.enabled : false,
      bodyType:
        phys.bodyType === 'dynamic' ||
        phys.bodyType === 'fixed' ||
        phys.bodyType === 'kinematic'
          ? phys.bodyType
          : 'dynamic',
      mass: typeof phys.mass === 'number' && phys.mass > 0 ? phys.mass : 1,
      restitution:
        typeof phys.restitution === 'number' ? phys.restitution : 0.5,
      friction: typeof phys.friction === 'number' ? phys.friction : 0.4,
      initialVelocity: isVec3(phys.initialVelocity)
        ? phys.initialVelocity
        : [0, 0, 0],
      forces: forcesRaw
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f, fIdx) => ({
          id: typeof f.id === 'string' ? f.id : `force_${fIdx}`,
          name: typeof f.name === 'string' ? f.name : `Force ${fIdx + 1}`,
          vector: isVec3(f.vector) ? f.vector : [0, 0, 0],
          color: typeof f.color === 'string' ? f.color : '#f59e0b',
        })),
    },
    derived: derivedRaw
      .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
      .map((d, dIdx) => ({
        id: typeof d.id === 'string' ? d.id : `derived_${dIdx}`,
        label: typeof d.label === 'string' ? d.label : 'Derived',
        equation: typeof d.equation === 'string' ? d.equation : '',
        visible: typeof d.visible === 'boolean' ? d.visible : true,
      })),
  };
}

function sanitizeParameter(raw: unknown, index: number): Parameter | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.name !== 'string') return null;
  return {
    id: typeof p.id === 'string' ? p.id : `param_${index}`,
    name: p.name,
    expression: typeof p.expression === 'string' ? p.expression : '0',
    value: typeof p.value === 'number' && Number.isFinite(p.value) ? p.value : 0,
    min: typeof p.min === 'number' ? p.min : 0,
    max: typeof p.max === 'number' ? p.max : 10,
    step: typeof p.step === 'number' && p.step > 0 ? p.step : 0.1,
    unit: typeof p.unit === 'string' ? p.unit : undefined,
  };
}

export function buildDocumentPayload(state: {
  parameters: Parameter[];
  objects: SceneObject[];
  globalTime: number;
  timeScale: number;
  showGrid: boolean;
  showAxes: boolean;
  is2DMode: boolean;
}): StemCadDocument {
  return {
    version: 1,
    app: 'STEM CAD Workstation',
    savedAt: new Date().toISOString(),
    parameters: state.parameters,
    objects: state.objects,
    globalTime: state.globalTime,
    timeScale: state.timeScale,
    showGrid: state.showGrid,
    showAxes: state.showAxes,
    is2DMode: state.is2DMode,
  };
}

export function parseStemCadJson(rawText: string): StemCadDocument {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON structure');
  }
  if (!Array.isArray(parsed.objects) || !Array.isArray(parsed.parameters)) {
    throw new Error('Missing required "objects" or "parameters" arrays');
  }

  const parameters = parsed.parameters
    .map(sanitizeParameter)
    .filter((p): p is Parameter => p !== null);

  const objects = parsed.objects
    .map(sanitizeSceneObject)
    .filter((o): o is SceneObject => o !== null);

  return {
    version: 1,
    app: 'STEM CAD Workstation',
    savedAt:
      typeof parsed.savedAt === 'string'
        ? parsed.savedAt
        : new Date().toISOString(),
    parameters,
    objects,
    globalTime:
      typeof parsed.globalTime === 'number' ? parsed.globalTime : 0,
    timeScale: typeof parsed.timeScale === 'number' ? parsed.timeScale : 1,
    showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : true,
    showAxes: typeof parsed.showAxes === 'boolean' ? parsed.showAxes : true,
    is2DMode: typeof parsed.is2DMode === 'boolean' ? parsed.is2DMode : false,
  };
}

export function downloadStemCadFile(doc: StemCadDocument, filename = 'scene.stemcad.json'): void {
  const json = JSON.stringify(doc, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Saves a .stemcad.json document using the native Electron file dialog when
 * running in Electron, or falls back to a browser download in web mode.
 */
export async function saveStemCadDocument(
  doc: StemCadDocument,
  filename = 'scene.stemcad.json',
): Promise<boolean> {
  const json = JSON.stringify(doc, null, 2);
  if (window.electronAPI?.isElectron) {
    const res = await window.electronAPI.saveStemCadDialog(json, filename);
    return !res.canceled;
  }
  downloadStemCadFile(doc, filename);
  return true;
}

/**
 * Opens and parses a .stemcad.json document via the native Electron dialog.
 * Returns null if canceled.
 */
export async function openStemCadDocumentNative(): Promise<StemCadDocument | null> {
  if (!window.electronAPI?.isElectron) return null;
  const res = await window.electronAPI.openStemCadDialog();
  if (res.canceled || typeof res.content !== 'string') return null;
  return parseStemCadJson(res.content);
}

export function saveDocumentToLocalStorage(doc: StemCadDocument): boolean {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

export function loadDocumentFromLocalStorage(): StemCadDocument | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return parseStemCadJson(raw);
  } catch {
    return null;
  }
}
