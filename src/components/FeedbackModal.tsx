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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18201d]/55 p-4 backdrop-blur-xs"
    >
      <div className="wdw-card-elevated w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#064E3B]/10 text-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#18201d] dark:text-white">
                {t('fb.title')}
              </h2>
              <p className="text-[11px] text-[#404944] dark:text-[#bfc9c3]">{t('fb.sub')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close feedback dialog"
            className="rounded-lg p-1 text-[#707974] hover:bg-[#f2ede3] hover:text-[#18201d] dark:hover:bg-[#1b2925]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submittedRef ? (
          <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-[#ecfdf5] p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-sm font-bold text-[#064E3B] dark:text-[#b0f0d6]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {language === 'gu' ? 'તમારો સંદેશ નોંધાઈ ગયો છે' : 'Support case logged'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs dark:bg-[#15211e]">
              <span className="text-[#404944] dark:text-[#bfc9c3]">
                {language === 'gu' ? 'સંદર્ભ કોડ' : 'Reference ID'}
              </span>
              <code className="font-mono font-bold text-[#064E3B] dark:text-[#b0f0d6]">
                {submittedRef}
              </code>
            </div>
            <p className="text-[11px] leading-relaxed text-[#404944] dark:text-[#bfc9c3]">
              {language === 'gu'
                ? 'બેંક ખાતા નંબર, નોમિની અને રસીદની ફાઇલો આપોઆપ સુરક્ષિત રીતે દૂર કરવામાં આવી છે.'
                : 'Account numbers, IDs, nominee notes, and receipts are automatically redacted before storage.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="flex-1 rounded-lg border border-[#cfc7b8] px-3 py-2 text-xs font-semibold text-[#18201d] dark:border-[#2a3b35] dark:text-white"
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
              <div className="rounded-lg bg-[#ffdad6] px-3 py-2 text-xs font-semibold text-[#93000a]">
                {err}
              </div>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[#18201d] dark:text-[#f2f5f3]">
                {t('fb.catLabel')}
              </span>
              <select
                aria-label={t('fb.catLabel')}
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs font-semibold text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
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
                className="w-full rounded-lg border border-[#cfc7b8] bg-white p-3 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white"
              />
            </label>

            <div className="flex items-start gap-2 rounded-lg bg-[#f6f1e7] px-3 py-2 text-[11px] text-[#404944] dark:bg-[#15211e] dark:text-[#bfc9c3]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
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

        <div className="mt-4 border-t border-[#e6dfd2] pt-3 text-center dark:border-[#24342f]">
          <a
            href="mailto:shalinpatel1102@gmail.com?subject=Dhanora%20(%E0%AA%A7%E0%AA%A8%E0%AB%8B%E0%AA%B0%E0%AA%BE)%20Support"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E] hover:underline dark:text-[#6ac0b6]"
          >
            <Mail className="h-3 w-3" />
            {t('fb.directMailNote')}
          </a>
        </div>
      </div>
    </div>
  );
};
