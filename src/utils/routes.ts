import type { ActiveView, PublicLegalPage } from '../types/finance';
import type { AuthScreenMode } from '../components/AuthPages';

export const WORKSPACE_VIEW_TO_SLUG: Record<ActiveView, string> = {
  dashboard: 'overview',
  transactions: 'transactions',
  review: 'review',
  receipts: 'receipts',
  budgets: 'budgets',
  bills: 'bills',
  automation: 'automation',
  goals: 'goals',
  accounts: 'accounts',
  safety: 'safety',
  calculators: 'calculators',
  family: 'family',
  reports: 'reports',
  pricing: 'pricing',
  settings: 'settings',
};

const SLUG_TO_WORKSPACE_VIEW: Record<string, ActiveView> = {
  '': 'dashboard',
  overview: 'dashboard',
  dashboard: 'dashboard',
  transactions: 'transactions',
  ledger: 'transactions',
  review: 'review',
  'monthly-review': 'review',
  receipts: 'receipts',
  budgets: 'budgets',
  bills: 'bills',
  automation: 'automation',
  goals: 'goals',
  accounts: 'accounts',
  safety: 'safety',
  calculators: 'calculators',
  family: 'family',
  reports: 'reports',
  pricing: 'pricing',
  settings: 'settings',
};

export interface WorkspaceRouteMatch {
  view: ActiveView;
  month?: string;
  memberId?: string;
  categoryId?: string;
  accountId?: string;
  isUnknownSubpath: boolean;
}

export interface PublicRouteMatch {
  route: 'landing' | 'auth' | 'legal' | 'not-found' | 'auth-required';
  authMode: AuthScreenMode;
  legalPage: PublicLegalPage;
  inviteCode?: string;
  resetToken?: string;
  scrollSection?: 'pricing' | 'calculators';
  attemptedPath?: string;
  requestedWorkspaceView?: ActiveView;
}

function normalizePath(pathname: string): string {
  const clean = (pathname || '/').replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

export function isValidMonthParam(value: string | null): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

export function parseWorkspaceLocation(
  pathname: string,
  search = ''
): WorkspaceRouteMatch | null {
  const norm = normalizePath(pathname);
  const params = new URLSearchParams(search);
  const monthRaw = params.get('month');
  const month = isValidMonthParam(monthRaw) ? monthRaw : undefined;
  const memberId = params.get('member')?.trim() || undefined;
  const categoryId = params.get('cat')?.trim() || undefined;
  const accountId = params.get('account')?.trim() || undefined;
  const accountExtra = accountId ? { accountId } : {};

  if (norm === '/dashboard') {
    return { view: 'dashboard', month, memberId, categoryId, ...accountExtra, isUnknownSubpath: false };
  }
  if (norm === '/app') {
    return { view: 'dashboard', month, memberId, categoryId, ...accountExtra, isUnknownSubpath: false };
  }
  if (norm.startsWith('/app/')) {
    const slug = norm.slice('/app/'.length).toLowerCase();
    const matched = SLUG_TO_WORKSPACE_VIEW[slug];
    if (matched) {
      return { view: matched, month, memberId, categoryId, ...accountExtra, isUnknownSubpath: false };
    }
    return { view: 'dashboard', month, memberId, categoryId, ...accountExtra, isUnknownSubpath: true };
  }
  return null;
}

export function buildWorkspaceUrl(
  view: ActiveView,
  opts?: {
    month?: string;
    memberId?: string | 'all';
    categoryId?: string | null;
    accountId?: string | null;
  }
): string {
  const slug = WORKSPACE_VIEW_TO_SLUG[view] ?? 'overview';
  const params = new URLSearchParams();
  if (opts?.month && isValidMonthParam(opts.month)) {
    params.set('month', opts.month);
  }
  if (opts?.memberId && opts.memberId !== 'all') {
    params.set('member', opts.memberId);
  }
  if (view === 'transactions' && opts?.categoryId && opts.categoryId !== 'all') {
    params.set('cat', opts.categoryId);
  }
  if (view === 'transactions' && opts?.accountId && opts.accountId !== 'all') {
    params.set('account', opts.accountId);
  }
  const qs = params.toString();
  return `/app/${slug}${qs ? `?${qs}` : ''}`;
}

export function parsePublicLocation(pathname: string, search = ''): PublicRouteMatch {
  const norm = normalizePath(pathname);
  const params = new URLSearchParams(search);
  const inviteCode = params.get('code') || params.get('invite') || undefined;
  const resetToken =
    params.get('resetToken') || (norm === '/reset-password' ? params.get('token') || '' : undefined);

  if (norm === '/reset-password' || resetToken) {
    return {
      route: 'auth',
      authMode: 'reset',
      legalPage: 'privacy',
      resetToken: resetToken || undefined,
    };
  }
  if (norm === '/signin') {
    return { route: 'auth', authMode: 'signin', legalPage: 'privacy' };
  }
  if (norm === '/signup' || norm === '/invite' || inviteCode) {
    return { route: 'auth', authMode: 'signup', legalPage: 'privacy', inviteCode };
  }
  if (norm === '/privacy') return { route: 'legal', authMode: 'signin', legalPage: 'privacy' };
  if (norm === '/terms') return { route: 'legal', authMode: 'signin', legalPage: 'terms' };
  if (norm === '/refund-policy') {
    return { route: 'legal', authMode: 'signin', legalPage: 'refund-policy' };
  }
  if (norm === '/contact') return { route: 'legal', authMode: 'signin', legalPage: 'contact' };
  if (norm === '/design-system' || norm === '/storybook') {
    return { route: 'landing', authMode: 'signin', legalPage: 'privacy' };
  }
  if (norm === '/pricing') {
    return { route: 'landing', authMode: 'signin', legalPage: 'privacy', scrollSection: 'pricing' };
  }
  if (norm === '/calculators') {
    return {
      route: 'landing',
      authMode: 'signin',
      legalPage: 'privacy',
      scrollSection: 'calculators',
    };
  }
  if (norm === '/') {
    return { route: 'landing', authMode: 'signin', legalPage: 'privacy' };
  }

  // Deep link to a workspace page while signed out -> clear sign-in / sample prompt
  const wsMatch = parseWorkspaceLocation(norm, search);
  if (wsMatch && !wsMatch.isUnknownSubpath) {
    return {
      route: 'auth-required',
      authMode: 'signin',
      legalPage: 'privacy',
      attemptedPath: `${norm}${search}`,
      requestedWorkspaceView: wsMatch.view,
    };
  }

  return {
    route: 'not-found',
    authMode: 'signin',
    legalPage: 'privacy',
    attemptedPath: `${norm}${search}`,
  };
}

export function isUnknownSignedInPath(pathname: string): boolean {
  const norm = normalizePath(pathname);
  if (
    norm === '/' ||
    norm === '/signin' ||
    norm === '/signup' ||
    norm === '/invite' ||
    norm === '/reset-password' ||
    norm === '/pricing' ||
    norm === '/calculators' ||
    norm === '/privacy' ||
    norm === '/terms' ||
    norm === '/refund-policy' ||
    norm === '/contact' ||
    norm === '/design-system' ||
    norm === '/storybook' ||
    norm === '/dashboard' ||
    norm === '/app'
  ) {
    return false;
  }
  const ws = parseWorkspaceLocation(norm);
  if (ws && !ws.isUnknownSubpath) return false;
  return true;
}
