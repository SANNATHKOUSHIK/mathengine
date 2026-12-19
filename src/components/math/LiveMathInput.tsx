import { useEffect, useRef, useState } from 'react';
import 'mathlive';
import type { MathfieldElement } from 'mathlive';
import { Code2, Sigma } from 'lucide-react';
import { expressionToLatex, sanitizeForMathJS } from '../../utils/sanitizeMath';

interface LiveMathInputProps {
  value: string;
  onChange: (sanitizedMathJsExpr: string) => void;
  placeholder?: string;
}

export function LiveMathInput({
  value,
  onChange,
  placeholder = 'e.g. y = 0.25 * x^2',
}: LiveMathInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const isFocusedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [rawMode, setRawMode] = useState(false);

  // Mount MathLive <math-field> element cleanly in WYSIWYG mode
  useEffect(() => {
    if (rawMode) return;
    const container = containerRef.current;
    if (!container) return;

    const mf = document.createElement('math-field') as MathfieldElement;
    mf.className = 'stemcad-mathfield';
    mf.setAttribute('math-virtual-keyboard-policy', 'manual');
    mf.value = expressionToLatex(value);

    const handleFocus = () => {
      isFocusedRef.current = true;
    };
    const handleBlur = () => {
      isFocusedRef.current = false;
    };
    const handleInput = () => {
      const ascii = mf.getValue('ascii-math');
      const sanitized = sanitizeForMathJS(ascii);
      onChangeRef.current(sanitized);
    };

    mf.addEventListener('focus', handleFocus);
    mf.addEventListener('blur', handleBlur);
    mf.addEventListener('input', handleInput);

    container.innerHTML = '';
    container.appendChild(mf);
    mfRef.current = mf;

    return () => {
      mf.removeEventListener('focus', handleFocus);
      mf.removeEventListener('blur', handleBlur);
      mf.removeEventListener('input', handleInput);
      mfRef.current = null;
      container.innerHTML = '';
    };
  }, [rawMode]);

  // Sync external store changes (Undo, object switch, presets) when not focused
  useEffect(() => {
    if (rawMode) return;
    const mf = mfRef.current;
    if (!mf || isFocusedRef.current) return;
    const currentSanitized = sanitizeForMathJS(mf.getValue('ascii-math'));
    if (currentSanitized !== value) {
      mf.setValue(expressionToLatex(value), { silenceNotifications: true });
    }
  }, [value, rawMode]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-400">
          Equation ({rawMode ? 'ASCII / math.js' : 'Textbook MathLive'})
        </span>
        <button
          type="button"
          onClick={() => setRawMode((r) => !r)}
          title={rawMode ? 'Switch to MathLive textbook editor' : 'Switch to raw ASCII editor'}
          className="flex items-center gap-1 rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
        >
          {rawMode ? (
            <>
              <Sigma className="h-3 w-3 text-sky-400" />
              <span>MathLive</span>
            </>
          ) : (
            <>
              <Code2 className="h-3 w-3 text-amber-400" />
              <span>ASCII</span>
            </>
          )}
        </button>
      </div>

      {rawMode ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(sanitizeForMathJS(e.target.value))}
          placeholder={placeholder}
          className="w-full rounded border border-slate-700/80 bg-slate-950 px-2 py-1 font-mono text-xs text-sky-300 outline-none focus:border-sky-500"
        />
      ) : (
        <div
          ref={containerRef}
          className="min-h-[34px] w-full rounded border border-slate-700/80 bg-slate-950 px-1.5 py-1 focus-within:border-sky-500"
        />
      )}
    </div>
  );
}
