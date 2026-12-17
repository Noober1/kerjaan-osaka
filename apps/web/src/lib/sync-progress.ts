export type SyncProgress = { done: number; total: number | null; running: boolean };

// globalThis: the server action and the route handler may be bundled as separate module instances.
const g = globalThis as unknown as { __syncProgress?: SyncProgress };
const state = (): SyncProgress => (g.__syncProgress ??= { done: 0, total: null, running: false });

export const startProgress = (total: number): void => {
  g.__syncProgress = { done: 0, total, running: true };
};
export const tickProgress = (): void => {
  const s = state();
  if (s.running) s.done += 1;
};
export const resetProgress = (): void => {
  g.__syncProgress = { done: 0, total: null, running: false };
};
export const getProgress = (): SyncProgress => ({ ...state() });
