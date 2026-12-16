import { SubstanceDetail } from '@gsrs-core/substance/substance.model';

export const DRAFT_KEY_PREFIX = 'gsrs-draft-';

// Shape of a draft as stored in localStorage; key and fromNow are added only when read back.
export interface SubstanceDraft {
  key?: string;
  uuid: string;
  date: number;
  type: string;
  name?: string;
  substance: SubstanceDetail;
  auto?: boolean;
  file?: string;
  fromNow?: string;
  user?: string;
}

// Drafts saved before owner tagging have no user, so they stay visible to everyone rather than vanish.
export function isOwnDraft<T extends Pick<SubstanceDraft, 'user'>>(entry: T | null, user: string): entry is T {
  return !!entry && (!entry.user || entry.user === user);
}

// Per-user autosave slot key, so one user's autosaves never overwrite another's on a shared browser.
export function autoDraftKey(slot: number, user: string): string {
  return user ? `${DRAFT_KEY_PREFIX}auto${slot}-${user}` : `${DRAFT_KEY_PREFIX}auto${slot}`;
}

// Reads every draft in localStorage that belongs to the given user (or has no owner).
export function readOwnDrafts(user: string): Array<SubstanceDraft> {
  const drafts: Array<SubstanceDraft> = [];
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith(DRAFT_KEY_PREFIX)) {
      const raw = localStorage.getItem(key);
      const entry: SubstanceDraft | null = raw ? JSON.parse(raw) : null;
      if (isOwnDraft(entry, user)) {
        entry.key = key;
        drafts.push(entry);
      }
    }
  });
  return drafts;
}
