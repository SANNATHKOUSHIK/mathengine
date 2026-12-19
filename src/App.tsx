import { useEffect } from 'react';
import { RibbonToolbar } from './components/ribbon/RibbonToolbar';
import { SceneBrowser } from './components/browser/SceneBrowser';
import { ParameterManager } from './components/parameters/ParameterManager';
import { ViewportCanvas } from './components/viewport/ViewportCanvas';
import { InspectorPanel } from './components/inspector/InspectorPanel';
import { TelemetryGraph } from './components/telemetry/TelemetryGraph';
import { TimelineBar } from './components/timeline/TimelineBar';
import { useWorkstationStore } from './store/useWorkstationStore';
import { saveDocumentToLocalStorage } from './utils/persistence';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    tag === 'math-field' ||
    target.isContentEditable
  );
}

export function App() {
  const parameters = useWorkstationStore((s) => s.parameters);
  const objects = useWorkstationStore((s) => s.objects);
  const globalTime = useWorkstationStore((s) => s.globalTime);
  const timeScale = useWorkstationStore((s) => s.timeScale);
  const showGrid = useWorkstationStore((s) => s.showGrid);
  const showAxes = useWorkstationStore((s) => s.showAxes);
  const is2DMode = useWorkstationStore((s) => s.is2DMode);

  const getDocumentSnapshot = useWorkstationStore((s) => s.getDocumentSnapshot);
  const setSaveStatus = useWorkstationStore((s) => s.setSaveStatus);

  // Debounced localStorage auto-save
  useEffect(() => {
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      const ok = saveDocumentToLocalStorage(getDocumentSnapshot());
      if (ok) {
        const now = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setSaveStatus('saved', now);
      } else {
        setSaveStatus('unsaved');
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    parameters,
    objects,
    globalTime,
    timeScale,
    showGrid,
    showAxes,
    is2DMode,
    getDocumentSnapshot,
    setSaveStatus,
  ]);

  // Global CAD Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = useWorkstationStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          state.redo();
        } else {
          state.undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        state.redo();
        return;
      }

      if (isTypingTarget(e.target)) return;

      switch (e.key.toLowerCase()) {
        case 'q':
          state.setTransformMode('select');
          break;
        case 'w':
          state.setTransformMode('translate');
          break;
        case 'e':
          state.setTransformMode('rotate');
          break;
        case 'r':
          state.setTransformMode('scale');
          break;
        case 'p':
          state.setTransformMode('editPivot');
          break;
        case ' ':
          e.preventDefault();
          state.togglePlaying();
          break;
        case 'delete':
        case 'backspace':
          if (state.selectedObjectId) {
            state.deleteObject(state.selectedObjectId);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <RibbonToolbar />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Dock (~300px, 2 Stacked Panels) */}
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-slate-800 bg-slate-900">
          <SceneBrowser />
          <ParameterManager />
        </aside>

        {/* Center 3D Viewport */}
        <ViewportCanvas />

        {/* Right Dock (~290px, Collapsible Inspector) */}
        <InspectorPanel />
      </main>

      <TelemetryGraph />
      <TimelineBar />
    </div>
  );
}

export default App;
