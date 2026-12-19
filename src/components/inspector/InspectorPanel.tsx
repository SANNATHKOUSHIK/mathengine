import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  FunctionSquare,
  Info,
  Plus,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  useWorkstationStore,
  type InspectorSection,
  type PhysicsComponent,
  type SceneObject,
} from '../../store/useWorkstationStore';
import { degToRad, radToDeg } from '../../utils/pivotMath';
import {
  analyzeMathObject,
  computeSymbolicDerivative,
  computeTangentLine,
} from '../../utils/mathAnalysis';
import { KatexFormula } from '../math/KatexFormula';
import { LiveMathInput } from '../math/LiveMathInput';
import { AITutorPanel } from '../ai/AITutorPanel';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { sanitizeForMathJS } from '../../utils/sanitizeMath';

interface Vec3RowProps {
  label: string;
  value: [number, number, number];
  step?: number;
  unit?: string;
  onChange: (next: [number, number, number]) => void;
}

const AXIS_LABELS = ['X', 'Y', 'Z'] as const;
const AXIS_COLORS = ['text-rose-400', 'text-emerald-400', 'text-sky-400'] as const;

function BufferedNumberInput({
  value,
  step = 0.1,
  min,
  max,
  onCommit,
  className,
}: {
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onCommit: (num: number) => void;
  className?: string;
}) {
  const formatted = String(Number(value.toFixed(3)));
  const [draft, setDraft] = useState(formatted);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(Number(value.toFixed(3))));
    }
  }, [value, focused]);

  const clampAndCommit = (raw: string) => {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(String(Number(value.toFixed(3))));
      return;
    }
    let next = parsed;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onCommit(next);
    setDraft(String(Number(next.toFixed(3))));
  };

  return (
    <input
      type="number"
      step={step}
      min={min}
      max={max}
      value={focused ? draft : formatted}
      onFocus={() => {
        setFocused(true);
        setDraft(formatted);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) {
          let next = parsed;
          if (min !== undefined) next = Math.max(min, next);
          if (max !== undefined) next = Math.min(max, next);
          onCommit(next);
        }
      }}
      onBlur={() => {
        setFocused(false);
        clampAndCommit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
}

function Vec3Row({ label, value, step = 0.1, unit, onChange }: Vec3RowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-400">{label}</span>
        {unit && <span className="text-[10px] text-slate-500">{unit}</span>}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {[0, 1, 2].map((idx) => (
          <label
            key={AXIS_LABELS[idx]}
            className="flex items-center rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 focus-within:border-sky-500"
          >
            <span className={`mr-1 text-[10px] font-bold ${AXIS_COLORS[idx]}`}>
              {AXIS_LABELS[idx]}
            </span>
            <BufferedNumberInput
              step={step}
              value={value[idx]}
              onCommit={(num) => {
                const next: [number, number, number] = [...value] as [
                  number,
                  number,
                  number,
                ];
                next[idx] = num;
                onChange(next);
              }}
              className="w-full min-w-0 bg-transparent font-mono text-[11px] text-slate-100 outline-none"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function SectionCard({
  title,
  icon,
  highlighted,
  sectionRef,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  highlighted: boolean;
  sectionRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  return (
    <div
      ref={sectionRef}
      className={`rounded border p-2.5 transition-colors ${
        highlighted
          ? 'border-sky-500/50 bg-slate-800/40'
          : 'border-slate-800 bg-slate-900/60'
      }`}
    >
      <div className="mb-2 flex items-center gap-1.5 border-b border-slate-800/80 pb-1.5">
        {icon}
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          {title}
        </h3>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

export function InspectorPanel({ width = 290 }: { width?: number }) {
  const inspectorOpen = useWorkstationStore((s) => s.inspectorOpen);
  const setInspectorOpen = useWorkstationStore((s) => s.setInspectorOpen);
  const rightDockMode = useWorkstationStore((s) => s.rightDockMode);
  const setRightDockMode = useWorkstationStore((s) => s.setRightDockMode);
  const focusedSection = useWorkstationStore((s) => s.focusedSection);

  const selectedObject = useWorkstationStore((s) =>
    s.objects.find((o) => o.id === s.selectedObjectId) ?? null,
  );
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const addNamedParameter = useWorkstationStore((s) => s.addNamedParameter);

  const updateObjectTransform = useWorkstationStore((s) => s.updateObjectTransform);
  const setObjectPivotPreset = useWorkstationStore((s) => s.setObjectPivotPreset);
  const updateObjectGeometry = useWorkstationStore((s) => s.updateObjectGeometry);
  const updateObjectPhysics = useWorkstationStore((s) => s.updateObjectPhysics);
  const addForceToObject = useWorkstationStore((s) => s.addForceToObject);
  const updateForceOnObject = useWorkstationStore((s) => s.updateForceOnObject);
  const removeForceFromObject = useWorkstationStore((s) => s.removeForceFromObject);
  const addDerivedToObject = useWorkstationStore((s) => s.addDerivedToObject);
  const updateDerivedOnObject = useWorkstationStore((s) => s.updateDerivedOnObject);
  const removeDerivedFromObject = useWorkstationStore((s) => s.removeDerivedFromObject);

  const transformRef = useRef<HTMLDivElement>(null);
  const geometryRef = useRef<HTMLDivElement>(null);
  const physicsRef = useRef<HTMLDivElement>(null);
  const derivedRef = useRef<HTMLDivElement>(null);

  const selectedEntry = selectedObject
    ? mathGraph.entriesByObjectId[selectedObject.id]
    : undefined;
  const analysis = useMemo(
    () => (selectedObject ? analyzeMathObject(selectedObject) : null),
    [selectedObject],
  );

  useEffect(() => {
    if (!inspectorOpen || !selectedObject) return;
    const map: Record<InspectorSection, React.RefObject<HTMLDivElement | null>> = {
      transform: transformRef,
      geometry: geometryRef,
      physics: physicsRef,
      derived: derivedRef,
    };
    map[focusedSection]?.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [focusedSection, inspectorOpen, selectedObject?.id]);

  if (!inspectorOpen) {
    return (
      <aside className="flex w-7 shrink-0 flex-col items-center gap-2 border-l border-slate-800 bg-slate-900 py-2">
        <button
          type="button"
          onClick={() => {
            setRightDockMode('inspector');
            setInspectorOpen(true);
          }}
          title="Expand Inspector"
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <Sliders className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setRightDockMode('aiTutor');
            setInspectorOpen(true);
          }}
          title="Open AI Tutor"
          className="rounded p-1 text-indigo-400 hover:bg-slate-800 hover:text-indigo-200"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  if (rightDockMode === 'aiTutor') {
    return (
      <aside
        style={{ width }}
        className="flex shrink-0 flex-col border-l border-slate-800 bg-slate-900/95"
      >
        <AITutorPanel />
      </aside>
    );
  }

  const renderDimensions = (obj: SceneObject) => {
    const dims = obj.geometry.dimensions ?? {};
    const fields: { key: keyof NonNullable<SceneObject['geometry']['dimensions']>; label: string }[] = [];

    if (
      obj.geometry.kind === 'primitive_sphere' ||
      obj.geometry.kind === 'particle' ||
      obj.geometry.kind === 'equation_3d'
    ) {
      fields.push({ key: 'radius', label: 'Radius' });
    } else if (
      obj.geometry.kind === 'primitive_box' ||
      obj.geometry.kind === 'primitive_ramp'
    ) {
      fields.push(
        { key: 'width', label: 'Width' },
        { key: 'height', label: 'Height' },
        { key: 'depth', label: 'Depth' },
      );
    } else if (obj.geometry.kind === 'primitive_plane') {
      fields.push(
        { key: 'width', label: 'Width' },
        { key: 'depth', label: 'Depth' },
      );
    }

    if (fields.length === 0) return null;

    return (
      <div className="grid grid-cols-3 gap-1.5">
        {fields.map((f) => (
          <label key={f.key} className="space-y-0.5">
            <span className="block text-[10px] text-slate-400">{f.label}</span>
            <input
              type="number"
              min={0.05}
              step={0.1}
              value={dims[f.key] ?? 1}
              onChange={(e) => {
                const v = Math.max(0.05, parseFloat(e.target.value) || 0.05);
                updateObjectGeometry(obj.id, {
                  dimensions: { [f.key]: v },
                });
              }}
              className="w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
            />
          </label>
        ))}
      </div>
    );
  };

  return (
    <aside
      style={{ width }}
      className="flex shrink-0 flex-col border-l border-slate-800 bg-slate-900/95"
    >
      {/* Header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3">
        <div className="flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Inspector
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRightDockMode('aiTutor')}
            title="Switch to AI Tutor"
            className="flex items-center gap-1 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-indigo-500/25"
          >
            <Sparkles className="h-3 w-3" />
            <span>AI Tutor</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorOpen(false)}
            title="Collapse Inspector"
            className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!selectedObject ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
          Select an object in the 3D Viewport or Browser tree to inspect and edit its components.
        </div>
      ) : (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
          {/* Object Summary Banner */}
          <div className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-100">
                {selectedObject.name}
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                {selectedObject.geometry.kind}
              </div>
            </div>
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/25"
              style={{ backgroundColor: selectedObject.geometry.color }}
            />
          </div>

          {/* Transform & Pivot */}
          <SectionCard
            title="Transform & Pivot"
            icon={<Crosshair className="h-3.5 w-3.5 text-amber-400" />}
            highlighted={focusedSection === 'transform'}
            sectionRef={transformRef}
          >
            <Vec3Row
              label="Position"
              unit="m"
              value={selectedObject.transform.position}
              onChange={(pos) =>
                updateObjectTransform(selectedObject.id, { position: pos })
              }
            />

            <Vec3Row
              label="Rotation"
              unit="deg"
              step={1}
              value={[
                radToDeg(selectedObject.transform.rotation[0]),
                radToDeg(selectedObject.transform.rotation[1]),
                radToDeg(selectedObject.transform.rotation[2]),
              ]}
              onChange={(degVec) =>
                updateObjectTransform(selectedObject.id, {
                  rotation: [
                    degToRad(degVec[0]),
                    degToRad(degVec[1]),
                    degToRad(degVec[2]),
                  ],
                })
              }
            />

            <Vec3Row
              label="Scale"
              step={0.1}
              value={selectedObject.transform.scale}
              onChange={(scl) =>
                updateObjectTransform(selectedObject.id, {
                  scale: [
                    Math.max(0.01, scl[0]),
                    Math.max(0.01, scl[1]),
                    Math.max(0.01, scl[2]),
                  ],
                })
              }
            />

            <Vec3Row
              label="Pivot Offset (Local)"
              unit="m"
              value={selectedObject.transform.pivot}
              onChange={(piv) =>
                updateObjectTransform(selectedObject.id, { pivot: piv })
              }
            />

            <div className="grid grid-cols-3 gap-1 pt-0.5">
              {(['center', 'bottom', 'origin'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setObjectPivotPreset(selectedObject.id, preset)}
                  className="rounded border border-slate-700 bg-slate-800/90 py-1 text-[10px] font-medium capitalize text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-300"
                  title={`Snap pivot to ${preset} while keeping mesh stationary`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </SectionCard>

          {/* Geometry & Equation */}
          <SectionCard
            title="Geometry & Equation"
            icon={<FunctionSquare className="h-3.5 w-3.5 text-purple-400" />}
            highlighted={focusedSection === 'geometry'}
            sectionRef={geometryRef}
          >
            <ErrorBoundary
              fallbackRender={() => (
                <input
                  type="text"
                  value={selectedObject.geometry.equation}
                  onChange={(e) =>
                    updateObjectGeometry(selectedObject.id, {
                      equation: sanitizeForMathJS(e.target.value),
                    })
                  }
                  className="w-full rounded border border-slate-700/80 bg-slate-950 px-2 py-1 font-mono text-xs text-sky-300 outline-none focus:border-sky-500"
                />
              )}
            >
              <LiveMathInput
                value={selectedObject.geometry.equation}
                onChange={(expr) =>
                  updateObjectGeometry(selectedObject.id, {
                    equation: expr,
                  })
                }
              />
            </ErrorBoundary>

            {/* Rendered KaTeX Preview */}
            {selectedObject.geometry.equation && (
              <div className="rounded border border-slate-800/80 bg-slate-950/60 px-2 py-1.5 text-xs text-slate-200">
                <KatexFormula equation={selectedObject.geometry.equation} />
              </div>
            )}

            {/* Inline DAG / Syntax / Circular Dependency Error Badge */}
            {selectedEntry?.error && (
              <div className="flex items-start gap-1.5 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{selectedEntry.error}</span>
              </div>
            )}

            {/* Undefined Free Variables -> 1-Click Add to Global Parameters */}
            {selectedEntry && selectedEntry.freeVariables.length > 0 && (
              <div className="space-y-1 rounded border border-amber-500/40 bg-amber-500/10 p-2">
                <div className="text-[10px] font-medium text-amber-300">
                  Undefined free variables detected:
                </div>
                <div className="flex flex-wrap gap-1">
                  {selectedEntry.freeVariables.map((varName) => (
                    <button
                      key={varName}
                      type="button"
                      onClick={() => addNamedParameter(varName)}
                      className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-500/35"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      Add &quot;{varName}&quot; to Global Parameters
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bounds & Restricted-Domain Analysis */}
            {analysis && (
              <div className="space-y-1 rounded border border-slate-800/80 bg-slate-950/50 px-2 py-1.5 text-[10px] text-slate-400">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">Domain / Bounds:</span>
                  <span className="font-mono text-sky-300">{analysis.boundsLabel}</span>
                </div>
                {analysis.domainHints.map((hint) => (
                  <div key={hint} className="flex items-start gap-1 text-amber-300/90">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{hint}</span>
                  </div>
                ))}
              </div>
            )}

            {/* 1-Click Symbolic Math Actions */}
            {analysis?.supportsDerivative && (
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const deriv = computeSymbolicDerivative(selectedObject);
                    if (deriv) {
                      addDerivedToObject(selectedObject.id, deriv);
                    }
                  }}
                  className="flex items-center justify-center gap-1 rounded border border-indigo-500/40 bg-indigo-500/15 py-1 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  <Sparkles className="h-3 w-3" />
                  + Add Derivative
                </button>
                {selectedObject.geometry.kind === 'equation_1d' && (
                  <button
                    type="button"
                    onClick={() => {
                      const tangent = computeTangentLine(
                        selectedObject,
                        mathGraph.evalScope,
                        1,
                      );
                      if (tangent) {
                        addDerivedToObject(selectedObject.id, tangent);
                      }
                    }}
                    className="flex items-center justify-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
                  >
                    <Plus className="h-3 w-3" />
                    + Add Tangent Line
                  </button>
                )}
              </div>
            )}

            {renderDimensions(selectedObject)}

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="color"
                  value={selectedObject.geometry.color}
                  onChange={(e) =>
                    updateObjectGeometry(selectedObject.id, {
                      color: e.target.value,
                    })
                  }
                  className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-slate-950"
                />
                <span>Color</span>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(selectedObject.geometry.wireframe)}
                  onChange={(e) =>
                    updateObjectGeometry(selectedObject.id, {
                      wireframe: e.target.checked,
                    })
                  }
                  className="accent-sky-400"
                />
                <span>Wireframe</span>
              </label>
            </div>
          </SectionCard>

          {/* Rigid Body & Forces */}
          <SectionCard
            title="Rigid Body & Forces"
            icon={<Shield className="h-3.5 w-3.5 text-emerald-400" />}
            highlighted={focusedSection === 'physics'}
            sectionRef={physicsRef}
          >
            <div className="flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={selectedObject.physics.enabled}
                  onChange={(e) =>
                    updateObjectPhysics(selectedObject.id, {
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-emerald-400"
                />
                <span>Enable Rigid Body</span>
              </label>

              <select
                value={selectedObject.physics.bodyType}
                onChange={(e) =>
                  updateObjectPhysics(selectedObject.id, {
                    bodyType: e.target.value as PhysicsComponent['bodyType'],
                  })
                }
                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-200 outline-none focus:border-sky-500"
              >
                <option value="dynamic">Dynamic</option>
                <option value="fixed">Fixed</option>
                <option value="kinematic">Kinematic</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="space-y-0.5">
                <span className="block text-[10px] text-slate-400">Mass (kg)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={selectedObject.physics.mass}
                  onChange={(e) =>
                    updateObjectPhysics(selectedObject.id, {
                      mass: Math.max(0, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                />
              </label>

              <label className="space-y-0.5">
                <span className="block text-[10px] text-slate-400">Restitution</span>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObject.physics.restitution}
                  onChange={(e) =>
                    updateObjectPhysics(selectedObject.id, {
                      restitution: Math.max(
                        0,
                        Math.min(1, parseFloat(e.target.value) || 0),
                      ),
                    })
                  }
                  className="w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                />
              </label>

              <label className="space-y-0.5">
                <span className="block text-[10px] text-slate-400">Friction</span>
                <input
                  type="number"
                  min={0}
                  max={2}
                  step={0.05}
                  value={selectedObject.physics.friction}
                  onChange={(e) =>
                    updateObjectPhysics(selectedObject.id, {
                      friction: Math.max(0, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                />
              </label>
            </div>

            <Vec3Row
              label="Initial Velocity"
              unit="m/s"
              value={selectedObject.physics.initialVelocity}
              onChange={(v) =>
                updateObjectPhysics(selectedObject.id, { initialVelocity: v })
              }
            />

            {/* Forces List */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                  <Zap className="h-3 w-3 text-amber-400" />
                  Force Vectors ({selectedObject.physics.forces.length})
                </span>
                <button
                  type="button"
                  onClick={() => addForceToObject(selectedObject.id)}
                  className="flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-amber-500/25"
                >
                  <Plus className="h-2.5 w-2.5" />
                  Add
                </button>
              </div>

              {selectedObject.physics.forces.map((force) => (
                <div
                  key={force.id}
                  className="space-y-1 rounded border border-slate-800 bg-slate-950/70 p-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={force.color}
                      onChange={(e) =>
                        updateForceOnObject(selectedObject.id, force.id, {
                          color: e.target.value,
                        })
                      }
                      className="h-4 w-5 cursor-pointer rounded border border-slate-700 bg-transparent"
                    />
                    <input
                      type="text"
                      value={force.name}
                      onChange={(e) =>
                        updateForceOnObject(selectedObject.id, force.id, {
                          name: e.target.value,
                        })
                      }
                      className="min-w-0 flex-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200 outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        removeForceFromObject(selectedObject.id, force.id)
                      }
                      className="rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[0, 1, 2].map((idx) => (
                      <input
                        key={idx}
                        type="number"
                        step={0.5}
                        value={force.vector[idx]}
                        onChange={(e) => {
                          const next: [number, number, number] = [
                            ...force.vector,
                          ] as [number, number, number];
                          next[idx] = parseFloat(e.target.value) || 0;
                          updateForceOnObject(selectedObject.id, force.id, {
                            vector: next,
                          });
                        }}
                        className="w-full rounded border border-slate-800 bg-slate-900 px-1 py-0.5 font-mono text-[10px] text-slate-200 outline-none focus:border-sky-500"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* Derived Functions */}
          <SectionCard
            title="Derived Functions"
            icon={<FunctionSquare className="h-3.5 w-3.5 text-indigo-400" />}
            highlighted={focusedSection === 'derived'}
            sectionRef={derivedRef}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Analytical &amp; Telemetry Expressions
              </span>
              <button
                type="button"
                onClick={() => addDerivedToObject(selectedObject.id)}
                className="flex items-center gap-0.5 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 hover:bg-indigo-500/25"
              >
                <Plus className="h-2.5 w-2.5" />
                Add
              </button>
            </div>

            {selectedObject.derived.length === 0 ? (
              <div className="text-[11px] text-slate-500">
                No derived functions attached yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {selectedObject.derived.map((der) => {
                  const derEntry = mathGraph.entriesByDerivedId[der.id];
                  return (
                    <div
                      key={der.id}
                      className="space-y-1 rounded border border-slate-800 bg-slate-950/70 p-1.5"
                    >
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={der.label}
                          onChange={(e) =>
                            updateDerivedOnObject(selectedObject.id, der.id, {
                              label: e.target.value,
                            })
                          }
                          className="min-w-0 flex-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200 outline-none focus:border-sky-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDerivedOnObject(selectedObject.id, der.id, {
                              visible: !der.visible,
                            })
                          }
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        >
                          {der.visible ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-slate-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            removeDerivedFromObject(selectedObject.id, der.id)
                          }
                          className="rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={der.equation}
                        onChange={(e) =>
                          updateDerivedOnObject(selectedObject.id, der.id, {
                            equation: e.target.value,
                          })
                        }
                        className="w-full rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300 outline-none focus:border-sky-500"
                      />
                      {der.equation && (
                        <div className="rounded bg-slate-900/60 px-1.5 py-0.5 text-[11px] text-slate-300">
                          <KatexFormula equation={der.equation} />
                        </div>
                      )}
                      {derEntry?.error && (
                        <div className="flex items-center gap-1 text-[10px] text-rose-400">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span className="truncate">{derEntry.error}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </aside>
  );
}
