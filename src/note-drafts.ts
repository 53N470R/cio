// Unsaved drafts survive account changes only in this tab's memory. They are
// revealed again only after the same account is authenticated. Nothing goes to
// localStorage, sessionStorage, service-worker caches, or another user's API.
export type PendingDraft = {
  id: string;
  owner: string;
  title: string;
  content: string;
  version: number;
  updatedAt: string;
};
const drafts = new Map<string, PendingDraft>();
export function rememberDraft(draft: PendingDraft) {
  drafts.set(`${draft.owner}:${draft.id}`, { ...draft });
}
export function forgetDraft(owner: string, id: string) {
  drafts.delete(`${owner}:${id}`);
}
export function pendingDrafts(owner: string) {
  return [...drafts.values()]
    .filter((d) => d.owner === owner)
    .map((d) => ({ ...d }));
}
export function pendingDraft(owner: string, id: string) {
  return drafts.get(`${owner}:${id}`);
}

export function hasPendingDrafts() {
  return drafts.size > 0;
}
