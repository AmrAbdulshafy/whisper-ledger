/**
 * Lightweight in-memory stale-while-revalidate cache for instant 0ms page transitions.
 */
const memCache = new Map<string, unknown>();

export function getCached<T>(key: string): T | null {
  return (memCache.get(key) as T | undefined) ?? null;
}

export function setCached<T>(key: string, value: T): T {
  memCache.set(key, value);
  return value;
}

export function invalidateCachePrefix(prefix?: string): void {
  if (!prefix) {
    memCache.clear();
    return;
  }
  for (const k of memCache.keys()) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
}
