import React, { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight zero-dependency Indian-locale number ticker (en-IN lakh/crore grouping).
 * Instantly renders the final value in test mode or when prefers-reduced-motion is enabled.
 */
export const NumberTicker: React.FC<{
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  durationMs?: number;
}> = ({ value, prefix = '', suffix = '', className = '', durationMs = 700 }) => {
  const isInstant = import.meta.env.MODE === 'test' || prefersReducedMotion();
  const [display, setDisplay] = useState<number>(isInstant ? value : 0);
  const hasAnimatedRef = useRef(isInstant);
  const elRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (isInstant) {
      setDisplay(value);
      return;
    }

    const startAnimation = () => {
      if (hasAnimatedRef.current) {
        setDisplay(value);
        return;
      }
      hasAnimatedRef.current = true;
      const start = performance.now();
      let rafId = 0;

      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(Math.round(value * eased));
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplay(value);
        }
      };

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    };

    if (typeof IntersectionObserver === 'undefined' || !elRef.current) {
      return startAnimation();
    }

    let cleanupAnim: (() => void) | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          cleanupAnim = startAnimation();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(elRef.current);

    return () => {
      observer.disconnect();
      cleanupAnim?.();
    };
  }, [value, durationMs, isInstant]);

  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(display);
  return (
    <span ref={elRef} className={`font-numeric tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * One-shot IntersectionObserver gentle fade-up wrapper.
 * Immediately visible under prefers-reduced-motion or when IntersectionObserver is unavailable.
 */
export const RevealSection: React.FC<{
  children: React.ReactNode;
  className?: string;
  id?: string;
}> = ({ children, className = '', id }) => {
  const skipMotion =
    import.meta.env.MODE === 'test' ||
    typeof IntersectionObserver === 'undefined' ||
    prefersReducedMotion();
  const [visible, setVisible] = useState(skipMotion);
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (skipMotion || visible || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [skipMotion, visible]);

  return (
    <section
      id={id}
      ref={ref}
      className={`${skipMotion ? '' : `dhanora-reveal ${visible ? 'is-visible' : ''}`} ${className}`}
    >
      {children}
    </section>
  );
};

/**
 * Calm hover-pausable bilingual highlight marquee (zero external dependencies).
 */
export const FeatureMarquee: React.FC<{
  items: string[];
  ariaLabel: string;
}> = ({ items, ariaLabel }) => {
  return (
    <div
      className="dhanora-marquee-wrap overflow-hidden border-y border-line-subtle bg-card/85 py-3"
      role="region"
      aria-label={ariaLabel}
    >
      <div className="dhanora-marquee-track flex items-center gap-3">
        {[...items, ...items].map((label, index) => (
          <span
            key={`${label}-${index}`}
            aria-hidden={index >= items.length}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink shadow-2xs"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
