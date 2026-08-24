import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode; fallbackLabel?: string }
interface State { error: Error | null }

/**
 * Keeps a failure inside the 3D stage from taking the whole atlas down with it.
 *
 * The seed-science content, the lesson, the quiz and the library are all plain
 * DOM and remain usable even if WebGL is unavailable or a shader fails to
 * compile — so the boundary is placed around the viewer specifically, not around
 * the application root.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Seed Atlas — viewer failure:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="panel flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="display text-[20px] text-ink-strong">
          {this.props.fallbackLabel ?? 'The 3D viewer could not start'}
        </p>
        <p className="max-w-[42ch] text-[13px] leading-relaxed text-ink/72">
          This browser may not support the WebGL2 or WebGPU features the specimen
          viewer needs. Every structure, lesson and quiz below is still fully
          available to read.
        </p>
        <p className="binomial max-w-[52ch] text-[11.5px] text-muted-soft">
          {this.state.error.message}
        </p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="mt-1 rounded-[var(--r-md)] border border-line bg-paper-raised px-4 py-2 text-[12.5px] text-ink transition-colors hover:bg-paper-sunk"
        >
          Try again
        </button>
      </div>
    );
  }
}
