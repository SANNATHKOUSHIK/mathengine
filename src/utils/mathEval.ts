import { compile, parse } from 'mathjs';
import type { Parameter } from '../store/useWorkstationStore';

const BUILTIN_SYMBOLS = new Set([
  'e',
  'pi',
  'PI',
  'tau',
  'phi',
  'i',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
  'log',
  'log10',
  'log2',
  'pow',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'sign',
  'mod',
]);

export interface EvaluatedParametersResult {
  parameters: Parameter[];
  errors: Record<string, string>;
  scope: Record<string, number>;
}

/**
 * Extracts referenced variable/symbol names from a math.js expression AST.
 */
function extractSymbolDependencies(expression: string): string[] {
  const trimmed = expression.trim();
  if (!trimmed) return [];
  const node = parse(trimmed);
  const deps = new Set<string>();
  node.traverse((child, path, parent) => {
    if (child.type === 'SymbolNode') {
      const sym = child as unknown as { name: string };
      // Skip function call names when parent is a FunctionNode calling this symbol
      const isFnCallee =
        parent?.type === 'FunctionNode' && path === 'fn';
      if (!isFnCallee && !BUILTIN_SYMBOLS.has(sym.name)) {
        deps.add(sym.name);
      }
    }
  });
  return Array.from(deps);
}

/**
 * Evaluates all global parameters in topological dependency order using math.js.
 * Detects syntax errors, undefined symbols, and circular dependencies without throwing.
 */
export function evaluateParameters(
  rawParameters: Parameter[],
): EvaluatedParametersResult {
  const errors: Record<string, string> = {};
  const byName = new Map<string, Parameter>();

  for (const param of rawParameters) {
    const cleanName = param.name.trim();
    if (!cleanName) {
      errors[param.id] = 'Parameter name cannot be empty';
      continue;
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanName)) {
      errors[param.id] = 'Invalid identifier name';
      continue;
    }
    if (byName.has(cleanName)) {
      errors[param.id] = `Duplicate parameter "${cleanName}"`;
      continue;
    }
    byName.set(cleanName, param);
  }

  // Build adjacency list: paramId -> dependencies (paramIds)
  const depsMap = new Map<string, string[]>();
  const parseErrors = new Map<string, string>();

  for (const param of rawParameters) {
    if (errors[param.id]) continue;
    try {
      const symbolDeps = extractSymbolDependencies(param.expression);
      const paramDeps: string[] = [];
      for (const sym of symbolDeps) {
        const target = byName.get(sym);
        if (target) {
          if (target.id === param.id) {
            parseErrors.set(param.id, `Self-referential expression ("${sym}")`);
          } else {
            paramDeps.push(target.id);
          }
        }
      }
      depsMap.set(param.id, paramDeps);
    } catch (err) {
      parseErrors.set(
        param.id,
        err instanceof Error ? err.message : 'Invalid expression',
      );
      depsMap.set(param.id, []);
    }
  }

  for (const [id, msg] of parseErrors.entries()) {
    errors[id] = msg;
  }

  // Topological sort via DFS with cycle detection
  const state = new Map<string, 'visiting' | 'visited'>();
  const order: string[] = [];
  const cyclicIds = new Set<string>();

  function dfs(id: string) {
    const st = state.get(id);
    if (st === 'visited') return;
    if (st === 'visiting') {
      cyclicIds.add(id);
      return;
    }
    state.set(id, 'visiting');
    const deps = depsMap.get(id) ?? [];
    for (const depId of deps) {
      if (state.get(depId) === 'visiting') {
        cyclicIds.add(id);
        cyclicIds.add(depId);
      } else {
        dfs(depId);
        if (cyclicIds.has(depId)) {
          cyclicIds.add(id);
        }
      }
    }
    state.set(id, 'visited');
    order.push(id);
  }

  for (const param of rawParameters) {
    if (!errors[param.id]) {
      dfs(param.id);
    }
  }

  for (const id of cyclicIds) {
    errors[id] = 'Circular parameter dependency';
  }

  const scope: Record<string, number> = {};
  const evaluatedValues = new Map<string, number>();

  for (const id of order) {
    if (errors[id]) continue;
    const param = rawParameters.find((p) => p.id === id);
    if (!param) continue;

    try {
      const compiled = compile(param.expression.trim() || '0');
      const result = compiled.evaluate(scope);
      const numeric =
        typeof result === 'number'
          ? result
          : Number(result?.valueOf?.() ?? NaN);

      if (!Number.isFinite(numeric)) {
        errors[id] = 'Expression did not evaluate to a finite number';
      } else {
        evaluatedValues.set(id, numeric);
        scope[param.name.trim()] = numeric;
      }
    } catch (err) {
      errors[id] =
        err instanceof Error ? err.message : 'Evaluation error';
    }
  }

  const updatedParameters = rawParameters.map((param) => {
    const val = evaluatedValues.get(param.id);
    if (val !== undefined) {
      return { ...param, value: val };
    }
    return param;
  });

  return {
    parameters: updatedParameters,
    errors,
    scope,
  };
}

/**
 * Evaluates a standalone scalar expression against the current parameter scope.
 */
export function evaluateScalarExpression(
  expression: string,
  scope: Record<string, number>,
): { value: number | null; error: string | null } {
  try {
    const compiled = compile(expression.trim() || '0');
    const result = compiled.evaluate({ ...scope });
    const num = typeof result === 'number' ? result : Number(result);
    if (!Number.isFinite(num)) {
      return { value: null, error: 'Result is not finite' };
    }
    return { value: num, error: null };
  } catch (err) {
    return {
      value: null,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}

export function formatNumeric(value: number, decimals = 3): string {
  if (!Number.isFinite(value)) return 'NaN';
  const rounded = Number(value.toFixed(decimals));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}
