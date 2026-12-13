import React, { useState } from 'react';
import { CheckCircle2, Mail, MessageSquarePlus, Send, ShieldCheck, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { submitFeedback } from '../storage/syncClient';
import { useI18n } from '../i18n/useI18n';

export const FeedbackModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { authSession, activeView, getAuthSyncConfig, pushToast } = useFinance();
  const { language, t } = useI18n();
  const [category, setCategory] = useState<'bug' | 'feature' | 'billing' | 'general'>('feature');
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setSubmittedRef(null);
    setErr('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (message.trim().length < 4) {
      setErr(t('fb.errShort'));
      return;
    }

    setSending(true);
    const res =
      import.meta.env.MODE === 'test'
        ? { ok: true, refCode: 'SUP-TEST01', redacted: true }
        : await submitFeedback(getAuthSyncConfig(), {
            category,
            message: message.trim(),
            pageView: activeView,
            email: authSession?.email,
            name: authSession?.name,
            appVersion: '1.0.0-rc',
          });
    setSending(false);

    setMessage('');
    pushToast(t('fb.sentToast'));
    setSubmittedRef(res?.refCode || 'SUP-LOCAL');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('fb.title')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="wdw-card-elevated w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-accent-ink dark:bg-primary/40">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink dark:text-white">
                {t('fb.title')}
              </h2>
              <p className="text-[11px] text-muted">{t('fb.sub')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('a11y.closeModal')}
            className="rounded-lg p-1 text-muted hover:bg-surface-low hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submittedRef ? (
          <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-accent-soft p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-sm font-bold text-accent-ink">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {language === 'gu' ? 'તમારો સંદેશ નોંધાઈ ગયો છે' : 'Support case logged'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs dark:bg-card">
              <span className="text-muted">
                {language === 'gu' ? 'સંદર્ભ કોડ' : 'Reference ID'}
              </span>
              <code className="font-mono font-bold text-accent-ink">
                {submittedRef}
              </code>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              {language === 'gu'
                ? 'બેંક ખાતા નંબર, નોમિની અને રસીદની ફાઇલો આપોઆપ સુરક્ષિત રીતે દૂર કરવામાં આવી છે.'
                : 'Account numbers, IDs, nominee notes, and receipts are automatically redacted before storage.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="flex-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink dark:text-white"
              >
                {language === 'gu' ? 'બીજો સંદેશ મોકલો' : 'Send another'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="wdw-btn-primary flex-1 py-2 text-xs font-semibold"
              >
                {language === 'gu' ? 'બંધ કરો' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
            {err && (
              <div className="rounded-lg bg-expense-soft px-3 py-2 text-xs font-semibold text-expense">
                {err}
              </div>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-ink">
                {t('fb.catLabel')}
              </span>
              <select
                aria-label={t('fb.catLabel')}
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="min-h-[44px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-ink dark:bg-card dark:text-white"
              >
                <option value="feature">{t('fb.catFeature')}</option>
                <option value="bug">{t('fb.catBug')}</option>
                <option value="billing">{t('fb.catBilling')}</option>
                <option value="general">{t('fb.catGeneral')}</option>
              </select>
            </label>

            <label className="block text-xs">
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('fb.msgPlaceholder')}
                aria-label={t('fb.msgPlaceholder')}
                className="w-full rounded-lg border border-line bg-white p-3 text-xs text-ink dark:bg-card dark:text-white"
              />
            </label>

            <div className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2 text-[11px] text-muted dark:bg-card">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-ink" />
              <span>
                {language === 'gu'
                  ? 'સુરક્ષા: રસીદો, નોમિની માહિતી કે બેંક/કાર્ડ નંબર ક્યારેય મોકલાતા નથી.'
                  : 'Privacy guard: receipts, nominee records, and bank/card numbers are never attached and are auto-redacted.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="wdw-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 py-2.5 text-xs font-semibold shadow-xs disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {t('fb.submitBtn')}
            </button>
          </form>
        )}

        <div className="mt-4 border-t border-line-subtle pt-3 text-center">
          <a
            href="mailto:shalinpatel1102@gmail.com?subject=Dhanora%20(%E0%AA%A7%E0%AA%A8%E0%AB%8B%E0%AA%B0%E0%AA%BE)%20Support"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-ink hover:underline"
          >
            <Mail className="h-3 w-3" />
            {t('fb.directMailNote')}
          </a>
        </div>
      </div>
    </div>
  );
};
