import { Activity, CheckCircle2, Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { useWorkstationStore } from '../../store/useWorkstationStore';
import { formatNumeric } from '../../utils/mathEval';

const TOOL_LABELS = {
  select: 'Select [Q]',
  translate: 'Move [W]',
  rotate: 'Rotate [E]',
  scale: 'Scale [R]',
  editPivot: 'Edit Pivot [P]',
} as const;

export function TimelineBar() {
  const isPlaying = useWorkstationStore((s) => s.isPlaying);
  const togglePlaying = useWorkstationStore((s) => s.togglePlaying);
  const resetSimulation = useWorkstationStore((s) => s.resetSimulation);
  const globalTime = useWorkstationStore((s) => s.globalTime);
  const maxTime = useWorkstationStore((s) => s.maxTime);
  const setGlobalTime = useWorkstationStore((s) => s.setGlobalTime);
  const timeScale = useWorkstationStore((s) => s.timeScale);
  const setTimeScale = useWorkstationStore((s) => s.setTimeScale);
  const telemetryOpen = useWorkstationStore((s) => s.telemetryOpen);
  const toggleTelemetryOpen = useWorkstationStore((s) => s.toggleTelemetryOpen);

  const transformMode = useWorkstationStore((s) => s.transformMode);
  const snapEnabled = useWorkstationStore((s) => s.snapEnabled);
  const objects = useWorkstationStore((s) => s.objects);
  const selectedObject = useWorkstationStore((s) =>
    s.objects.find((o) => o.id === s.selectedObjectId) ?? null,
  );
  const saveStatus = useWorkstationStore((s) => s.saveStatus);
  const lastSavedAt = useWorkstationStore((s) => s.lastSavedAt);

  return (
    <footer className="flex shrink-0 flex-col border-t border-slate-800 bg-slate-900 select-none">
      {/* Timeline Scrubber */}
      <div className="flex h-9 items-center gap-3 border-b border-slate-800/80 px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={togglePlaying}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
              isPlaying
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30'
            }`}
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={resetSimulation}
            title="Reset t = 0"
            className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs text-slate-300">
          <Clock className="h-3.5 w-3.5 text-sky-400" />
          <span className="w-16 text-right text-sky-300">
            t = {formatNumeric(globalTime, 2)}s
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={maxTime}
          step={0.01}
          value={globalTime}
          onChange={(e) => setGlobalTime(parseFloat(e.target.value))}
          aria-label="Simulation timeline scrubber"
          className="h-1.5 flex-1 cursor-pointer accent-sky-400"
        />

        <span className="font-mono text-[11px] text-slate-500">
          {maxTime.toFixed(0)}s
        </span>

        <div className="flex items-center gap-1">
          {[0.25, 0.5, 1, 2].map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => setTimeScale(scale)}
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                timeScale === scale
                  ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {scale}x
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggleTelemetryOpen}
          title="Toggle Telemetry Graph Drawer"
          className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
            telemetryOpen
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Telemetry</span>
        </button>
      </div>

      {/* Thin Status Bar */}
      <div className="flex h-6 items-center justify-between bg-slate-950 px-3 text-[11px] text-slate-400">
        <div className="flex items-center gap-4">
          <span>
            Tool:{' '}
            <strong className="font-medium text-sky-300">
              {TOOL_LABELS[transformMode]}
            </strong>
          </span>
          <span>
            Snap:{' '}
            <strong
              className={snapEnabled ? 'text-amber-300' : 'text-slate-500'}
            >
              {snapEnabled ? 'ON' : 'OFF'}
            </strong>
          </span>
          <span>
            Selected:{' '}
            <strong className="font-medium text-slate-200">
              {selectedObject ? selectedObject.name : 'None'}
            </strong>
          </span>
          <span className="text-slate-500">
            Objects: <strong className="text-slate-300">{objects.length}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {window.electronAPI?.isElectron && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30">
              Desktop
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <CheckCircle2
              className={`h-3 w-3 ${
                saveStatus === 'saved'
                  ? 'text-emerald-400'
                  : saveStatus === 'saving'
                    ? 'text-amber-400'
                    : 'text-slate-500'
              }`}
            />
            <span>
              {saveStatus === 'saved'
                ? `Auto-saved${lastSavedAt ? ` at ${lastSavedAt}` : ''}`
                : saveStatus === 'saving'
                  ? 'Saving...'
                  : 'Modified'}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
