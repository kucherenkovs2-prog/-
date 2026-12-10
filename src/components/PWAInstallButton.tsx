import React, {useState} from 'react';
import {Download, Share, PlusSquare, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface Props {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<Props> = ({variant = 'header'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonLabel = isInstallable ? 'Установить' : isIOS ? 'На экран' : 'Установить';

  return (
    <>
      {variant === 'header' ? (
        <button
          onClick={handleClick}
          className="min-h-[40px] px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          title="Установить приложение на главный экран"
        >
          <Download className="w-3.5 h-3.5 text-[#69e761]" />
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <button
          onClick={handleClick}
          className="w-full py-3 px-4 rounded-2xl bg-[#69e761] text-black font-extrabold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>Установить на главный экран</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1b1e1d] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="./pwa-192x192.png"
                  alt="NutriCalc"
                  className="w-11 h-11 rounded-2xl border border-black/10 dark:border-white/10"
                />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Установка NutriCalc на экран
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Работает как нативное приложение и без интернета
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-white"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-white/5 p-3.5 rounded-2xl">
                <li className="flex items-center gap-2.5">
                  <Share className="w-4 h-4 text-sky-500 shrink-0" />
                  <span>
                    1. Нажмите кнопку <strong>«Поделиться»</strong> на нижней панели Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <PlusSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>
                    2. Прокрутите список и выберите <strong>«На экран „Домой“»</strong>.
                  </span>
                </li>
                <li className="text-slate-500 dark:text-slate-400 pl-6">
                  После установки откройте NutriCalc с домашнего экрана — станут доступны и
                  push-уведомления на iPhone (iOS 16.4+).
                </li>
              </ol>
            ) : (
              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-white/5 p-3.5 rounded-2xl">
                <p>
                  В меню браузера (три точки в правом верхнем углу) выберите{' '}
                  <strong>«Установить приложение»</strong> или{' '}
                  <strong>«Добавить на главный экран»</strong>.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-3 rounded-2xl bg-slate-900 dark:bg-[#69e761] text-white dark:text-black font-extrabold text-xs"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
