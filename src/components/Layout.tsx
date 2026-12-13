import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CalendarCheck2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Crown,
  Download,
  Eye,
  EyeOff,
  Home,
  Landmark,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Users,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { ActiveView } from '../types/finance';
import { shiftMonth } from '../utils/calculations';
import { useI18n } from '../i18n/useI18n';
import type { TranslationKey } from '../i18n';
import { BrandLogoButton } from './BrandMark';
import { FeedbackModal } from './FeedbackModal';
import { LanguageToggle } from './LanguageToggle';
import { MemberRoleAvatar } from './WdwPrimitives';

const NAV_GROUPS: Array<{
  groupKey: TranslationKey;
  items: Array<{
    id: ActiveView;
    labelKey: TranslationKey;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    groupKey: 'nav.groupMoney',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', icon: Home },
      { id: 'review', labelKey: 'nav.review', icon: CalendarCheck2 },
      { id: 'transactions', labelKey: 'nav.transactions', icon: ArrowLeftRight },
      { id: 'receipts', labelKey: 'nav.receipts', icon: Receipt },
      { id: 'budgets', labelKey: 'nav.budgets', icon: PiggyBank },
      { id: 'bills', labelKey: 'nav.bills', icon: CalendarClock },
    ],
  },
  {
    groupKey: 'nav.groupWealth',
    items: [
      { id: 'accounts', labelKey: 'nav.accounts', icon: Landmark },
      { id: 'goals', labelKey: 'nav.goals', icon: Target },
      { id: 'safety', labelKey: 'nav.safety', icon: ShieldCheck },
    ],
  },
  {
    groupKey: 'nav.groupTools',
    items: [
      { id: 'calculators', labelKey: 'nav.calculators', icon: Calculator },
      { id: 'automation', labelKey: 'nav.automation', icon: Wand2 },
      { id: 'reports', labelKey: 'nav.reports', icon: BarChart3 },
    ],
  },
  {
    groupKey: 'nav.groupWorkspace',
    items: [
      { id: 'family', labelKey: 'nav.family', icon: Users },
      { id: 'pricing', labelKey: 'nav.pricing', icon: Crown },
      { id: 'settings', labelKey: 'nav.settings', icon: Settings },
    ],
  },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeView,
    setActiveView,
    selectedMonth,
    setSelectedMonth,
    selectedMemberId,
    setSelectedMemberId,
    authSession,
    activeProfile,
    roleCapabilities,
    signOut,
    syncStatus,
    syncRevision,
    syncConflict,
    advisorClients,
    advisorGrantRevoked,
    switchAdvisorHousehold,
    acceptAdvisorInviteCode,
    syncNow,
    resolveSyncConflict,
    downloadEmergencyBackup,
    openQuickAdd,
    openCommandPalette,
    isOnline,
    canInstallPwa,
    triggerInstallPwa,
    updateSettings,
    lockApp,
  } = useFinance();
  const { language, t, formatMonth, memName, entityText, roleBadge } = useI18n();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [planningToolsOpen, setPlanningToolsOpen] = useState(true);
  const [advisorInviteInput, setAdvisorInviteInput] = useState('');
  const [advisorInviteMsg, setAdvisorInviteMsg] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeView]);

  const isDark = state.settings.theme === 'dark';
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => roleCapabilities.allowedViews.includes(item.id)),
  })).filter((group) => group.items.length > 0);

  const currentPlan = state.settings.planTier ?? 'free';

  const handleToggleTheme = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f7f4ee] text-[#18201d] dark:bg-[#0d1412] dark:text-[#f2f5f3]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#064E3B] focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        {t('a11y.skipToContent')}
      </a>
      {/* Mobile drawer backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#18201d]/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Grouped 4-Section Sidebar (collapsible on laptop/desktop) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#d7cfc2]/80 bg-[#fdfbf7] transition-transform duration-200 dark:border-[#2a3b35] dark:bg-[#121c19] ${
          desktopCollapsed ? 'lg:-translate-x-full' : 'lg:translate-x-0'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label={t('a11y.primaryNav')}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[#e6dfd2] px-4 dark:border-[#2a3b35]">
          <BrandLogoButton
            size="md"
            subtitle={entityText(state.settings.householdName)}
            ariaLabel={`${t('brand.name')} — ${t('nav.dashboard')}`}
            onClick={() => {
              setActiveView('dashboard');
              setMobileMenuOpen(false);
            }}
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => setDesktopCollapsed(true)}
            aria-label={language === 'gu' ? 'સાઇડબાર સંકોચો' : 'Collapse navigation sidebar'}
            title={language === 'gu' ? 'સાઇડબાર સંકોચો' : 'Collapse sidebar'}
            className="hidden min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-[#404944] hover:bg-[#f2ede3] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925] lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#404944] hover:bg-[#f2ede3] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925] lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label={t('a11y.closeNav')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {visibleGroups.map((group) => {
            const isCollapsible = group.groupKey === 'nav.groupTools';
            const groupHasActive = group.items.some((item) => item.id === activeView);
            const isExpanded = !isCollapsible || planningToolsOpen || groupHasActive;
            return (
              <div key={group.groupKey}>
                {isCollapsible ? (
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setPlanningToolsOpen((prev) => !prev)}
                    className="label-caps mb-1.5 flex w-full items-center justify-between rounded-md px-3 py-1 text-left text-[#5a635e] transition hover:bg-[#f2ede3]/70 hover:text-[#18201d] dark:text-[#8d9791] dark:hover:bg-[#1b2925] dark:hover:text-[#f2f5f3]"
                  >
                    <span>{t(group.groupKey)}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${isExpanded ? '' : '-rotate-90'}`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div className="label-caps mb-1.5 px-3 text-[#5a635e] dark:text-[#8d9791]">
                    {t(group.groupKey)}
                  </div>
                )}
                {isExpanded && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => {
                            setActiveView(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                            active
                              ? 'bg-[#003527]/10 font-semibold text-[#003527] ring-1 ring-[#003527]/15 dark:bg-[#064E3B]/45 dark:text-[#b0f0d6] dark:ring-[#80bea6]/25'
                              : 'text-[#4a544f] hover:bg-[#f2ede3] hover:text-[#18201d] dark:text-[#b7c4be] dark:hover:bg-[#1b2925] dark:hover:text-white'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{t(item.labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-[#e6dfd2] p-4 dark:border-[#24342f]">
          {/* Authenticated Account Badge */}
          <div className="wdw-surface-tier rounded-xl p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <MemberRoleAvatar
                  avatar={activeProfile.avatar}
                  role={activeProfile.role}
                  name={memName(activeProfile)}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#18201d] dark:text-white">
                    {memName(activeProfile)}
                  </div>
                  <div className="truncate text-[10px] text-[#404944] dark:text-[#bfc9c3]">
                    {authSession?.email ?? ''}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#064E3B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#064E3B] dark:bg-[#064E3B]/50 dark:text-[#b0f0d6]">
                {roleBadge(activeProfile.role)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-[#bfc9c3]/35 pt-2 text-[11px] dark:border-[#2a3b35]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('pricing');
                    setMobileMenuOpen(false);
                  }}
                  className="font-semibold text-[#064E3B] hover:underline dark:text-[#b0f0d6]"
                >
                  {t('layout.planBadge', { plan: currentPlan.toUpperCase() })}
                </button>
                {currentPlan === 'free' && roleCapabilities.allowedViews.includes('pricing') && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('pricing');
                      setMobileMenuOpen(false);
                    }}
                    className="wdw-btn-secondary px-1.5 py-0.5 text-[10px] font-bold"
                  >
                    {t('layout.upgradeShort')}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1 font-semibold text-[#404944] hover:text-[#ba1a1a] dark:text-[#bfc9c3]"
              >
                <LogOut className="h-3 w-3" />
                {t('layout.signOut')}
              </button>
            </div>
          </div>

          {roleCapabilities.canWriteLedger && activeView !== 'dashboard' && activeView !== 'transactions' && (
            <button
              type="button"
              onClick={() => openQuickAdd(null)}
              className="wdw-btn-primary flex min-h-[40px] w-full items-center justify-center gap-2 px-4 py-2 text-sm font-semibold shadow-sm"
            >
              <Plus className="h-4 w-4" />
              {t('layout.addTransaction')}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setFeedbackOpen(true);
              setMobileMenuOpen(false);
            }}
            className="wdw-btn-quiet flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#6ac0b6]" />
            <span>{t('fb.openBtn')}</span>
          </button>
        </div>
      </aside>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* Main Column */}
      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 ${desktopCollapsed ? 'lg:pl-0' : 'lg:pl-64'}`}>
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-1.5 border-b border-[#d7cfc2]/80 bg-[#f7f4ee]/92 px-3 py-1.5 backdrop-blur-md dark:border-[#2a3b35] dark:bg-[#0d1412]/92 sm:gap-3 sm:px-6 sm:py-3 lg:px-10">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-3">
            {desktopCollapsed && (
              <button
                type="button"
                onClick={() => setDesktopCollapsed(false)}
                aria-label={language === 'gu' ? 'સાઇડબાર ખોલો' : 'Expand navigation sidebar'}
                title={language === 'gu' ? 'સાઇડબાર ખોલો' : 'Expand sidebar'}
                className="hidden min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3] lg:inline-flex"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#404944] lg:hidden dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3]"
              aria-label={t('a11y.openNav')}
            >
              <Menu className="h-5 w-5" />
            </button>

            <BrandLogoButton
              size="sm"
              ariaLabel={`${t('brand.name')} — ${t('nav.dashboard')}`}
              onClick={() => {
                setActiveView('dashboard');
                setMobileMenuOpen(false);
              }}
              className="min-w-0 max-w-[200px] sm:max-w-none lg:hidden"
            />

            {/* Month Selector */}
            <div className="flex min-h-[44px] items-center gap-0.5 rounded-lg border border-[#bfc9c3]/60 bg-white px-1 dark:border-[#2a3b35] dark:bg-[#121c19]">
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[#404944] hover:bg-[#f2ede3] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]"
                aria-label={t('a11y.prevMonth')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-numeric min-w-[78px] text-center text-xs font-semibold text-[#18201d] dark:text-white">
                {formatMonth(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[#404944] hover:bg-[#f2ede3] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]"
                aria-label={t('a11y.nextMonth')}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Family Member Filter */}
            {roleCapabilities.isDependent ? (
              <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-3 text-xs font-semibold text-[#904d00] dark:border-[#904d00] dark:bg-[#904d00]/30 dark:text-[#ffdcc3]">
                {t('layout.scopedView', {
                  avatar: activeProfile.avatar,
                  name: memName(activeProfile),
                })}
              </span>
            ) : (
              <select
                aria-label={t('a11y.filterMember')}
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="min-h-[44px] max-w-full min-w-0 rounded-lg border border-[#cfc7b8] bg-white px-3 py-1.5 text-xs font-semibold text-[#18201d] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3]"
              >
                <option value="all">👨‍👩‍👧‍👦 {t('layout.allMembers')}</option>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.avatar} {memName(m)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {authSession?.isDemo && activeView !== 'dashboard' && (
              <span className="hidden rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#78350F] md:inline-flex dark:bg-[#904d00]/35 dark:text-[#fde68a]">
                {t('layout.sampleBadge')}
              </span>
            )}
            <LanguageToggle />

            {state.settings.syncEnabled !== false && (
              <button
                type="button"
                onClick={() => void syncNow(false, true)}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                  syncStatus === 'conflict'
                    ? 'border-[#b42318]/40 bg-[#fee4e2] text-[#912018] dark:border-[#f97066]/40 dark:bg-[#55160c]/60 dark:text-[#fda29b]'
                    : syncStatus === 'synced'
                    ? 'border-[#10B981]/30 bg-[#b0f0d6]/30 text-[#064E3B] dark:border-[#0F766E] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]'
                    : syncStatus === 'connecting'
                    ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#904d00]'
                    : 'border-[#d7cfc2] bg-white text-[#4a544f] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#b7c4be]'
                }`}
                title={
                  syncStatus === 'conflict'
                    ? language === 'gu'
                      ? 'સિંક વિવાદ — પગલું જરૂરી'
                      : 'Sync conflict — action needed'
                    : syncStatus === 'synced'
                    ? t('layout.syncTitleSynced', { rev: syncRevision })
                    : syncStatus === 'offline'
                    ? language === 'gu'
                      ? 'ઑફલાઇન (આ ઉપકરણ પર સાચવાયેલ)'
                      : 'Offline (saved on device)'
                    : t('layout.syncTitleLocal')
                }
                aria-label={t('a11y.syncStatus')}
              >
                {syncStatus === 'conflict' ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : syncStatus === 'synced' ? (
                  <Cloud className="h-4 w-4" />
                ) : syncStatus === 'connecting' ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <CloudOff className="h-4 w-4" />
                )}
                <span className="font-numeric hidden sm:inline">
                  {syncStatus === 'conflict'
                    ? language === 'gu'
                      ? 'સિંક વિવાદ'
                      : 'Sync conflict'
                    : syncStatus === 'synced'
                    ? t('layout.syncedRev', { rev: syncRevision })
                    : syncStatus === 'connecting'
                    ? t('layout.syncing')
                    : syncStatus === 'offline'
                    ? language === 'gu'
                      ? 'ઉપકરણ પર સાચવેલ'
                      : 'Saved on device'
                    : t('layout.localSync')}
                </span>
              </button>
            )}

            {!isOnline && (
              <span
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#FEF3C7] px-2.5 text-xs font-semibold text-[#904d00]"
                title={t('layout.offlineTitle')}
              >
                <WifiOff className="h-4 w-4" />
                <span className="hidden sm:inline">{t('layout.offline')}</span>
              </span>
            )}

            {canInstallPwa && (
              <button
                type="button"
                onClick={() => void triggerInstallPwa()}
                className="hidden min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#0F766E]/30 bg-[#9cf2e8]/30 px-2.5 text-xs font-semibold text-[#003430] hover:bg-[#9cf2e8]/50 sm:inline-flex dark:border-[#0F766E] dark:bg-[#004d47]/40 dark:text-[#9cf2e8]"
                title={t('layout.installTitle')}
              >
                <Download className="h-4 w-4" />
                <span className="hidden md:inline">{t('layout.installApp')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCommandPalette}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#bfc9c3]/70 bg-white px-2.5 text-xs font-semibold text-[#404944] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#bfc9c3] dark:hover:bg-[#1b2925]"
              aria-label={t('a11y.commandPalette')}
              title={t('layout.jumpTitle')}
            >
              <Search className="h-4 w-4" />
              <span className="hidden md:inline">{t('layout.jump')}</span>
              <kbd className="font-numeric hidden rounded bg-[#f2ede3] px-1 py-0.5 text-[10px] font-bold text-[#404944] sm:inline dark:bg-[#1b2925] dark:text-[#bfc9c3]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ privacyMode: !state.settings.privacyMode })}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#bfc9c3]/70 bg-white px-2.5 text-xs font-semibold text-[#18201d] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              title={t('layout.privacyTitle')}
              aria-label={t('a11y.privacyToggle')}
            >
              {state.settings.privacyMode ? (
                <EyeOff className="h-4 w-4 text-[#D97706]" />
              ) : (
                <Eye className="h-4 w-4 text-[#0F766E]" />
              )}
              <span className="hidden sm:inline">
                {state.settings.privacyMode ? t('layout.hidden') : t('layout.privacy')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#18201d] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
              aria-label={t('a11y.darkToggle')}
              title={t('layout.themeTitle')}
            >
              {isDark ? <Sun className="h-4 w-4 text-[#fe932c]" /> : <Moon className="h-4 w-4" />}
            </button>

            {state.settings.pinEnabled && (
              <button
                type="button"
                onClick={lockApp}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#bfc9c3]/70 bg-white text-[#18201d] hover:bg-[#f2ede3] dark:border-[#2a3b35] dark:bg-[#121c19] dark:text-[#f2f5f3] dark:hover:bg-[#1b2925]"
                aria-label={t('a11y.lockApp')}
                title={t('layout.lockTitle')}
              >
                <Lock className="h-4 w-4" />
              </button>
            )}

            {roleCapabilities.canWriteLedger && (
              <button
                type="button"
                onClick={() => openQuickAdd(null)}
                className="wdw-btn-primary hidden min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold shadow-xs sm:inline-flex lg:hidden"
              >
                <Plus className="h-4 w-4" />
                {t('layout.addShort')}
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1280px] flex-1 p-3.5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 lg:px-10 lg:pb-8">
          {activeProfile.role === 'advisor' && (
            <div
              role="status"
              className="no-print mb-5 space-y-2.5 rounded-2xl border border-[#d7cfc2] bg-[#fdfbf7] px-4 py-3 text-xs text-[#003527] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-[#b0f0d6]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <Eye className="h-4 w-4 shrink-0 text-[#d97706]" aria-hidden="true" />
                  <span>
                    {language === 'gu'
                      ? 'સલાહકાર વાંચન-માત્ર દૃશ્ય — તમે પરિવારના હિસાબ, બજેટ અને રિપોર્ટ્સ જોઈ શકો છો, પરંતુ વ્યવહારોમાં ફેરફાર અવરોધિત છે.'
                      : 'Read-only advisor view — you can review ledgers, budgets, and reports, while editing household records is disabled.'}
                  </span>
                </div>
                {authSession && !authSession.isDemo && advisorClients.length > 0 && (
                  <label className="flex items-center gap-2 text-[11px] font-semibold">
                    <span>{language === 'gu' ? 'ક્લાયન્ટ પરિવાર:' : 'Client household:'}</span>
                    <select
                      aria-label={language === 'gu' ? 'ક્લાયન્ટ પરિવાર પસંદ કરો' : 'Switch client household'}
                      value={authSession.householdId}
                      onChange={(e) => void switchAdvisorHousehold(e.target.value)}
                      className="min-h-[36px] rounded-lg border border-[#cfc7b8] bg-white px-2.5 py-1 text-xs font-bold text-[#18201d] dark:border-[#2a3b35] dark:bg-[#0f1715] dark:text-white"
                    >
                      {advisorClients.map((client) => (
                        <option key={client.grantId} value={client.householdId}>
                          {client.householdName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {authSession && !authSession.isDemo && (advisorGrantRevoked || advisorClients.length === 0) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-[11px] text-[#7a271a] dark:border-[#7a271a] dark:bg-[#3a1612] dark:text-[#fecdca]"
                >
                  <span className="font-semibold">
                    {language === 'gu'
                      ? 'હાલ કોઈ સક્રિય ક્લાયન્ટ મંજૂરી નથી (અથવા માલિકે મંજૂરી રદ કરી છે).'
                      : 'No active client access grant for this household — the owner may have revoked advisor access.'}
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!advisorInviteInput.trim()) return;
                      void acceptAdvisorInviteCode(advisorInviteInput.trim()).then((r) => {
                        setAdvisorInviteMsg(
                          r.ok
                            ? language === 'gu'
                              ? 'નવો ક્લાયન્ટ ઉમેરાયો.'
                              : 'Client access activated.'
                            : language === 'gu'
                              ? 'અમાન્ય આમંત્રણ કોડ.'
                              : 'Invalid or expired invite code.'
                        );
                        if (r.ok) setAdvisorInviteInput('');
                      });
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={advisorInviteInput}
                      onChange={(e) => setAdvisorInviteInput(e.target.value)}
                      placeholder={language === 'gu' ? 'નવો આમંત્રણ કોડ' : 'Accept invite code'}
                      className="rounded-lg border border-[#cfc7b8] bg-white px-2 py-1 text-xs text-[#18201d]"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#064E3B] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      {language === 'gu' ? 'જોડાઓ' : 'Join'}
                    </button>
                  </form>
                  {advisorInviteMsg && <span className="w-full font-semibold">{advisorInviteMsg}</span>}
                </div>
              )}
            </div>
          )}

          {syncConflict && (
            <div
              role="alert"
              className="no-print mb-5 rounded-2xl border border-[#b42318]/35 bg-[#fef3f2] p-4 text-xs text-[#7a271a] shadow-xs dark:border-[#f97066]/40 dark:bg-[#3a1612] dark:text-[#fecdca]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b42318] dark:text-[#fda29b]" />
                  <div>
                    <div className="font-bold text-[#7a271a] dark:text-white">
                      {language === 'gu'
                        ? 'સિંક વિવાદ — બીજા ઉપકરણે નવા ફેરફારો સાચવ્યા છે'
                        : 'Sync conflict — another device saved newer household updates'}
                    </div>
                    <p className="mt-0.5 leading-relaxed">
                      {language === 'gu'
                        ? `આ ઉપકરણ આવૃત્તિ #${syncConflict.localRevision} પર છે જ્યારે સર્વર આવૃત્તિ #${syncConflict.serverRevision} પર છે${syncConflict.serverUpdatedAt ? ` (${new Date(syncConflict.serverUpdatedAt).toLocaleString()})` : ''}. કોઈપણ ડેટા ખોવાયા વિના આગળ વધવા માટે વિકલ્પ પસંદ કરો.`
                        : `This device is at revision #${syncConflict.localRevision} while the household server is at revision #${syncConflict.serverRevision}${syncConflict.serverUpdatedAt ? ` (updated ${new Date(syncConflict.serverUpdatedAt).toLocaleString()})` : ''}. Choose how to resolve without losing entries.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadEmergencyBackup}
                    className="wdw-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {language === 'gu' ? 'પહેલાં JSON બેકઅપ લો' : 'Download JSON backup first'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveSyncConflict('load-server')}
                    className="wdw-btn-primary inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                  >
                    {language === 'gu' ? 'નવીનતમ પરિવાર ડેટા લોડ કરો' : 'Load latest household state'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveSyncConflict('keep-local')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#b42318]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#912018] hover:bg-[#fee4e2] dark:border-[#f97066]/40 dark:bg-[#15211e] dark:text-[#fda29b]"
                  >
                    {language === 'gu' ? 'મારા ઉપકરણના ફેરફારો રાખો' : 'Keep my device changes'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Sleek Mobile Bottom Quick-Nav */}
      <nav
        aria-label={language === 'gu' ? 'મોબાઇલ ઝડપી નેવિગેશન' : 'Mobile quick navigation'}
        className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#d7cfc2] bg-[#fdfbf7]/96 px-2 py-1.5 backdrop-blur-md lg:hidden dark:border-[#2a3b35] dark:bg-[#121c19]/96"
      >
        <button
          type="button"
          aria-label={language === 'gu' ? 'હોમ (Bottom bar home)' : 'Bottom bar home'}
          onClick={() => setActiveView('dashboard')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
            activeView === 'dashboard' ? 'text-[#064E3B] dark:text-[#b0f0d6]' : 'text-[#404944] dark:text-[#bfc9c3]'
          }`}
        >
          <Home className="h-4 w-4" />
          <span aria-hidden="true">{language === 'gu' ? 'હોમ' : 'Home'}</span>
        </button>
        <button
          type="button"
          aria-label={language === 'gu' ? 'ખાતાવહી (Bottom bar ledger)' : 'Bottom bar ledger'}
          onClick={() => setActiveView('transactions')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
            activeView === 'transactions' ? 'text-[#064E3B] dark:text-[#b0f0d6]' : 'text-[#404944] dark:text-[#bfc9c3]'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span aria-hidden="true">{language === 'gu' ? 'ખાતાવહી' : 'Ledger'}</span>
        </button>
        {roleCapabilities.canWriteLedger && (
          <button
            type="button"
            aria-label={language === 'gu' ? 'ઝડપી ખર્ચ ઉમેરો (Bottom bar quick entry)' : 'Quick add expense (Bottom bar quick entry)'}
            onClick={() => openQuickAdd(null)}
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#064E3B] text-white shadow-md hover:bg-[#043D2E]"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          aria-label={language === 'gu' ? 'લક્ષ્યો (Bottom bar targets)' : 'Bottom bar targets'}
          onClick={() => setActiveView('goals')}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
            activeView === 'goals' ? 'text-[#064E3B] dark:text-[#b0f0d6]' : 'text-[#404944] dark:text-[#bfc9c3]'
          }`}
        >
          <Target className="h-4 w-4" />
          <span aria-hidden="true">{language === 'gu' ? 'લક્ષ્યો' : 'Goals'}</span>
        </button>
        <button
          type="button"
          aria-label={language === 'gu' ? 'મેનુ (Bottom bar menu)' : 'Bottom bar menu'}
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-[#404944] dark:text-[#bfc9c3]"
        >
          <Menu className="h-4 w-4" />
          <span aria-hidden="true">{t('layout.mobileMore')}</span>
        </button>
      </nav>
    </div>
  );
};
