import { AlertCircle, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useWorkstationStore } from '../../store/useWorkstationStore';
import { formatNumeric } from '../../utils/mathEval';

export function ParameterManager({ height = 270 }: { height?: number }) {
  const parameters = useWorkstationStore((s) => s.parameters);
  const parameterErrors = useWorkstationStore((s) => s.parameterErrors);
  const addParameter = useWorkstationStore((s) => s.addParameter);
  const updateParameter = useWorkstationStore((s) => s.updateParameter);
  const deleteParameter = useWorkstationStore((s) => s.deleteParameter);
  const beginTransaction = useWorkstationStore((s) => s.beginTransaction);
  const commitTransaction = useWorkstationStore((s) => s.commitTransaction);

  return (
    <section
      style={{ height }}
      className="flex shrink-0 flex-col bg-slate-900"
    >
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Global Parameters
          </span>
        </div>
        <button
          type="button"
          onClick={addParameter}
          title="Add Parameter"
          className="flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300 transition-colors hover:bg-sky-500/25"
        >
          <Plus className="h-3 w-3" />
          Add
        </button>
      </div>

      {/* Table Header */}
      <div className="grid grid-cols-[62px_1fr_54px_20px] items-center gap-1 border-b border-slate-800/80 bg-slate-950/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        <span>Name</span>
        <span>Expression</span>
        <span className="text-right">Value</span>
        <span />
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
        {parameters.map((param) => {
          const err = parameterErrors[param.id];
          const sliderValue = Number.isFinite(param.value)
            ? Math.max(param.min, Math.min(param.max, param.value))
            : param.min;

          return (
            <div key={param.id} className="px-2 py-1.5 hover:bg-slate-800/35">
              {/* Row 1: Name | Expression | Value | Delete */}
              <div className="grid grid-cols-[62px_1fr_54px_20px] items-center gap-1">
                <input
                  type="text"
                  value={param.name}
                  onChange={(e) =>
                    updateParameter(param.id, { name: e.target.value })
                  }
                  aria-label="Parameter name"
                  className="w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-sky-300 outline-none focus:border-sky-500"
                />

                <input
                  type="text"
                  value={param.expression}
                  onChange={(e) =>
                    updateParameter(param.id, { expression: e.target.value })
                  }
                  aria-label="Parameter expression"
                  placeholder="expr"
                  className={`w-full rounded border bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] outline-none ${
                    err
                      ? 'border-rose-500/80 text-rose-300'
                      : 'border-slate-700/80 text-slate-200 focus:border-sky-500'
                  }`}
                />

                <div
                  className="truncate text-right font-mono text-[11px] text-emerald-300"
                  title={
                    err
                      ? err
                      : `${param.value}${param.unit ? ` ${param.unit}` : ''}`
                  }
                >
                  {err ? (
                    <span className="inline-flex items-center justify-end text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span>{formatNumeric(param.value, 2)}</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => deleteParameter(param.id)}
                  title="Delete parameter"
                  className="flex items-center justify-center rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              {/* Row 2: Live Slider + Min/Max readout */}
              <div className="mt-1 flex items-center gap-1.5">
                <span className="w-7 text-[9px] font-mono text-slate-500">
                  {param.min}
                </span>
                <input
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={sliderValue}
                  onPointerDown={beginTransaction}
                  onPointerUp={commitTransaction}
                  onChange={(e) =>
                    updateParameter(
                      param.id,
                      { expression: e.target.value },
                      false,
                    )
                  }
                  className="h-1 flex-1 cursor-pointer accent-sky-400"
                />
                <span className="w-8 text-right text-[9px] font-mono text-slate-500">
                  {param.max}
                </span>
                {param.unit && (
                  <span className="rounded bg-slate-800 px-1 text-[9px] text-slate-400">
                    {param.unit}
                  </span>
                )}
              </div>

              {err && (
                <div className="mt-0.5 truncate text-[10px] text-rose-400">
                  {err}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
