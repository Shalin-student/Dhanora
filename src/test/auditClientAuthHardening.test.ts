import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRegisteredUsersCache,
  createGuestDemoSession,
  loadAuthSession,
  persistAuthSession,
  signInAccount,
  signUpAccount,
} from '../utils/auth';

describe('Audit Hardening — Client Auth Token Scrubbing & Server-Authoritative Login', () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    localStorage.clear();
  });

  it('strips real server bearer tokens from localStorage while keeping demo session tokens intact', () => {
    persistAuthSession({
      token: 'live-secret-session-token-12345',
      userId: 'usr-1',
      householdId: 'hh-1',
      householdName: 'Patel Family',
      name: 'Rajesh',
      email: 'rajesh@patel.in',
      role: 'admin',
      memberId: 'm-1',
      avatar: '🧑🏽‍💻',
      isDemo: false,
    });
    const loaded = loadAuthSession();
    expect(loaded).not.toBeNull();
    expect(loaded?.token).toBe('');

    const demo = createGuestDemoSession(0);
    const loadedDemo = loadAuthSession();
    expect(loadedDemo?.isDemo).toBe(true);
    expect(loadedDemo?.token).toBe(demo.token);
  });

  it('never falls through to local SHA-256 hash when server rejects credentials and never stores password hashes for server-backed signups', async () => {
    // Seed a local user first (offline mode)
    const localUp = await signUpAccount({
      name: 'Offline User',
      email: 'offline@patel.in',
      password: 'Password123!',
      role: 'admin',
      syncWithServer: false,
    });
    expect(localUp.ok).toBe(true);

    // Now server is active and rejects login with 401 INVALID_CREDENTIALS -> MUST fail, NOT fall back to local hash
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'INVALID_CREDENTIALS' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    const loginRes = await signInAccount({
      email: 'offline@patel.in',
      password: 'Password123!',
      syncWithServer: true,
    });
    expect(loginRes.ok).toBe(false);

    // Server-backed signup succeeds WITHOUT persisting weak password hashes into localStorage
    clearRegisteredUsersCache();
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          ok: true,
          session: {
            token: 'server-cookie-backed-token',
            userId: 'usr-srv-1',
            householdId: 'hh-srv-1',
            householdName: 'Desai Family',
            name: 'Meera',
            email: 'meera@desai.in',
            role: 'admin',
            memberId: 'm-srv-1',
            avatar: '🧑🏽‍💻',
            planTier: 'free',
            isDemo: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const srvSignup = await signUpAccount({
      name: 'Meera',
      email: 'meera@desai.in',
      password: 'Password123!',
      role: 'admin',
      syncWithServer: true,
    });
    expect(srvSignup.ok).toBe(true);
    expect(localStorage.getItem('hearthledger_users_v1')).toBeNull();
    expect(loadAuthSession()?.token).toBe('');
  });
});
