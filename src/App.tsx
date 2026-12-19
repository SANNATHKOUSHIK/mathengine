import { useEffect, useState } from 'react';
import { RibbonToolbar } from './components/ribbon/RibbonToolbar';
import { SceneBrowser } from './components/browser/SceneBrowser';
import { ParameterManager } from './components/parameters/ParameterManager';
import { ViewportCanvas } from './components/viewport/ViewportCanvas';
import { InspectorPanel } from './components/inspector/InspectorPanel';
import { TelemetryGraph } from './components/telemetry/TelemetryGraph';
import { TimelineBar } from './components/timeline/TimelineBar';
import { ShortcutsModal } from './components/ui/ShortcutsModal';
import { PreferencesModal } from './components/ui/PreferencesModal';
import { useWorkstationStore } from './store/useWorkstationStore';
import {
  openStemCadDocumentNative,
  saveDocumentToLocalStorage,
  saveStemCadDocument,
} from './utils/persistence';
import { exportViewportPng } from './utils/viewportExporter';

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
  const inspectorOpen = useWorkstationStore((s) => s.inspectorOpen);
  const theme = useWorkstationStore((s) => s.preferences.theme);

  const getDocumentSnapshot = useWorkstationStore((s) => s.getDocumentSnapshot);
  const setSaveStatus = useWorkstationStore((s) => s.setSaveStatus);

  // Sync active theme attribute to root HTML element
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Responsive dock sizing
  const [leftDockWidth, setLeftDockWidth] = useState(300);
  const [rightDockWidth, setRightDockWidth] = useState(296);
  const [paramHeight, setParamHeight] = useState(270);

  const startDrag = (
    axis: 'left' | 'right' | 'param',
    startClient: number,
    initialSize: number,
  ) => {
    const onMove = (ev: PointerEvent) => {
      const delta =
        axis === 'left'
          ? ev.clientX - startClient
          : axis === 'right'
            ? startClient - ev.clientX
            : startClient - ev.clientY;

      if (axis === 'left') {
        setLeftDockWidth(Math.max(240, Math.min(460, initialSize + delta)));
      } else if (axis === 'right') {
        setRightDockWidth(Math.max(260, Math.min(460, initialSize + delta)));
      } else {
        setParamHeight(Math.max(170, Math.min(440, initialSize + delta)));
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = axis === 'param' ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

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

      if (e.key === 'Escape') {
        if (state.preferencesOpen) {
          state.setPreferencesOpen(false);
          return;
        }
        if (state.shortcutsModalOpen) {
          state.setShortcutsModalOpen(false);
          return;
        }
        if (state.measureMode) {
          state.setMeasureMode(false);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        state.setPreferencesOpen(!state.preferencesOpen);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveStemCadDocument(
          state.getDocumentSnapshot(),
          `workstation-${new Date().toISOString().slice(0, 10)}.stemcad.json`,
        );
        return;
      }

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

      if (e.key === '?') {
        e.preventDefault();
        state.setShortcutsModalOpen(!state.shortcutsModalOpen);
        return;
      }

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
        case 'm':
          state.toggleMeasureMode();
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

  // Native Electron Application Menu IPC commands
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.isElectron) return;

    const unsubscribe = api.onMenuCommand((command) => {
      const state = useWorkstationStore.getState();
      switch (command) {
        case 'new':
          state.newProject();
          break;
        case 'open':
          void openStemCadDocumentNative().then((doc) => {
            if (doc) state.loadDocument(doc);
          });
          break;
        case 'save':
          void saveStemCadDocument(
            state.getDocumentSnapshot(),
            `workstation-${new Date().toISOString().slice(0, 10)}.stemcad.json`,
          );
          break;
        case 'exportPng1x':
          exportViewportPng(1);
          break;
        case 'exportPng2x':
          exportViewportPng(2);
          break;
        case 'undo':
          state.undo();
          break;
        case 'redo':
          state.redo();
          break;
        case 'playPause':
          state.togglePlaying();
          break;
        case 'resetSim':
          state.resetSimulation();
          break;
        case 'toggle2D':
          state.toggle2DMode();
          break;
        case 'toggleGrid':
          state.toggleShowGrid();
          break;
        case 'toggleAxes':
          state.toggleShowAxes();
          break;
        case 'toggleFBD':
          state.toggleShowFBD();
          break;
        case 'toggleTelemetry':
          state.toggleTelemetryOpen();
          break;
        case 'shortcuts':
          state.setShortcutsModalOpen(true);
          break;
        case 'preferences':
          state.setPreferencesOpen(true);
          break;
      }
    });

    return unsubscribe;
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--cad-bg)] text-zinc-100">
      <RibbonToolbar />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Dock (Resizable, 2 Stacked Panels) */}
        <aside
          style={{ width: leftDockWidth }}
          className="flex shrink-0 flex-col border-r border-zinc-800 bg-[var(--cad-panel)]"
        >
          <SceneBrowser />
          <div
            onPointerDown={(e) => startDrag('param', e.clientY, paramHeight)}
            title="Drag to resize Parameter Table"
            className="h-1 shrink-0 cursor-row-resize bg-zinc-800/80 transition-colors hover:bg-sky-500/60"
          />
          <ParameterManager height={paramHeight} />
        </aside>

        {/* Left Dock Vertical Resize Handle */}
        <div
          onPointerDown={(e) => startDrag('left', e.clientX, leftDockWidth)}
          title="Drag to resize Left Dock"
          className="w-1 shrink-0 cursor-col-resize bg-[var(--cad-bg)] transition-colors hover:bg-sky-500/60"
        />

        {/* Center 3D Viewport */}
        <ViewportCanvas />

        {/* Right Dock Vertical Resize Handle */}
        {inspectorOpen && (
          <div
            onPointerDown={(e) => startDrag('right', e.clientX, rightDockWidth)}
            title="Drag to resize Right Dock"
            className="w-1 shrink-0 cursor-col-resize bg-[var(--cad-bg)] transition-colors hover:bg-sky-500/60"
          />
        )}

        {/* Right Dock (Collapsible & Resizable Inspector / AI Tutor) */}
        <InspectorPanel width={rightDockWidth} />
      </main>

      <TelemetryGraph />
      <TimelineBar />
      <ShortcutsModal />
      <PreferencesModal />
    </div>
  );
}

export default App;
