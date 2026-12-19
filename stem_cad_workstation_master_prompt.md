# STEM CAD Workstation — Master Build Prompt (All Milestones)

> **Purpose:** Save this file in the root of your new project repository (e.g., `docs/STEM_WORKSTATION_MASTER_PROMPT.md`). Use the **Recurring Prompt** below to guide your AI coding agent through Milestones 1 to 5 cleanly, one milestone at a time, without breaking earlier features.

---

## Recurring Prompt (Copy & Paste for Each Milestone)

Use this exact prompt every time you start a new milestone with your AI coding agent:

```text
Read `STEM_WORKSTATION_MASTER_PROMPT.md` carefully.
We are now executing **MILESTONE [X]** (replace [X] with 1, 2, 3, 4, or 5).

Rules for this session:
1. Strictly follow the Global Architecture, Tech Stack versions, and `SceneObject` Entity-Component schema defined in the Architecture section.
2. Do NOT break, overwrite, or regress any working features from previous milestones.
3. Before writing code, briefly list the exact files you will create or modify for Milestone [X].
4. Implement all requirements of Milestone [X] completely with full TypeScript types and zero placeholder stubs.
5. At the end, verify every item in the Milestone [X] Verification Checklist before I commit to Git and move to Milestone [X+1].
```

---

## Global Architecture & Non-Negotiable Rules

### 1. Tech Stack & Version Discipline
* **Core:** Vite + React 19 + TypeScript + Tailwind CSS + `lucide-react`
* **State & History:** `zustand` (single unified store with Undo/Redo history stack + `localStorage` auto-save)
* **3D Engine:** `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei` (R3F v9 compatible)
* **Physics Engine (Milestone 3):** `@react-three/rapier@^2` (Rust WebAssembly rigid-body physics, R3F v9 / React 19 compatible)
* **Math & Textbook Input (Milestone 2):** `mathjs`, `mathlive`, `katex`, `react-katex`

### 2. Core Data Schema (`src/store/useWorkstationStore.ts`)
Every object in the 3D scene—whether spawned from a Top Ribbon preset or typed manually—is a single **`SceneObject`** folder in the Fusion 360-style Left Browser. Never split math and physics into separate disconnected arrays.

```typescript
export type TransformMode = 'select' | 'translate' | 'rotate' | 'scale' | 'editPivot';

export interface Parameter {
  id: string;
  name: string;         // e.g., "g", "theta", "r", "e"
  expression: string;   // e.g., "9.81" or "2 * r"
  value: number;        // Evaluated numeric value
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface GeometryComponent {
  kind:
    | 'primitive_sphere'
    | 'primitive_box'
    | 'primitive_ramp'
    | 'primitive_plane'
    | 'equation_1d'
    | 'equation_2d'
    | 'equation_3d'
    | 'parametric'
    | 'particle';
  equation: string;     // Always exposed & editable (e.g., "x^2 + y^2 + z^2 = r^2")
  dimensions?: { radius?: number; width?: number; height?: number; depth?: number };
  color: string;
  wireframe?: boolean;
}

export interface TransformComponent {
  position: [number, number, number];
  rotation: [number, number, number]; // Stored in radians, edited in degrees in UI
  scale: [number, number, number];
  pivot: [number, number, number];    // Local pivot offset from geometric center
}

export interface ForceVector {
  id: string;
  name: string;
  vector: [number, number, number];
  color: string;
}

export interface PhysicsComponent {
  enabled: boolean;
  bodyType: 'dynamic' | 'fixed' | 'kinematic';
  mass: number;
  restitution: number; // Bounciness (0 to 1)
  friction: number;
  initialVelocity: [number, number, number];
  forces: ForceVector[];
}

export interface DerivedComponent {
  id: string;
  label: string;        // e.g., "Derivative f'(x)", "Velocity v(t)", "KE(t)"
  equation: string;
  visible: boolean;
}

export interface SceneObject {
  id: string;
  name: string;
  visible: boolean;
  expanded: boolean;    // Folder open/close state in the Left Browser
  geometry: GeometryComponent;
  transform: TransformComponent;
  physics: PhysicsComponent;
  derived: DerivedComponent[];
}
```

### 3. Hard Engineering Guardrails (Lessons Learned)
1. **No Camera/Fog Clipping:** Always configure `<Canvas camera={{ position: [12, 10, 12], near: 0.1, far: 5000 }}>`, `<fog attach="fog" args={['#0f172a', 150, 2500]} />`, and `<OrbitControls makeDefault maxDistance={5000} minDistance={0.1} />`.
2. **Smooth 2D/3D Toggle:** Never unmount the camera when switching 2D/3D; smoothly lerp to front-facing XY while preserving current zoom distance.
3. **MathLive Sanitizer:** Always sanitize `mf.getValue('ascii-math')` before passing to `math.js` (replace `⋅`, `×`, `\cdot`, `\times` with `*`; replace `{`/`}` with `(`/`)`; strip `\left`/`\right`).
4. **Controlled Global Time:** Never bind `t` directly to an unstoppable `clock.getElapsedTime()`. Drive `globalTime` from Zustand (`isPlaying`, `timeScale`, `globalTime`) so Play/Pause/Reset/Scrub always works.

---

## MILESTONE 1 — CAD Workstation Shell, Fusion Browser & 3D Pivot Gizmos

### Goal
Build the complete dark-mode desktop CAD layout, unified Top Ribbon, Fusion 360-style Object Browser, ANSYS-style Global Parameter Table, 3D Viewport with Move/Rotate/Scale/Edit Pivot gizmos, and `.stemcad.json` Save/Load.

### Deliverables
1. **Full-Viewport CAD Layout (`src/App.tsx`):** `h-screen w-screen overflow-hidden` dark slate/zinc workstation:
   * **Top Ribbon (`RibbonToolbar.tsx`):** Tabbed bar (`Home` | `Math` | `Physics` | `Simulate` | `View` | `AI Tutor`).
     * *Home:* New, Save `.stemcad.json`, Load `.stemcad.json`, Undo (`Ctrl+Z`), Redo (`Ctrl+Y`), Transform Tools (`Select [Q]`, `Move [W]`, `Rotate [E]`, `Scale [R]`, `Edit Pivot [P]`), Snap Toggle.
     * *Math:* Quick-insert `1D Curve`, `2D Surface`, `3D Implicit`, `Parametric`, `Particle` + one-click presets (`Parabola`, `Sine Wave`, `Helix`, `Sphere Eq`).
     * *Physics:* Quick-insert `Sphere`, `Box`, `Inclined Ramp`, `Ground Plane` + `+ Toggle Rigid Body` / `+ Add Force` for the selected object.
     * *Simulate:* Play/Pause, Reset `t=0`, Time Scale (`0.25x`, `0.5x`, `1x`, `2x`).
     * *View:* `2D / 3D` toggle, Camera Presets (`Iso`, `Front`, `Top`, `Right`), Toggle Grid/Axes.
   * **Left Dock (~300px, 2 Stacked Panels):**
     * *Top (`SceneBrowser.tsx`):* Collapsible folders for each `SceneObject` with visibility eye, inline rename, color picker dot, and delete button. Expanding shows clickable sub-rows: `Geometry & Equation`, `Transform & Pivot`, `Rigid Body & Forces`, and `Derived Functions`.
     * *Bottom (`ParameterManager.tsx`):* ANSYS-style table (`Name | Expression | Value | Slider`). Pre-populate with `g = 9.81`, `r = 1.5`, `theta = 0.52`. Dependent expressions evaluate via `math.js`.
   * **Right Dock (~290px, Collapsible `InspectorPanel.tsx`):** Context-aware numeric editor for Position, Rotation (degrees), Scale, Pivot Offset (with quick buttons: `Center`, `Bottom`, `Origin`), Geometry/Equation editor, Color picker, and Physics properties.
   * **Bottom Bar:** Timeline Scrubber (`0` to `20s`) + thin Status Bar (active tool, selected object, object count, save status).
2. **3D Viewport & True Custom Pivot (`ViewportCanvas.tsx` & `SceneObjectNode.tsx`):**
   * Infinite `<Grid>`, Fusion-style `<GizmoHelper>` + `<GizmoViewport>`, `<OrbitControls makeDefault />`.
   * **2-Group Pivot Hierarchy:** Outer `<group>` at `position + pivot` with `rotation` & `scale`; inner `<group>` at `-pivot` holding the mesh.
   * `<TransformControls>` synced to Zustand. In `editPivot` mode (`P`), dragging moves the pivot crosshair while compensating `position` so the 3D mesh stays visually stationary in world space.
3. **Persistence:** Export/Import `.stemcad.json` + debounced `localStorage` auto-save.

### Verification Checklist (Milestone 1)
* [ ] Clicking `Sphere` or `Ramp` in the Top Ribbon spawns a 3D mesh and an expandable folder in the Left Browser.
* [ ] Pressing `W`, `E`, `R` moves, rotates, and scales the selected object while updating Right Inspector numbers live.
* [ ] Pressing `P` moves the pivot crosshair without moving the mesh; rotating afterward rotates around the new pivot.
* [ ] Saving and loading `.stemcad.json` restores all objects and parameters cleanly.

---

## MILESTONE 2 — MathLive Textbook Input, AST Dependency Graph & Math Renderers

### Goal
Upgrade equation inputs to WYSIWYG textbook math, wire up a DAG dependency resolver so equations can reference Global Parameters and each other, and render all math types cleanly in 3D.

### Deliverables
1. **Textbook Input (`LiveMathInput.tsx`):**
   * Integrate `mathlive` (`<math-field>`) with the mandatory `sanitizeForMathJS()` pipeline.
   * Render read-only equation previews in the Left Browser and Inspector using `katex` / `math.parse().toTex()`.
2. **AST Dependency Graph (`src/utils/mathDependencyGraph.ts`):**
   * Parse every object's equation and derived functions via `math.parse()`.
   * Build a Directed Acyclic Graph (DAG) linking Global Parameters and parent/child equations.
   * Run topological sort so parent functions compile into `evalScope` before dependent children evaluate.
   * Detect circular dependencies and surface non-crashing inline error badges.
   * Auto-detect undefined free variables on the RHS (excluding `x, y, z, t` and built-ins) and offer a 1-click **"Add to Global Parameters"** button.
3. **3D Math Renderers (`src/components/viewport/renderers/`):**
   * `Curve1DRenderer.tsx` (1D curves & 3D parametric `[x(s), y(s), z(s)]` paths with hover highlight + floating `<Html>` label).
   * `Surface2DRenderer.tsx` (2D heightfield `z = f(x, y)` with smooth shading).
   * `Implicit3DRenderer.tsx` (Marching Cubes scalar field for `x^2 + y^2 + z^2 = r^2` etc.).
   * `ParticleRenderer.tsx` (Time-driven `[x(t), y(t), z(t)]` sphere driven by Zustand `globalTime` + optional trajectory trail).
4. **Inspector Math Analysis:** Display evaluation bounds, restricted-domain hints (e.g., `sqrt`), and 1-click `+ Add Derivative` / `+ Add Tangent Line` actions that append to `object.derived`.

### Verification Checklist (Milestone 2)
* [ ] Typing `*`, `\cdot`, or implicit multiplication in `LiveMathInput` never throws `Value expected`.
* [ ] Dragging a Global Parameter slider (e.g., `r`) updates all dependent curves, surfaces, and particles in real time.
* [ ] Scrubbing the Timeline Slider smoothly moves `Particle` objects along their parametric equations.

---

## MILESTONE 3 — Rapier Rigid-Body Physics, FBD Vectors & Live Telemetry Graphs

### Goal
Bring the workstation to life with real-time 3D rigid-body physics (bouncing, sliding, friction, ramps, impulses) tightly coupled to the Global Parameter Table and live telemetry plots.

### Deliverables
1. **Rapier Physics World (`PhysicsWorld.tsx`):**
   * Wrap scene renderers in `<Physics gravity={[0, -g, 0]} paused={!isPlaying} timeStep="vary">` where `g` is pulled live from Global Parameters.
   * When `object.physics.enabled` is true, mount a `<RigidBody>` (`type={bodyType}`, `mass`, `restitution`, `friction`, `linearVelocity={initialVelocity}`) with matching colliders (`ball`, `cuboid`, `hull` for ramps).
   * **Reset `t=0` Behavior:** Resetting the simulation cleanly snaps all dynamic rigid bodies back to their authored `transform.position`, `transform.rotation`, and `initialVelocity` (use a `simResetKey` counter to cleanly remount physics bodies).
   * **Edit Mode vs. Play Mode:** While paused (`isPlaying === false`), Transform/Pivot gizmos are active and edit initial transforms. While playing (`isPlaying === true`), gizmos hide and Rapier drives the meshes.
2. **Free Body Diagram (FBD) Arrows (`ForceArrowRenderer.tsx`):**
   * Toggleable 3D vector arrows (`THREE.ArrowHelper` or custom cylinder+cone meshes) showing live Gravity, Velocity, and custom attached Forces on selected rigid bodies.
3. **Live Telemetry Plotter (`TelemetryGraph.tsx`):**
   * Collapsible bottom drawer (next to Timeline) that samples the selected rigid body's live position `y(t)`, speed `|v(t)|`, Kinetic Energy `0.5 * m * v^2`, and Potential Energy `m * g * h` every frame into a lightweight SVG/Canvas oscilloscope chart.

### Verification Checklist (Milestone 3)
* [ ] Dropping a dynamic `Sphere` (`e = 0.85`) onto a fixed `Ground Plane` or tilted `Ramp` produces realistic bouncing and rolling.
* [ ] Clicking Reset (`t=0`) snaps all physics bodies back to their exact starting positions.
* [ ] Selecting the bouncing ball plots live `y(t)`, `v(t)`, `KE`, and `PE` curves in the bottom Telemetry Drawer.

---

## MILESTONE 4 — AI Tutor JSON Bridge & Built-In JEE Presets

### Goal
Connect an LLM Tutor that converts pasted JEE/textbook physics & math problems directly into populated `SceneObject` folders and Global Parameters, plus ship offline demo presets.

### Deliverables
1. **Strict AI Payload Schema (`src/types/aiTutor.ts`):**
   ```typescript
   export interface AITutorResponse {
     explanation: string;            // Step-by-step markdown + LaTeX explanation
     parameters?: Omit<Parameter, 'id' | 'value'>[];
     objects: Omit<SceneObject, 'id'>[];
     cameraPreset?: 'iso' | 'front' | 'top' | 'right';
   }
   ```
2. **Store Hydration (`loadAIScene` in `useWorkstationStore.ts`):**
   * Pushes a snapshot to Undo history before replacing the scene so the user can `Ctrl+Z` an AI generation.
   * Hydrates Global Parameters, generates unique IDs for all `SceneObject` folders, resets `globalTime = 0`, and applies `cameraPreset`.
3. **AI Tutor Drawer (`src/components/ui/AITutorPanel.tsx`):**
   * Opens in the Right Dock when the `AI Tutor` ribbon tab is clicked.
   * Chat history with Markdown + KaTeX rendering for step-by-step physics/math explanations.
   * Configurable API client (`VITE_AI_API_URL`) with **Exponential Backoff** retry logic for `429 Too Many Requests` errors and strict JSON validation before calling `loadAIScene()`.
4. **Built-In Offline JEE Presets (`src/data/jeePresets.ts`):**
   * 1-click preset cards inside the AI Tutor panel so the workstation works out-of-the-box without an API key:
     1. **Mid-Air Projectile Collision** (2 Kinematic Particles + adjustable gravity `g` to prove relative acceleration is zero).
     2. **Inclined Plane Bounce & Friction** (Dynamic Sphere + Fixed Ramp + Live Energy Telemetry).
     3. **Charged Particle in Magnetic Field** (3D Parametric Helix + Velocity/B-field vectors).
     4. **Calculus Maxima/Minima & Tangent** (1D Curve + Derived `f'(x)` + interactive tangent point slider).

### Verification Checklist (Milestone 4)
* [ ] Clicking any offline JEE Preset instantly populates the Left Browser, Global Parameters, and 3D Viewport.
* [ ] Submitting a custom question to `VITE_AI_API_URL` renders the explanation in KaTeX and spawns the returned `SceneObject` folders without crashing on malformed JSON.
* [ ] Pressing `Ctrl+Z` cleanly reverts the last AI-generated scene.

---

## MILESTONE 5 — Media Export, 3D Measurement Tools & Production Polish

### Goal
Complete the workstation with high-resolution PNG/Video export, interactive 3D measurement tools (distance, angle, coordinates), keyboard shortcuts, and production build hardening.

### Deliverables
1. **Viewport Media Exporter (`src/utils/viewportExporter.ts` & `<ExportBridge />`):**
   * **Export PNG (1x / 2x):** Temporarily scale `gl.setPixelRatio()`, force an immediate `gl.render(scene, camera)`, read `gl.domElement.toDataURL('image/png')`, restore pixel ratio, and trigger a `.png` download (do NOT enable `preserveDrawingBuffer` permanently).
   * **Record Video:** Use `gl.domElement.captureStream(60)` + `MediaRecorder` (`video/mp4;codecs=avc1` with fallback to `video/webm;codecs=vp9` / `video/webm`).
   * Add a live pulsing red **Recording Timer** badge in the Top Ribbon (`View` / `Simulate` tab) with an option to auto-play the timeline when recording begins and auto-download on stop.
2. **3D Measurement Tools (`src/components/viewport/MeasurementTool.tsx`):**
   * Add a `Measure` toggle in the Top Ribbon (`Home` / `View`).
   * **Point-to-Point Distance:** Click any two objects or 3D points to draw a dashed measurement line with a floating `<Html>` badge displaying live Euclidean distance $d = \sqrt{\Delta x^2 + \Delta y^2 + \Delta z^2}$ and $\Delta x, \Delta y, \Delta z$ components (updates dynamically while objects move during simulation).
   * **Clear Measurements** button in the ribbon.
3. **Production Polish & UX Hardening:**
   * **Resizable Docks:** Smooth drag handles to resize the Left Browser and Right Inspector panels.
   * **Keyboard Shortcut Modal (`?`):** Clean overlay listing all shortcuts (`Q/W/E/R/P`, `Space` Play/Pause, `Ctrl+Z/Y`, `Delete`, `Ctrl+S`).
   * **Error Boundaries:** Wrap the 3D `<Canvas>` and `LiveMathInput` in React Error Boundaries so a WebGL context loss or invalid expression never white-screens the app.
   * **Build Verification:** Zero TypeScript errors (`tsc --noEmit`) and clean production bundle (`npm run build`).

### Verification Checklist (Milestone 5)
* [ ] `Export PNG (2x)` downloads a crisp, non-blank screenshot of the 3D scene.
* [ ] `Record Video` captures a smooth 60 FPS animation of a bouncing ball or orbiting particle and downloads a playable video file.
* [ ] Clicking two objects with the Measure tool displays a live-updating 3D distance line between them.
* [ ] `npm run build` succeeds with zero TypeScript or bundler errors.