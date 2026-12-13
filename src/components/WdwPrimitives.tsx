import React from 'react';
import type { FamilyMember, MemberRole } from '../types/finance';

const ROLE_RING_STYLE: Record<MemberRole, string> = {
  admin:
    'border-2 border-accent-line bg-accent-soft text-ink dark:bg-primary/50 dark:text-accent-ink',
  partner:
    'border-2 border-warn-line bg-warn-soft text-warn',
  dependent:
    'border-2 border-accent-line bg-accent-soft text-ink dark:bg-primary/50 dark:text-accent-ink',
  advisor:
    'border-2 border-accent-line bg-surface-low text-primary-ink dark:text-accent-ink',
  shared:
    'border-2 border-line bg-surface-low text-ink dark:bg-primary',
};

/**
 * Circular avatar bordered with Warm Domestic Wealth role-ring colors:
 * Elder/Head (#064E3B), Primary Earner/Partner (#D97706), Dependent/Youth (#0F766E).
 */
export const MemberRoleAvatar: React.FC<{
  avatar?: string;
  role?: MemberRole;
  name?: string;
  size?: 'xs' | 'sm' | 'md';
  onDark?: boolean;
}> = ({ avatar = '👤', role = 'admin', name, size = 'sm', onDark = false }) => {
  const dims =
    size === 'xs'
      ? 'h-6 w-6 text-xs'
      : size === 'md'
      ? 'h-10 w-10 text-lg'
      : 'h-8 w-8 text-sm';

  const ringClass = onDark
    ? role === 'partner'
      ? 'border-2 border-warn-line bg-primary text-white'
      : role === 'dependent'
      ? 'border-2 border-accent-line bg-primary text-white'
      : 'border-2 border-accent-line bg-primary text-white'
    : ROLE_RING_STYLE[role] ?? ROLE_RING_STYLE.admin;

  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full shadow-2xs ${dims} ${ringClass}`}
    >
      <span aria-hidden="true">{avatar}</span>
    </span>
  );
};

/**
 * Overlapping micro-avatar stack for the top-right corner of Household Net Worth Vault cards.
 */
export const HouseholdAvatarStack: React.FC<{
  members: FamilyMember[];
  max?: number;
  onDark?: boolean;
}> = ({ members, max = 4, onDark = true }) => {
  const visible = members.filter((m) => m.role !== 'shared').slice(0, max);
  if (visible.length === 0) return null;

  return (
    <div className="flex items-center -space-x-2" aria-hidden="true">
      {visible.map((m) => (
        <div
          key={m.id}
          className="rounded-full ring-2 ring-accent-line transition-transform hover:z-10 hover:scale-105"
        >
          <MemberRoleAvatar
            avatar={m.avatar}
            role={m.role}
            name={m.name}
            size="sm"
            onDark={onDark}
          />
        </div>
      ))}
    </div>
  );
};

/**
 * Bilingual pill combining Latin + Gujarati with optical script weight balance.
 */
export const BilingualChip: React.FC<{
  latin: string;
  gujarati?: string;
  tone?: 'spruce' | 'amber' | 'teal';
  className?: string;
}> = ({ latin, gujarati, tone = 'spruce', className = '' }) => {
  const toneClasses =
    tone === 'amber'
      ? 'bg-warn-line/10 text-warn ring-1 ring-warn-line/20 dark:bg-warn-line/15'
      : tone === 'teal'
      ? 'bg-primary/10 text-primary-ink ring-1 ring-accent-line/20 dark:bg-accent/15 dark:text-accent-ink'
      : 'bg-primary/8 text-accent-ink ring-1 ring-accent-line/15 dark:bg-accent/15';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-[18px] ${toneClasses} ${className}`}
    >
      <span className="font-medium tracking-[0.02em]">{latin}</span>
      {gujarati && (
        <>
          <span className="opacity-45" aria-hidden="true">
            ·
          </span>
          <span className="font-normal">{gujarati}</span>
        </>
      )}
    </span>
  );
};
