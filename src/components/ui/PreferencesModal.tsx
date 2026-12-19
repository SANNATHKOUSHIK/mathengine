import { RotateCcw, Settings, X } from 'lucide-react';
import {
  useWorkstationStore,
  type ThemePreset,
} from '../../store/useWorkstationStore';

const THEME_OPTIONS: {
  id: ThemePreset;
  name: string;
  description: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'charcoal',
    name: 'Charcoal Dark',
    description: 'Neutral CAD gray without blue tint',
    swatches: ['#0c0c0e', '#141417', '#27272c'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Black',
    description: 'Deep pure dark contrast',
    swatches: ['#050506', '#0b0b0d', '#202026'],
  },
  {
    id: 'slate',
    name: 'Slate Blue',
    description: 'Cool zinc-navy tone',
    swatches: ['#090d16', '#0f172a', '#1e293b'],
  },
];

export function PreferencesModal() {
  const open = useWorkstationStore((s) => s.preferencesOpen);
  const setOpen = useWorkstationStore((s) => s.setPreferencesOpen);
  const prefs = useWorkstationStore((s) => s.preferences);
  const updatePreferences = useWorkstationStore((s) => s.updatePreferences);
  const resetPreferences = useWorkstationStore((s) => s.resetPreferences);

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Preferences
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetPreferences}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {/* Appearance / Theme */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Appearance &amp; Theme
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((opt) => {
                const active = prefs.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePreferences({ theme: opt.id })}
                    className={`rounded border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-1">
                      {opt.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-4 w-4 rounded border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="font-semibold text-zinc-100">{opt.name}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3D Viewport */}
          <section className="space-y-2.5 rounded border border-zinc-800 bg-zinc-950/50 p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              3D Viewport
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-zinc-200">Camera Field of View (FOV)</div>
                <div className="text-[10px] text-zinc-500">Perspective lens angle (35°–75°)</div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={35}
                  max={75}
                  step={1}
                  value={prefs.cameraFov}
                  onChange={(e) =>
                    updatePreferences({ cameraFov: Number(e.target.value) })
                  }
                  className="w-28 accent-sky-400"
                />
                <span className="w-9 text-right font-mono text-zinc-200">
                  {prefs.cameraFov}°
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.highDpiViewport}
                  onChange={(e) =>
                    updatePreferences({ highDpiViewport: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>High-DPI Rendering</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.defaultShowGrid}
                  onChange={(e) =>
                    updatePreferences({ defaultShowGrid: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Show Infinite Grid</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.defaultShowAxes}
                  onChange={(e) =>
                    updatePreferences({ defaultShowAxes: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Show World Axes</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.defaultShowFBD}
                  onChange={(e) =>
                    updatePreferences({ defaultShowFBD: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Show FBD Force Arrows</span>
              </label>
            </div>
          </section>

          {/* Snapping */}
          <section className="space-y-2 rounded border border-zinc-800 bg-zinc-950/50 p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Gizmo Snap Increments
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">Move Step (m)</span>
                <input
                  type="number"
                  min={0.01}
                  step={0.05}
                  value={prefs.snapTranslate}
                  onChange={(e) =>
                    updatePreferences({
                      snapTranslate: Math.max(0.01, parseFloat(e.target.value) || 0.25),
                    })
                  }
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-zinc-100 outline-none focus:border-sky-500"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">Rotate Step (deg)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={prefs.snapRotateDeg}
                  onChange={(e) =>
                    updatePreferences({
                      snapRotateDeg: Math.max(1, parseFloat(e.target.value) || 15),
                    })
                  }
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-zinc-100 outline-none focus:border-sky-500"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">Scale Step</span>
                <input
                  type="number"
                  min={0.01}
                  step={0.05}
                  value={prefs.snapScale}
                  onChange={(e) =>
                    updatePreferences({
                      snapScale: Math.max(0.01, parseFloat(e.target.value) || 0.1),
                    })
                  }
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-zinc-100 outline-none focus:border-sky-500"
                />
              </label>
            </div>
          </section>

          {/* Simulation & Export */}
          <section className="space-y-2.5 rounded border border-zinc-800 bg-zinc-950/50 p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Simulation &amp; Workspace
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-zinc-200">Timeline Duration (s)</div>
                <div className="text-[10px] text-zinc-500">Maximum scrubber time (5s–60s)</div>
              </div>
              <input
                type="number"
                min={5}
                max={60}
                step={5}
                value={prefs.maxTime}
                onChange={(e) =>
                  updatePreferences({
                    maxTime: Math.max(5, Math.min(60, parseFloat(e.target.value) || 20)),
                  })
                }
                className="w-20 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-mono text-zinc-100 outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.autoPlayOnRecord}
                  onChange={(e) =>
                    updatePreferences({ autoPlayOnRecord: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Auto-Play on Video Record</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={prefs.showTelemetryDrawer}
                  onChange={(e) =>
                    updatePreferences({ showTelemetryDrawer: e.target.checked })
                  }
                  className="accent-sky-400"
                />
                <span>Show Live Telemetry Graph</span>
              </label>
            </div>
          </section>

          {/* AI Backend */}
          <section className="space-y-1.5 rounded border border-zinc-800 bg-zinc-950/50 p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              AI Tutor Backend
            </h3>
            <input
              type="url"
              value={prefs.aiEndpointOverride}
              onChange={(e) =>
                updatePreferences({ aiEndpointOverride: e.target.value })
              }
              placeholder={
                (import.meta.env.VITE_AI_API_URL as string | undefined) ||
                'Optional custom endpoint URL (e.g. https://api.example.com/solve)'
              }
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-[11px] text-zinc-200 outline-none focus:border-sky-500"
            />
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-zinc-800 px-4 py-2.5 text-[11px] text-zinc-500">
          <span>Preferences are saved automatically in local storage.</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded bg-sky-500/20 px-3 py-1 font-medium text-sky-300 ring-1 ring-sky-500/40 hover:bg-sky-500/30"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
