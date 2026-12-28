import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireDictionaryMembership } from './hub-access';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Personal Dictionary central HUB transport', () => {
  it('uses the shared HUB client for the initial entitlement check and scheduled revalidation', async () => {
    const request = vi.fn().mockResolvedValue({
      authorized: true,
      reason: 'membership_active',
      system: { code: 'DICTIONARY' },
    });
    const addWindowListener = vi.fn();
    const setInterval = vi.fn();
    const addDocumentListener = vi.fn();

    vi.stubGlobal('window', {
      location: { hostname: 'southstabr.github.io' },
      SouthstarHubAPI: { request },
      addEventListener: addWindowListener,
      setInterval,
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: addDocumentListener,
    });
    vi.stubGlobal('BroadcastChannel', undefined);

    const allowed = await requireDictionaryMembership({} as HTMLElement);

    expect(allowed).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('/access/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemCode: 'DICTIONARY' }),
    });
    expect(setInterval).toHaveBeenCalledWith(expect.any(Function), 120000);
    expect(addWindowListener).toHaveBeenCalledWith('southstar:auth-change', expect.any(Function));
    expect(addDocumentListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it('fails closed when the shared HUB transport is unavailable', async () => {
    const request = vi.fn();
    const addWindowListener = vi.fn();
    const setInterval = vi.fn();
    const addDocumentListener = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'southstabr.github.io' },
      addEventListener: addWindowListener,
      setInterval,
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

    const allowed = await requireDictionaryMembership(root);

    expect(allowed).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(setInterval).not.toHaveBeenCalled();
  });
});
