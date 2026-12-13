import React, { useEffect } from 'react';
import { ArrowLeft, ArrowRight, Compass, Lock, ShieldAlert } from 'lucide-react';
import { BrandLogoButton } from './BrandMark';
import { LanguageToggle } from './LanguageToggle';
import { useI18n } from '../i18n/useI18n';

export type RouteRecoveryMode = 'not-found' | 'restricted' | 'auth-required';

interface RouteRecoveryViewProps {
  mode: RouteRecoveryMode;
  attemptedPath?: string;
  embedded?: boolean;
  onPrimaryAction: () => void;
  primaryLabel: string;
  onSecondaryAction?: () => void;
  secondaryLabel?: string;
  onBrandClick?: () => void;
}

export const RouteRecoveryView: React.FC<RouteRecoveryViewProps> = ({
  mode,
  attemptedPath,
  embedded = false,
  onPrimaryAction,
  primaryLabel,
  onSecondaryAction,
  secondaryLabel,
  onBrandClick,
}) => {
  const { t } = useI18n();

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    const prevRobots = robotsMeta.content;
    robotsMeta.content = 'noindex, nofollow';

    const canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    const prevCanonicalHref = canonicalLink?.href ?? null;
    if (canonicalLink) {
      canonicalLink.remove();
    }

    return () => {
      if (robotsMeta && prevRobots) robotsMeta.content = prevRobots;
      if (prevCanonicalHref && !document.querySelector('link[rel="canonical"]')) {
        const restored = document.createElement('link');
        restored.rel = 'canonical';
        restored.href = prevCanonicalHref;
        document.head.appendChild(restored);
      }
    };
  }, [mode, attemptedPath]);

  const icon =
    mode === 'restricted' ? (
      <ShieldAlert className="h-6 w-6" />
    ) : mode === 'auth-required' ? (
      <Lock className="h-6 w-6" />
    ) : (
      <Compass className="h-6 w-6" />
    );

  const eyebrow =
    mode === 'restricted'
      ? t('route.restrictedEyebrow')
      : mode === 'auth-required'
      ? t('route.authReqEyebrow')
      : t('route.notFoundEyebrow');

  const title =
    mode === 'restricted'
      ? t('route.restrictedTitle')
      : mode === 'auth-required'
      ? t('route.authReqTitle')
      : t('route.notFoundTitle');

  const desc =
    mode === 'restricted'
      ? t('route.restrictedDesc')
      : mode === 'auth-required'
      ? t('route.authReqDesc')
      : t('route.notFoundDesc');

  const card = (
    <div
      role="region"
      aria-label={title}
      className="wdw-ledger-sheet wdw-ledger-ruled mx-auto w-full max-w-lg p-6 text-center sm:p-8"
    >
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-warn-soft text-warn">
        {icon}
      </div>
      <div className="label-caps text-primary-ink dark:text-accent-ink">{eyebrow}</div>
      <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-primary-ink sm:text-3xl dark:text-ink">
        {title}
      </h1>
      <p className="mt-2.5 text-sm leading-relaxed text-muted">{desc}</p>
      {attemptedPath && (
        <div className="font-numeric mt-3 inline-block max-w-full truncate rounded-lg border border-line bg-surface px-3 py-1 text-xs text-muted dark:bg-card">
          {attemptedPath}
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onPrimaryAction}
          className="wdw-btn-primary inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm font-bold shadow-xs"
        >
          <span>{primaryLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
        {onSecondaryAction && secondaryLabel && (
          <button
            type="button"
            onClick={onSecondaryAction}
            className="wdw-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2.5 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{secondaryLabel}</span>
          </button>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return <div className="py-10">{card}</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <header className="border-b border-line bg-surface/95 px-4 py-3">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2">
          <BrandLogoButton
            size="sm"
            ariaLabel={t('brand.name')}
            onClick={onBrandClick ?? onPrimaryAction}
          />
          <LanguageToggle />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-4 sm:p-8">{card}</main>
    </div>
  );
};
