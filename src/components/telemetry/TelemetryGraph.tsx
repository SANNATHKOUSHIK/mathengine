import { useMemo, useState } from 'react';
import { Activity, ChevronDown, Trash2 } from 'lucide-react';
import { useWorkstationStore } from '../../store/useWorkstationStore';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import { formatNumeric } from '../../utils/mathEval';

interface SeriesConfig {
  key: 'y' | 'speed' | 'ke' | 'pe';
  label: string;
  unit: string;
  color: string;
}

const SERIES: SeriesConfig[] = [
  { key: 'y', label: 'y(t)', unit: 'm', color: '#38bdf8' },
  { key: 'speed', label: '|v(t)|', unit: 'm/s', color: '#22c55e' },
  { key: 'ke', label: 'KE(t)', unit: 'J', color: '#f59e0b' },
  { key: 'pe', label: 'PE(t)', unit: 'J', color: '#a855f7' },
];

export function TelemetryGraph() {
  const telemetryOpen = useWorkstationStore((s) => s.telemetryOpen);
  const toggleTelemetryOpen = useWorkstationStore((s) => s.toggleTelemetryOpen);
  const selectedObject = useWorkstationStore((s) =>
    s.objects.find((o) => o.id === s.selectedObjectId) ?? null,
  );

  const samples = useTelemetryStore((s) => s.samples);
  const sampleObjId = useTelemetryStore((s) => s.objectId);
  const clearSamples = useTelemetryStore((s) => s.clearSamples);

  const [enabledKeys, setEnabledKeys] = useState<Record<SeriesConfig['key'], boolean>>({
    y: true,
    speed: true,
    ke: true,
    pe: true,
  });

  const activeSamples =
    selectedObject && sampleObjId === selectedObject.id ? samples : [];
  const latest = activeSamples[activeSamples.length - 1] ?? null;

  const chartData = useMemo(() => {
    if (activeSamples.length < 2) return null;

    const width = 680;
    const height = 112;
    const padX = 8;
    const padY = 8;

    const tMin = activeSamples[0].t;
    const tMax = Math.max(tMin + 0.5, activeSamples[activeSamples.length - 1].t);

    let vMin = 0;
    let vMax = 1;
    let initialized = false;

    for (const s of activeSamples) {
      for (const cfg of SERIES) {
        if (!enabledKeys[cfg.key]) continue;
        const val = s[cfg.key];
        if (!Number.isFinite(val)) continue;
        if (!initialized) {
          vMin = val;
          vMax = val;
          initialized = true;
        } else {
          if (val < vMin) vMin = val;
          if (val > vMax) vMax = val;
        }
      }
    }

    if (Math.abs(vMax - vMin) < 0.5) {
      vMin -= 0.5;
      vMax += 0.5;
    } else {
      const margin = (vMax - vMin) * 0.08;
      vMin -= margin;
      vMax += margin;
    }

    const toX = (t: number) =>
      padX + ((t - tMin) / (tMax - tMin)) * (width - padX * 2);
    const toY = (v: number) =>
      height - padY - ((v - vMin) / (vMax - vMin)) * (height - padY * 2);

    const paths = SERIES.filter((cfg) => enabledKeys[cfg.key]).map((cfg) => {
      const d = activeSamples
        .map((s, idx) => {
          const x = toX(s.t).toFixed(1);
          const y = toY(s[cfg.key]).toFixed(1);
          return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
        })
        .join(' ');
      return { ...cfg, d };
    });

    const zeroY = vMin <= 0 && vMax >= 0 ? toY(0) : null;

    return { width, height, paths, vMin, vMax, tMin, tMax, zeroY };
  }, [activeSamples, enabledKeys]);

  if (!telemetryOpen) return null;

  return (
    <section className="flex h-40 shrink-0 flex-col border-t border-slate-800 bg-slate-900/95">
      {/* Header Bar */}
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/70 px-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span>Live Telemetry</span>
          </div>
          {selectedObject && (
            <span className="text-[11px] text-slate-400">
              {selectedObject.name}
              {!selectedObject.physics.enabled && ' (enable Rigid Body to sample)'}
            </span>
          )}
        </div>

        {/* Series Toggles & Live Readout */}
        <div className="flex items-center gap-2">
          {SERIES.map((cfg) => {
            const active = enabledKeys[cfg.key];
            const val = latest ? latest[cfg.key] : null;
            return (
              <button
                key={cfg.key}
                type="button"
                onClick={() =>
                  setEnabledKeys((prev) => ({
                    ...prev,
                    [cfg.key]: !prev[cfg.key],
                  }))
                }
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono transition-opacity ${
                  active
                    ? 'bg-slate-800/90 text-slate-200 ring-1 ring-slate-700'
                    : 'bg-slate-900 text-slate-500 opacity-50'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cfg.color }}
                />
                <span>{cfg.label}</span>
                {val !== null && (
                  <span style={{ color: cfg.color }}>
                    {formatNumeric(val, 2)}
                    {cfg.unit}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={clearSamples}
            title="Clear telemetry samples"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <Trash2 className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={toggleTelemetryOpen}
            title="Collapse Telemetry Drawer"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Oscilloscope Plot Canvas */}
      <div className="relative flex flex-1 items-center justify-center bg-slate-950/90 px-3 py-1">
        {!chartData ? (
          <div className="text-xs text-slate-500">
            {selectedObject?.physics.enabled
              ? 'Press Play [Space] to record live rigid-body kinematics and energy telemetry.'
              : 'Select a rigid-body object and press Play [Space] to stream live telemetry.'}
          </div>
        ) : (
          <div className="relative h-full w-full">
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              {/* Grid lines */}
              {[0.25, 0.5, 0.75].map((f) => (
                <line
                  key={f}
                  x1={0}
                  x2={chartData.width}
                  y1={chartData.height * f}
                  y2={chartData.height * f}
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              ))}
              {chartData.zeroY !== null && (
                <line
                  x1={0}
                  x2={chartData.width}
                  y1={chartData.zeroY}
                  y2={chartData.zeroY}
                  stroke="#334155"
                  strokeWidth={1}
                />
              )}
              {chartData.paths.map((p) => (
                <path
                  key={p.key}
                  d={p.d}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={1.8}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute top-0.5 left-1 font-mono text-[9px] text-slate-500">
              max {formatNumeric(chartData.vMax, 1)}
            </div>
            <div className="pointer-events-none absolute bottom-0.5 left-1 font-mono text-[9px] text-slate-500">
              min {formatNumeric(chartData.vMin, 1)}
            </div>
            <div className="pointer-events-none absolute right-1 bottom-0.5 font-mono text-[9px] text-slate-500">
              t: {formatNumeric(chartData.tMin, 1)}s – {formatNumeric(chartData.tMax, 1)}s
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
