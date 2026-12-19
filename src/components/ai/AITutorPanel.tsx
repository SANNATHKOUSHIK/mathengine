import React, { useMemo, useState } from 'react';
import katex from 'katex';
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  Loader2,
  Play,
  Send,
  Settings2,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useWorkstationStore } from '../../store/useWorkstationStore';
import {
  JEE_DEMO_PRESETS,
  queryAITutorBackend,
  type AITutorResponse,
  type JeeDemoPreset,
} from '../../utils/aiTutorClient';

function renderTextWithInlineMath(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      const tex = token.slice(2, -2).trim();
      const html = katex.renderToString(tex, {
        displayMode: true,
        throwOnError: false,
      });
      parts.push(
        <div
          key={match.index}
          className="my-1.5 overflow-x-auto rounded bg-zinc-950/70 px-2 py-1 text-center text-sky-200"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const tex = token.slice(1, -1).trim();
      const html = katex.renderToString(tex, {
        displayMode: false,
        throwOnError: false,
      });
      parts.push(
        <span
          key={match.index}
          className="katex-cad inline-block align-middle text-sky-200"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] text-amber-300"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function ExplanationMarkdown({ content }: { content: string }) {
  const blocks = useMemo(() => {
    // Split on display math blocks first so $$...$$ stays intact across lines
    const segments = content.split(/(\$\$[\s\S]+?\$\$)/g);
    const out: React.ReactNode[] = [];

    segments.forEach((seg, segIdx) => {
      if (seg.startsWith('$$') && seg.endsWith('$$')) {
        out.push(
          <React.Fragment key={`disp_${segIdx}`}>
            {renderTextWithInlineMath(seg)}
          </React.Fragment>,
        );
        return;
      }

      const lines = seg.split('\n');
      lines.forEach((line, lineIdx) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        const key = `${segIdx}_${lineIdx}`;
        if (trimmed.startsWith('### ')) {
          out.push(
            <h4
              key={key}
              className="mt-2 mb-1 text-xs font-semibold text-indigo-300"
            >
              {trimmed.slice(4)}
            </h4>,
          );
        } else if (trimmed.startsWith('- ')) {
          out.push(
            <div key={key} className="ml-2 flex gap-1.5 text-[11px] leading-relaxed text-zinc-300">
              <span className="text-sky-400">•</span>
              <div>{renderTextWithInlineMath(trimmed.slice(2))}</div>
            </div>,
          );
        } else {
          out.push(
            <p key={key} className="text-[11px] leading-relaxed text-zinc-300">
              {renderTextWithInlineMath(trimmed)}
            </p>,
          );
        }
      });
    });

    return out;
  }, [content]);

  return <div className="space-y-1">{blocks}</div>;
}

export function AITutorPanel() {
  const parameters = useWorkstationStore((s) => s.parameters);
  const objects = useWorkstationStore((s) => s.objects);
  const loadAIScene = useWorkstationStore((s) => s.loadAIScene);
  const setRightDockMode = useWorkstationStore((s) => s.setRightDockMode);
  const setInspectorOpen = useWorkstationStore((s) => s.setInspectorOpen);
  const resetSimulation = useWorkstationStore((s) => s.resetSimulation);
  const setPlaying = useWorkstationStore((s) => s.setPlaying);
  const aiEndpointPref = useWorkstationStore(
    (s) => s.preferences.aiEndpointOverride,
  );
  const updatePreferences = useWorkstationStore((s) => s.updatePreferences);

  const [prompt, setPrompt] = useState(JEE_DEMO_PRESETS[0].prompt);
  const endpointOverride =
    aiEndpointPref ||
    ((import.meta.env.VITE_AI_API_URL as string | undefined) ?? '');
  const setEndpointOverride = (val: string) =>
    updatePreferences({ aiEndpointOverride: val });
  const [showSettings, setShowSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResponse, setActiveResponse] = useState<AITutorResponse | null>(
    null,
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const applyResponse = (resp: AITutorResponse, presetId?: string) => {
    loadAIScene(resp);
    setActiveResponse(resp);
    setActivePresetId(presetId ?? null);
    setError(null);
  };

  const handleLoadPreset = (preset: JeeDemoPreset) => {
    setPrompt(preset.prompt);
    applyResponse(preset.response, preset.id);
  };

  const handleSolvePrompt = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await queryAITutorBackend(trimmed, {
        parameters,
        objects,
        endpointOverride,
      });
      applyResponse(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query AI Tutor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-zinc-900/95">
      {/* Header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-950/60 px-3">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            AI Tutor
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRightDockMode('inspector')}
            title="Switch to Object Inspector"
            className="flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:bg-zinc-700 hover:text-white"
          >
            <Sliders className="h-3 w-3 text-sky-400" />
            <span>Inspector</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            title="Configure AI Backend URL"
            className={`rounded p-1 transition-colors ${
              showSettings
                ? 'bg-indigo-500/20 text-indigo-300'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setInspectorOpen(false)}
            title="Collapse Right Dock"
            className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-2.5">
        {/* Optional Endpoint Config */}
        {showSettings && (
          <div className="space-y-1 rounded border border-indigo-500/30 bg-zinc-950/80 p-2">
            <label className="block text-[10px] font-medium text-indigo-300">
              AI API Endpoint (VITE_AI_API_URL)
            </label>
            <input
              type="url"
              value={endpointOverride}
              onChange={(e) => setEndpointOverride(e.target.value)}
              placeholder="https://your-api.example.com/solve"
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-200 outline-none focus:border-indigo-400"
            />
            <p className="text-[10px] text-zinc-500">
              Retries automatically on HTTP 429 with exponential backoff. Offline JEE presets below work without a backend.
            </p>
          </div>
        )}

        {/* Problem Input */}
        <div className="space-y-1.5 rounded border border-zinc-800 bg-zinc-900/70 p-2">
          <label className="block text-[11px] font-medium text-zinc-300">
            Textbook / JEE Problem Prompt
          </label>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Paste a physics or calculus problem..."
            className="w-full resize-none rounded border border-zinc-700/80 bg-zinc-950 p-2 text-xs text-zinc-200 outline-none focus:border-indigo-400"
          />
          <button
            type="button"
            disabled={loading || !prompt.trim()}
            onClick={handleSolvePrompt}
            className="flex w-full items-center justify-center gap-1.5 rounded bg-indigo-500/25 py-1.5 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-500/50 transition-colors hover:bg-indigo-500/35 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Generating Scene JSON...</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Build 3D Scene via AI</span>
              </>
            )}
          </button>

          {error && (
            <div className="flex items-start gap-1.5 rounded border border-rose-500/40 bg-rose-500/10 p-2 text-[11px] text-rose-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Offline JEE Demo Presets */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <BookOpen className="h-3.5 w-3.5 text-amber-400" />
            <span>Offline JEE Demo Presets</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {JEE_DEMO_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className={`rounded border px-2.5 py-2 text-left transition-colors ${
                    isActive
                      ? 'border-indigo-500/60 bg-indigo-500/15'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-sky-500/40 hover:bg-zinc-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-100">
                      {preset.title}
                    </span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-medium text-sky-300">
                      Load
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-zinc-400">
                    {preset.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hydrated Step-by-Step Explanation */}
        {activeResponse && (
          <div className="space-y-2 rounded border border-zinc-800 bg-zinc-950/75 p-2.5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Solution &amp; Scene Hydrated
              </span>
              <button
                type="button"
                onClick={() => {
                  resetSimulation();
                  setPlaying(true);
                }}
                className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
              >
                <Play className="h-2.5 w-2.5" />
                Run Sim
              </button>
            </div>
            <ExplanationMarkdown content={activeResponse.explanation} />
          </div>
        )}
      </div>
    </div>
  );
}
