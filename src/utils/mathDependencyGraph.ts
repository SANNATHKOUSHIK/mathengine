import { compile, parse, type EvalFunction, type MathNode } from 'mathjs';
import type { SceneObject } from '../store/useWorkstationStore';
import { sanitizeForMathJS, splitTopLevelVector } from './sanitizeMath';

const COORDINATE_VARS = new Set(['x', 'y', 'z', 't', 's']);

const BUILTIN_MATH_SYMBOLS = new Set([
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
  'asinh',
  'acosh',
  'atanh',
  'sec',
  'csc',
  'cot',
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

export type MathEvalMode =
  | 'explicit_1d'
  | 'explicit_2d_y'
  | 'explicit_2d_z'
  | 'implicit_3d'
  | 'parametric'
  | 'particle'
  | 'primitive_desc';

export interface CompiledMathEntry {
  id: string;
  objectId: string;
  derivedId?: string;
  rawEquation: string;
  mode: MathEvalMode;
  definedSymbol?: string;
  lhsParams: string[];
  referencedSymbols: string[];
  freeVariables: string[];
  error: string | null;
  isCyclic: boolean;
  evaluateScalar?: (vars: Record<string, number>) => number;
  evaluateVector?: (vars: Record<string, number>) => [number, number, number];
}

export interface MathGraphResult {
  entriesByObjectId: Record<string, CompiledMathEntry>;
  entriesByDerivedId: Record<string, CompiledMathEntry>;
  evalScope: Record<string, unknown>;
  cyclicIds: string[];
}

interface ParsedEquationSpec {
  mode: MathEvalMode;
  definedSymbol?: string;
  lhsParams: string[];
  rhsExpressions: string[]; // 1 for scalar/implicit, 3 for parametric/particle
  parsedNodes: MathNode[];
  referencedSymbols: string[];
  parseError: string | null;
}

function isPrimitiveKind(kind: SceneObject['geometry']['kind']): boolean {
  return (
    kind === 'primitive_sphere' ||
    kind === 'primitive_box' ||
    kind === 'primitive_ramp' ||
    kind === 'primitive_plane'
  );
}

function collectSymbols(nodes: MathNode[]): string[] {
  const symbols = new Set<string>();
  for (const node of nodes) {
    node.traverse((child, path, parent) => {
      if (child.type === 'SymbolNode') {
        const sym = child as unknown as { name: string };
        const isFnCallee = parent?.type === 'FunctionNode' && path === 'fn';
        if (
          isFnCallee ||
          (!BUILTIN_MATH_SYMBOLS.has(sym.name) &&
            !COORDINATE_VARS.has(sym.name))
        ) {
          if (!BUILTIN_MATH_SYMBOLS.has(sym.name) && !COORDINATE_VARS.has(sym.name)) {
            symbols.add(sym.name);
          }
        }
      }
    });
  }
  return Array.from(symbols);
}

function parseEquationSpec(
  rawEquation: string,
  kind: SceneObject['geometry']['kind'],
): ParsedEquationSpec {
  const sanitized = sanitizeForMathJS(rawEquation);
  if (!sanitized) {
    return {
      mode: isPrimitiveKind(kind) ? 'primitive_desc' : 'explicit_1d',
      lhsParams: ['x'],
      rhsExpressions: ['0'],
      parsedNodes: [],
      referencedSymbols: [],
      parseError: isPrimitiveKind(kind) ? null : 'Equation is empty',
    };
  }

  // Vector tuple [x, y, z] for parametric or particle
  const vecParts = splitTopLevelVector(sanitized);
  if (vecParts) {
    if (vecParts.length !== 3) {
      return {
        mode: kind === 'particle' ? 'particle' : 'parametric',
        lhsParams: [kind === 'particle' ? 't' : 's'],
        rhsExpressions: [],
        parsedNodes: [],
        referencedSymbols: [],
        parseError: `Expected 3 vector components [x, y, z], found ${vecParts.length}`,
      };
    }
    try {
      const nodes = vecParts.map((part) => parse(part || '0'));
      return {
        mode: kind === 'particle' ? 'particle' : 'parametric',
        lhsParams: [kind === 'particle' ? 't' : 's'],
        rhsExpressions: vecParts,
        parsedNodes: nodes,
        referencedSymbols: collectSymbols(nodes),
        parseError: null,
      };
    } catch (err) {
      return {
        mode: kind === 'particle' ? 'particle' : 'parametric',
        lhsParams: [kind === 'particle' ? 't' : 's'],
        rhsExpressions: vecParts,
        parsedNodes: [],
        referencedSymbols: [],
        parseError: err instanceof Error ? err.message : 'Invalid vector syntax',
      };
    }
  }

  // Handle '=' equations
  const eqIdx = sanitized.indexOf('=');
  if (eqIdx !== -1) {
    const lhsRaw = sanitized.slice(0, eqIdx).trim();
    const rhsRaw = sanitized.slice(eqIdx + 1).trim();

    if (isPrimitiveKind(kind)) {
      return {
        mode: 'primitive_desc',
        lhsParams: [],
        rhsExpressions: [],
        parsedNodes: [],
        referencedSymbols: [],
        parseError: null,
      };
    }

    if (!lhsRaw || !rhsRaw) {
      return {
        mode: kind === 'equation_3d' ? 'implicit_3d' : 'explicit_1d',
        lhsParams: ['x'],
        rhsExpressions: [],
        parsedNodes: [],
        referencedSymbols: [],
        parseError: 'Incomplete equation around "="',
      };
    }

    // Implicit 3D: always (LHS) - (RHS) = 0
    if (kind === 'equation_3d') {
      const combined = `(${lhsRaw}) - (${rhsRaw})`;
      try {
        const node = parse(combined);
        return {
          mode: 'implicit_3d',
          lhsParams: ['x', 'y', 'z'],
          rhsExpressions: [combined],
          parsedNodes: [node],
          referencedSymbols: collectSymbols([node]),
          parseError: null,
        };
      } catch (err) {
        return {
          mode: 'implicit_3d',
          lhsParams: ['x', 'y', 'z'],
          rhsExpressions: [combined],
          parsedNodes: [],
          referencedSymbols: [],
          parseError: err instanceof Error ? err.message : 'Invalid 3D equation',
        };
      }
    }

    // Check if LHS is function call like f(x) or g(x, y)
    let definedSymbol: string | undefined;
    let lhsParams: string[] = ['x'];
    let mode: MathEvalMode =
      kind === 'equation_2d' ? 'explicit_2d_y' : 'explicit_1d';

    try {
      const lhsNode = parse(lhsRaw);
      if (lhsNode.type === 'FunctionNode') {
        const fnNode = lhsNode as unknown as {
          fn: { name?: string };
          args: { name?: string }[];
        };
        if (fnNode.fn?.name && !BUILTIN_MATH_SYMBOLS.has(fnNode.fn.name)) {
          definedSymbol = fnNode.fn.name;
        }
        const argNames = fnNode.args
          .map((a) => a.name)
          .filter((n): n is string => Boolean(n));
        if (argNames.length > 0) {
          lhsParams = argNames;
        }
        if (kind === 'equation_2d') {
          mode =
            lhsParams.includes('y') && !lhsParams.includes('z')
              ? 'explicit_2d_z'
              : 'explicit_2d_y';
        }
      } else if (lhsNode.type === 'SymbolNode') {
        const symName = (lhsNode as unknown as { name: string }).name;
        if (kind === 'equation_2d') {
          if (symName === 'z') {
            mode = 'explicit_2d_z';
            lhsParams = ['x', 'y'];
          } else {
            mode = 'explicit_2d_y';
            lhsParams = ['x', 'z'];
          }
        } else {
          mode = 'explicit_1d';
          lhsParams = ['x'];
          if (!COORDINATE_VARS.has(symName) && !BUILTIN_MATH_SYMBOLS.has(symName)) {
            definedSymbol = symName;
          }
        }
      }
    } catch {
      // Fallback if LHS didn't parse cleanly
    }

    try {
      const rhsNode = parse(rhsRaw);
      return {
        mode,
        definedSymbol,
        lhsParams,
        rhsExpressions: [rhsRaw],
        parsedNodes: [rhsNode],
        referencedSymbols: collectSymbols([rhsNode]),
        parseError: null,
      };
    } catch (err) {
      return {
        mode,
        definedSymbol,
        lhsParams,
        rhsExpressions: [rhsRaw],
        parsedNodes: [],
        referencedSymbols: [],
        parseError: err instanceof Error ? err.message : 'Invalid RHS expression',
      };
    }
  }

  // Plain expression without '='
  if (isPrimitiveKind(kind)) {
    return {
      mode: 'primitive_desc',
      lhsParams: [],
      rhsExpressions: [],
      parsedNodes: [],
      referencedSymbols: [],
      parseError: null,
    };
  }

  try {
    const node = parse(sanitized);
    const mode: MathEvalMode =
      kind === 'equation_3d'
        ? 'implicit_3d'
        : kind === 'equation_2d'
          ? 'explicit_2d_y'
          : kind === 'parametric'
            ? 'parametric'
            : kind === 'particle'
              ? 'particle'
              : 'explicit_1d';
    const lhsParams =
      mode === 'implicit_3d'
        ? ['x', 'y', 'z']
        : mode === 'explicit_2d_y'
          ? ['x', 'z']
          : mode === 'parametric'
            ? ['s']
            : mode === 'particle'
              ? ['t']
              : ['x'];

    return {
      mode,
      lhsParams,
      rhsExpressions: [sanitized],
      parsedNodes: [node],
      referencedSymbols: collectSymbols([node]),
      parseError: null,
    };
  } catch (err) {
    return {
      mode: 'explicit_1d',
      lhsParams: ['x'],
      rhsExpressions: [sanitized],
      parsedNodes: [],
      referencedSymbols: [],
      parseError: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}

/**
 * Builds an AST Dependency Graph (DAG) across all SceneObjects and their
 * DerivedComponents, runs topological sort with cycle detection, and compiles
 * parent functions into a shared `evalScope` before dependent children evaluate.
 */
export function evaluateMathGraph(
  objects: SceneObject[],
  parameterScope: Record<string, number>,
): MathGraphResult {
  const entriesByObjectId: Record<string, CompiledMathEntry> = {};
  const entriesByDerivedId: Record<string, CompiledMathEntry> = {};

  interface NodeDraft {
    id: string;
    objectId: string;
    derivedId?: string;
    rawEquation: string;
    spec: ParsedEquationSpec;
  }

  const drafts: NodeDraft[] = [];
  const symbolToNodeIds = new Map<string, string[]>();

  const registerSymbol = (sym: string | undefined, nodeId: string) => {
    if (!sym) return;
    const list = symbolToNodeIds.get(sym) ?? [];
    list.push(nodeId);
    symbolToNodeIds.set(sym, list);
  };

  for (const obj of objects) {
    const objSpec = parseEquationSpec(obj.geometry.equation, obj.geometry.kind);
    const objNodeId = obj.id;
    drafts.push({
      id: objNodeId,
      objectId: obj.id,
      rawEquation: obj.geometry.equation,
      spec: objSpec,
    });
    registerSymbol(objSpec.definedSymbol, objNodeId);

    // Also allow referencing an object by sanitized identifier name if alphanumeric
    const safeName = obj.name.trim().replace(/\s+/g, '_');
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(safeName)) {
      registerSymbol(safeName, objNodeId);
    }

    for (const der of obj.derived) {
      const derSpec = parseEquationSpec(der.equation, 'equation_1d');
      const derNodeId = `${obj.id}::${der.id}`;
      drafts.push({
        id: derNodeId,
        objectId: obj.id,
        derivedId: der.id,
        rawEquation: der.equation,
        spec: derSpec,
      });
      registerSymbol(derSpec.definedSymbol, derNodeId);
    }
  }

  // Build DAG adjacency (nodeId -> parent dependencies)
  const depsMap = new Map<string, string[]>();
  const draftMap = new Map<string, NodeDraft>(drafts.map((d) => [d.id, d]));

  for (const draft of drafts) {
    const deps = new Set<string>();
    for (const sym of draft.spec.referencedSymbols) {
      const providers = symbolToNodeIds.get(sym);
      if (providers) {
        for (const pId of providers) {
          if (pId === draft.id) {
            deps.add(pId); // Self-cycle
          } else {
            deps.add(pId);
          }
        }
      }
    }
    // Derived components implicitly depend on their parent object if referencing f / parent
    if (draft.derivedId && draft.spec.referencedSymbols.includes('f')) {
      const parentProviders = symbolToNodeIds.get('f');
      if (!parentProviders && draftMap.has(draft.objectId)) {
        deps.add(draft.objectId);
      }
    }
    depsMap.set(draft.id, Array.from(deps));
  }

  // Topological sort + cycle detection
  const visitState = new Map<string, 'visiting' | 'visited'>();
  const topoOrder: string[] = [];
  const cyclicSet = new Set<string>();

  function dfs(id: string) {
    const st = visitState.get(id);
    if (st === 'visited') return;
    if (st === 'visiting') {
      cyclicSet.add(id);
      return;
    }
    visitState.set(id, 'visiting');
    const deps = depsMap.get(id) ?? [];
    for (const depId of deps) {
      if (depId === id || visitState.get(depId) === 'visiting') {
        cyclicSet.add(id);
        cyclicSet.add(depId);
      } else {
        dfs(depId);
        if (cyclicSet.has(depId)) {
          cyclicSet.add(id);
        }
      }
    }
    visitState.set(id, 'visited');
    topoOrder.push(id);
  }

  for (const draft of drafts) {
    dfs(draft.id);
  }

  const evalScope: Record<string, unknown> = { ...parameterScope };

  for (const nodeId of topoOrder) {
    const draft = draftMap.get(nodeId);
    if (!draft) continue;

    const isCyclic = cyclicSet.has(nodeId);
    const { spec } = draft;

    let error: string | null = isCyclic
      ? 'Circular dependency detected in equation DAG'
      : spec.parseError;

    const freeVariables = spec.referencedSymbols.filter(
      (sym) =>
        !(sym in evalScope) &&
        !symbolToNodeIds.has(sym) &&
        !BUILTIN_MATH_SYMBOLS.has(sym) &&
        !COORDINATE_VARS.has(sym),
    );

    let evaluateScalar: ((vars: Record<string, number>) => number) | undefined;
    let evaluateVector:
      | ((vars: Record<string, number>) => [number, number, number])
      | undefined;

    if (!error && spec.mode !== 'primitive_desc') {
      try {
        if (spec.mode === 'parametric' || spec.mode === 'particle') {
          const compiledVec: EvalFunction[] = spec.rhsExpressions.map((expr) =>
            compile(expr || '0'),
          );
          evaluateVector = (vars: Record<string, number>) => {
            const localScope = { ...evalScope, ...vars };
            const res = compiledVec.map((fn) => {
              const val = fn.evaluate(localScope);
              return typeof val === 'number' ? val : Number(val);
            });
            return [res[0] ?? NaN, res[1] ?? NaN, res[2] ?? NaN];
          };
        } else if (spec.rhsExpressions.length > 0) {
          const compiled = compile(spec.rhsExpressions[0] || '0');
          evaluateScalar = (vars: Record<string, number>) => {
            const localScope = { ...evalScope, ...vars };
            const val = compiled.evaluate(localScope);
            return typeof val === 'number' ? val : Number(val);
          };

          // Register defined symbol (e.g. f(x) or object identifier) into evalScope
          const fnImpl = (...args: number[]) => {
            const argScope: Record<string, number> = {};
            spec.lhsParams.forEach((pName, idx) => {
              argScope[pName] = args[idx] ?? 0;
            });
            return evaluateScalar!(argScope);
          };

          if (spec.definedSymbol) {
            evalScope[spec.definedSymbol] = fnImpl;
          }
          // Also bind parent object's scalar evaluator to `f` when no explicit `f` exists yet
          if (!draft.derivedId && !('f' in evalScope)) {
            evalScope.f = fnImpl;
          }
        }
      } catch (err) {
        error = err instanceof Error ? err.message : 'Compilation failed';
      }
    }

    const entry: CompiledMathEntry = {
      id: draft.id,
      objectId: draft.objectId,
      derivedId: draft.derivedId,
      rawEquation: draft.rawEquation,
      mode: spec.mode,
      definedSymbol: spec.definedSymbol,
      lhsParams: spec.lhsParams,
      referencedSymbols: spec.referencedSymbols,
      freeVariables,
      error,
      isCyclic,
      evaluateScalar,
      evaluateVector,
    };

    if (draft.derivedId) {
      entriesByDerivedId[draft.derivedId] = entry;
    } else {
      entriesByObjectId[draft.objectId] = entry;
    }
  }

  return {
    entriesByObjectId,
    entriesByDerivedId,
    evalScope,
    cyclicIds: Array.from(cyclicSet),
  };
}
