import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Personal Dictionary dedicated Studio ingress transport', () => {
  it('uses the dedicated Studio client for the initial entitlement check and scheduled revalidation', async () => {
    const request = vi.fn((path: string) => Promise.resolve(path === '/auth/me'
      ? { user: { id: '11111111-1111-4111-8111-111111111111' } }
      : {
          authorized: true,
          reason: 'membership_active',
          system: { code: 'PERSONAL_DICTIONARY' },
        }));
    const addWindowListener = vi.fn();
    const setTimeout = vi.fn(() => 1);
    const clearTimeout = vi.fn();
    const addDocumentListener = vi.fn();

    vi.stubGlobal('window', {
      location: { hostname: 'southstabr.github.io' },
      SouthstabrStudioAPI: { request },
      addEventListener: addWindowListener,
      setTimeout,
      clearTimeout,
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: addDocumentListener,
    });
    vi.stubGlobal('BroadcastChannel', undefined);

    vi.resetModules();
    const { requireDictionaryMembership } = await import('./hub-access');
    const allowed = await requireDictionaryMembership({} as HTMLElement);

    expect(allowed).toBe('11111111-1111-4111-8111-111111111111');
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledWith('/access/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessKey: 'southstabr.area.personal_dictionary.access' }),
    });
    expect(request).toHaveBeenCalledWith('/auth/me', { method: 'GET', cache: 'no-store' });
    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 60000);
    expect(addWindowListener).toHaveBeenCalledWith('southstar:request-pending', expect.any(Function));
    expect(addWindowListener).toHaveBeenCalledWith('southstar:request-settled', expect.any(Function));
    expect(addWindowListener).toHaveBeenCalledWith('southstar:auth-verified', expect.any(Function));
    expect(addWindowListener).toHaveBeenCalledWith('southstar:auth-change', expect.any(Function));
    expect(addDocumentListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it.each([
    ['family_area_disabled', 403, 'FAMILY AREA ACCESS DISABLED', 'The Family owner has not granted Personal Dictionary access'],
    ['account_restricted', 423, 'ACCOUNT ACCESS RESTRICTED', 'The Dashboard and contest remain available'],
    ['area_temporarily_unavailable', 503, 'AREA TEMPORARILY UNAVAILABLE', 'Capacity protection is active'],
  ])('keeps the local library closed without redirecting for %s', async (reason, status, expectedStatus, message) => {
    const request = vi.fn().mockRejectedValue({
      status,
      data: { authorized: false, reason, message, restriction: reason === 'account_restricted' ? { type: 'penalty_pending', ownerUserId: 'principal-account' } : undefined },
    });
    const replace = vi.fn();
    const element = () => ({
      id: '', className: '', textContent: '', href: '', type: '',
      children: [] as unknown[],
      append: vi.fn(function(this: {children: unknown[]}, ...items: unknown[]) { this.children.push(...items); }),
      appendChild: vi.fn(),
      addEventListener: vi.fn(),
      classList: { remove: vi.fn() },
      setAttribute: vi.fn(),
      remove: vi.fn(),
      querySelector: vi.fn(() => null),
    });
    const elements: ReturnType<typeof element>[] = [];
    const createElement = vi.fn(() => { const node = element(); elements.push(node); return node; });
    vi.stubGlobal('window', {
      location: { hostname: 'southstabr.github.io', origin: 'https://dictionary.southstabr.com', pathname: '/dictionary/', replace },
      SouthstabrStudioAPI: { request },
      addEventListener: vi.fn(),
      setInterval: vi.fn(),
      setTimeout: vi.fn(),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      documentElement: { classList: { remove: vi.fn() } },
      getElementById: vi.fn(() => null),
      createElement,
      head: { append: vi.fn() },
    });
    vi.stubGlobal('BroadcastChannel', undefined);
    const root = {
      replaceChildren: vi.fn(),
      append: vi.fn(),
      querySelector: vi.fn(() => null),
    } as unknown as HTMLElement;

    vi.resetModules();
    const { requireDictionaryMembership } = await import('./hub-access');
    const allowed = await requireDictionaryMembership(root);

    expect(allowed).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(elements.some(node => node.textContent === expectedStatus)).toBe(true);
    expect(elements.some(node => String(node.textContent).includes(message))).toBe(true);
  });

  it('fails closed when the dedicated Studio transport is unavailable', async () => {
    const request = vi.fn();
    const addWindowListener = vi.fn();
    const setTimeout = vi.fn();
    const addDocumentListener = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'southstabr.github.io' },
      addEventListener: addWindowListener,
      setTimeout,
      clearTimeout: vi.fn(),
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: addDocumentListener,
      documentElement: { classList: { remove: vi.fn() } },
      getElementById: vi.fn(() => null),
      createElement: vi.fn(() => ({
        id: '',
        className: '',
        textContent: '',
        append: vi.fn(),
        appendChild: vi.fn(),
        setAttribute: vi.fn(),
        addEventListener: vi.fn(),
        classList: { remove: vi.fn() },
        querySelector: vi.fn(() => null),
      })),
      head: { append: vi.fn() },
      body: { append: vi.fn() },
    });
    vi.stubGlobal('BroadcastChannel', undefined);

    const root = {
      replaceChildren: vi.fn(),
      append: vi.fn(),
      querySelector: vi.fn(() => null),
    } as unknown as HTMLElement;

    vi.resetModules();
    const { requireDictionaryMembership } = await import('./hub-access');
    const allowed = await requireDictionaryMembership(root);

    expect(allowed).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(setTimeout).not.toHaveBeenCalled();
  });
});
