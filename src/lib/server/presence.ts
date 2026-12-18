const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function isOnline(lastSeen: string | null): boolean {
  return !!lastSeen && Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
}
