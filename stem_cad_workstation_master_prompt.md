# STEM CAD Workstation — Master Build Prompt (All Milestones)

> **Purpose:** Drop this file into the root of your new project repository (e.g., `docs/MASTER_PROMPT.md`). Use the **Recurring Prompt** below to guide your AI coding agent through Milestones 1 to 4 cleanly, one milestone at a time, without breaking earlier features.


## 1. Global Architecture & Non-Negotiable Rules

### 1.1 Tech Stack & Version Discipline
- **Core:** Vite + React 19 + TypeScript + Tailwind CSS + `lucide-react`
- **State & History:** `zustand` (single unified store with Undo/Redo history stack + `localStorage` auto-save)
- **3D Engine:** `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei` (R3F v9 compatible)
- **Physics Engine (Milestone 3):** `@react-three/rapier@^2` (Rust WebAssembly rigid-body physics, R3F v9 / React 19 compatible)
- **Math & Textbook Input (Milestone 2):** `mathjs`, `mathlive`, `katex`, `react-katex`

### 1.2 Core Data Schema (`src/store/useWorkstationStore.ts`)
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

### 1.3 Hard Engineering Guardrails (Lessons Learned)
1. **No Camera/Fog Clipping:** Always configure `<Canvas camera={{ position: [12, 10, 12], near: 0.1, far: 5000 }}>`, `<fog attach="fog" args={['#0f172a', 150, 2500]} />`, and `<OrbitControls makeDefault maxDistance={5000} minDistance={0.1} />`.
2. **Smooth 2D/3D Toggle:** Never unmount the camera when switching 2D/3D; smoothly lerp to front-facing XY while preserving current zoom distance.
3. **MathLive Sanitizer:** Always sanitize `mf.getValue('ascii-math')` before passing to `math.js` (replace `⋅`, `×`, `\cdot`, `\times` with `*`; replace `{`/`}` with `(`/`)`; strip `\left`/`\right`).
4. **Controlled Global Time:** Never bind `t` directly to an unstoppable `clock.getElapsedTime()`. Drive `globalTime` from Zustand (`isPlaying`, `timeScale`, `globalTime`) so Play/Pause/Reset/Scrub always works.

---

## 2. MILESTONE 1 — CAD Workstation Shell, Fusion Browser & 3D Pivot Gizmos

### Goal
Build the complete dark-mode desktop CAD layout, unified Top Ribbon, Fusion 360-style Object Browser, ANSYS-style Global Parameter Table, 3D Viewport with Move/Rotate/Scale/Edit Pivot gizmos, and `.stemcad.json` Save/Load.

### Deliverables
1. **Full-Viewport CAD Layout (`src/App.tsx`):** `h-screen w-screen overflow-hidden` dark slate/zinc workstation:
   - **Top Ribbon (`RibbonToolbar.tsx`):** Tabbed bar (`Home` | `Math` | `Physics` | `Simulate` | `View` | `AI Tutor`).
     - *Home:* New, Save `.stemcad.json`, Load `.stemcad.json`, Undo (`Ctrl+Z`), Redo (`Ctrl+Y`), Transform Tools (`Select [Q]`, `Move [W]`, `Rotate [E]`, `Scale [R]`, `Edit Pivot [P]`), Snap Toggle.
     - *Math:* Quick-insert `1D Curve`, `2D Surface`, `3D Implicit`, `Parametric`, `Particle` + one-click presets (`Parabola`, `Sine Wave`, `Helix`, `Sphere Eq`).
     - *Physics:* Quick-insert `Sphere`, `Box`, `Inclined Ramp`, `Ground Plane` + `+ Toggle Rigid Body` / `+ Add Force` for the selected object.
     - *Simulate:* Play/Pause, Reset `t=0`, Time Scale (`0.25x`, `0.5x`, `1x`, `2x`).
     - *View:* `2D / 3D` toggle, Camera Presets (`Iso`, `Front`, `Top`, `Right`), Toggle Grid/Axes.
   - **Left Dock (~300px, 2 Stacked Panels):**
     - *Top (`SceneBrowser.tsx`):* Collapsible folders for each `SceneObject` with visibility eye, inline rename, color picker dot, and delete button. Expanding shows clickable sub-rows: `Geometry & Equation`, `Transform & Pivot`, `Rigid Body & Forces`, and `Derived Functions`.
     - *Bottom (`ParameterManager.tsx`):* ANSYS-style table (`Name | Expression | Value | Slider`). Pre-populate with `g = 9.81`, `r = 1.5`, `theta = 0.52`. Dependent expressions evaluate via `math.js`.
   - **Right Dock (~290px, Collapsible `InspectorPanel.tsx`):** Context-aware numeric editor for Position, Rotation (degrees), Scale, Pivot Offset (with quick buttons: `Center`, `Bottom`, `Origin`), Geometry/Equation editor, Color picker, and Physics properties.
   - **Bottom Bar:** Timeline Scrubber (`0` to `20s`) + thin Status Bar (active tool, selected object, object count, save status).
2. **3D Viewport & True Custom Pivot (`ViewportCanvas.tsx` & `SceneObjectNode.tsx`):**
   - Infinite `<Grid>`, Fusion-style `<GizmoHelper>` + `<GizmoViewport>`, `<OrbitControls makeDefault />`.
   - **2-Group Pivot Hierarchy:** Outer `<group>` at `position + pivot` with `rotation` & `scale`; inner `<group>` at `-pivot` holding the mesh.
   - `<TransformControls>` synced to Zustand. In `editPivot` mode (`P`), dragging moves the pivot crosshair while compensating `position` so the 3D mesh stays visually stationary in world space.
3. **Persistence:** Export/Import `.stemcad.json` + debounced `localStorage` auto-save.

---

## 3. MILESTONE 2 — MathLive Textbook Input, AST Dependency Graph & Math Renderers

### Goal
Upgrade the equation inputs to WYSIWYG textbook math, wire up a DAG dependency resolver so equations can reference Global Parameters and each other, and render all math types cleanly in 3D.

### Deliverables
1. **Textbook Input (`LiveMathInput.tsx`):**
   - Integrate `mathlive` (`<math-field>`) with the mandatory `sanitizeForMathJS()` pipeline.
   - Render read-only equation previews in the Left Browser and Inspector using `katex` / `math.parse().toTex()`.
2. **AST Dependency Graph (`src/utils/mathDependencyGraph.ts`):**
   - Parse every object's equation and derived functions via `math.parse()`.
   - Build a Directed Acyclic Graph (DAG) linking Global Parameters and parent/child equations.
   - Run topological sort so parent functions compile into `evalScope` before dependent children evaluate.
   - Detect circular dependencies and surface non-crashing inline error badges.
   - Auto-detect undefined free variables on the RHS (excluding `x, y, z, t` and built-ins) and offer a 1-click **"Add to Global Parameters"** button.
3. **3D Math Renderers (`src/components/viewport/renderers/`):**
   - `Curve1DRenderer.tsx` (1D curves & 3D parametric `[x(s), y(s), z(s)]` paths with hover highlight + floating `<Html>` label).
   - `Surface2DRenderer.tsx` (2D heightfield `z = f(x, y)` with smooth shading).
   - `Implicit3DRenderer.tsx` (Marching Cubes scalar field for `x^2 + y^2 + z^2 = r^2` etc.).
   - `ParticleRenderer.tsx` (Time-driven `[x(t), y(t), z(t)]` sphere driven by Zustand `globalTime` + optional trajectory trail).
4. **Inspector Math Analysis:** Automatically display evaluation bounds, restricted-domain hints (e.g., `sqrt`), and 1-click `+ Add Derivative` / `+ Add Tangent Line` actions that append to `object.derived`.

---

## 4. MILESTONE 3 — Rapier Rigid-Body Physics, FBD Vectors & Live Telemetry Graphs

### Goal
Bring the workstation to life with real-time 3D rigid-body physics (bouncing, sliding, friction, ramps, impulses) tightly coupled to the Global Parameter Table and live telemetry plots.

### Deliverables
1. **Rapier Physics World (`PhysicsWorld.tsx`):**
   - Wrap scene renderers in `<Physics gravity={[0, -g, 0]} paused={!isPlaying} timeStep="vary">` where `g` is pulled live from Global Parameters.
   - When `object.physics.enabled` is true, mount a `<RigidBody>` (`type={bodyType}`, `mass`, `restitution`, `friction`, `linearVelocity={initialVelocity}`) with matching colliders (`ball`, `cuboid`, `hull` for ramps).
   - **Reset `t=0` Behavior:** Resetting the simulation cleanly snaps all dynamic rigid bodies back to their authored `transform.position`, `transform.rotation`, and `initialVelocity` (use a `simResetKey` counter to cleanly remount physics bodies).
   - **Edit Mode vs. Play Mode:** While paused (`isPlaying === false`), Transform/Pivot gizmos are active and edit initial transforms. While playing (`isPlaying === true`), gizmos hide and Rapier drives the meshes.
2. **Free Body Diagram (FBD) Arrows (`ForceArrowRenderer.tsx`):**
   - Toggleable 3D vector arrows (`THREE.ArrowHelper` or custom cylinder+cone meshes) showing live Gravity, Velocity, and custom attached Forces on selected rigid bodies.
3. **Live Telemetry Plotter (`TelemetryGraph.tsx`):**
   - Collapsible bottom drawer (next to Timeline) that samples the selected rigid body's live position `y(t)`, speed `|v(t)|`, Kinetic Energy `0.5 * m * v^2`, and Potential Energy `m * g * h` every frame into a lightweight SVG/Canvas oscilloscope chart.

---

## 5. MILESTONE 4 — AI Tutor JSON Bridge, Media Export & Production Polish

### Goal
Connect an LLM Tutor that converts pasted JEE/textbook physics & math problems directly into populated `SceneObject` folders, and add high-res PNG and Video export.

### Deliverables
1. **AI Tutor Drawer (`AITutorPanel.tsx`):**
   - Opens in the Right Dock when the `AI Tutor` ribbon tab is clicked.
   - Define strict `AITutorResponse` JSON schema:
     ```typescript
     interface AITutorResponse {
       explanation: string;            // Step-by-step markdown + LaTeX explanation
       parameters?: Omit<Parameter, 'id' | 'value'>[];
       objects: Omit<SceneObject, 'id'>[];
       cameraPreset?: 'iso' | 'front' | 'top' | 'right';
     }
     ```
   - Add `loadAIScene(payload: AITutorResponse)` to Zustand that hydrates Global Parameters + `SceneObject` folders cleanly.
   - Connect to a configurable backend endpoint (`VITE_AI_API_URL`, e.g., Azure App Service / FastAPI / Groq proxy) with exponential backoff on `429` errors, plus built-in offline **JEE Demo Presets** (Mid-Air Projectile Collision, Inclined Plane Bounce, Charged Particle Helix, Maxima/Minima Tangent) so the app works even without an API key.
2. **Viewport Media Exporter (`src/utils/viewportExporter.ts`):**
   - **Export PNG (1x / 2x):** Force `gl.render(scene, camera)` and download a crisp `.png` snapshot without enabling `preserveDrawingBuffer` permanently.
   - **Record Video:** Use `gl.domElement.captureStream(60)` + `MediaRecorder` (`video/mp4` or `video/webm` fallback) with a live recording timer badge in the Ribbon and auto-download on stop.
3. **Final Polish:** Keyboard shortcut cheat-sheet modal (`?`), responsive dock resizing, and zero TypeScript/console errors on `npm run build`.