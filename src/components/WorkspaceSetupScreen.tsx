import React, { useState } from 'react';
import { FolderKanban, LogOut, Sparkles } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface WorkspaceSetupScreenProps {
  userEmail: string;
  userName: string;
  onBootstrap: (mode: 'starter' | 'empty') => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const WorkspaceSetupScreen: React.FC<WorkspaceSetupScreenProps> = ({
  userEmail,
  userName,
  onBootstrap,
  onSignOut,
}) => {
  const [busyMode, setBusyMode] = useState<'starter' | 'empty' | null>(null);
  const [error, setError] = useState('');

  const handleSelect = async (mode: 'starter' | 'empty') => {
    setError('');
    setBusyMode(mode);
    try {
      await onBootstrap(mode);
    } catch {
      setError('Не удалось создать рабочее пространство. Проверьте сеть и попробуйте снова.');
      setBusyMode(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--wf-bg)] text-[var(--wf-ink)] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-lg mx-auto bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <BrandLogo size="md" className="mb-3" />
            <p className="text-xs font-medium text-[var(--wf-muted)]">Первый вход · {userEmail}</p>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--wf-ink)] mt-1">
              Подготовить рабочий контур
            </h1>
            <p className="text-sm text-[var(--wf-muted)] mt-1">
              {userName ? `${userName}, выберите` : 'Выберите'}, как инициализировать вашу личную базу данных.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label="Выйти из аккаунта"
            className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-[var(--wf-danger-text)] bg-[var(--wf-danger-bg)] border border-[var(--wf-danger-border)] rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => void handleSelect('starter')}
            className="w-full text-left p-4 rounded-xl border border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] hover:opacity-95 disabled:opacity-60 transition-opacity space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--wf-accent-text)] flex items-center gap-2">
                <FolderKanban className="w-4 h-4" />
                <span>Загрузить стартовый рабочий контур</span>
              </span>
              {busyMode === 'starter' && (
                <span className="text-xs text-[var(--wf-accent-text)]">Сохранение...</span>
              )}
            </div>
            <p className="text-xs text-[var(--wf-ink)] opacity-90">
              Перенесёт в базу ваши текущие направления (ИнфраПей, Разрыв, Пилот карт, ВЭД / Invest), встречи, партнёров и личный контур.
            </p>
          </button>

          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => void handleSelect('empty')}
            className="w-full text-left p-4 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] disabled:opacity-60 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--wf-ink)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--wf-muted)]" />
                <span>Начать с чистого листа</span>
              </span>
              {busyMode === 'empty' && (
                <span className="text-xs text-[var(--wf-muted)]">Создание...</span>
              )}
            </div>
            <p className="text-xs text-[var(--wf-muted)]">
              Создаст пустое защищённое пространство без начальных проектов и задач.
            </p>
          </button>
        </div>

        {busyMode !== null && (
          <div className="pt-2 space-y-2 animate-pulse" role="status" aria-label="Инициализация базы данных…">
            <div className="h-3 w-2/3 rounded-lg bg-[var(--wf-surface-muted)]" />
            <div className="h-3 w-1/2 rounded-lg bg-[var(--wf-surface-muted)]" />
          </div>
        )}
      </div>
    </div>
  );
};
