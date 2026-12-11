import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { IntegrationState, Project } from '../types/weekflow';
import { BrandLogo } from './BrandLogo';

interface AuthScreenProps {
  ownerEmailHint: string;
  projects: Project[];
  integrations: IntegrationState[];
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  ownerEmailHint,
  projects,
  integrations,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [showPortfolioPreview, setShowPortfolioPreview] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Окно входа было закрыто. Нажмите «Войти через Google», чтобы продолжить.');
      } else if (code === 'auth/popup-blocked') {
        setError('Браузер заблокировал всплывающее окно входа. Разрешите всплывающие окна для этого сайта и повторите попытку.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          `Домен «${host || 'текущий'}» не разрешён в Firebase Auth. Добавьте его в Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setError('Вход через Google отключён в настройках проекта Firebase (Authentication → Sign-in method).');
      } else if (code === 'auth/network-request-failed') {
        setError('Сетевая ошибка при обращении к Google/Firebase. Проверьте интернет или VPN.');
      } else {
        setError(
          `Не удалось выполнить вход через Google${code ? ` (${code})` : ''}. Проверьте подключение и настройки домена в Firebase.`
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--wf-bg)] text-[var(--wf-ink)] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-md mx-auto bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="sr-only">Суть</h1>
            <BrandLogo size="lg" />
            <p className="text-sm text-[var(--wf-muted)] mt-2">
              Личная система управления проектами, временем и результатами
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] p-4 space-y-1.5">
          <p className="text-xs font-medium text-[var(--wf-muted)]">Защищённый однопользовательский контур</p>
          <p className="text-sm font-semibold text-[var(--wf-ink)]">{ownerEmailHint}</p>
          <p className="text-xs text-[var(--wf-muted)]">
            Личные цели, финансы и рабочие проекты хранятся в изолированном профиле с доступом только после входа через Google.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-[var(--wf-danger-text)] bg-[var(--wf-danger-bg)] border border-[var(--wf-danger-border)] rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[var(--wf-nav-active-bg)] hover:opacity-90 disabled:opacity-60 text-[var(--wf-nav-active-text)] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity cursor-pointer"
        >
          <span>{signingIn ? 'Выполняется вход...' : 'Войти через Google'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <a
          href="/?autostart=1&empty=1"
          className="w-full min-h-[46px] px-4 py-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-surface-muted)] text-[var(--wf-ink)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors text-center cursor-pointer"
        >
          <span>Открыть пустое приложение (тест / с нуля)</span>
          <ArrowRight className="w-4 h-4 text-[var(--wf-muted)]" />
        </a>

        <div className="pt-4 border-t border-[var(--wf-border)] space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--wf-muted)]">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[var(--wf-muted)]" />
              Изолированное хранение данных
            </span>
            <button
              type="button"
              onClick={() => setShowPortfolioPreview((prev) => !prev)}
              className="text-[var(--wf-accent-text)] font-medium hover:underline cursor-pointer py-1 whitespace-nowrap shrink-0"
            >
              {showPortfolioPreview ? 'Скрыть состав' : `Стартовый портфель (${projects.length})`}
            </button>
          </div>

          {showPortfolioPreview && (
            <div className="bg-[var(--wf-bg)] rounded-xl p-3.5 space-y-2.5 border border-[var(--wf-border)]">
              <p className="text-xs font-medium text-[var(--wf-ink)]">Направления для первого запуска:</p>
              <ul className="space-y-1.5">
                {projects.map((p) => (
                  <li key={p.id} className="text-xs text-[var(--wf-ink)] flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--wf-accent-text)] shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-[var(--wf-border)] text-xs text-[var(--wf-muted)] space-y-1">
                {integrations.map((item) => (
                  <div key={item.provider} className="flex items-center justify-between">
                    <span>{item.title}</span>
                    <span>Этап 7</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
