import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  title: string;
  body: string;
  reload: string;
}

interface State {
  error: Error | null;
}

/** Keeps one broken screen from taking the whole Mini App down with a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Screen crashed:', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-[18px] font-bold">{this.props.title}</h1>
        <p className="text-[14px] text-ink-muted">{this.props.body}</p>
        <pre className="max-w-full overflow-x-auto rounded-xl p-3 text-left text-[11px] text-ink-muted" style={{ background: 'var(--surface-2)' }}>
          {this.state.error.message}
        </pre>
        <button
          className="tap rounded-2xl px-5 py-3 font-semibold text-white"
          style={{ background: 'var(--tg-accent)' }}
          onClick={() => window.location.reload()}
        >
          {this.props.reload}
        </button>
      </div>
    );
  }
}
