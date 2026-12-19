import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackRender?: (error: Error, reset: () => void) => ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[STEM CAD ErrorBoundary]', error, info);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (error) {
      if (this.props.fallbackRender) {
        return this.props.fallbackRender(error, this.handleReset);
      }

      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">
              {this.props.fallbackTitle ?? 'Component Error'}
            </h3>
            <p className="font-mono text-xs text-rose-300">{error.message}</p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 rounded bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-sky-500/40 hover:bg-sky-500/30"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Recover View
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
