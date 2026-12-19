import { parse } from 'mathjs';

/**
 * Mandatory MathLive -> math.js sanitizer (Section 1.3 Guardrail #3).
 * Replaces Unicode/LaTeX multiplication symbols with '*', normalizes braces
 * to parentheses, and strips \left / \right wrappers.
 */
export function sanitizeForMathJS(rawInput: string): string {
  let out = rawInput ?? '';

  // Strip \left and \right delimiters
  out = out.replace(/\\left/g, '').replace(/\\right/g, '');

  // Replace \cdot, \times, ·, ⋅, × with '*'
  out = out
    .replace(/\\cdot/g, '*')
    .replace(/\\times/g, '*')
    .replace(/[⋅·×]/g, '*');

  // Replace Unicode minus and division signs
  out = out.replace(/[−–]/g, '-').replace(/÷/g, '/');

  // Replace curly braces with parentheses
  out = out.replace(/\{/g, '(').replace(/\}/g, ')');

  // Normalize common LaTeX greek/constants if present in ascii-math fallback
  out = out
    .replace(/\\pi\b/g, 'pi')
    .replace(/\\theta\b/g, 'theta')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta');

  // Collapse excessive spaces
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

/**
 * Splits a vector tuple string like "[a, b, c]" at top-level commas.
 */
export function splitTopLevelVector(equation: string): string[] | null {
  const trimmed = equation.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;

  const inner = trimmed.slice(1, -1);
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(inner.slice(start).trim());
  return parts;
}

/**
 * Converts a math.js equation (including `LHS = RHS` or `[x, y, z]` vectors)
 * into clean LaTeX via `math.parse().toTex()`, falling back gracefully.
 */
export function expressionToLatex(equation: string): string {
  const trimmed = equation.trim();
  if (!trimmed) return '';

  try {
    const vecParts = splitTopLevelVector(trimmed);
    if (vecParts && vecParts.length >= 2) {
      const texParts = vecParts.map((p) => {
        if (!p) return '0';
        return parse(sanitizeForMathJS(p)).toTex();
      });
      return `\\left[${texParts.join(',\\; ')}\\right]`;
    }

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const lhs = trimmed.slice(0, eqIdx).trim();
      const rhs = trimmed.slice(eqIdx + 1).trim();
      const lhsTex = lhs ? parse(sanitizeForMathJS(lhs)).toTex() : '';
      const rhsTex = rhs ? parse(sanitizeForMathJS(rhs)).toTex() : '';
      if (lhsTex && rhsTex) return `${lhsTex} = ${rhsTex}`;
      if (lhsTex) return `${lhsTex} = \\text{?}`;
      return rhsTex;
    }

    return parse(sanitizeForMathJS(trimmed)).toTex();
  } catch {
    return trimmed;
  }
}
