import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronDown,
  ChevronRight,
  Circle,
  Crosshair,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FunctionSquare,
  Pencil,
  Shield,
  Spline,
  Trash2,
} from 'lucide-react';
import {
  useWorkstationStore,
  type InspectorSection,
  type SceneObject,
} from '../../store/useWorkstationStore';
import { formatNumeric } from '../../utils/mathEval';
import { KatexFormula } from '../math/KatexFormula';

function getObjectIcon(kind: SceneObject['geometry']['kind']) {
  switch (kind) {
    case 'primitive_sphere':
    case 'particle':
      return <Circle className="h-3.5 w-3.5 text-orange-400" />;
    case 'primitive_box':
    case 'primitive_ramp':
    case 'primitive_plane':
      return <Box className="h-3.5 w-3.5 text-sky-400" />;
    default:
      return <Spline className="h-3.5 w-3.5 text-purple-400" />;
  }
}

export function SceneBrowser() {
  const objects = useWorkstationStore((s) => s.objects);
  const mathGraph = useWorkstationStore((s) => s.mathGraph);
  const selectedObjectId = useWorkstationStore((s) => s.selectedObjectId);
  const focusedSection = useWorkstationStore((s) => s.focusedSection);
  const selectObject = useWorkstationStore((s) => s.selectObject);
  const setInspectorOpen = useWorkstationStore((s) => s.setInspectorOpen);
  const toggleObjectExpanded = useWorkstationStore((s) => s.toggleObjectExpanded);
  const toggleObjectVisibility = useWorkstationStore((s) => s.toggleObjectVisibility);
  const renameObject = useWorkstationStore((s) => s.renameObject);
  const updateObjectGeometry = useWorkstationStore((s) => s.updateObjectGeometry);
  const deleteObject = useWorkstationStore((s) => s.deleteObject);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const startRename = (obj: SceneObject, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(obj.id);
    setDraftName(obj.name);
  };

  const commitRename = (id: string) => {
    if (draftName.trim()) {
      renameObject(id, draftName.trim());
    }
    setEditingId(null);
  };

  const handleSelectSubRow = (id: string, section: InspectorSection) => {
    selectObject(id, section);
    setInspectorOpen(true);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col border-b border-slate-800 bg-slate-900/95">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          Browser ({objects.length})
        </span>
        <span className="text-[10px] text-slate-500">SceneObject Tree</span>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5">
        {objects.length === 0 ? (
          <div className="flex h-28 flex-col items-center justify-center rounded border border-dashed border-slate-800 px-3 text-center text-xs text-slate-500">
            No objects in scene. Use the Math or Physics ribbon tab to insert objects.
          </div>
        ) : (
          <div className="space-y-1">
            {objects.map((obj) => {
              const isSelected = obj.id === selectedObjectId;
              const isEditing = editingId === obj.id;
              const dagEntry = mathGraph.entriesByObjectId[obj.id];
              const hasDagError = Boolean(dagEntry?.error);

              return (
                <div
                  key={obj.id}
                  className={`rounded border transition-colors ${
                    isSelected
                      ? 'border-sky-500/40 bg-slate-800/75'
                      : 'border-transparent hover:bg-slate-800/40'
                  }`}
                >
                  {/* Folder Header Row */}
                  <div
                    onClick={() => selectObject(obj.id)}
                    className="group flex h-7 cursor-pointer items-center gap-1 px-1.5"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleObjectExpanded(obj.id);
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
                      title={obj.expanded ? 'Collapse folder' : 'Expand folder'}
                    >
                      {obj.expanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {obj.expanded ? (
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-400/90" />
                    ) : (
                      <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                    )}

                    {/* Color Picker Dot */}
                    <label
                      onClick={(e) => e.stopPropagation()}
                      title="Change object color"
                      className="relative flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25"
                        style={{ backgroundColor: obj.geometry.color }}
                      />
                      <input
                        type="color"
                        value={obj.geometry.color}
                        onChange={(e) =>
                          updateObjectGeometry(obj.id, { color: e.target.value })
                        }
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    {/* Name / Inline Rename */}
                    {isEditing ? (
                      <input
                        type="text"
                        autoFocus
                        value={draftName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => commitRename(obj.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(obj.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="min-w-0 flex-1 rounded border border-sky-500 bg-slate-950 px-1 py-0.5 text-xs text-white outline-none"
                      />
                    ) : (
                      <span
                        onDoubleClick={(e) => startRename(obj, e)}
                        className={`min-w-0 flex-1 truncate text-xs font-medium ${
                          obj.visible ? 'text-slate-200' : 'text-slate-500 line-through'
                        }`}
                        title={`${obj.name} (double-click to rename)`}
                      >
                        {obj.name}
                      </span>
                    )}

                    {/* Row Actions */}
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={(e) => startRename(obj, e)}
                          title="Rename object"
                          className="rounded p-0.5 text-slate-500 opacity-0 transition-opacity hover:bg-slate-700 hover:text-slate-200 group-hover:opacity-100"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleObjectVisibility(obj.id);
                        }}
                        title={obj.visible ? 'Hide object' : 'Show object'}
                        className={`rounded p-0.5 transition-colors hover:bg-slate-700 ${
                          obj.visible ? 'text-slate-400 hover:text-white' : 'text-slate-600'
                        }`}
                      >
                        {obj.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteObject(obj.id);
                        }}
                        title="Delete object"
                        className="rounded p-0.5 text-slate-500 opacity-0 transition-opacity hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Component Sub-Rows */}
                  {obj.expanded && (
                    <div className="ml-5 space-y-0.5 border-l border-slate-700/70 pb-1.5 pl-2 pr-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectSubRow(obj.id, 'geometry')}
                        className={`flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[11px] transition-colors ${
                          isSelected && focusedSection === 'geometry'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          {getObjectIcon(obj.geometry.kind)}
                          <span className="truncate">Geometry &amp; Equation</span>
                          {hasDagError && (
                            <span title={dagEntry?.error ?? 'Equation error'}>
                              <AlertTriangle className="h-3 w-3 shrink-0 text-rose-400" />
                            </span>
                          )}
                        </span>
                        <span className="ml-1 max-w-[95px] truncate text-[10px] text-slate-300">
                          {obj.geometry.equation ? (
                            <KatexFormula equation={obj.geometry.equation} />
                          ) : (
                            obj.geometry.kind
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectSubRow(obj.id, 'transform')}
                        className={`flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[11px] transition-colors ${
                          isSelected && focusedSection === 'transform'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                          <span>Transform &amp; Pivot</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({formatNumeric(obj.transform.position[0], 1)},
                          {formatNumeric(obj.transform.position[1], 1)},
                          {formatNumeric(obj.transform.position[2], 1)})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectSubRow(obj.id, 'physics')}
                        className={`flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[11px] transition-colors ${
                          isSelected && focusedSection === 'physics'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Shield className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Rigid Body &amp; Forces</span>
                        </span>
                        <span
                          className={`rounded px-1 text-[10px] ${
                            obj.physics.enabled
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {obj.physics.enabled
                            ? `${obj.physics.bodyType}${obj.physics.forces.length > 0 ? ` · ${obj.physics.forces.length}F` : ''}`
                            : 'off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectSubRow(obj.id, 'derived')}
                        className={`flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[11px] transition-colors ${
                          isSelected && focusedSection === 'derived'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <FunctionSquare className="h-3.5 w-3.5 text-indigo-400" />
                          <span>Derived Functions</span>
                        </span>
                        <span className="flex items-center gap-0.5 font-mono text-[10px] text-slate-500">
                          <Activity className="h-2.5 w-2.5" />
                          {obj.derived.length}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
