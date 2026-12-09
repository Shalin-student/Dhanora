import type { AppLanguage, AppState, AuthSession } from '../../types/finance';
import { createCleanHouseholdSeed, createSeedState } from '../../data/seed';
import { INDIAN_SAMPLE_HOUSEHOLD_ID } from '../../data/indianSampleSeed';
import { getEffectiveIndianSampleState, readSampleAmulBillFlag } from '../../data/sampleOverlay';
import { DEMO_HOUSEHOLD_ID } from '../../utils/auth';
import { runDueAutoPost } from '../../utils/automation';
import { LEGACY_LOCALSTORAGE_KEY } from '../../storage/repository';
import type { TranslationKey } from '../../i18n';

export const SYNC_REVISION_KEY = 'hearthledger_sync_rev_v1';
export const LANGUAGE_KEY = 'hearthledger_lang_v1';

export interface OauthNotice {
  type: 'info' | 'error';
  code: string;
  message: string;
}

export const OAUTH_ERROR_MAP: Record<string, { type: 'info' | 'error'; key: TranslationKey }> = {
  google_not_configured: { type: 'info', key: 'auth.oauthErrNotConfigured' },
  google_cancelled: { type: 'info', key: 'auth.oauthErrCancelled' },
  google_invalid_state: { type: 'error', key: 'auth.oauthErrInvalidState' },
  google_state_expired: { type: 'error', key: 'auth.oauthErrStateExpired' },
  google_token_exchange_failed: { type: 'error', key: 'auth.oauthErrTokenFailed' },
  google_email_unverified: { type: 'error', key: 'auth.oauthErrEmailUnverified' },
  google_account_mismatch: { type: 'error', key: 'auth.oauthErrAccountMismatch' },
  google_invite_invalid: { type: 'error', key: 'auth.oauthErrInviteInvalid' },
  google_oauth_failed: { type: 'error', key: 'auth.oauthErrOauthFailed' },
  google_offline: { type: 'error', key: 'auth.oauthErrOffline' },
};

export interface ParsedOauthQuery {
  oauth: string | null;
  oauthNew: boolean;
  postAuthPlan: 'plus' | 'advisor' | null;
  authError: string | null;
}

export function parseOauthQueryFromLocation(): ParsedOauthQuery {
  if (typeof window === 'undefined') {
    return { oauth: null, oauthNew: false, postAuthPlan: null, authError: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get('oauth');
    const oauthNew = params.get('oauthNew') === '1';
    const rawPlan = params.get('postAuthPlan');
    const postAuthPlan = rawPlan === 'plus' || rawPlan === 'advisor' ? rawPlan : null;
    const authError = params.get('authError');
    return { oauth, oauthNew, postAuthPlan, authError };
  } catch {
    return { oauth: null, oauthNew: false, postAuthPlan: null, authError: null };
  }
}

export function readCachedLanguage(): AppLanguage | null {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(LANGUAGE_KEY) : null;
    if (saved === 'gu' || saved === 'en') return saved;
    return null;
  } catch {
    return null;
  }
}

export function loadStoredSyncRevision(): number {
  try {
    const raw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(SYNC_REVISION_KEY) : null;
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function loadSyncBootstrapState(session: AuthSession | null): AppState {
  const explicitLang = readCachedLanguage();
  const cachedLang: AppLanguage = explicitLang ?? 'en';
  const hhId = session?.householdId || (session?.isDemo ? DEMO_HOUSEHOLD_ID : 'default');
  const storageKey =
    hhId && hhId !== 'default' ? `${LEGACY_LOCALSTORAGE_KEY}:${hhId}` : LEGACY_LOCALSTORAGE_KEY;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.transactions) && Array.isArray(parsed.accounts)) {
        const normalized: AppState = {
          ...parsed,
          rules: parsed.rules ?? [],
          investments: parsed.investments ?? [],
          sips: parsed.sips ?? [],
          policies: parsed.policies ?? [],
          emergencyInfo: parsed.emergencyInfo ?? {
            willLocation: '',
            bankLockerInfo: '',
            advisorContact: '',
            nomineeNotes: '',
          },
          auditLog: parsed.auditLog ?? [],
          settings: {
            ...parsed.settings,
            language: explicitLang ?? parsed.settings.language ?? 'en',
            planTier: parsed.settings.planTier ?? 'free',
            autoLockMinutes: parsed.settings.autoLockMinutes ?? 0,
            csvPresets: parsed.settings.csvPresets ?? [],
            syncEnabled: parsed.settings.syncEnabled ?? true,
          },
        };
        return runDueAutoPost(normalized).nextState;
      }
    }
  } catch {
    // ignore corrupted storage and fall back cleanly
  }

  if (session && !session.isDemo) {
    return createCleanHouseholdSeed({
      memberId: session.memberId,
      name: session.name,
      role: session.role,
      avatar: session.avatar,
      householdName: session.householdName,
      planTier: session.planTier ?? 'free',
      language: cachedLang,
    });
  }

  if (session?.isSampleHousehold || session?.householdId === INDIAN_SAMPLE_HOUSEHOLD_ID) {
    return getEffectiveIndianSampleState(cachedLang, readSampleAmulBillFlag());
  }

  const seed = createSeedState();
  return {
    ...seed,
    settings: {
      ...seed.settings,
      language: explicitLang ?? seed.settings.language ?? 'en',
    },
  };
}
