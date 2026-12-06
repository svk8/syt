import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = 'Произошла ошибка при работе с данными.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        displayMsg = `Ошибка доступа к данным (${parsed.operationType ?? 'операция'}). Попробуйте обновить страницу или войти снова.`;
      }
    } catch {
      if (error.message) {
        displayMsg = error.message;
      }
    }
    return { hasError: true, message: displayMsg };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--wf-bg)] text-[var(--wf-ink)] flex items-center justify-center px-4 py-8">
          <div className="w-full max-w-md bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[var(--wf-danger-text)]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-bold">Не удалось загрузить контур</h1>
            </div>
            <p className="text-sm text-[var(--wf-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Обновить страницу</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
