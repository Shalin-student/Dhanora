import React, { useEffect, useId } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';

export type DsButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type DsButtonSize = 'sm' | 'md' | 'lg';

export interface DsButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: DsButtonVariant;
  size?: DsButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const BUTTON_VARIANTS: Record<DsButtonVariant, string> = {
  primary: 'wdw-btn-primary font-bold shadow-xs',
  secondary: 'wdw-btn-secondary font-semibold',
  quiet: 'wdw-btn-quiet font-semibold',
  danger:
    'rounded-xl bg-[#ba1a1a] text-white font-semibold hover:bg-[#93000a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ba1a1a] disabled:opacity-50',
};

const BUTTON_SIZES: Record<DsButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[44px] px-4 py-2 text-xs',
  lg: 'min-h-[48px] px-5 py-2.5 text-sm',
};

export const DsButton = React.forwardRef<HTMLButtonElement, DsButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      leftIcon,
      rightIcon,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref
  ) => (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 transition ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`.trim()}
      {...rest}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  )
);
DsButton.displayName = 'DsButton';

export interface DsCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'default' | 'elevated' | 'ruled';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const CARD_TONES = {
  default: 'wdw-card',
  elevated: 'wdw-card-elevated rounded-2xl border border-[#e6dfd2] dark:border-[#24342f]',
  ruled: 'wdw-ledger-sheet wdw-ledger-ruled',
};

const CARD_PADDINGS = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-6 sm:p-7',
};

export const DsCard: React.FC<DsCardProps> = ({
  tone = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => (
  <div className={`${CARD_TONES[tone]} ${CARD_PADDINGS[padding]} ${className}`.trim()} {...rest}>
    {children}
  </div>
);

export type DsBadgeTone = 'emerald' | 'teal' | 'amber' | 'danger' | 'neutral';

export interface DsBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: DsBadgeTone;
}

const BADGE_TONES: Record<DsBadgeTone, string> = {
  emerald: 'bg-[#b0f0d6]/55 text-[#003527] dark:bg-[#064E3B]/60 dark:text-[#b0f0d6]',
  teal: 'bg-[#0F766E]/12 text-[#0F766E] dark:bg-[#0F766E]/35 dark:text-[#9cf2e8]',
  amber: 'bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/40 dark:text-[#fde68a]',
  danger: 'bg-[#ffdad6] text-[#93000a] dark:bg-rose-950/60 dark:text-rose-200',
  neutral: 'bg-[#f2ede3] text-[#404944] dark:bg-[#1b2925] dark:text-[#bfc9c3]',
};

export const DsBadge: React.FC<DsBadgeProps> = ({
  tone = 'neutral',
  className = '',
  children,
  ...rest
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_TONES[tone]} ${className}`.trim()}
    {...rest}
  >
    {children}
  </span>
);

export interface DsInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const DsInput = React.forwardRef<HTMLInputElement, DsInputProps>(
  ({ label, hint, error, id, className = '', ...rest }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    return (
      <div className="space-y-1">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-[#18201d] dark:text-[#f2f5f3]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          className={`min-h-[42px] w-full rounded-lg border bg-white px-3 py-2 text-xs text-[#18201d] transition focus:outline-2 focus:outline-[#064E3B] dark:bg-[#15211e] dark:text-white ${
            error
              ? 'border-[#ba1a1a] dark:border-rose-500'
              : 'border-[#cfc7b8] dark:border-[#2a3b35]'
          } ${className}`.trim()}
          {...rest}
        />
        {error ? (
          <p role="alert" className="text-[11px] font-medium text-[#ba1a1a] dark:text-rose-300">
            {error}
          </p>
        ) : hint ? (
          <p className="text-[11px] text-[#4a544f] dark:text-[#b7c4be]">{hint}</p>
        ) : null}
      </div>
    );
  }
);
DsInput.displayName = 'DsInput';

export interface DsSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: Array<{ value: string; label: string }>;
}

export const DsSelect: React.FC<DsSelectProps> = ({
  label,
  options,
  id,
  className = '',
  ...rest
}) => {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className="space-y-1">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold text-[#18201d] dark:text-[#f2f5f3]"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`min-h-[42px] w-full rounded-lg border border-[#cfc7b8] bg-white px-3 py-2 text-xs text-[#18201d] dark:border-[#2a3b35] dark:bg-[#15211e] dark:text-white ${className}`.trim()}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export interface DsStatCardProps {
  label: string;
  value: string;
  deltaLabel?: string;
  tone?: 'default' | 'positive' | 'warning';
  icon?: React.ReactNode;
}

export const DsStatCard: React.FC<DsStatCardProps> = ({
  label,
  value,
  deltaLabel,
  tone = 'default',
  icon,
}) => {
  const valueTone =
    tone === 'positive'
      ? 'text-[#059669] dark:text-[#6ee7b7]'
      : tone === 'warning'
        ? 'text-[#904d00] dark:text-[#fde68a]'
        : 'text-[#003527] dark:text-[#f2f5f3]';

  return (
    <DsCard padding="md" className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps text-[11px] font-semibold text-[#4a544f] dark:text-[#b7c4be]">
          {label}
        </span>
        {icon && <span className="text-[#064E3B] dark:text-[#8fd3bb]">{icon}</span>}
      </div>
      <div className={`font-numeric text-xl font-bold tracking-tight sm:text-2xl ${valueTone}`}>
        {value}
      </div>
      {deltaLabel && (
        <div className="text-[11px] font-medium text-[#4a544f] dark:text-[#b7c4be]">
          {deltaLabel}
        </div>
      )}
    </DsCard>
  );
};

export interface DsBannerProps {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
  onDismiss?: () => void;
  action?: React.ReactNode;
}

export const DsBanner: React.FC<DsBannerProps> = ({
  tone = 'info',
  title,
  description,
  onDismiss,
  action,
}) => {
  const styles = {
    info: 'border-[#0F766E]/30 bg-[#f2ede3] text-[#003430] dark:border-[#0F766E]/50 dark:bg-[#15211e] dark:text-[#9cf2e8]',
    success:
      'border-[#10B981]/35 bg-[#b0f0d6]/30 text-[#003527] dark:border-[#0F766E] dark:bg-[#064E3B]/40 dark:text-[#b0f0d6]',
    warning:
      'border-[#D97706]/35 bg-[#FEF3C7]/80 text-[#78350F] dark:border-amber-700 dark:bg-amber-950/40 dark:text-[#fde68a]',
    error:
      'border-[#ba1a1a]/35 bg-[#ffdad6]/80 text-[#93000a] dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200',
  }[tone];

  const Icon = {
    info: Info,
    success: CheckCircle2,
    warning: TriangleAlert,
    error: AlertCircle,
  }[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-bold">{title}</p>
          {description && <p className="mt-0.5 opacity-90">{description}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export interface DsEmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

export const DsEmptyState: React.FC<DsEmptyStateProps> = ({
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
}) => (
  <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
    {icon && (
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#003527]/10 text-[#003527] dark:bg-[#064E3B]/45 dark:text-[#b0f0d6]">
        {icon}
      </div>
    )}
    <h3 className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]">
      {title}
    </h3>
    <p className="mt-1 max-w-md text-xs text-[#4a544f] dark:text-[#b7c4be]">{description}</p>
    {(primaryAction || secondaryAction) && (
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {secondaryAction}
        {primaryAction}
      </div>
    )}
  </div>
);

export const DsSkeleton: React.FC<{ className?: string }> = ({ className = 'h-12 w-full' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-xl bg-[#ebe4d7] dark:bg-[#1b2925] ${className}`.trim()}
  />
);

export interface DsModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const DsModal: React.FC<DsModalProps> = ({ open, title, onClose, children }) => {
  const titleId = useId();
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="wdw-card w-full max-w-lg space-y-4 p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#e6dfd2] pb-3 dark:border-[#24342f]">
          <h2
            id={titleId}
            className="font-editorial text-lg font-semibold text-[#003527] dark:text-[#f2f5f3]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-[#f2ede3] dark:hover:bg-[#1b2925]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
};
