import { compile, derivative, parse } from 'mathjs';
import type { SceneObject } from '../store/useWorkstationStore';
import { sanitizeForMathJS, splitTopLevelVector } from './sanitizeMath';

export interface MathAnalysisReport {
  boundsLabel: string;
  domainHints: string[];
  supportsDerivative: boolean;
}

/**
 * Inspects an object's equation AST to summarize evaluation bounds and
 * restricted-domain hints (sqrt, log, asin/acos, division, tan).
 */
export function analyzeMathObject(object: SceneObject): MathAnalysisReport {
  const { kind, equation } = object.geometry;

  const boundsByKind: Record<SceneObject['geometry']['kind'], string> = {
    equation_1d: 'x ∈ [-8, 8]',
    equation_2d: 'x, z ∈ [-5, 5]',
    equation_3d: 'x, y, z ∈ [-4.5, 4.5]',
    parametric: 's ∈ [0, 6π]',
    particle: 't ∈ [0, 20] s',
    primitive_sphere: 'Sphere primitive',
    primitive_box: 'Box primitive',
    primitive_ramp: 'Inclined ramp primitive',
    primitive_plane: 'Ground plane primitive',
  };

  const boundsLabel = boundsByKind[kind];
  const hints = new Set<string>();
  const sanitized = sanitizeForMathJS(equation);

  const exprsToInspect: string[] = [];
  const vec = splitTopLevelVector(sanitized);
  if (vec) {
    exprsToInspect.push(...vec);
  } else {
    const eqIdx = sanitized.indexOf('=');
    if (eqIdx !== -1) {
      exprsToInspect.push(sanitized.slice(eqIdx + 1).trim());
      if (kind === 'equation_3d') {
        exprsToInspect.push(sanitized.slice(0, eqIdx).trim());
      }
    } else if (sanitized) {
      exprsToInspect.push(sanitized);
    }
  }

  for (const expr of exprsToInspect) {
    if (!expr) continue;
    try {
      const node = parse(expr);
      node.traverse((child) => {
        if (child.type === 'FunctionNode') {
          const fn = child as unknown as { fn?: { name?: string } };
          const name = fn.fn?.name;
          if (name === 'sqrt') {
            hints.add('sqrt(u): real values require radicand u ≥ 0');
          } else if (name === 'log' || name === 'log10' || name === 'log2') {
            hints.add(`${name}(u): real values require u > 0`);
          } else if (name === 'asin' || name === 'acos') {
            hints.add(`${name}(u): real values require -1 ≤ u ≤ 1`);
          } else if (name === 'tan') {
            hints.add('tan(u): discontinuities at u = π/2 + kπ');
          }
        } else if (child.type === 'OperatorNode') {
          const op = child as unknown as { op?: string };
          if (op.op === '/') {
            hints.add('Division: undefined where denominator = 0');
          }
        }
      });
    } catch {
      // Ignore incomplete syntax during editing
    }
  }

  const supportsDerivative =
    kind === 'equation_1d' || kind === 'parametric' || kind === 'particle';

  return {
    boundsLabel,
    domainHints: Array.from(hints),
    supportsDerivative,
  };
}

/**
 * Computes a symbolic derivative using mathjs for 1D, parametric, or particle equations.
 */
export function computeSymbolicDerivative(
  object: SceneObject,
): { label: string; equation: string } | null {
  const { kind, equation } = object.geometry;
  const sanitized = sanitizeForMathJS(equation);
  if (!sanitized) return null;

  try {
    const vec = splitTopLevelVector(sanitized);
    if (vec && vec.length === 3 && (kind === 'parametric' || kind === 'particle')) {
      const variable = kind === 'particle' ? 't' : 's';
      const derivParts = vec.map((part) =>
        derivative(part || '0', variable).toString(),
      );
      return {
        label: kind === 'particle' ? 'Velocity v(t)' : "Tangent Vector r'(s)",
        equation: `[${derivParts.join(', ')}]`,
      };
    }

    const eqIdx = sanitized.indexOf('=');
    const rhs = eqIdx !== -1 ? sanitized.slice(eqIdx + 1).trim() : sanitized;
    if (!rhs) return null;
    const dExpr = derivative(rhs, 'x').toString();
    return {
      label: "Derivative f'(x)",
      equation: `y = ${dExpr}`,
    };
  } catch {
    return null;
  }
}

/**
 * Computes a symbolic tangent line y = y0 + m * (x - x0) for 1D curves.
 */
export function computeTangentLine(
  object: SceneObject,
  evalScope: Record<string, unknown>,
  preferredX0 = 1,
): { label: string; equation: string } | null {
  const sanitized = sanitizeForMathJS(object.geometry.equation);
  if (!sanitized) return null;

  try {
    const eqIdx = sanitized.indexOf('=');
    const rhs = eqIdx !== -1 ? sanitized.slice(eqIdx + 1).trim() : sanitized;
    if (!rhs) return null;

    const compiledF = compile(rhs);
    const dNode = derivative(rhs, 'x');
    const compiledD = dNode.compile();

    const candidates = [preferredX0, 0, 0.5, -1, 2];
    for (const x0 of candidates) {
      const localScope = { ...evalScope, x: x0 };
      const y0 = Number(compiledF.evaluate(localScope));
      const slope = Number(compiledD.evaluate(localScope));
      if (Number.isFinite(y0) && Number.isFinite(slope)) {
        const y0Str = Number(y0.toFixed(3));
        const mStr = Number(slope.toFixed(3));
        const xTerm = x0 === 0 ? 'x' : x0 > 0 ? `(x - ${x0})` : `(x + ${Math.abs(x0)})`;
        return {
          label: `Tangent at x=${x0}`,
          equation: `y = ${y0Str} + ${mStr} * ${xTerm}`,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}
