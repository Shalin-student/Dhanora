import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FinanceProvider } from '../store/FinanceContext';
import { HeroCarousel } from '../components/HeroCarousel';
import { NumberTicker } from '../components/LandingMicroMotion';

async function loadNodeHelpers(): Promise<{
  readFileSync: (p: string, enc: string) => string;
  readdirSync: (p: string) => string[];
  existsSync: (p: string) => boolean;
  resolvePath: (...parts: string[]) => string;
}> {
  const fsMod = 'node:fs';
  const pathMod = 'node:path';
  const urlMod = 'node:url';
  const fs = (await import(/* @vite-ignore */ fsMod)) as {
    readFileSync: (p: string, enc: string) => string;
    readdirSync: (p: string) => string[];
    existsSync: (p: string) => boolean;
  };
  const path = (await import(/* @vite-ignore */ pathMod)) as {
    dirname: (p: string) => string;
    resolve: (...parts: string[]) => string;
  };
  const url = (await import(/* @vite-ignore */ urlMod)) as {
    fileURLToPath: (u: string) => string;
  };
  const rootDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  return {
    readFileSync: fs.readFileSync,
    readdirSync: fs.readdirSync,
    existsSync: fs.existsSync,
    resolvePath: (...parts: string[]) => path.resolve(rootDir, ...parts),
  };
}

describe('Part B: Trust Blue Theme Tokens, Real Photos & 5-Slide Hero Carousel', () => {
  it('defines Tailwind v4 @theme inline Trust Blue tokens and leaves zero hardcoded hex utility classes in components/pages', async () => {
    const { readFileSync, readdirSync, resolvePath } = await loadNodeHelpers();
    const css = readFileSync(resolvePath('src/index.css'), 'utf8');
    expect(css).toContain('@theme inline');
    expect(css).toContain('--theme-surface: #f1f5f9;');
    expect(css).toContain('--theme-primary: #1d4ed8;');
    expect(css).toContain('--theme-accent: #2563eb;');
    expect(css).toContain('.dark');
    expect(css).toContain('--theme-surface: #0b1220;');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');

    const leftoverHex: string[] = [];
    for (const dir of ['src/components', 'src/pages']) {
      for (const file of readdirSync(resolvePath(dir))) {
        if (!file.endsWith('.tsx')) continue;
        const content = readFileSync(resolvePath(dir, file), 'utf8');
        for (const match of content.matchAll(
          /(?:bg|text|border|ring|divide|from|via|to)-\[#[0-9a-fA-F]{3,8}\]/g
        )) {
          leftoverHex.push(`${dir}/${file}: ${match[0]}`);
        }
      }
    }
    expect(leftoverHex).toEqual([]);
  });

  it('ships self-hosted WebP/PNG photography and CREDITS.md without broken external hotlinks', async () => {
    const { existsSync, resolvePath } = await loadNodeHelpers();
    expect(existsSync(resolvePath('public/images/CREDITS.md'))).toBe(true);
    for (const file of [
      'public/images/family-gujarat-review-wide.webp',
      'public/images/family-gujarat-review-card.webp',
      'public/images/grocery-receipt-still-life.webp',
    ]) {
      expect(existsSync(resolvePath(file))).toBe(true);
    }
  });

  it('renders accessible 5-slide HeroCarousel with Slide 1 live preview, arrow/dot/tab/keyboard navigation', () => {
    const onExplore = vi.fn();
    render(
      <FinanceProvider>
        <HeroCarousel onExploreSampleMonth={onExplore} privacyMode={false} />
      </FinanceProvider>
    );

    const carousel = screen.getByRole('region', { name: /Dhanora family finance highlights/i });
    expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    // Advance via Next button -> Slide 2 (Family Roles photo slide)
    fireEvent.click(screen.getByRole('button', { name: /Next highlight slide/i }));
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    expect(screen.getByText(/One calm ledger for parents, partners & CA/i)).toBeInTheDocument();

    // Advance via keyboard ArrowRight -> Slide 3 (Receipts photo slide)
    fireEvent.keyDown(carousel, { key: 'ArrowRight' });
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
    expect(screen.getByText(/Log groceries & daily bills in 10 seconds/i)).toBeInTheDocument();

    // Jump directly to Slide 5 via dot button
    const dot5 = screen.getByRole('button', { name: /Show slide 5 of 5/i });
    fireEvent.click(dot5);
    expect(dot5).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(screen.getByText(/Emergency Nominee & Policy Safety Binder/i)).toBeInTheDocument();

    // Step back via ArrowLeft -> Slide 4 (Tax Regime comparison)
    fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
    expect(screen.getByText(/FY 2026-27 Old vs New Tax made effortless/i)).toBeInTheDocument();
  });

  it('formats NumberTicker figures with Indian en-IN lakh/crore grouping', () => {
    const { container } = render(<NumberTicker value={1250000} prefix="₹" suffix="+" />);
    expect(container.textContent).toBe('₹12,50,000+');
  });

  it('enforces WCAG AA contrast guardrails: no white-on-soft-tint, dark-text-on-primary, or dark-mode bg-expense buttons', async () => {
    const { readFileSync, readdirSync, resolvePath } = await loadNodeHelpers();
    const violations: string[] = [];
    for (const dir of ['src/components', 'src/pages', 'src/design-system']) {
      for (const file of readdirSync(resolvePath(dir))) {
        if (!file.endsWith('.tsx')) continue;
        const lines = readFileSync(resolvePath(dir, file), 'utf8').split('\n');
        lines.forEach((line, idx) => {
          for (const m of line.matchAll(/['"`]([^'"`]{6,300})['"`]/g)) {
            const seg = m[1];
            if (/\bbg-(?:warn-soft|warn-line|accent-soft|expense-soft)\b/.test(seg) && /\btext-white\b/.test(seg)) {
              violations.push(`${dir}/${file}:${idx + 1} soft/warn bg with text-white -> ${seg.slice(0, 80)}`);
            }
            if (/(?<![a-z]:)\bbg-primary(?!\/)\b/.test(seg) && /(?<![a-z]:)\btext-(?:ink|muted|primary-ink|accent-ink)\b/.test(seg)) {
              violations.push(`${dir}/${file}:${idx + 1} bg-primary with dark text -> ${seg.slice(0, 80)}`);
            }
            if (/(?<![a-z]:)\bbg-expense(?!\/)\b/.test(seg) && /(?<![a-z]:)\btext-white\b/.test(seg)) {
              violations.push(`${dir}/${file}:${idx + 1} bg-expense text-white (use bg-danger) -> ${seg.slice(0, 80)}`);
            }
          }
        });
      }
    }
    expect(violations).toEqual([]);
  });
});
