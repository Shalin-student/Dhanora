import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { useI18n } from '../i18n/useI18n';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useFinance();
  const { t } = useI18n();

  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print fixed right-4 bottom-20 left-4 z-40 flex flex-col gap-2 sm:left-auto sm:max-w-sm lg:bottom-4"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl"
        >
          <span className="leading-snug">{toast.message}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  dismissToast(toast.id, false);
                }}
                className="inline-flex min-h-[30px] items-center rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-slate-100"
              >
                {toast.action.label}
              </button>
            )}
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  dismissToast(toast.id, false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-300 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-200"
              >
                <RotateCcw className="h-3 w-3" />
                {t('toast.undo')}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white"
              aria-label={t('a11y.dismissToast')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
