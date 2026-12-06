import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface ConfirmActionRequest {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void;
}

interface ConfirmActionModalProps {
  request: ConfirmActionRequest | null;
  onClose: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({ request, onClose }) => {
  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, onClose]);

  if (!request) return null;

  const isDanger = (request.tone ?? 'danger') === 'danger';

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--wf-border)] rounded-full mx-auto mt-3 mb-1" />

        <div className="px-5 py-4 flex items-start justify-between gap-3 border-b border-[var(--wf-surface-muted)]">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-[var(--wf-danger-bg)] text-[var(--wf-danger-text)] border border-[var(--wf-danger-border)]'
                  : 'bg-[var(--wf-warn-bg)] text-[var(--wf-warn-text)] border border-[var(--wf-warn-border)]'
              }`}
            >
              {isDanger ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div>
              <h2 id="confirm-modal-title" className="text-base font-bold text-[var(--wf-ink)]">
                {request.title}
              </h2>
              <p id="confirm-modal-desc" className="text-xs sm:text-sm text-[var(--wf-muted)] mt-1">
                {request.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно подтверждения"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {request.details && request.details.length > 0 && (
          <div className="px-5 py-3 bg-[var(--wf-bg)] border-b border-[var(--wf-surface-muted)] max-h-44 overflow-y-auto">
            <ul className="space-y-1.5 text-xs text-[var(--wf-ink)]">
              {request.details.slice(0, 8).map((line, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[var(--wf-muted)] shrink-0">•</span>
                  <span className="break-words">{line}</span>
                </li>
              ))}
              {request.details.length > 8 && (
                <li className="text-[var(--wf-muted)]">
                  И ещё {request.details.length - 8}…
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="px-5 py-3.5 bg-[var(--wf-surface)] flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
          >
            {request.cancelLabel ?? 'Отмена'}
          </button>
          <button
            type="button"
            onClick={() => {
              request.onConfirm();
              onClose();
            }}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
              isDanger
                ? 'bg-[var(--wf-danger-text)] text-white hover:opacity-90'
                : 'bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] hover:opacity-90'
            }`}
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
