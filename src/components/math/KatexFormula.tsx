import { useMemo } from 'react';
import katex from 'katex';
import { expressionToLatex } from '../../utils/sanitizeMath';

interface KatexFormulaProps {
  equation: string;
  displayMode?: boolean;
  className?: string;
}

export function KatexFormula({
  equation,
  displayMode = false,
  className = '',
}: KatexFormulaProps) {
  const html = useMemo(() => {
    const tex = expressionToLatex(equation);
    if (!tex) return '';
    try {
      return katex.renderToString(tex, {
        throwOnError: false,
        displayMode,
        strict: false,
      });
    } catch {
      return '';
    }
  }, [equation, displayMode]);

  if (!html) {
    return (
      <span className={`font-mono text-slate-400 ${className}`}>
        {equation || '—'}
      </span>
    );
  }

  return (
    <span
      className={`katex-cad inline-block max-w-full overflow-x-auto align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
