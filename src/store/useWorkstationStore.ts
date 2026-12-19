import { create } from 'zustand';
import { evaluateParameters } from '../utils/mathEval';
import {
  evaluateMathGraph,
  type MathGraphResult,
} from '../utils/mathDependencyGraph';
import {
  getBottomLocalPivot,
  setLocalPivotPreservingMesh,
  setWorldPivotPreservingMesh,
} from '../utils/pivotMath';
import {
  buildDocumentPayload,
  loadDocumentFromLocalStorage,
  type StemCadDocument,
} from '../utils/persistence';
import type { AITutorResponse } from '../utils/aiTutorClient';
import { useTelemetryStore } from './useTelemetryStore';

export type TransformMode = 'select' | 'translate' | 'rotate' | 'scale' | 'editPivot';

export interface Parameter {
  id: string;
  name: string;         // e.g., "g", "theta", "r", "e"
  expression: string;   // e.g., "9.81" or "2 * r"
  value: number;        // Evaluated numeric value
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface GeometryComponent {
  kind:
    | 'primitive_sphere'
    | 'primitive_box'
    | 'primitive_ramp'
    | 'primitive_plane'
    | 'equation_1d'
    | 'equation_2d'
    | 'equation_3d'
    | 'parametric'
    | 'particle';
  equation: string;     // Always exposed & editable (e.g., "x^2 + y^2 + z^2 = r^2")
  dimensions?: { radius?: number; width?: number; height?: number; depth?: number };
  color: string;
  wireframe?: boolean;
}

export interface TransformComponent {
  position: [number, number, number];
  rotation: [number, number, number]; // Stored in radians, edited in degrees in UI
  scale: [number, number, number];
  pivot: [number, number, number];    // Local pivot offset from geometric center
}

export interface ForceVector {
  id: string;
  name: string;
  vector: [number, number, number];
  color: string;
}

export interface PhysicsComponent {
  enabled: boolean;
  bodyType: 'dynamic' | 'fixed' | 'kinematic';
  mass: number;
  restitution: number; // Bounciness (0 to 1)
  friction: number;
  initialVelocity: [number, number, number];
  forces: ForceVector[];
}

export interface DerivedComponent {
  id: string;
  label: string;        // e.g., "Derivative f'(x)", "Velocity v(t)", "KE(t)"
  equation: string;
  visible: boolean;
}

export interface SceneObject {
  id: string;
  name: string;
  visible: boolean;
  expanded: boolean;    // Folder open/close state in the Left Browser
  geometry: GeometryComponent;
  transform: TransformComponent;
  physics: PhysicsComponent;
  derived: DerivedComponent[];
}

export type RibbonTab = 'Home' | 'Math' | 'Physics' | 'Simulate' | 'View' | 'AI Tutor';
export type InspectorSection = 'geometry' | 'transform' | 'physics' | 'derived';
export type CameraPreset = 'iso' | 'front' | 'top' | 'right';
export type SaveStatus = 'saved' | 'saving' | 'unsaved';

export interface CameraRequest {
  id: number;
  preset?: CameraPreset;
  to2D?: boolean;
}

export interface MeasurementPoint {
  point: [number, number, number];
  objectId?: string;
  localOffset?: [number, number, number];
}

export interface MeasurementItem {
  id: string;
  a: MeasurementPoint;
  b: MeasurementPoint;
}

export type ThemePreset = 'charcoal' | 'obsidian' | 'slate';

export interface WorkstationPreferences {
  theme: ThemePreset;
  cameraFov: number;
  highDpiViewport: boolean;
  defaultShowGrid: boolean;
  defaultShowAxes: boolean;
  defaultShowFBD: boolean;
  snapTranslate: number;
  snapRotateDeg: number;
  snapScale: number;
  maxTime: number;
  autoPlayOnRecord: boolean;
  showTelemetryDrawer: boolean;
  aiEndpointOverride: string;
}

const PREFERENCES_STORAGE_KEY = 'stemcad_preferences_v1';

export const DEFAULT_PREFERENCES: WorkstationPreferences = {
  theme: 'charcoal',
  cameraFov: 45,
  highDpiViewport: true,
  defaultShowGrid: true,
  defaultShowAxes: true,
  defaultShowFBD: true,
  snapTranslate: 0.25,
  snapRotateDeg: 15,
  snapScale: 0.1,
  maxTime: 20,
  autoPlayOnRecord: true,
  showTelemetryDrawer: false,
  aiEndpointOverride: '',
};

function loadSavedPreferences(): WorkstationPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<WorkstationPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      theme:
        parsed.theme === 'charcoal' ||
        parsed.theme === 'obsidian' ||
        parsed.theme === 'slate'
          ? parsed.theme
          : DEFAULT_PREFERENCES.theme,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferencesToStorage(prefs: WorkstationPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

interface HistorySnapshot {
  parameters: Parameter[];
  objects: SceneObject[];
  selectedObjectId: string | null;
}

const MAX_HISTORY = 60;

function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
}

export function createDefaultParameters(): Parameter[] {
  const raw: Parameter[] = [
    {
      id: 'param_g',
      name: 'g',
      expression: '9.81',
      value: 9.81,
      min: 0,
      max: 25,
      step: 0.01,
      unit: 'm/s²',
    },
    {
      id: 'param_r',
      name: 'r',
      expression: '1.5',
      value: 1.5,
      min: 0.2,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    {
      id: 'param_theta',
      name: 'theta',
      expression: '0.52',
      value: 0.52,
      min: 0,
      max: 3.14,
      step: 0.01,
      unit: 'rad',
    },
  ];
  return evaluateParameters(raw).parameters;
}

export function createDefaultObjects(): SceneObject[] {
  return [
    {
      id: 'obj_ground',
      name: 'Ground Plane',
      visible: true,
      expanded: false,
      geometry: {
        kind: 'primitive_plane',
        equation: 'y = 0',
        dimensions: { width: 16, depth: 16 },
        color: '#334155',
        wireframe: false,
      },
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        pivot: [0, 0, 0],
      },
      physics: {
        enabled: true,
        bodyType: 'fixed',
        mass: 0,
        restitution: 0.4,
        friction: 0.6,
        initialVelocity: [0, 0, 0],
        forces: [],
      },
      derived: [],
    },
    {
      id: 'obj_ramp',
      name: 'Inclined Ramp',
      visible: true,
      expanded: true,
      geometry: {
        kind: 'primitive_ramp',
        equation: 'y = x * tan(theta)',
        dimensions: { width: 4.5, height: 2.2, depth: 2.4 },
        color: '#0ea5e9',
        wireframe: false,
      },
      transform: {
        position: [-2.2, 1.1, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        pivot: [0, -1.1, 0],
      },
      physics: {
        enabled: true,
        bodyType: 'fixed',
        mass: 0,
        restitution: 0.3,
        friction: 0.35,
        initialVelocity: [0, 0, 0],
        forces: [],
      },
      derived: [
        {
          id: 'der_ramp_slope',
          label: 'Slope Angle',
          equation: 'tan(theta)',
          visible: true,
        },
      ],
    },
    {
      id: 'obj_sphere',
      name: 'Test Sphere',
      visible: true,
      expanded: true,
      geometry: {
        kind: 'primitive_sphere',
        equation: 'x^2 + y^2 + z^2 = r^2',
        dimensions: { radius: 0.75 },
        color: '#f97316',
        wireframe: false,
      },
      transform: {
        position: [1.8, 3.5, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        pivot: [0, 0, 0],
      },
      physics: {
        enabled: true,
        bodyType: 'dynamic',
        mass: 2.5,
        restitution: 0.75,
        friction: 0.3,
        initialVelocity: [0, 0, 0],
        forces: [
          {
            id: 'force_gravity_ref',
            name: 'Applied Push',
            vector: [2, 0, 0],
            color: '#fbbf24',
          },
        ],
      },
      derived: [
        {
          id: 'der_ke',
          label: 'Kinetic Energy KE(t)',
          equation: '0.5 * m * v^2',
          visible: false,
        },
      ],
    },
  ];
}

export type QuickMathPresetKind =
  | 'equation_1d'
  | 'equation_2d'
  | 'equation_3d'
  | 'parametric'
  | 'particle'
  | 'preset_parabola'
  | 'preset_sine'
  | 'preset_helix'
  | 'preset_sphere_eq';

export type QuickPhysicsKind =
  | 'primitive_sphere'
  | 'primitive_box'
  | 'primitive_ramp'
  | 'primitive_plane';

interface WorkstationState {
  // Core Scene Data
  parameters: Parameter[];
  parameterErrors: Record<string, string>;
  parameterScope: Record<string, number>;
  objects: SceneObject[];
  mathGraph: MathGraphResult;
  selectedObjectId: string | null;
  focusedSection: InspectorSection;

  // Tool & UI State
  activeTab: RibbonTab;
  transformMode: TransformMode;
  snapEnabled: boolean;
  snapTranslate: number;
  snapRotateDeg: number;
  snapScale: number;
  inspectorOpen: boolean;
  rightDockMode: 'inspector' | 'aiTutor';
  shortcutsModalOpen: boolean;
  preferencesOpen: boolean;
  preferences: WorkstationPreferences;
  showFBD: boolean;
  telemetryOpen: boolean;
  measureMode: boolean;
  pendingMeasureStart: MeasurementPoint | null;
  measurements: MeasurementItem[];
  autoPlayOnRecord: boolean;

  // Viewport & Simulation State
  isPlaying: boolean;
  globalTime: number;
  maxTime: number;
  timeScale: number;
  simResetKey: number;
  is2DMode: boolean;
  showGrid: boolean;
  showAxes: boolean;
  cameraRequest: CameraRequest | null;
  isOrbitDragging: boolean;

  // History & Persistence
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  isTransactionActive: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;

  // Actions: UI / Navigation
  setActiveTab: (tab: RibbonTab) => void;
  setTransformMode: (mode: TransformMode) => void;
  toggleSnap: () => void;
  setInspectorOpen: (open: boolean) => void;
  setRightDockMode: (mode: 'inspector' | 'aiTutor') => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setPreferencesOpen: (open: boolean) => void;
  updatePreferences: (patch: Partial<WorkstationPreferences>) => void;
  resetPreferences: () => void;
  selectObject: (id: string | null, section?: InspectorSection) => void;
  setFocusedSection: (section: InspectorSection) => void;
  toggleShowGrid: () => void;
  toggleShowAxes: () => void;
  toggleShowFBD: () => void;
  toggleTelemetryOpen: () => void;
  toggleMeasureMode: () => void;
  setMeasureMode: (active: boolean) => void;
  addMeasurePoint: (pt: MeasurementPoint) => void;
  clearMeasurements: () => void;
  toggleAutoPlayOnRecord: () => void;
  toggle2DMode: () => void;
  requestCameraPreset: (preset: CameraPreset) => void;

  // Actions: Simulation Clock
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setGlobalTime: (t: number) => void;
  advanceGlobalTime: (dt: number) => void;
  resetSimulation: () => void;
  setTimeScale: (scale: number) => void;

  // Actions: History
  beginTransaction: () => void;
  commitTransaction: () => void;
  undo: () => void;
  redo: () => void;

  // Actions: SceneObject CRUD & Transform
  addMathObject: (preset: QuickMathPresetKind) => void;
  addPhysicsObject: (kind: QuickPhysicsKind) => void;
  deleteObject: (id: string) => void;
  renameObject: (id: string, name: string) => void;
  toggleObjectVisibility: (id: string) => void;
  toggleObjectExpanded: (id: string) => void;
  updateObjectGeometry: (
    id: string,
    patch: Partial<GeometryComponent>,
    recordHistory?: boolean,
  ) => void;
  updateObjectTransform: (
    id: string,
    patch: Partial<TransformComponent>,
    recordHistory?: boolean,
  ) => void;
  setObjectPivotPreset: (id: string, preset: 'center' | 'bottom' | 'origin') => void;
  applyWorldPivotDrag: (id: string, newWorldPivot: [number, number, number]) => void;
  updateObjectPhysics: (
    id: string,
    patch: Partial<PhysicsComponent>,
    recordHistory?: boolean,
  ) => void;
  toggleSelectedRigidBody: () => void;
  addForceToSelected: () => void;
  addForceToObject: (id: string) => void;
  updateForceOnObject: (
    objectId: string,
    forceId: string,
    patch: Partial<ForceVector>,
    recordHistory?: boolean,
  ) => void;
  removeForceFromObject: (objectId: string, forceId: string) => void;
  addDerivedToObject: (id: string, preset?: { label: string; equation: string }) => void;
  updateDerivedOnObject: (
    objectId: string,
    derivedId: string,
    patch: Partial<DerivedComponent>,
  ) => void;
  removeDerivedFromObject: (objectId: string, derivedId: string) => void;

  // Actions: Parameters
  addParameter: () => void;
  addNamedParameter: (name: string) => void;
  updateParameter: (
    id: string,
    patch: Partial<Parameter>,
    recordHistory?: boolean,
  ) => void;
  deleteParameter: (id: string) => void;

  // Actions: Persistence & AI Bridge
  newProject: () => void;
  loadDocument: (doc: StemCadDocument) => void;
  loadAIScene: (payload: AITutorResponse) => void;
  setSaveStatus: (status: SaveStatus, savedAt?: string) => void;
  getDocumentSnapshot: () => StemCadDocument;
}

function cloneSnapshot(state: {
  parameters: Parameter[];
  objects: SceneObject[];
  selectedObjectId: string | null;
}): HistorySnapshot {
  return structuredClone({
    parameters: state.parameters,
    objects: state.objects,
    selectedObjectId: state.selectedObjectId,
  });
}

function withHistoryCommit(
  state: WorkstationState,
): Pick<WorkstationState, 'past' | 'future' | 'saveStatus'> {
  if (state.isTransactionActive) {
    return {
      past: state.past,
      future: state.future,
      saveStatus: 'unsaved',
    };
  }
  const nextPast = [...state.past, cloneSnapshot(state)].slice(-MAX_HISTORY);
  return {
    past: nextPast,
    future: [],
    saveStatus: 'unsaved',
  };
}

function getInitialData(): {
  parameters: Parameter[];
  parameterErrors: Record<string, string>;
  parameterScope: Record<string, number>;
  objects: SceneObject[];
  mathGraph: MathGraphResult;
  globalTime: number;
  timeScale: number;
  showGrid: boolean;
  showAxes: boolean;
  is2DMode: boolean;
} {
  const saved = loadDocumentFromLocalStorage();
  if (saved) {
    const evalRes = evaluateParameters(saved.parameters);
    const mathGraph = evaluateMathGraph(saved.objects, evalRes.scope);
    return {
      parameters: evalRes.parameters,
      parameterErrors: evalRes.errors,
      parameterScope: evalRes.scope,
      objects: saved.objects,
      mathGraph,
      globalTime: saved.globalTime,
      timeScale: saved.timeScale,
      showGrid: saved.showGrid,
      showAxes: saved.showAxes,
      is2DMode: saved.is2DMode,
    };
  }
  const params = createDefaultParameters();
  const evalRes = evaluateParameters(params);
  const objects = createDefaultObjects();
  const mathGraph = evaluateMathGraph(objects, evalRes.scope);
  return {
    parameters: evalRes.parameters,
    parameterErrors: evalRes.errors,
    parameterScope: evalRes.scope,
    objects,
    mathGraph,
    globalTime: 0,
    timeScale: 1,
    showGrid: true,
    showAxes: true,
    is2DMode: false,
  };
}

const initial = getInitialData();
const initialPrefs = loadSavedPreferences();

export const useWorkstationStore = create<WorkstationState>((set, get) => ({
  parameters: initial.parameters,
  parameterErrors: initial.parameterErrors,
  parameterScope: initial.parameterScope,
  objects: initial.objects,
  mathGraph: initial.mathGraph,
  selectedObjectId: initial.objects[2]?.id ?? initial.objects[0]?.id ?? null,
  focusedSection: 'transform',

  activeTab: 'Home',
  transformMode: 'translate',
  snapEnabled: false,
  snapTranslate: initialPrefs.snapTranslate,
  snapRotateDeg: initialPrefs.snapRotateDeg,
  snapScale: initialPrefs.snapScale,
  inspectorOpen: true,
  rightDockMode: 'inspector',
  shortcutsModalOpen: false,
  preferencesOpen: false,
  preferences: initialPrefs,
  showFBD: initialPrefs.defaultShowFBD,
  telemetryOpen: initialPrefs.showTelemetryDrawer,
  measureMode: false,
  pendingMeasureStart: null,
  measurements: [],
  autoPlayOnRecord: initialPrefs.autoPlayOnRecord,

  isPlaying: false,
  globalTime: initial.globalTime,
  maxTime: initialPrefs.maxTime,
  timeScale: initial.timeScale,
  simResetKey: 0,
  is2DMode: initial.is2DMode,
  showGrid: initial.showGrid,
  showAxes: initial.showAxes,
  cameraRequest: null,
  isOrbitDragging: false,

  past: [],
  future: [],
  isTransactionActive: false,
  saveStatus: 'saved',
  lastSavedAt: null,

  setActiveTab: (tab) =>
    set((s) => ({
      activeTab: tab,
      ...(tab === 'AI Tutor'
        ? { rightDockMode: 'aiTutor' as const, inspectorOpen: true }
        : { rightDockMode: s.rightDockMode }),
    })),
  setTransformMode: (mode) => set({ transformMode: mode }),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  setRightDockMode: (mode) => set({ rightDockMode: mode, inspectorOpen: true }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  setPreferencesOpen: (open) => set({ preferencesOpen: open }),
  updatePreferences: (patch) =>
    set((s) => {
      const next: WorkstationPreferences = { ...s.preferences, ...patch };
      savePreferencesToStorage(next);
      return {
        preferences: next,
        snapTranslate: next.snapTranslate,
        snapRotateDeg: next.snapRotateDeg,
        snapScale: next.snapScale,
        maxTime: next.maxTime,
        autoPlayOnRecord: next.autoPlayOnRecord,
        telemetryOpen: next.showTelemetryDrawer,
        ...(patch.defaultShowGrid !== undefined
          ? { showGrid: patch.defaultShowGrid }
          : {}),
        ...(patch.defaultShowAxes !== undefined
          ? { showAxes: patch.defaultShowAxes }
          : {}),
        ...(patch.defaultShowFBD !== undefined
          ? { showFBD: patch.defaultShowFBD }
          : {}),
      };
    }),
  resetPreferences: () => {
    savePreferencesToStorage(DEFAULT_PREFERENCES);
    set({
      preferences: DEFAULT_PREFERENCES,
      snapTranslate: DEFAULT_PREFERENCES.snapTranslate,
      snapRotateDeg: DEFAULT_PREFERENCES.snapRotateDeg,
      snapScale: DEFAULT_PREFERENCES.snapScale,
      maxTime: DEFAULT_PREFERENCES.maxTime,
      autoPlayOnRecord: DEFAULT_PREFERENCES.autoPlayOnRecord,
      telemetryOpen: DEFAULT_PREFERENCES.showTelemetryDrawer,
      showGrid: DEFAULT_PREFERENCES.defaultShowGrid,
      showAxes: DEFAULT_PREFERENCES.defaultShowAxes,
      showFBD: DEFAULT_PREFERENCES.defaultShowFBD,
    });
  },
  selectObject: (id, section) =>
    set((s) => ({
      selectedObjectId: id,
      focusedSection: section ?? s.focusedSection,
    })),
  setFocusedSection: (section) => set({ focusedSection: section }),
  toggleShowGrid: () => set((s) => ({ showGrid: !s.showGrid, saveStatus: 'unsaved' })),
  toggleShowAxes: () => set((s) => ({ showAxes: !s.showAxes, saveStatus: 'unsaved' })),
  toggleShowFBD: () => set((s) => ({ showFBD: !s.showFBD })),
  toggleTelemetryOpen: () => set((s) => ({ telemetryOpen: !s.telemetryOpen })),
  toggleMeasureMode: () =>
    set((s) => ({
      measureMode: !s.measureMode,
      pendingMeasureStart: null,
    })),
  setMeasureMode: (active) =>
    set({
      measureMode: active,
      pendingMeasureStart: null,
    }),
  addMeasurePoint: (pt) =>
    set((s) => {
      if (!s.pendingMeasureStart) {
        return { pendingMeasureStart: pt };
      }
      const nextItem: MeasurementItem = {
        id: createId('meas'),
        a: s.pendingMeasureStart,
        b: pt,
      };
      return {
        pendingMeasureStart: null,
        measurements: [...s.measurements, nextItem],
      };
    }),
  clearMeasurements: () =>
    set({
      pendingMeasureStart: null,
      measurements: [],
    }),
  toggleAutoPlayOnRecord: () =>
    set((s) => ({ autoPlayOnRecord: !s.autoPlayOnRecord })),
  toggle2DMode: () =>
    set((s) => {
      const next2D = !s.is2DMode;
      return {
        is2DMode: next2D,
        cameraRequest: {
          id: (s.cameraRequest?.id ?? 0) + 1,
          to2D: next2D,
        },
        saveStatus: 'unsaved',
      };
    }),
  requestCameraPreset: (preset) =>
    set((s) => ({
      is2DMode: preset === 'front' ? s.is2DMode : false,
      cameraRequest: {
        id: (s.cameraRequest?.id ?? 0) + 1,
        preset,
      },
    })),

  setPlaying: (playing) => set({ isPlaying: playing }),
  togglePlaying: () =>
    set((s) => {
      if (!s.isPlaying && s.globalTime >= s.maxTime) {
        useTelemetryStore.getState().clearSamples();
        return { isPlaying: true, globalTime: 0, simResetKey: s.simResetKey + 1 };
      }
      return { isPlaying: !s.isPlaying };
    }),
  setGlobalTime: (t) =>
    set((s) => ({
      globalTime: Math.max(0, Math.min(s.maxTime, t)),
    })),
  advanceGlobalTime: (dt) =>
    set((s) => {
      if (!s.isPlaying) return s;
      const next = s.globalTime + dt * s.timeScale;
      if (next >= s.maxTime) {
        return { globalTime: s.maxTime, isPlaying: false };
      }
      return { globalTime: next };
    }),
  resetSimulation: () => {
    useTelemetryStore.getState().clearSamples();
    set((s) => ({
      isPlaying: false,
      globalTime: 0,
      simResetKey: s.simResetKey + 1,
    }));
  },
  setTimeScale: (scale) => set({ timeScale: scale, saveStatus: 'unsaved' }),

  beginTransaction: () =>
    set((s) => {
      if (s.isTransactionActive) return s;
      const nextPast = [...s.past, cloneSnapshot(s)].slice(-MAX_HISTORY);
      return {
        isTransactionActive: true,
        past: nextPast,
        future: [],
      };
    }),
  commitTransaction: () => set({ isTransactionActive: false }),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      const nextPast = s.past.slice(0, -1);
      const currentSnapshot = cloneSnapshot(s);
      const evalRes = evaluateParameters(previous.parameters);
      const mathGraph = evaluateMathGraph(previous.objects, evalRes.scope);
      return {
        past: nextPast,
        future: [currentSnapshot, ...s.future].slice(0, MAX_HISTORY),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        objects: previous.objects,
        mathGraph,
        selectedObjectId: previous.selectedObjectId,
        isTransactionActive: false,
        saveStatus: 'unsaved',
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      const nextFuture = s.future.slice(1);
      const currentSnapshot = cloneSnapshot(s);
      const evalRes = evaluateParameters(next.parameters);
      const mathGraph = evaluateMathGraph(next.objects, evalRes.scope);
      return {
        past: [...s.past, currentSnapshot].slice(-MAX_HISTORY),
        future: nextFuture,
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        objects: next.objects,
        mathGraph,
        selectedObjectId: next.selectedObjectId,
        isTransactionActive: false,
        saveStatus: 'unsaved',
      };
    }),

  addMathObject: (preset) =>
    set((s) => {
      const id = createId('math');
      const count = s.objects.length + 1;

      const presets: Record<
        QuickMathPresetKind,
        {
          name: string;
          kind: GeometryComponent['kind'];
          equation: string;
          color: string;
          position: [number, number, number];
          dimensions?: GeometryComponent['dimensions'];
        }
      > = {
        equation_1d: {
          name: `Curve_${count}`,
          kind: 'equation_1d',
          equation: 'y = 0.4 * x^2',
          color: '#38bdf8',
          position: [0, 0, 0],
        },
        equation_2d: {
          name: `Surface_${count}`,
          kind: 'equation_2d',
          equation: 'z = sin(x) * cos(y)',
          color: '#a855f7',
          position: [0, 0, 0],
        },
        equation_3d: {
          name: `Implicit_${count}`,
          kind: 'equation_3d',
          equation: 'x^2 + y^2 + z^2 = r^2',
          color: '#ec4899',
          position: [0, 2, 0],
          dimensions: { radius: 1.5 },
        },
        parametric: {
          name: `Parametric_${count}`,
          kind: 'parametric',
          equation: '[r * cos(s), 0.3 * s, r * sin(s)]',
          color: '#22c55e',
          position: [0, 0, 0],
        },
        particle: {
          name: `Particle_${count}`,
          kind: 'particle',
          equation: '[2 * cos(t), 2 + sin(2*t), 2 * sin(t)]',
          color: '#facc15',
          position: [0, 0, 0],
          dimensions: { radius: 0.25 },
        },
        preset_parabola: {
          name: 'Parabola',
          kind: 'equation_1d',
          equation: 'y = 0.25 * x^2',
          color: '#38bdf8',
          position: [0, 0, 0],
        },
        preset_sine: {
          name: 'Sine_Wave',
          kind: 'equation_1d',
          equation: 'y = 1.5 * sin(x)',
          color: '#2dd4bf',
          position: [0, 1.5, 0],
        },
        preset_helix: {
          name: 'Helix',
          kind: 'parametric',
          equation: '[r * cos(s), 0.35 * s, r * sin(s)]',
          color: '#4ade80',
          position: [0, 0, 0],
        },
        preset_sphere_eq: {
          name: 'Sphere_Eq',
          kind: 'equation_3d',
          equation: 'x^2 + y^2 + z^2 = r^2',
          color: '#f472b6',
          position: [0, 2, 0],
          dimensions: { radius: 1.5 },
        },
      };

      const cfg = presets[preset];
      const newObj: SceneObject = {
        id,
        name: cfg.name,
        visible: true,
        expanded: true,
        geometry: {
          kind: cfg.kind,
          equation: cfg.equation,
          dimensions: cfg.dimensions,
          color: cfg.color,
          wireframe: false,
        },
        transform: {
          position: cfg.position,
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          pivot: [0, 0, 0],
        },
        physics: {
          enabled: false,
          bodyType: 'dynamic',
          mass: 1,
          restitution: 0.6,
          friction: 0.4,
          initialVelocity: [0, 0, 0],
          forces: [],
        },
        derived: [],
      };

      const nextObjects = [...s.objects, newObj];
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
        selectedObjectId: id,
        focusedSection: 'geometry',
      };
    }),

  addPhysicsObject: (kind) =>
    set((s) => {
      const id = createId('phys');
      const count = s.objects.length + 1;

      const presets: Record<
        QuickPhysicsKind,
        {
          name: string;
          equation: string;
          dimensions: GeometryComponent['dimensions'];
          color: string;
          position: [number, number, number];
          bodyType: PhysicsComponent['bodyType'];
          mass: number;
        }
      > = {
        primitive_sphere: {
          name: `Sphere ${count}`,
          equation: 'x^2 + y^2 + z^2 = r^2',
          dimensions: { radius: 0.75 },
          color: '#f97316',
          position: [0, 4, 0],
          bodyType: 'dynamic',
          mass: 1.5,
        },
        primitive_box: {
          name: `Box ${count}`,
          equation: 'max(|x|, |y|, |z|) = 0.75',
          dimensions: { width: 1.5, height: 1.5, depth: 1.5 },
          color: '#3b82f6',
          position: [0, 3.5, 0],
          bodyType: 'dynamic',
          mass: 2.0,
        },
        primitive_ramp: {
          name: `Inclined Ramp ${count}`,
          equation: 'y = x * tan(theta)',
          dimensions: { width: 4, height: 2, depth: 2 },
          color: '#0ea5e9',
          position: [0, 1, 0],
          bodyType: 'fixed',
          mass: 0,
        },
        primitive_plane: {
          name: `Ground Plane ${count}`,
          equation: 'y = 0',
          dimensions: { width: 16, depth: 16 },
          color: '#475569',
          position: [0, 0, 0],
          bodyType: 'fixed',
          mass: 0,
        },
      };

      const cfg = presets[kind];
      const newObj: SceneObject = {
        id,
        name: cfg.name,
        visible: true,
        expanded: true,
        geometry: {
          kind,
          equation: cfg.equation,
          dimensions: cfg.dimensions,
          color: cfg.color,
          wireframe: false,
        },
        transform: {
          position: cfg.position,
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          pivot: [0, 0, 0],
        },
        physics: {
          enabled: true,
          bodyType: cfg.bodyType,
          mass: cfg.mass,
          restitution: 0.6,
          friction: 0.4,
          initialVelocity: [0, 0, 0],
          forces: [],
        },
        derived: [],
      };

      const nextObjects = [...s.objects, newObj];
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
        selectedObjectId: id,
        focusedSection: 'physics',
      };
    }),

  deleteObject: (id) =>
    set((s) => {
      const remaining = s.objects.filter((o) => o.id !== id);
      const nextSelected =
        s.selectedObjectId === id ? (remaining[0]?.id ?? null) : s.selectedObjectId;
      return {
        ...withHistoryCommit(s),
        objects: remaining,
        mathGraph: evaluateMathGraph(remaining, s.parameterScope),
        selectedObjectId: nextSelected,
      };
    }),

  renameObject: (id, name) =>
    set((s) => {
      const trimmed = name.trim();
      if (!trimmed) return s;
      const nextObjects = s.objects.map((o) =>
        o.id === id ? { ...o, name: trimmed } : o,
      );
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
      };
    }),

  toggleObjectVisibility: (id) =>
    set((s) => ({
      ...withHistoryCommit(s),
      objects: s.objects.map((o) =>
        o.id === id ? { ...o, visible: !o.visible } : o,
      ),
    })),

  toggleObjectExpanded: (id) =>
    set((s) => ({
      objects: s.objects.map((o) =>
        o.id === id ? { ...o, expanded: !o.expanded } : o,
      ),
      saveStatus: 'unsaved',
    })),

  updateObjectGeometry: (id, patch, recordHistory = true) =>
    set((s) => {
      const nextObjects = s.objects.map((o) =>
        o.id === id
          ? {
              ...o,
              geometry: {
                ...o.geometry,
                ...patch,
                dimensions: patch.dimensions
                  ? { ...o.geometry.dimensions, ...patch.dimensions }
                  : o.geometry.dimensions,
              },
            }
          : o,
      );
      return {
        ...(recordHistory ? withHistoryCommit(s) : { saveStatus: 'unsaved' as const }),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
      };
    }),

  updateObjectTransform: (id, patch, recordHistory = true) =>
    set((s) => ({
      ...(recordHistory ? withHistoryCommit(s) : { saveStatus: 'unsaved' as const }),
      objects: s.objects.map((o) =>
        o.id === id
          ? { ...o, transform: { ...o.transform, ...patch } }
          : o,
      ),
    })),

  setObjectPivotPreset: (id, preset) =>
    set((s) => {
      const target = s.objects.find((o) => o.id === id);
      if (!target) return s;

      let nextTransform: TransformComponent;
      if (preset === 'center') {
        nextTransform = setLocalPivotPreservingMesh(target.transform, [0, 0, 0]);
      } else if (preset === 'bottom') {
        const bottomLocal = getBottomLocalPivot(target.geometry);
        nextTransform = setLocalPivotPreservingMesh(target.transform, bottomLocal);
      } else {
        nextTransform = setWorldPivotPreservingMesh(target.transform, [0, 0, 0]);
      }

      return {
        ...withHistoryCommit(s),
        objects: s.objects.map((o) =>
          o.id === id ? { ...o, transform: nextTransform } : o,
        ),
      };
    }),

  applyWorldPivotDrag: (id, newWorldPivot) =>
    set((s) => {
      const target = s.objects.find((o) => o.id === id);
      if (!target) return s;
      const nextTransform = setWorldPivotPreservingMesh(
        target.transform,
        newWorldPivot,
      );
      return {
        saveStatus: 'unsaved',
        objects: s.objects.map((o) =>
          o.id === id ? { ...o, transform: nextTransform } : o,
        ),
      };
    }),

  updateObjectPhysics: (id, patch, recordHistory = true) =>
    set((s) => ({
      ...(recordHistory ? withHistoryCommit(s) : { saveStatus: 'unsaved' as const }),
      objects: s.objects.map((o) =>
        o.id === id ? { ...o, physics: { ...o.physics, ...patch } } : o,
      ),
    })),

  toggleSelectedRigidBody: () =>
    set((s) => {
      if (!s.selectedObjectId) return s;
      return {
        ...withHistoryCommit(s),
        objects: s.objects.map((o) =>
          o.id === s.selectedObjectId
            ? { ...o, physics: { ...o.physics, enabled: !o.physics.enabled } }
            : o,
        ),
      };
    }),

  addForceToSelected: () => {
    const id = get().selectedObjectId;
    if (!id) return;
    get().addForceToObject(id);
  },

  addForceToObject: (id) =>
    set((s) => ({
      ...withHistoryCommit(s),
      objects: s.objects.map((o) => {
        if (o.id !== id) return o;
        const idx = o.physics.forces.length + 1;
        const newForce: ForceVector = {
          id: createId('force'),
          name: `Force F${idx}`,
          vector: [0, 5, 0],
          color: '#f59e0b',
        };
        return {
          ...o,
          physics: {
            ...o.physics,
            enabled: true,
            forces: [...o.physics.forces, newForce],
          },
        };
      }),
    })),

  updateForceOnObject: (objectId, forceId, patch, recordHistory = true) =>
    set((s) => ({
      ...(recordHistory ? withHistoryCommit(s) : { saveStatus: 'unsaved' as const }),
      objects: s.objects.map((o) =>
        o.id === objectId
          ? {
              ...o,
              physics: {
                ...o.physics,
                forces: o.physics.forces.map((f) =>
                  f.id === forceId ? { ...f, ...patch } : f,
                ),
              },
            }
          : o,
      ),
    })),

  removeForceFromObject: (objectId, forceId) =>
    set((s) => ({
      ...withHistoryCommit(s),
      objects: s.objects.map((o) =>
        o.id === objectId
          ? {
              ...o,
              physics: {
                ...o.physics,
                forces: o.physics.forces.filter((f) => f.id !== forceId),
              },
            }
          : o,
      ),
    })),

  addDerivedToObject: (id, preset) =>
    set((s) => {
      const nextObjects = s.objects.map((o) => {
        if (o.id !== id) return o;
        const idx = o.derived.length + 1;
        const newDerived: DerivedComponent = {
          id: createId('der'),
          label: preset?.label ?? `Derived f${idx}`,
          equation: preset?.equation ?? 'y = x',
          visible: true,
        };
        return { ...o, derived: [...o.derived, newDerived] };
      });
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
      };
    }),

  updateDerivedOnObject: (objectId, derivedId, patch) =>
    set((s) => {
      const nextObjects = s.objects.map((o) =>
        o.id === objectId
          ? {
              ...o,
              derived: o.derived.map((d) =>
                d.id === derivedId ? { ...d, ...patch } : d,
              ),
            }
          : o,
      );
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
      };
    }),

  removeDerivedFromObject: (objectId, derivedId) =>
    set((s) => {
      const nextObjects = s.objects.map((o) =>
        o.id === objectId
          ? { ...o, derived: o.derived.filter((d) => d.id !== derivedId) }
          : o,
      );
      return {
        ...withHistoryCommit(s),
        objects: nextObjects,
        mathGraph: evaluateMathGraph(nextObjects, s.parameterScope),
      };
    }),

  addParameter: () =>
    set((s) => {
      const existingNames = new Set(s.parameters.map((p) => p.name));
      let idx = 1;
      let candidate = `p${idx}`;
      while (existingNames.has(candidate)) {
        idx += 1;
        candidate = `p${idx}`;
      }
      const nextRaw: Parameter[] = [
        ...s.parameters,
        {
          id: createId('param'),
          name: candidate,
          expression: '1',
          value: 1,
          min: 0,
          max: 10,
          step: 0.1,
        },
      ];
      const evalRes = evaluateParameters(nextRaw);
      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        mathGraph: evaluateMathGraph(s.objects, evalRes.scope),
      };
    }),

  addNamedParameter: (name) =>
    set((s) => {
      const clean = name.trim();
      if (!clean || s.parameters.some((p) => p.name === clean)) return s;
      const nextRaw: Parameter[] = [
        ...s.parameters,
        {
          id: createId('param'),
          name: clean,
          expression: '1',
          value: 1,
          min: -10,
          max: 10,
          step: 0.1,
        },
      ];
      const evalRes = evaluateParameters(nextRaw);
      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        mathGraph: evaluateMathGraph(s.objects, evalRes.scope),
      };
    }),

  updateParameter: (id, patch, recordHistory = true) =>
    set((s) => {
      const nextRaw = s.parameters.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      );
      const evalRes = evaluateParameters(nextRaw);
      return {
        ...(recordHistory ? withHistoryCommit(s) : { saveStatus: 'unsaved' as const }),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        mathGraph: evaluateMathGraph(s.objects, evalRes.scope),
      };
    }),

  deleteParameter: (id) =>
    set((s) => {
      const nextRaw = s.parameters.filter((p) => p.id !== id);
      const evalRes = evaluateParameters(nextRaw);
      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        mathGraph: evaluateMathGraph(s.objects, evalRes.scope),
      };
    }),

  newProject: () => {
    useTelemetryStore.getState().clearSamples();
    set((s) => {
      const defaultParams = createDefaultParameters();
      const evalRes = evaluateParameters(defaultParams);
      const defaultObjects = createDefaultObjects();
      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        objects: defaultObjects,
        mathGraph: evaluateMathGraph(defaultObjects, evalRes.scope),
        selectedObjectId: defaultObjects[0]?.id ?? null,
        isPlaying: false,
        globalTime: 0,
        simResetKey: s.simResetKey + 1,
      };
    });
  },

  loadDocument: (doc) => {
    useTelemetryStore.getState().clearSamples();
    set((s) => {
      const evalRes = evaluateParameters(doc.parameters);
      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        objects: doc.objects,
        mathGraph: evaluateMathGraph(doc.objects, evalRes.scope),
        selectedObjectId: doc.objects[0]?.id ?? null,
        globalTime: doc.globalTime,
        timeScale: doc.timeScale,
        showGrid: doc.showGrid,
        showAxes: doc.showAxes,
        is2DMode: doc.is2DMode,
        isPlaying: false,
        simResetKey: s.simResetKey + 1,
      };
    });
  },

  loadAIScene: (payload) => {
    useTelemetryStore.getState().clearSamples();
    set((s) => {
      const rawParams: Parameter[] =
        payload.parameters && payload.parameters.length > 0
          ? payload.parameters.map((p, idx) => ({
              ...p,
              id: createId(`ai_p_${idx}`),
              value: 0,
            }))
          : s.parameters;

      const evalRes = evaluateParameters(rawParams);

      const hydratedObjects: SceneObject[] = payload.objects.map((o, idx) => ({
        ...o,
        id: createId(`ai_o_${idx}`),
        geometry: {
          ...o.geometry,
          color: o.geometry?.color || '#38bdf8',
          equation: o.geometry?.equation || '',
        },
        transform: {
          position: o.transform?.position ?? [0, 0, 0],
          rotation: o.transform?.rotation ?? [0, 0, 0],
          scale: o.transform?.scale ?? [1, 1, 1],
          pivot: o.transform?.pivot ?? [0, 0, 0],
        },
        physics: {
          enabled: o.physics?.enabled ?? false,
          bodyType: o.physics?.bodyType ?? 'dynamic',
          mass: o.physics?.mass ?? 1,
          restitution: o.physics?.restitution ?? 0.5,
          friction: o.physics?.friction ?? 0.4,
          initialVelocity: o.physics?.initialVelocity ?? [0, 0, 0],
          forces: (o.physics?.forces ?? []).map((f, fIdx) => ({
            ...f,
            id: f.id || createId(`ai_f_${fIdx}`),
          })),
        },
        derived: (o.derived ?? []).map((d, dIdx) => ({
          ...d,
          id: d.id || createId(`ai_d_${dIdx}`),
        })),
      }));

      const preferredSelected =
        hydratedObjects.find(
          (o) =>
            (o.physics.enabled && o.physics.bodyType === 'dynamic') ||
            o.geometry.kind === 'particle' ||
            o.geometry.kind === 'equation_1d',
        ) ?? hydratedObjects[0];

      return {
        ...withHistoryCommit(s),
        parameters: evalRes.parameters,
        parameterErrors: evalRes.errors,
        parameterScope: evalRes.scope,
        objects: hydratedObjects,
        mathGraph: evaluateMathGraph(hydratedObjects, evalRes.scope),
        selectedObjectId: preferredSelected?.id ?? null,
        isPlaying: false,
        globalTime: 0,
        simResetKey: s.simResetKey + 1,
        cameraRequest: payload.cameraPreset
          ? {
              id: (s.cameraRequest?.id ?? 0) + 1,
              preset: payload.cameraPreset,
            }
          : s.cameraRequest,
      };
    });
  },

  setSaveStatus: (status, savedAt) =>
    set((s) => ({
      saveStatus: status,
      lastSavedAt: savedAt ?? s.lastSavedAt,
    })),

  getDocumentSnapshot: () => {
    const s = get();
    return buildDocumentPayload({
      parameters: s.parameters,
      objects: s.objects,
      globalTime: s.globalTime,
      timeScale: s.timeScale,
      showGrid: s.showGrid,
      showAxes: s.showAxes,
      is2DMode: s.is2DMode,
    });
  },
}));
