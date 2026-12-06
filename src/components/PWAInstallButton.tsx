import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Приложение установлено и работает как отдельное окно (PWA).
        </div>
      );
    }
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'card' ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0F2744] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Установить приложение на устройство
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isIOS
                  ? 'Добавьте «Суть» на экран «Домой» в Safari для быстрого запуска.'
                  : 'Отдельный ярлык, быстрый запуск и работа с кэшем при слабой сети.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#0F2744] hover:bg-[#193B66] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            {isInstallable ? 'Установить' : 'Как установить'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          title="Установить приложение как PWA"
        >
          {isIOS ? <Share className="w-3.5 h-3.5 text-teal-600" /> : <Download className="w-3.5 h-3.5 text-teal-600" />}
          <span>{isInstallable ? 'Установить приложение' : 'Установить на экран'}</span>
        </button>
      )}

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Установка приложения на устройство"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#0F2744] text-white flex items-center justify-center">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Установка «Суть»
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Закрыть инструкцию установки"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-3.5 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal pl-4">
                  <li>
                    Откройте приложение в браузере <strong>Safari</strong>.
                  </li>
                  <li>
                    Нажмите кнопку <strong>Поделиться</strong> на нижней панели.
                  </li>
                  <li>
                    Прокрутите меню и выберите <strong>«На экран „Домой“»</strong>, затем нажмите <strong>Добавить</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="mt-3.5 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal pl-4">
                  <li>
                    В Chrome или Edge нажмите значок установки в адресной строке справа (или меню браузера <strong>⋮</strong>).
                  </li>
                  <li>
                    Выберите <strong>«Установить приложение „Суть“»</strong> / <strong>«Добавить на главный экран»</strong>.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              >
                Понятно
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
