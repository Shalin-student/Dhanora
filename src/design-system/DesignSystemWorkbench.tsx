import React, { useMemo, useState } from 'react';
import { Layers, Palette, Sparkles, Wallet, Zap } from 'lucide-react';
import {
  DsBadge,
  DsBanner,
  DsButton,
  DsCard,
  DsEmptyState,
  DsInput,
  DsModal,
  DsSelect,
  DsSkeleton,
  DsStatCard,
  type DsBadgeTone,
  type DsButtonSize,
  type DsButtonVariant,
} from './primitives';
import { VirtualList } from './VirtualList';

interface SyntheticBenchRow {
  id: string;
  date: string;
  merchant: string;
  category: string;
  amountFormatted: string;
  isIncome: boolean;
}

const STORY_TABS = [
  { id: 'buttons', label: 'Buttons & Badges' },
  { id: 'forms', label: 'Inputs & Modals' },
  { id: 'surfaces', label: 'Cards, Stats & Banners' },
  { id: 'virtual', label: '10,000-Row VirtualList' },
  { id: 'tokens', label: 'Editorial Tokens' },
] as const;

type StoryTabId = (typeof STORY_TABS)[number]['id'];

export const DesignSystemWorkbench: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const [activeStory, setActiveStory] = useState<StoryTabId>('buttons');
  const [btnVariant, setBtnVariant] = useState<DsButtonVariant>('primary');
  const [btnSize, setBtnSize] = useState<DsButtonSize>('md');
  const [btnLabel, setBtnLabel] = useState('Record Household Entry');
  const [badgeTone, setBadgeTone] = useState<DsBadgeTone>('emerald');
  const [modalOpen, setModalOpen] = useState(false);
  const [rowCount, setRowCount] = useState<number>(10000);

  const syntheticRows = useMemo<SyntheticBenchRow[]>(() => {
    const out: SyntheticBenchRow[] = [];
    const merchants = [
      'Amul Parlour Navrangpura',
      'Torrent Power Ahmedabad',
      'Reliance Fresh',
      'Monthly Payroll Credit',
      'Apollo Pharmacy',
    ];
    const cats = ['Groceries', 'Utilities', 'Household', 'Salary', 'Healthcare'];
    for (let i = 0; i < rowCount; i += 1) {
      const isIncome = i % 15 === 0;
      const rupees = isIncome ? 85000 : 240 + (i % 45) * 35;
      out.push({
        id: `ds-row-${i}`,
        date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
        merchant: `${merchants[i % merchants.length]} #${i + 1}`,
        category: cats[i % cats.length],
        amountFormatted: `${isIncome ? '+' : '-'}₹${rupees.toLocaleString('en-IN')}`,
        isIncome,
      });
    }
    return out;
  }, [rowCount]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6dfd2] pb-4 dark:border-[#24342f]">
        <div>
          <div className="flex items-center gap-2">
            <DsBadge tone="emerald">
              <Sparkles className="h-3 w-3" />
              Dhanora Design System v4
            </DsBadge>
            <DsBadge tone="teal">WCAG AA Verified</DsBadge>
          </div>
          <h1 className="font-editorial mt-2 text-2xl font-semibold text-[#003527] sm:text-3xl dark:text-[#f2f5f3]">
            Component Storybook & Virtualization Workbench
          </h1>
          <p className="mt-1 text-xs text-[#4a544f] dark:text-[#b7c4be]">
            Interactive specification of shared WDW editorial primitives, tokens, and 60fps
            high-volume ledger rendering.
          </p>
        </div>
        {onBack && (
          <DsButton variant="secondary" onClick={onBack}>
            ← Back to Workspace
          </DsButton>
        )}
      </div>

      <nav aria-label="Component stories" className="flex flex-wrap gap-2">
        {STORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveStory(tab.id)}
            className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeStory === tab.id
                ? 'bg-[#003527] text-white dark:bg-[#064E3B] dark:text-[#b0f0d6]'
                : 'bg-[#f2ede3] text-[#18201d] hover:bg-[#e6dfd2] dark:bg-[#15211e] dark:text-[#bfc9c3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeStory === 'buttons' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <DsCard className="space-y-4 lg:col-span-5">
            <h2 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
              Story Controls
            </h2>
            <DsInput
              label="Button Label"
              value={btnLabel}
              onChange={(e) => setBtnLabel(e.target.value)}
            />
            <DsSelect
              label="Variant"
              value={btnVariant}
              onChange={(e) => setBtnVariant(e.target.value as DsButtonVariant)}
              options={[
                { value: 'primary', label: 'Primary (Emerald Ink)' },
                { value: 'secondary', label: 'Secondary (Warm Ledger Border)' },
                { value: 'quiet', label: 'Quiet (Subtle Action)' },
                { value: 'danger', label: 'Danger (Destructive)' },
              ]}
            />
            <DsSelect
              label="Size"
              value={btnSize}
              onChange={(e) => setBtnSize(e.target.value as DsButtonSize)}
              options={[
                { value: 'sm', label: 'Small (36px min)' },
                { value: 'md', label: 'Medium (44px touch target)' },
                { value: 'lg', label: 'Large (48px hero CTA)' },
              ]}
            />
            <DsSelect
              label="Badge Tone"
              value={badgeTone}
              onChange={(e) => setBadgeTone(e.target.value as DsBadgeTone)}
              options={[
                { value: 'emerald', label: 'Emerald' },
                { value: 'teal', label: 'Teal' },
                { value: 'amber', label: 'Amber' },
                { value: 'danger', label: 'Danger' },
                { value: 'neutral', label: 'Neutral' },
              ]}
            />
          </DsCard>

          <DsCard tone="ruled" className="space-y-6 lg:col-span-7">
            <div>
              <p className="label-caps mb-3 text-[11px] font-semibold text-[#4a544f]">
                Interactive Preview
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <DsButton variant={btnVariant} size={btnSize} leftIcon={<Wallet className="h-4 w-4" />}>
                  {btnLabel}
                </DsButton>
                <DsButton variant={btnVariant} size={btnSize} disabled>
                  Disabled
                </DsButton>
                <DsBadge tone={badgeTone}>Active Badge</DsBadge>
              </div>
            </div>
            <div>
              <p className="label-caps mb-3 text-[11px] font-semibold text-[#4a544f]">
                All Semantic Badges
              </p>
              <div className="flex flex-wrap gap-2">
                <DsBadge tone="emerald">Cleared · ચૂકવાયેલ</DsBadge>
                <DsBadge tone="teal">Delta Synced · 0.4 KB</DsBadge>
                <DsBadge tone="amber">Pending Bill · બાકી</DsBadge>
                <DsBadge tone="danger">Over Budget</DsBadge>
                <DsBadge tone="neutral">Read-Only Advisor</DsBadge>
              </div>
            </div>
          </DsCard>
        </div>
      )}

      {activeStory === 'forms' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <DsCard className="space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
              Accessible Form Controls
            </h2>
            <DsInput
              label="Merchant / Payee (વેપારી)"
              placeholder="e.g. Amul Parlour"
              hint="Supports English & Gujarati Unicode matras"
            />
            <DsInput
              label="Invalid Amount State"
              defaultValue="-500"
              error="Amount must be a non-negative number"
            />
            <DsButton variant="primary" onClick={() => setModalOpen(true)}>
              Open Accessible Modal Dialog
            </DsButton>
          </DsCard>

          <DsCard className="space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
              Skeleton & Empty States
            </h2>
            <DsSkeleton className="h-8 w-2/3" />
            <DsEmptyState
              icon={<Layers className="h-5 w-5" />}
              title="No matching ledger entries"
              description="Clear active search filters or add your first household transaction."
            />
          </DsCard>

          <DsModal
            open={modalOpen}
            title="Accessible Ledger Modal"
            onClose={() => setModalOpen(false)}
          >
            <p className="text-xs text-[#4a544f] dark:text-[#b7c4be]">
              Press Escape or click Close to dismiss. Includes ARIA dialog semantics and 36px+
              target sizing.
            </p>
            <div className="mt-4 flex justify-end">
              <DsButton variant="primary" onClick={() => setModalOpen(false)}>
                Confirm
              </DsButton>
            </div>
          </DsModal>
        </div>
      )}

      {activeStory === 'surfaces' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <DsStatCard
              label="Monthly Income"
              value="₹1,45,000"
              deltaLabel="+8.2% vs last month"
              tone="positive"
              icon={<Zap className="h-4 w-4" />}
            />
            <DsStatCard
              label="Household Outflow"
              value="₹64,250"
              deltaLabel="Within Needs + Wants cap"
            />
            <DsStatCard
              label="Upcoming Renewals"
              value="₹12,400"
              deltaLabel="2 policies due in 14 days"
              tone="warning"
            />
          </div>
          <DsBanner
            tone="success"
            title="Incremental Delta Sync Active"
            description="Only modified entries (0.4 KB) are sent per sync instead of full 2.5 MB snapshots."
          />
          <DsBanner
            tone="warning"
            title="Sandbox Billing Guard Enabled"
            description="ALLOW_LIVE_CHARGES=false prevents accidental real customer charges."
          />
        </div>
      )}

      {activeStory === 'virtual' && (
        <DsCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
                60fps VirtualList Stress Harness ({rowCount.toLocaleString('en-IN')} Entries)
              </h2>
              <p className="text-xs text-[#4a544f] dark:text-[#b7c4be]">
                Only ~20 visible DOM nodes are mounted at any scroll offset.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {[1000, 10000, 25000].map((n) => (
                <DsButton
                  key={n}
                  size="sm"
                  variant={rowCount === n ? 'primary' : 'secondary'}
                  onClick={() => setRowCount(n)}
                >
                  {n.toLocaleString('en-IN')} rows
                </DsButton>
              ))}
            </div>
          </div>

          <VirtualList
            items={syntheticRows}
            itemHeight={52}
            viewportHeight={440}
            getKey={(r) => r.id}
            ariaLabel="Design system 10k benchmark list"
            className="rounded-xl border border-[#e6dfd2] bg-white dark:border-[#24342f] dark:bg-[#121c19]"
            renderItem={(row) => (
              <div className="flex h-[52px] items-center justify-between border-b border-[#e6dfd2]/70 px-4 text-xs dark:border-[#24342f]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="font-numeric text-[#4a544f] dark:text-[#b7c4be]">{row.date}</span>
                  <span className="truncate font-semibold text-[#18201d] dark:text-white">
                    {row.merchant}
                  </span>
                  <DsBadge tone="neutral">{row.category}</DsBadge>
                </div>
                <span
                  className={`font-numeric font-bold ${
                    row.isIncome ? 'text-[#059669]' : 'text-[#18201d] dark:text-white'
                  }`}
                >
                  {row.amountFormatted}
                </span>
              </div>
            )}
          />
        </DsCard>
      )}

      {activeStory === 'tokens' && (
        <DsCard className="space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[#003527] dark:text-[#8fd3bb]" />
            <h2 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
              Warm Archival Ledger Tokens
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { name: 'Paper Base', hex: '#F7F4EE', swatch: 'bg-[#f7f4ee]' },
              { name: 'Forest Ink', hex: '#003527', swatch: 'bg-[#003527]' },
              { name: 'Emerald Accent', hex: '#064E3B', swatch: 'bg-[#064E3B]' },
              { name: 'Mint Highlight', hex: '#B0F0D6', swatch: 'bg-[#b0f0d6]' },
            ].map((tok) => (
              <div
                key={tok.name}
                className="rounded-xl border border-[#e6dfd2] p-3 dark:border-[#24342f]"
              >
                <div className={`h-10 w-full rounded-lg border border-black/10 ${tok.swatch}`} />
                <p className="mt-2 text-xs font-bold">{tok.name}</p>
                <p className="font-numeric text-[11px] text-[#4a544f] dark:text-[#b7c4be]">
                  {tok.hex}
                </p>
              </div>
            ))}
          </div>
        </DsCard>
      )}
    </div>
  );
};
