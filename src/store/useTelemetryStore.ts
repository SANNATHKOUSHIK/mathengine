import { create } from 'zustand';

export interface TelemetrySample {
  t: number;
  y: number;
  speed: number;
  ke: number;
  pe: number;
}

const MAX_SAMPLES = 360;

interface TelemetryState {
  objectId: string | null;
  samples: TelemetrySample[];
  pushSample: (objectId: string, sample: TelemetrySample) => void;
  clearSamples: () => void;
}

export const useTelemetryStore = create<TelemetryState>((set) => ({
  objectId: null,
  samples: [],
  pushSample: (objectId, sample) =>
    set((s) => {
      const base = s.objectId === objectId ? s.samples : [];
      const last = base[base.length - 1];
      // Avoid duplicate sample at exact same timestamp
      if (last && Math.abs(sample.t - last.t) < 0.015) {
        return s;
      }
      const next = [...base, sample];
      if (next.length > MAX_SAMPLES) {
        next.splice(0, next.length - MAX_SAMPLES);
      }
      return { objectId, samples: next };
    }),
  clearSamples: () => set({ samples: [] }),
}));
