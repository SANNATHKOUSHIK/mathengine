import type { Parameter, SceneObject } from '../store/useWorkstationStore';

export interface AITutorResponse {
  explanation: string; // Step-by-step markdown + LaTeX explanation
  parameters?: Omit<Parameter, 'id' | 'value'>[];
  objects: Omit<SceneObject, 'id'>[];
  cameraPreset?: 'iso' | 'front' | 'top' | 'right';
}

export interface JeeDemoPreset {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  response: AITutorResponse;
}

export const JEE_DEMO_PRESETS: JeeDemoPreset[] = [
  {
    id: 'jee_midair_collision',
    title: 'Mid-Air Projectile Collision',
    subtitle: '2 spheres launched symmetrically (e = 0.85)',
    prompt:
      'Two balls of mass 1.5 kg each are launched from x = -4 m and x = +4 m with initial velocities (+4, 8, 0) m/s and (-4, 8, 0) m/s under gravity g = 9.81 m/s^2 and restitution e = 0.85. Simulate their mid-air collision.',
    response: {
      explanation: `### Mid-Air Projectile Collision Analysis
Two identical spheres ($m_1 = m_2 = 1.5\\text{ kg}$) are launched symmetrically from $(-4, 0.8, 0)$ and $(+4, 0.8, 0)$ with velocities $\\vec{v}_1 = (4, 8, 0)\\text{ m/s}$ and $\\vec{v}_2 = (-4, 8, 0)\\text{ m/s}$.

1. **Time to Mid-Air Collision:** Relative horizontal speed is $v_{\\text{rel},x} = 4 - (-4) = 8\\text{ m/s}$, over an initial separation of $8\\text{ m}$:
$$t_{\\text{coll}} = \\frac{8}{8} = 1.0\\text{ s}$$
2. **Height at Collision:**
$$y(1.0) = 0.8 + 8(1.0) - \\frac{1}{2} g (1.0)^2 \\approx 3.90\\text{ m}$$
3. **Coefficient of Restitution ($e = 0.85$):** After head-on impact along the $x$-axis, horizontal velocities reverse and scale by $e$: $v'_{1x} = -3.4\\text{ m/s}$, $v'_{2x} = +3.4\\text{ m/s}$, while vertical velocity $v_y$ remains continuous.`,
      parameters: [
        {
          name: 'g',
          expression: '9.81',
          min: 1,
          max: 25,
          step: 0.01,
          unit: 'm/s²',
        },
        {
          name: 'e',
          expression: '0.85',
          min: 0,
          max: 1,
          step: 0.05,
        },
        {
          name: 'r',
          expression: '0.5',
          min: 0.2,
          max: 2,
          step: 0.05,
          unit: 'm',
        },
      ],
      objects: [
        {
          name: 'Ground Plane',
          visible: true,
          expanded: false,
          geometry: {
            kind: 'primitive_plane',
            equation: 'y = 0',
            dimensions: { width: 20, depth: 12 },
            color: '#334155',
            wireframe: false,
          },
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'fixed',
            mass: 0,
            restitution: 0.8,
            friction: 0.3,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
        {
          name: 'Projectile A (Left)',
          visible: true,
          expanded: true,
          geometry: {
            kind: 'primitive_sphere',
            equation: 'x^2 + y^2 + z^2 = r^2',
            dimensions: { radius: 0.5 },
            color: '#38bdf8',
            wireframe: false,
          },
          transform: {
            position: [-4, 0.8, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'dynamic',
            mass: 1.5,
            restitution: 0.85,
            friction: 0.2,
            initialVelocity: [4, 8, 0],
            forces: [],
          },
          derived: [
            {
              id: 'der_traj_a',
              label: 'Parabolic Path',
              equation: 'y = 0.8 + 2*x + 8 - 0.5*g*((x+4)/4)^2',
              visible: false,
            },
          ],
        },
        {
          name: 'Projectile B (Right)',
          visible: true,
          expanded: true,
          geometry: {
            kind: 'primitive_sphere',
            equation: 'x^2 + y^2 + z^2 = r^2',
            dimensions: { radius: 0.5 },
            color: '#f97316',
            wireframe: false,
          },
          transform: {
            position: [4, 0.8, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'dynamic',
            mass: 1.5,
            restitution: 0.85,
            friction: 0.2,
            initialVelocity: [-4, 8, 0],
            forces: [],
          },
          derived: [],
        },
      ],
      cameraPreset: 'front',
    },
  },
  {
    id: 'jee_inclined_bounce',
    title: 'Inclined Plane Bounce',
    subtitle: 'Elastic sphere impact on angled wedge',
    prompt:
      'A ball of mass 2 kg is released from height y = 5.5 m onto an inclined ramp with friction 0.25 and restitution 0.8. Visualize its rebound and energy conversion.',
    response: {
      explanation: `### Inclined Plane Impact & Rebound
A sphere of mass $m = 2.0\\text{ kg}$ falls freely from rest at $y_0 = 5.5\\text{ m}$ onto a fixed wedge.

1. **Impact Speed:**
$$v = \\sqrt{2 g \\Delta h}$$
2. **Normal & Tangential Decomposition:** On a ramp inclined at angle $\\theta$, the normal impulse reverses the perpendicular velocity component scaled by $e = 0.8$, projecting the ball forward along the slope.
3. **Energy Conservation Check:** Open the **Telemetry** drawer to watch potential energy $PE = mgh$ convert into kinetic energy $KE = \\frac{1}{2}mv^2$ with slight inelastic loss at each bounce.`,
      parameters: [
        {
          name: 'g',
          expression: '9.81',
          min: 1,
          max: 25,
          step: 0.01,
          unit: 'm/s²',
        },
        {
          name: 'theta',
          expression: '0.52',
          min: 0.1,
          max: 1.2,
          step: 0.01,
          unit: 'rad',
        },
        {
          name: 'r',
          expression: '0.55',
          min: 0.2,
          max: 2,
          step: 0.05,
          unit: 'm',
        },
      ],
      objects: [
        {
          name: 'Ground Floor',
          visible: true,
          expanded: false,
          geometry: {
            kind: 'primitive_plane',
            equation: 'y = 0',
            dimensions: { width: 22, depth: 12 },
            color: '#334155',
            wireframe: false,
          },
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'fixed',
            mass: 0,
            restitution: 0.75,
            friction: 0.4,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
        {
          name: 'Inclined Wedge',
          visible: true,
          expanded: false,
          geometry: {
            kind: 'primitive_ramp',
            equation: 'y = x * tan(theta)',
            dimensions: { width: 5, height: 2.8, depth: 3 },
            color: '#0ea5e9',
            wireframe: false,
          },
          transform: {
            position: [-1.5, 1.4, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, -1.4, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'fixed',
            mass: 0,
            restitution: 0.8,
            friction: 0.25,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
        {
          name: 'Bouncing Sphere',
          visible: true,
          expanded: true,
          geometry: {
            kind: 'primitive_sphere',
            equation: 'x^2 + y^2 + z^2 = r^2',
            dimensions: { radius: 0.55 },
            color: '#f59e0b',
            wireframe: false,
          },
          transform: {
            position: [-2.2, 5.5, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: true,
            bodyType: 'dynamic',
            mass: 2.0,
            restitution: 0.8,
            friction: 0.25,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
      ],
      cameraPreset: 'iso',
    },
  },
  {
    id: 'jee_charged_helix',
    title: 'Charged Particle Helix',
    subtitle: 'Uniform B-field cyclotron helical path',
    prompt:
      'A charged particle enters a uniform magnetic field along the y-axis at an angle, tracing a helical trajectory with radius r = 2.0 m, angular frequency omega = 2.2 rad/s, and axial drift vy = 0.45 m/s.',
    response: {
      explanation: `### Charged Particle in a Uniform Magnetic Field
When a charge $q$ enters a magnetic field $\\vec{B} = B_0 \\hat{y}$ with both perpendicular ($v_\\perp$) and parallel ($v_y$) velocity components:

1. **Cyclotron Radius & Frequency:**
$$r = \\frac{m v_\\perp}{q B_0}, \\qquad \\omega = \\frac{q B_0}{m}$$
2. **Parametric Trajectory $\\vec{r}(t)$:**
$$\\vec{r}(t) = \\left[ r\\cos(\\omega t),\\; v_y t,\\; r\\sin(\\omega t) \\right]$$
3. **Interactive Exploration:** Press **Play [Space]** or scrub the timeline to watch the particle spiral upward, and drag the **\`r\`** or **\`omega\`** sliders in the Global Parameters table.`,
      parameters: [
        {
          name: 'g',
          expression: '9.81',
          min: 0,
          max: 25,
          step: 0.01,
          unit: 'm/s²',
        },
        {
          name: 'r',
          expression: '2.0',
          min: 0.3,
          max: 5,
          step: 0.1,
          unit: 'm',
        },
        {
          name: 'omega',
          expression: '2.2',
          min: 0.5,
          max: 6,
          step: 0.1,
          unit: 'rad/s',
        },
        {
          name: 'vy',
          expression: '0.45',
          min: 0,
          max: 2,
          step: 0.05,
          unit: 'm/s',
        },
      ],
      objects: [
        {
          name: 'Helical Locus',
          visible: true,
          expanded: false,
          geometry: {
            kind: 'parametric',
            equation: '[r * cos(omega * s), vy * s, r * sin(omega * s)]',
            color: '#38bdf8',
            wireframe: false,
          },
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: false,
            bodyType: 'fixed',
            mass: 1,
            restitution: 0.5,
            friction: 0.4,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
        {
          name: 'Charged Particle q',
          visible: true,
          expanded: true,
          geometry: {
            kind: 'particle',
            equation: '[r * cos(omega * t), vy * t, r * sin(omega * t)]',
            dimensions: { radius: 0.28 },
            color: '#facc15',
            wireframe: false,
          },
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: false,
            bodyType: 'kinematic',
            mass: 1,
            restitution: 0.5,
            friction: 0.4,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [],
        },
      ],
      cameraPreset: 'iso',
    },
  },
  {
    id: 'jee_maxima_minima',
    title: 'Maxima / Minima Tangent',
    subtitle: 'Cubic extrema, f\'(x) & zero-slope tangent',
    prompt:
      'Analyze the local maximum and minimum of f(x) = 0.2 * x^3 - 1.2 * x + 1 along with its derivative f\'(x) and horizontal tangent at the local minimum.',
    response: {
      explanation: `### Maxima, Minima & Tangent Analysis
Consider the cubic polynomial:
$$f(x) = 0.2 x^3 - 1.2 x + 1$$

1. **First Derivative:**
$$f'(x) = 0.6 x^2 - 1.2 = 0.6(x^2 - 2)$$
2. **Critical Points ($f'(x) = 0$):**
$$x = \\pm\\sqrt{2} \\approx \\pm 1.414$$
3. **Second Derivative Test ($f''(x) = 1.2x$):**
   - At $x = -\\sqrt{2}$, $f'' < 0$ (local **maximum** $y \\approx 2.131$).
   - At $x = +\\sqrt{2}$, $f'' > 0$ (local **minimum** $y \\approx -0.131$), shown by the horizontal tangent line $y = -0.131$.`,
      parameters: [
        {
          name: 'g',
          expression: '9.81',
          min: 0,
          max: 25,
          step: 0.01,
          unit: 'm/s²',
        },
        {
          name: 'a',
          expression: '0.2',
          min: -1,
          max: 1,
          step: 0.05,
        },
        {
          name: 'b',
          expression: '1.2',
          min: 0,
          max: 4,
          step: 0.1,
        },
      ],
      objects: [
        {
          name: 'Cubic Curve f(x)',
          visible: true,
          expanded: true,
          geometry: {
            kind: 'equation_1d',
            equation: 'y = a * x^3 - b * x + 1',
            color: '#38bdf8',
            wireframe: false,
          },
          transform: {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot: [0, 0, 0],
          },
          physics: {
            enabled: false,
            bodyType: 'fixed',
            mass: 1,
            restitution: 0.5,
            friction: 0.4,
            initialVelocity: [0, 0, 0],
            forces: [],
          },
          derived: [
            {
              id: 'der_cubic_prime',
              label: "Derivative f'(x)",
              equation: 'y = 3 * a * x^2 - b',
              visible: true,
            },
            {
              id: 'der_min_tangent',
              label: 'Local Min Tangent',
              equation: 'y = 1 - 2 * b / 3 * sqrt(b / (3 * a))',
              visible: true,
            },
          ],
        },
      ],
      cameraPreset: 'front',
    },
  },
];

function extractJsonBlock(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

export function validateAITutorResponse(payload: unknown): AITutorResponse {
  if (!payload || typeof payload !== 'object') {
    throw new Error('AI response must be a JSON object');
  }
  const data = payload as Record<string, unknown>;
  if (typeof data.explanation !== 'string') {
    throw new Error('Missing "explanation" string in AI response');
  }
  if (!Array.isArray(data.objects)) {
    throw new Error('Missing "objects" array in AI response');
  }

  return {
    explanation: data.explanation,
    parameters: Array.isArray(data.parameters)
      ? (data.parameters as AITutorResponse['parameters'])
      : undefined,
    objects: data.objects as AITutorResponse['objects'],
    cameraPreset:
      data.cameraPreset === 'iso' ||
      data.cameraPreset === 'front' ||
      data.cameraPreset === 'top' ||
      data.cameraPreset === 'right'
        ? data.cameraPreset
        : undefined,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls the configured VITE_AI_API_URL (or custom override) with exponential
 * backoff on HTTP 429 rate-limit responses.
 */
export async function queryAITutorBackend(
  prompt: string,
  context: {
    parameters: Parameter[];
    objects: SceneObject[];
    endpointOverride?: string;
  },
): Promise<AITutorResponse> {
  const endpoint = (
    context.endpointOverride?.trim() ||
    (import.meta.env.VITE_AI_API_URL as string | undefined)?.trim() ||
    ''
  );

  if (!endpoint) {
    throw new Error(
      'No AI backend configured (set VITE_AI_API_URL or use an offline JEE Demo Preset below).',
    );
  }

  const maxAttempts = 4;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt,
          parameters: context.parameters,
          objects: context.objects,
        }),
      });

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        const baseDelay = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 1000 * Math.pow(2, attempt);
        const jitter = Math.floor(Math.random() * 250);
        if (attempt < maxAttempts - 1) {
          await sleep(baseDelay + jitter);
          continue;
        }
        throw new Error('Rate limited (429) after exponential backoff retries.');
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(
          `AI backend returned HTTP ${response.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
        );
      }

      const rawBody = await response.text();
      const parsedOuter = JSON.parse(extractJsonBlock(rawBody)) as Record<
        string,
        unknown
      >;
      // Support both direct AITutorResponse and wrapped { result / data / content }
      const candidate =
        typeof parsedOuter.content === 'string'
          ? JSON.parse(extractJsonBlock(parsedOuter.content))
          : parsedOuter.data ?? parsedOuter.result ?? parsedOuter;

      return validateAITutorResponse(candidate);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt === maxAttempts - 1) break;
    }
  }

  throw lastError ?? new Error('AI Tutor request failed');
}
