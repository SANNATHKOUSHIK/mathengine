import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Axis3d,
  Box,
  Camera,
  Circle,
  Crosshair,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  HelpCircle,
  Magnet,
  Maximize2,
  MousePointer,
  Move,
  Orbit,
  PanelRight,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Shield,
  Sparkles,
  Spline,
  Square,
  Square as StopSquare,
  Trash2,
  Triangle,
  Undo2,
  Video,
  Waves,
  Zap,
} from 'lucide-react';
import {
  useWorkstationStore,
  type CameraPreset,
  type QuickMathPresetKind,
  type QuickPhysicsKind,
  type RibbonTab,
  type TransformMode,
} from '../../store/useWorkstationStore';
import {
  openStemCadDocumentNative,
  parseStemCadJson,
  saveStemCadDocument,
} from '../../utils/persistence';
import {
  exportViewportPng,
  startViewportRecording,
  stopViewportRecording,
} from '../../utils/viewportExporter';

const TABS: RibbonTab[] = ['Home', 'Math', 'Physics', 'Simulate', 'View', 'AI Tutor'];
const TIME_SCALES = [0.25, 0.5, 1, 2];

interface RibbonButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  shortcut?: string;
}

function RibbonButton({
  icon,
  label,
  onClick,
  active = false,
  disabled = false,
  title,
  shortcut,
}: RibbonButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? (shortcut ? `${label} (${shortcut})` : label)}
      className={`group flex flex-col items-center justify-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
        disabled
          ? 'cursor-not-allowed text-slate-600'
          : active
            ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
      }`}
    >
      <div className="flex items-center gap-1">
        {icon}
        {shortcut && (
          <span className="rounded bg-slate-800/90 px-1 py-0.2 text-[9px] font-mono text-slate-400 group-hover:text-slate-200">
            {shortcut}
          </span>
        )}
      </div>
      <span className="whitespace-nowrap leading-none">{label}</span>
    </button>
  );
}

function RibbonDivider() {
  return <div className="mx-1.5 h-10 w-px bg-slate-800" />;
}

export function RibbonToolbar() {
  const activeTab = useWorkstationStore((s) => s.activeTab);
  const setActiveTab = useWorkstationStore((s) => s.setActiveTab);

  const transformMode = useWorkstationStore((s) => s.transformMode);
  const setTransformMode = useWorkstationStore((s) => s.setTransformMode);
  const snapEnabled = useWorkstationStore((s) => s.snapEnabled);
  const toggleSnap = useWorkstationStore((s) => s.toggleSnap);

  const past = useWorkstationStore((s) => s.past);
  const future = useWorkstationStore((s) => s.future);
  const undo = useWorkstationStore((s) => s.undo);
  const redo = useWorkstationStore((s) => s.redo);

  const newProject = useWorkstationStore((s) => s.newProject);
  const getDocumentSnapshot = useWorkstationStore((s) => s.getDocumentSnapshot);
  const loadDocument = useWorkstationStore((s) => s.loadDocument);

  const addMathObject = useWorkstationStore((s) => s.addMathObject);
  const addPhysicsObject = useWorkstationStore((s) => s.addPhysicsObject);
  const toggleSelectedRigidBody = useWorkstationStore((s) => s.toggleSelectedRigidBody);
  const addForceToSelected = useWorkstationStore((s) => s.addForceToSelected);
  const selectedObject = useWorkstationStore((s) =>
    s.objects.find((o) => o.id === s.selectedObjectId) ?? null,
  );

  const isPlaying = useWorkstationStore((s) => s.isPlaying);
  const togglePlaying = useWorkstationStore((s) => s.togglePlaying);
  const resetSimulation = useWorkstationStore((s) => s.resetSimulation);
  const timeScale = useWorkstationStore((s) => s.timeScale);
  const setTimeScale = useWorkstationStore((s) => s.setTimeScale);

  const is2DMode = useWorkstationStore((s) => s.is2DMode);
  const toggle2DMode = useWorkstationStore((s) => s.toggle2DMode);
  const requestCameraPreset = useWorkstationStore((s) => s.requestCameraPreset);
  const showGrid = useWorkstationStore((s) => s.showGrid);
  const toggleShowGrid = useWorkstationStore((s) => s.toggleShowGrid);
  const showAxes = useWorkstationStore((s) => s.showAxes);
  const toggleShowAxes = useWorkstationStore((s) => s.toggleShowAxes);
  const showFBD = useWorkstationStore((s) => s.showFBD);
  const toggleShowFBD = useWorkstationStore((s) => s.toggleShowFBD);
  const telemetryOpen = useWorkstationStore((s) => s.telemetryOpen);
  const toggleTelemetryOpen = useWorkstationStore((s) => s.toggleTelemetryOpen);
  const measureMode = useWorkstationStore((s) => s.measureMode);
  const toggleMeasureMode = useWorkstationStore((s) => s.toggleMeasureMode);
  const measurements = useWorkstationStore((s) => s.measurements);
  const clearMeasurements = useWorkstationStore((s) => s.clearMeasurements);
  const autoPlayOnRecord = useWorkstationStore((s) => s.autoPlayOnRecord);
  const toggleAutoPlayOnRecord = useWorkstationStore((s) => s.toggleAutoPlayOnRecord);
  const setPlaying = useWorkstationStore((s) => s.setPlaying);
  const inspectorOpen = useWorkstationStore((s) => s.inspectorOpen);
  const setInspectorOpen = useWorkstationStore((s) => s.setInspectorOpen);
  const setRightDockMode = useWorkstationStore((s) => s.setRightDockMode);
  const setShortcutsModalOpen = useWorkstationStore((s) => s.setShortcutsModalOpen);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handleToggleRecording = () => {
    if (isRecording) {
      stopViewportRecording();
      setIsRecording(false);
    } else {
      const started = startViewportRecording(() => setIsRecording(false));
      if (started) {
        setIsRecording(true);
        if (autoPlayOnRecord && !isPlaying) {
          setPlaying(true);
        }
      } else {
        setLoadError('Video recording unsupported in this browser.');
        setTimeout(() => setLoadError(null), 4000);
      }
    }
  };

  const formatRecTime = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleSaveFile = () => {
    const doc = getDocumentSnapshot();
    void saveStemCadDocument(
      doc,
      `workstation-${new Date().toISOString().slice(0, 10)}.stemcad.json`,
    );
  };

  const handleLoadClick = async () => {
    if (window.electronAPI?.isElectron) {
      try {
        const doc = await openStemCadDocumentNative();
        if (doc) {
          loadDocument(doc);
          setLoadError(null);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to parse .stemcad.json');
        setTimeout(() => setLoadError(null), 4000);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const doc = parseStemCadJson(text);
      loadDocument(doc);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to parse .stemcad.json');
      setTimeout(() => setLoadError(null), 4000);
    }
  };

  const handleNewClick = () => {
    if (!confirmNew) {
      setConfirmNew(true);
      setTimeout(() => setConfirmNew(false), 3000);
      return;
    }
    setConfirmNew(false);
    newProject();
  };

  const transformTools: {
    mode: TransformMode;
    label: string;
    shortcut: string;
    icon: React.ReactNode;
  }[] = [
    { mode: 'select', label: 'Select', shortcut: 'Q', icon: <MousePointer className="h-4 w-4" /> },
    { mode: 'translate', label: 'Move', shortcut: 'W', icon: <Move className="h-4 w-4" /> },
    { mode: 'rotate', label: 'Rotate', shortcut: 'E', icon: <RotateCw className="h-4 w-4" /> },
    { mode: 'scale', label: 'Scale', shortcut: 'R', icon: <Maximize2 className="h-4 w-4" /> },
    { mode: 'editPivot', label: 'Edit Pivot', shortcut: 'P', icon: <Crosshair className="h-4 w-4" /> },
  ];

  const mathPrimitives: { kind: QuickMathPresetKind; label: string; icon: React.ReactNode }[] = [
    { kind: 'equation_1d', label: '1D Curve', icon: <Spline className="h-4 w-4 text-sky-400" /> },
    { kind: 'equation_2d', label: '2D Surface', icon: <Waves className="h-4 w-4 text-purple-400" /> },
    { kind: 'equation_3d', label: '3D Implicit', icon: <Circle className="h-4 w-4 text-pink-400" /> },
    { kind: 'parametric', label: 'Parametric', icon: <Orbit className="h-4 w-4 text-emerald-400" /> },
    { kind: 'particle', label: 'Particle', icon: <Sparkles className="h-4 w-4 text-amber-400" /> },
  ];

  const mathPresets: { kind: QuickMathPresetKind; label: string }[] = [
    { kind: 'preset_parabola', label: 'Parabola' },
    { kind: 'preset_sine', label: 'Sine Wave' },
    { kind: 'preset_helix', label: 'Helix' },
    { kind: 'preset_sphere_eq', label: 'Sphere Eq' },
  ];

  const physicsPrimitives: { kind: QuickPhysicsKind; label: string; icon: React.ReactNode }[] = [
    { kind: 'primitive_sphere', label: 'Sphere', icon: <Circle className="h-4 w-4 text-orange-400" /> },
    { kind: 'primitive_box', label: 'Box', icon: <Box className="h-4 w-4 text-blue-400" /> },
    { kind: 'primitive_ramp', label: 'Inclined Ramp', icon: <Triangle className="h-4 w-4 text-sky-400" /> },
    { kind: 'primitive_plane', label: 'Ground Plane', icon: <Square className="h-4 w-4 text-slate-400" /> },
  ];

  const cameraPresets: { preset: CameraPreset; label: string }[] = [
    { preset: 'iso', label: 'Iso' },
    { preset: 'front', label: 'Front' },
    { preset: 'top', label: 'Top' },
    { preset: 'right', label: 'Right' },
  ];

  return (
    <header className="flex shrink-0 flex-col border-b border-slate-800 bg-slate-900 select-none">
      {/* Top Tab Strip */}
      <div className="flex h-8 items-center justify-between border-b border-slate-800/80 bg-slate-950 px-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/40">
              <Axis3d className="h-3.5 w-3.5" />
            </div>
            <span className="text-xs font-semibold tracking-wide text-slate-100">
              STEM CAD <span className="font-normal text-slate-400">Workstation</span>
            </span>
          </div>

          <nav className="flex items-center gap-0.5">
            {TABS.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-t px-3 py-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-sky-400 border-t-2 border-sky-400'
                      : 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {isRecording && (
            <button
              type="button"
              onClick={handleToggleRecording}
              title="Click to stop recording and download video"
              className="flex items-center gap-1.5 rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300 ring-1 ring-rose-500/50"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              <span>REC {formatRecTime(recordSeconds)}</span>
            </button>
          )}
          {loadError && (
            <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[11px] text-rose-300 ring-1 ring-rose-500/40">
              {loadError}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            title="Keyboard Shortcuts (?)"
            className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>?</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            title="Toggle Right Dock"
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors ${
              inspectorOpen
                ? 'bg-slate-800 text-slate-200'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span>Right Dock</span>
          </button>
        </div>
      </div>

      {/* Ribbon Tool Strip */}
      <div className="flex h-14 items-center gap-1 overflow-x-auto px-3 py-1">
        {activeTab === 'Home' && (
          <>
            <RibbonButton
              icon={<FilePlus2 className={`h-4 w-4 ${confirmNew ? 'text-amber-400' : ''}`} />}
              label={confirmNew ? 'Confirm New?' : 'New'}
              onClick={handleNewClick}
              active={confirmNew}
            />
            <RibbonButton
              icon={<Download className="h-4 w-4 text-emerald-400" />}
              label="Save .stemcad"
              onClick={handleSaveFile}
            />
            <RibbonButton
              icon={<FolderOpen className="h-4 w-4 text-sky-400" />}
              label="Load .stemcad"
              onClick={() => void handleLoadClick()}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.stemcad.json"
              className="hidden"
              onChange={handleFileChange}
            />

            <RibbonDivider />

            <RibbonButton
              icon={<Undo2 className="h-4 w-4" />}
              label="Undo"
              shortcut="Ctrl+Z"
              disabled={past.length === 0}
              onClick={undo}
            />
            <RibbonButton
              icon={<Redo2 className="h-4 w-4" />}
              label="Redo"
              shortcut="Ctrl+Y"
              disabled={future.length === 0}
              onClick={redo}
            />

            <RibbonDivider />

            {transformTools.map((tool) => (
              <RibbonButton
                key={tool.mode}
                icon={tool.icon}
                label={tool.label}
                shortcut={tool.shortcut}
                active={transformMode === tool.mode}
                onClick={() => setTransformMode(tool.mode)}
              />
            ))}

            <RibbonDivider />

            <RibbonButton
              icon={<Magnet className={`h-4 w-4 ${snapEnabled ? 'text-amber-400' : ''}`} />}
              label={snapEnabled ? 'Snap On' : 'Snap Off'}
              active={snapEnabled}
              onClick={toggleSnap}
            />
            <RibbonButton
              icon={<Ruler className={`h-4 w-4 ${measureMode ? 'text-cyan-400' : ''}`} />}
              label="Measure"
              shortcut="M"
              active={measureMode}
              onClick={toggleMeasureMode}
              title="Measure 3D distance between objects or points (M)"
            />
            {measurements.length > 0 && (
              <RibbonButton
                icon={<Trash2 className="h-4 w-4 text-slate-400" />}
                label={`Clear (${measurements.length})`}
                onClick={clearMeasurements}
                title="Clear all 3D measurements"
              />
            )}

            <RibbonDivider />

            <RibbonButton
              icon={<Camera className="h-4 w-4 text-sky-400" />}
              label="PNG 1x"
              onClick={() => exportViewportPng(1)}
              title="Export 1x PNG snapshot"
            />
            <RibbonButton
              icon={<Camera className="h-4 w-4 text-indigo-400" />}
              label="PNG 2x"
              onClick={() => exportViewportPng(2)}
              title="Export high-resolution 2x PNG snapshot"
            />
            <RibbonButton
              icon={
                isRecording ? (
                  <StopSquare className="h-4 w-4 text-rose-400" />
                ) : (
                  <Video className="h-4 w-4 text-rose-400" />
                )
              }
              label={isRecording ? 'Stop Rec' : 'Record Video'}
              active={isRecording}
              onClick={handleToggleRecording}
              title="Record 60fps viewport video"
            />
          </>
        )}

        {activeTab === 'Math' && (
          <>
            <div className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Insert
            </div>
            {mathPrimitives.map((item) => (
              <RibbonButton
                key={item.kind}
                icon={item.icon}
                label={item.label}
                onClick={() => addMathObject(item.kind)}
              />
            ))}

            <RibbonDivider />

            <div className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Presets
            </div>
            <div className="flex items-center gap-1.5">
              {mathPresets.map((preset) => (
                <button
                  key={preset.kind}
                  type="button"
                  onClick={() => addMathObject(preset.kind)}
                  className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:bg-slate-800 hover:text-sky-300"
                >
                  <Plus className="h-3 w-3 text-sky-400" />
                  {preset.label}
                </button>
              ))}
            </div>
          </>
        )}

        {activeTab === 'Physics' && (
          <>
            <div className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Bodies
            </div>
            {physicsPrimitives.map((item) => (
              <RibbonButton
                key={item.kind}
                icon={item.icon}
                label={item.label}
                onClick={() => addPhysicsObject(item.kind)}
              />
            ))}

            <RibbonDivider />

            <RibbonButton
              icon={<Shield className="h-4 w-4 text-emerald-400" />}
              label={
                selectedObject?.physics.enabled
                  ? 'Rigid Body: On'
                  : '+ Toggle Rigid Body'
              }
              active={Boolean(selectedObject?.physics.enabled)}
              disabled={!selectedObject}
              onClick={toggleSelectedRigidBody}
            />
            <RibbonButton
              icon={<Zap className="h-4 w-4 text-amber-400" />}
              label="+ Add Force"
              disabled={!selectedObject}
              onClick={addForceToSelected}
            />
            <RibbonButton
              icon={<Activity className={`h-4 w-4 ${showFBD ? 'text-amber-400' : ''}`} />}
              label={showFBD ? 'FBD Arrows: On' : 'FBD Arrows: Off'}
              active={showFBD}
              onClick={toggleShowFBD}
            />
          </>
        )}

        {activeTab === 'Simulate' && (
          <>
            <RibbonButton
              icon={
                isPlaying ? (
                  <Pause className="h-4 w-4 text-amber-400" />
                ) : (
                  <Play className="h-4 w-4 text-emerald-400" />
                )
              }
              label={isPlaying ? 'Pause' : 'Play'}
              shortcut="Space"
              active={isPlaying}
              onClick={togglePlaying}
            />
            <RibbonButton
              icon={<RotateCcw className="h-4 w-4 text-sky-400" />}
              label="Reset t=0"
              onClick={resetSimulation}
            />

            <RibbonDivider />

            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-slate-400" />
              <span className="text-xs text-slate-400">Time Scale:</span>
              {TIME_SCALES.map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => setTimeScale(scale)}
                  className={`rounded px-2 py-1 text-xs font-mono transition-colors ${
                    timeScale === scale
                      ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {scale}x
                </button>
              ))}
            </div>

            <RibbonDivider />

            <RibbonButton
              icon={<Activity className={`h-4 w-4 ${telemetryOpen ? 'text-emerald-400' : ''}`} />}
              label={telemetryOpen ? 'Telemetry: On' : 'Telemetry: Off'}
              active={telemetryOpen}
              onClick={toggleTelemetryOpen}
            />

            <RibbonDivider />

            <RibbonButton
              icon={
                isRecording ? (
                  <StopSquare className="h-4 w-4 text-rose-400" />
                ) : (
                  <Video className="h-4 w-4 text-rose-400" />
                )
              }
              label={isRecording ? 'Stop Rec' : 'Record Video'}
              active={isRecording}
              onClick={handleToggleRecording}
            />
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={autoPlayOnRecord}
                onChange={toggleAutoPlayOnRecord}
                className="accent-rose-400"
              />
              <span>Auto-Play on Rec</span>
            </label>
          </>
        )}

        {activeTab === 'View' && (
          <>
            <RibbonButton
              icon={<Orbit className="h-4 w-4 text-sky-400" />}
              label={is2DMode ? '2D View' : '3D View'}
              active={is2DMode}
              onClick={toggle2DMode}
              title="Smoothly toggle between 3D perspective and front XY 2D alignment"
            />

            <RibbonDivider />

            <div className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Camera
            </div>
            <div className="flex items-center gap-1">
              {cameraPresets.map((item) => (
                <button
                  key={item.preset}
                  type="button"
                  onClick={() => requestCameraPreset(item.preset)}
                  className="rounded border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:bg-slate-800 hover:text-sky-300"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <RibbonDivider />

            <RibbonButton
              icon={<Grid3x3 className="h-4 w-4" />}
              label={showGrid ? 'Grid: On' : 'Grid: Off'}
              active={showGrid}
              onClick={toggleShowGrid}
            />
            <RibbonButton
              icon={<Axis3d className="h-4 w-4" />}
              label={showAxes ? 'Axes: On' : 'Axes: Off'}
              active={showAxes}
              onClick={toggleShowAxes}
            />
            <RibbonButton
              icon={<Activity className={`h-4 w-4 ${showFBD ? 'text-amber-400' : ''}`} />}
              label={showFBD ? 'FBD: On' : 'FBD: Off'}
              active={showFBD}
              onClick={toggleShowFBD}
            />
            <RibbonButton
              icon={<Ruler className={`h-4 w-4 ${measureMode ? 'text-cyan-400' : ''}`} />}
              label="Measure"
              shortcut="M"
              active={measureMode}
              onClick={toggleMeasureMode}
            />
            {measurements.length > 0 && (
              <RibbonButton
                icon={<Trash2 className="h-4 w-4 text-slate-400" />}
                label={`Clear (${measurements.length})`}
                onClick={clearMeasurements}
              />
            )}

            <RibbonDivider />

            <RibbonButton
              icon={<Camera className="h-4 w-4 text-sky-400" />}
              label="PNG 1x"
              onClick={() => exportViewportPng(1)}
            />
            <RibbonButton
              icon={<Camera className="h-4 w-4 text-indigo-400" />}
              label="PNG 2x"
              onClick={() => exportViewportPng(2)}
            />
            <RibbonButton
              icon={
                isRecording ? (
                  <StopSquare className="h-4 w-4 text-rose-400" />
                ) : (
                  <Video className="h-4 w-4 text-rose-400" />
                )
              }
              label={isRecording ? 'Stop Rec' : 'Record'}
              active={isRecording}
              onClick={handleToggleRecording}
            />
          </>
        )}

        {activeTab === 'AI Tutor' && (
          <div className="flex items-center gap-3 px-1 text-xs text-slate-300">
            <button
              type="button"
              onClick={() => setRightDockMode('aiTutor')}
              className="inline-flex items-center gap-1.5 rounded bg-indigo-500/20 px-2.5 py-1.5 font-medium text-indigo-200 ring-1 ring-indigo-500/40 hover:bg-indigo-500/30"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open AI Tutor Drawer
            </button>
            <span className="text-slate-400">
              Convert JEE / textbook physics &amp; calculus problems into live 3D SceneObject folders or try the offline Demo Presets in the Right Dock.
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
