import { vi } from 'vitest';
import { autoDraftKey, isOwnDraft, readOwnDrafts } from './draft-storage';

// Stored keys are own enumerable props, methods are not, so Object.keys(localStorage) matches the browser.
function fakeStorage(): Storage {
  const store: any = {};
  Object.defineProperties(store, {
    getItem: { value: (k: string) => (k in store ? store[k] : null) },
    setItem: { value: (k: string, v: string) => { store[k] = String(v); } },
    removeItem: { value: (k: string) => { delete store[k]; } },
  });
  return store;
}

describe('draft-storage', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('treats drafts with no owner as visible to everyone', () => {
    expect(isOwnDraft({}, 'alice')).toBe(true);
  });

  it('hides drafts owned by another user', () => {
    expect(isOwnDraft({ user: 'bob' }, 'alice')).toBe(false);
    expect(isOwnDraft({ user: 'alice' }, 'alice')).toBe(true);
  });

  it('builds per-user autosave keys, falling back to the legacy key with no user', () => {
    expect(autoDraftKey(2, 'alice')).toBe('gsrs-draft-auto2-alice');
    expect(autoDraftKey(2, '')).toBe('gsrs-draft-auto2');
  });

  it('reads only own and legacy drafts, ignoring unrelated keys', () => {
    localStorage.setItem('gsrs-draft-1', JSON.stringify({ user: 'alice', date: 1 }));
    localStorage.setItem('gsrs-draft-2', JSON.stringify({ user: 'bob', date: 2 }));
    localStorage.setItem('gsrs-draft-3', JSON.stringify({ date: 3 }));
    localStorage.setItem('other-key', JSON.stringify({ user: 'alice' }));

    const keys = readOwnDrafts('alice').map(d => d.key).sort();
    expect(keys).toEqual(['gsrs-draft-1', 'gsrs-draft-3']);
  });
});
