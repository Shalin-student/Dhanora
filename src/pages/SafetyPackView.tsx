import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  FileText,
  HeartPulse,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { InsuranceType } from '../types/finance';
import { computeCategorySpending } from '../utils/calculations';
import { formatMoney } from '../utils/currency';
import { buildInsuranceRenewalsIcsCalendar } from '../utils/icsExport';
import { computeInsuranceAdequacy, containsSensitiveCredentialHint } from '../utils/planners';
import { useI18n } from '../i18n/useI18n';

export const SafetyPackView: React.FC = () => {
  const {
    state,
    selectedMonth,
    upsertAccount,
    upsertPolicy,
    deletePolicy,
    updateEmergencyInfo,
  } = useFinance();
  const { baseCurrency, privacyMode } = state.settings;
  const { language, t, accName, memName, entityText, policyTypeLabel } = useI18n();

  const [polName, setPolName] = useState('');
  const [polInsurer, setPolInsurer] = useState('');
  const [polType, setPolType] = useState<InsuranceType>('term');
  const [polCover, setPolCover] = useState('10000000');
  const [polPremium, setPolPremium] = useState('18000');
  const [polNominee, setPolNominee] = useState('');
  const [polRenewal, setPolRenewal] = useState('2027-03-15');
  const [polMember, setPolMember] = useState(state.members[0]?.id ?? 'm-shared');

  const [supportYears, setSupportYears] = useState(15);
  const [nomineeEdits, setNomineeEdits] = useState<Record<string, string>>({});

  // Emergency ("If Something Happens to Me") draft
  const [willLocation, setWillLocation] = useState(state.emergencyInfo?.willLocation ?? '');
  const [bankLockerInfo, setBankLockerInfo] = useState(state.emergencyInfo?.bankLockerInfo ?? '');
  const [advisorContact, setAdvisorContact] = useState(state.emergencyInfo?.advisorContact ?? '');
  const [nomineeNotes, setNomineeNotes] = useState(state.emergencyInfo?.nomineeNotes ?? '');
  const [safetyErr, setSafetyErr] = useState('');

  const totalDebtBalance = state.debts.reduce((s, d) => s + d.currentBalance, 0);
  const needsAnnual = useMemo(() => {
    const exp = computeCategorySpending(
      state.transactions,
      state.categories,
      selectedMonth,
      'expense',
      'all'
    );
    const monthlyNeeds = exp
      .filter((c) => c.category.bucket === 'needs')
      .reduce((s, c) => s + c.spent, 0);
    return Math.max(12000, monthlyNeeds * 12);
  }, [state.transactions, state.categories, selectedMonth]);

  const adequacy = useMemo(
    () =>
      computeInsuranceAdequacy({
        accounts: state.accounts,
        policies: state.policies ?? [],
        goals: state.goals,
        totalDebtBalance,
        annualEssentialExpenses: needsAnnual,
        supportYears,
        baseCurrency,
        exchangeRates: state.settings.exchangeRates,
        transactions: state.transactions,
      }),
    [
      state.accounts,
      state.policies,
      state.goals,
      totalDebtBalance,
      needsAnnual,
      supportYears,
      baseCurrency,
      state.settings.exchangeRates,
      state.transactions,
    ]
  );

  const handleAddPolicy = (e: React.FormEvent) => {
    e.preventDefault();
    const cover = parseFloat(polCover);
    if (!polName.trim() || Number.isNaN(cover) || cover <= 0) return;
    upsertPolicy({
      id: `pol-${Date.now()}`,
      name: polName.trim(),
      insurer: polInsurer.trim() || t('acc.manualFallback'),
      type: polType,
      coverAmount: cover,
      annualPremium: parseFloat(polPremium) || 0,
      currency: baseCurrency,
      insuredMemberId: polMember,
      nomineeName: polNominee.trim() || undefined,
      renewalDate: polRenewal,
    });
    setPolName('');
    setPolInsurer('');
    setPolNominee('');
  };

  const handleSaveEmergency = (e: React.FormEvent) => {
    e.preventDefault();
    const combined = `${willLocation}\n${bankLockerInfo}\n${advisorContact}\n${nomineeNotes}`;
    if (containsSensitiveCredentialHint(combined)) {
      setSafetyErr(t('safe.errNoPasswords'));
      return;
    }
    setSafetyErr('');
    updateEmergencyInfo({
      willLocation: willLocation.trim(),
      bankLockerInfo: bankLockerInfo.trim(),
      advisorContact: advisorContact.trim(),
      nomineeNotes: nomineeNotes.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleExportRenewalsIcs = () => {
    const ics = buildInsuranceRenewalsIcsCalendar(
      state.policies ?? [],
      entityText(state.settings.householdName),
      baseCurrency,
      language
    );
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dhanora-insurance-renewals.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-primary-ink sm:text-[32px] sm:leading-[40px] dark:text-ink">
            {t('safe.title')}
          </h1>
          <p className="text-sm text-muted">{t('safe.subtitle')}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {(state.policies ?? []).length > 0 && (
            <button
              type="button"
              onClick={handleExportRenewalsIcs}
              className="wdw-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <CalendarPlus className="h-4 w-4 text-primary-ink dark:text-accent-ink" />
              {language === 'gu' ? 'રિન્યૂઅલ કેલેન્ડર (.ics)' : 'Renewal Calendar (.ics)'}
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
          >
            <Printer className="h-4 w-4" />
            {t('safe.printPackBtn')}
          </button>
        </div>
      </div>

      {/* Term & Health Adequacy Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="wdw-card p-4">
          <div className="text-xs font-semibold text-muted">{t('safe.termNeeded')}</div>
          <div className="mt-1 font-numeric text-xl font-bold text-ink dark:text-white">
            {formatMoney(adequacy.recommendedTermCover, baseCurrency, privacyMode)}
          </div>
          <label className="mt-2 flex items-center justify-between text-[11px] text-muted">
            <span>{t('safe.supportYearsLabel', { y: supportYears })}</span>
            <input
              type="range"
              min={10}
              max={25}
              value={supportYears}
              onChange={(e) => setSupportYears(Number(e.target.value))}
              className="w-20 accent-emerald-600"
            />
          </label>
        </div>
        <div className="wdw-card p-4">
          <div className="text-xs font-semibold text-muted">{t('safe.termHeld')}</div>
          <div className="mt-1 font-numeric text-xl font-bold text-accent-ink dark:text-emerald-400">
            {formatMoney(adequacy.currentTermCover, baseCurrency, privacyMode)}
          </div>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            adequacy.termGap > 0
              ? 'border-rose-200 bg-expense-soft dark:border-rose-900 dark:bg-rose-950/30'
              : 'border-emerald-200 bg-accent-soft dark:border-emerald-900 dark:bg-emerald-950/30'
          }`}
        >
          <div className="text-xs font-semibold text-muted">
            {t('safe.protectionGap')}
          </div>
          <div
            className={`mt-1 font-numeric text-xl font-bold ${
              adequacy.termGap > 0 ? 'text-expense' : 'text-accent-ink'
            }`}
          >
            {adequacy.termGap === 0
              ? t('safe.fullyCovered')
              : formatMoney(adequacy.termGap, baseCurrency, privacyMode)}
          </div>
        </div>
        <div className="wdw-card p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <HeartPulse className="h-3.5 w-3.5 text-accent-ink" />
            {t('safe.healthHeld')}
          </div>
          <div className="mt-1 font-numeric text-xl font-bold text-accent-ink">
            {formatMoney(adequacy.currentHealthCover, baseCurrency, privacyMode)}
          </div>
        </div>
      </div>

      {/* Nominee Gap Audit */}
      <div
        data-testid="nominee-audit-section"
        className="wdw-card p-5"
      >
        <div className="mb-3 flex items-center gap-2">
          {adequacy.missingNomineeAccounts.length + adequacy.missingNomineePolicies.length > 0 ? (
            <ShieldAlert className="h-5 w-5 text-amber-500" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
          )}
          <h2 className="text-base font-bold text-ink dark:text-white">
            {t('safe.nomineeAuditTitle')}
          </h2>
        </div>

        {adequacy.missingNomineeAccounts.length + adequacy.missingNomineePolicies.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-accent-soft px-3.5 py-2.5 text-xs font-semibold text-accent-ink dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {t('safe.allNomineesSet')}
          </div>
        ) : (
          <div className="space-y-2">
            {adequacy.missingNomineeAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/20"
              >
                <div className="flex items-center gap-2 font-semibold text-warn dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-warn" />
                  <span>
                    {accName(acc)} — {t('safe.missingNomineeLabel')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={nomineeEdits[acc.id] ?? ''}
                    onChange={(e) =>
                      setNomineeEdits((prev) => ({ ...prev, [acc.id]: e.target.value }))
                    }
                    placeholder={t('safe.nomineePlaceholder')}
                    className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs dark:bg-card"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = (nomineeEdits[acc.id] ?? '').trim();
                      if (!val) return;
                      upsertAccount({ ...acc, nomineeName: val });
                    }}
                    className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    {t('safe.assignNomineeBtn')}
                  </button>
                </div>
              </div>
            ))}
            {adequacy.missingNomineePolicies.map((pol) => {
              const editKey = `policy:${pol.id}`;
              return (
                <div
                  key={editKey}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/20"
                >
                  <div className="flex items-center gap-2 font-semibold text-warn dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 text-warn" />
                    <span>
                      {entityText(pol.name)} — {t('safe.missingNomineeLabel')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nomineeEdits[editKey] ?? ''}
                      onChange={(e) =>
                        setNomineeEdits((prev) => ({ ...prev, [editKey]: e.target.value }))
                      }
                      placeholder={t('safe.nomineePlaceholder')}
                      className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs dark:bg-card"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = (nomineeEdits[editKey] ?? '').trim();
                        if (!val) return;
                        upsertPolicy({ ...pol, nomineeName: val });
                      }}
                      className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-hover"
                    >
                      {t('safe.assignNomineeBtn')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Insurance Policies Manager */}
      <div className="wdw-card p-5">
        <h2 className="mb-3 text-base font-bold text-ink dark:text-white">
          {t('safe.policiesHeading')}
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(state.policies ?? []).map((p) => {
            const insured = state.members.find((m) => m.id === p.insuredMemberId);
            return (
              <div
                key={p.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-line-subtle p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-ink dark:text-white">
                    <span>{entityText(p.name)}</span>
                    <span className="rounded bg-surface-low px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-ink dark:bg-primary/40">
                      {policyTypeLabel(p.type)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {p.insurer} • {memName(insured)} •{' '}
                    {p.nomineeName
                      ? t('safe.nomineeTag', { name: p.nomineeName })
                      : t('safe.missingNomineeLabel')}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-ink dark:text-muted">
                    {t('safe.coverPremiumLine', {
                      cover: formatMoney(p.coverAmount, p.currency, privacyMode),
                      prem: formatMoney(p.annualPremium, p.currency, privacyMode),
                      date: p.renewalDate,
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deletePolicy(p.id)}
                  className="rounded p-1 text-muted hover:text-expense"
                  aria-label={t('safe.deletePolicyAria', { name: p.name })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddPolicy}
          className="mt-4 grid grid-cols-1 gap-2 border-t border-line-subtle pt-4 sm:grid-cols-4"
        >
          <input
            type="text"
            required
            value={polName}
            onChange={(e) => setPolName(e.target.value)}
            placeholder={t('safe.polNamePlaceholder')}
            className="rounded-xl border border-line px-3 py-1.5 text-xs dark:bg-card"
          />
          <input
            type="text"
            value={polInsurer}
            onChange={(e) => setPolInsurer(e.target.value)}
            placeholder={t('safe.insurerPlaceholder')}
            className="rounded-xl border border-line px-3 py-1.5 text-xs dark:bg-card"
          />
          <select
            value={polType}
            onChange={(e) => setPolType(e.target.value as InsuranceType)}
            className="rounded-xl border border-line px-2.5 py-1.5 text-xs dark:bg-card"
          >
            {(['term', 'health', 'endowment', 'vehicle'] as const).map((pt) => (
              <option key={pt} value={pt}>
                {policyTypeLabel(pt)}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            required
            value={polCover}
            onChange={(e) => setPolCover(e.target.value)}
            placeholder={t('safe.coverPlaceholder')}
            className="rounded-xl border border-line px-3 py-1.5 text-xs dark:bg-card"
          />
          <input
            type="number"
            min="0"
            value={polPremium}
            onChange={(e) => setPolPremium(e.target.value)}
            placeholder={t('safe.premPlaceholder')}
            className="rounded-xl border border-line px-3 py-1.5 text-xs dark:bg-card"
          />
          <select
            value={polMember}
            onChange={(e) => setPolMember(e.target.value)}
            className="rounded-xl border border-line px-2.5 py-1.5 text-xs dark:bg-card"
          >
            {state.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.avatar} {memName(m)}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={polNominee}
            onChange={(e) => setPolNominee(e.target.value)}
            placeholder={t('safe.nomineePlaceholder')}
            className="rounded-xl border border-line px-3 py-1.5 text-xs dark:bg-card"
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={polRenewal}
              onChange={(e) => setPolRenewal(e.target.value)}
              className="flex-1 rounded-xl border border-line px-2 py-1.5 text-xs dark:bg-card"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('safe.addPolicyBtn')}
            </button>
          </div>
        </form>
      </div>

      {/* Emergency "If Something Happens to Me" Pack */}
      <form
        onSubmit={handleSaveEmergency}
        className="wdw-card p-5"
      >
        <div className="mb-2 flex items-center gap-2">
          <FileText className="h-5 w-5 text-accent-ink" />
          <h2 className="text-base font-bold text-ink dark:text-white">
            {t('safe.emergencyHeading')}
          </h2>
        </div>
        <p className="mb-4 rounded-xl bg-warn-soft px-3 py-2 text-xs font-medium text-warn dark:bg-amber-950/30 dark:text-amber-200">
          {t('safe.neverPasswordsGuard')}
        </p>

        {safetyErr && (
          <p className="mb-3 rounded-lg bg-expense-soft px-3 py-2 text-xs font-semibold text-expense dark:bg-rose-950/40 dark:text-rose-300">
            {safetyErr}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-semibold">{t('safe.willLabel')}</span>
            <input
              type="text"
              value={willLocation}
              onChange={(e) => setWillLocation(e.target.value)}
              className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:bg-card"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-semibold">{t('safe.lockerLabel')}</span>
            <input
              type="text"
              value={bankLockerInfo}
              onChange={(e) => setBankLockerInfo(e.target.value)}
              className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:bg-card"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-semibold">{t('safe.advisorLabel')}</span>
            <input
              type="text"
              value={advisorContact}
              onChange={(e) => setAdvisorContact(e.target.value)}
              className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:bg-card"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-semibold">{t('safe.notesLabel')}</span>
            <input
              type="text"
              value={nomineeNotes}
              onChange={(e) => setNomineeNotes(e.target.value)}
              className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:bg-card"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
          >
            {t('safe.saveEmergencyBtn')}
          </button>
        </div>
      </form>
    </div>
  );
};
