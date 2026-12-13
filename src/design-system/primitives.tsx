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
    'rounded-xl bg-danger text-white font-semibold hover:bg-danger-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger disabled:opacity-50',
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
  elevated: 'wdw-card-elevated rounded-2xl border border-line-subtle',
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
  emerald: 'bg-accent-soft text-primary-ink dark:bg-primary/60 dark:text-accent-ink',
  teal: 'bg-primary/12 text-accent-ink dark:bg-primary/35',
  amber: 'bg-warn-soft text-warn',
  danger: 'bg-expense-soft text-expense dark:bg-rose-950/60 dark:text-rose-200',
  neutral: 'bg-surface-low text-muted',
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
            className="block text-xs font-semibold text-ink"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          className={`min-h-[42px] w-full rounded-lg border bg-white px-3 py-2 text-xs text-ink transition focus:outline-2 focus:outline-accent-line dark:bg-card dark:text-white ${
            error
              ? 'border-expense dark:border-rose-500'
              : 'border-line'
          } ${className}`.trim()}
          {...rest}
        />
        {error ? (
          <p role="alert" className="text-[11px] font-medium text-expense dark:text-rose-300">
            {error}
          </p>
        ) : hint ? (
          <p className="text-[11px] text-muted">{hint}</p>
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
          className="block text-xs font-semibold text-ink"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink dark:bg-card dark:text-white ${className}`.trim()}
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
      ? 'text-accent-ink'
      : tone === 'warning'
        ? 'text-warn'
        : 'text-primary-ink dark:text-ink';

  return (
    <DsCard padding="md" className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps text-[11px] font-semibold text-muted">
          {label}
        </span>
        {icon && <span className="text-accent-ink">{icon}</span>}
      </div>
      <div className={`font-numeric text-xl font-bold tracking-tight sm:text-2xl ${valueTone}`}>
        {value}
      </div>
      {deltaLabel && (
        <div className="text-[11px] font-medium text-muted">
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
    info: 'border-accent-line/30 bg-surface-low text-primary-ink dark:border-accent-line/50 dark:bg-card dark:text-accent-ink',
    success:
      'border-accent-line/35 bg-accent-soft text-primary-ink dark:border-accent-line dark:bg-primary/40 dark:text-accent-ink',
    warning:
      'border-warn-line/35 bg-warn-soft text-warn dark:border-amber-700 dark:bg-amber-950/40',
    error:
      'border-expense/35 bg-expense-soft text-expense dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200',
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
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary-ink dark:bg-primary/45 dark:text-accent-ink">
        {icon}
      </div>
    )}
    <h3 className="font-editorial text-lg font-semibold text-primary-ink dark:text-ink">
      {title}
    </h3>
    <p className="mt-1 max-w-md text-xs text-muted">{description}</p>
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
    className={`animate-pulse rounded-xl bg-surface-low ${className}`.trim()}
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
        <div className="flex items-center justify-between gap-3 border-b border-line-subtle pb-3">
          <h2
            id={titleId}
            className="font-editorial text-lg font-semibold text-primary-ink dark:text-ink"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-surface-low"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
};
