import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Dhanora Cross-Browser E2E, Visual Layout & WCAG AA Suite', () => {
  test('renders public landing in EN & Gujarati with zero critical WCAG 2.1 AA violations and zero horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('h1').first()).toBeVisible();

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowPx).toBeLessThanOrEqual(1);

    const axeEn = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const seriousEn = axeEn.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(seriousEn).toEqual([]);

    // Capture deterministic hero visual snapshot when visual baseline mode is enabled
    if (process.env.VERIFY_VISUAL_SNAPSHOTS === 'true') {
      await expect(page).toHaveScreenshot('landing-hero-en.png', { fullPage: false });
    }

    // Switch to Gujarati and verify zero serious a11y regressions
    const guBtn = page.getByRole('button', { name: /ગુજ|ગુજરાતી/i }).first();
    if (await guBtn.isVisible()) {
      await guBtn.click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'gu');
      const axeGu = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const seriousGu = axeGu.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(seriousGu).toEqual([]);
    }
  });

  test('renders Design System Workbench (/design-system) and keeps 10,000-row VirtualList DOM nodes bounded', async ({
    page,
  }) => {
    await page.goto('/design-system');
    await expect(
      page.getByRole('heading', { name: /Component Storybook & Virtualization Workbench/i })
    ).toBeVisible();

    const axeDs = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const seriousDs = axeDs.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(seriousDs).toEqual([]);

    await page.getByRole('button', { name: '10,000-Row VirtualList' }).click();
    await expect(page.getByText(/10,000 Entries/i)).toBeVisible();

    const mountedRows = await page.getByRole('listitem').count();
    expect(mountedRows).toBeGreaterThan(0);
    expect(mountedRows).toBeLessThan(35);
  });

  test('verifies /api/health/ready v5 schema, signup, incremental delta sync, and SQL transaction search', async ({
    request,
  }) => {
    const readyRes = await request.get('/api/health/ready');
    expect(readyRes.status()).toBe(200);
    expect(readyRes.headers()['x-request-id']).toBeTruthy();
    const readyBody = await readyRes.json();
    expect(readyBody).toMatchObject({
      ok: true,
      ready: true,
      schemaVersion: 5,
    });

    const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@dhanora.in`;
    const signupRes = await request.post('/api/auth/signup', {
      data: {
        name: 'Kiran Patel',
        email,
        password: 'StrongPassword123!',
        role: 'admin',
        memberId: 'm-kiran',
        householdName: 'Patel E2E Family',
      },
    });
    expect(signupRes.status()).toBe(200);
    const { session } = await signupRes.json();

    const deltaRes = await request.post('/api/sync/delta', {
      headers: { Authorization: `Bearer ${session.token}` },
      data: {
        baseRevision: 0,
        delta: {
          upserts: {
            transactions: [
              {
                id: 'tx-e2e-amul',
                type: 'expense',
                amount: 450,
                baseAmount: 450,
                currency: 'INR',
                date: '2026-12-06',
                merchant: 'Amul Parlour Navrangpura',
                categoryId: 'cat-groceries',
                accountId: 'acc-hdfc',
                memberId: 'm-kiran',
                tags: ['dairy'],
                note: 'Milk & paneer',
                status: 'cleared',
                createdAt: '2026-12-06T08:30:00.000Z',
              },
            ],
          },
          deletes: {},
        },
      },
    });
    expect(deltaRes.status()).toBe(200);

    const searchRes = await request.get('/api/transactions?q=amul&limit=10', {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(searchRes.status()).toBe(200);
    const searchBody = await searchRes.json();
    expect(searchBody.totalCount).toBe(1);
    expect(searchBody.summary.expenseMinor).toBe(45000);
  });
});
