"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface CacheEntry {
  data: unknown;
  updatedAt: number;
  stale: boolean;
}

const DEFAULT_STALE_TIME_MS = 15_000;

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function peekCache<T>(url: string): T | null {
  const entry = responseCache.get(url);
  return entry ? (entry.data as T) : null;
}

export function isCacheFresh(
  url: string,
  staleTimeMs = DEFAULT_STALE_TIME_MS
): boolean {
  const entry = responseCache.get(url);
  if (!entry || entry.stale) return false;
  return Date.now() - entry.updatedAt < staleTimeMs;
}

export function setCacheEntry<T>(url: string, data: T): void {
  responseCache.set(url, {
    data,
    updatedAt: Date.now(),
    stale: false,
  });
}

/**
 * Marks cached entries as stale (so screens keep showing instant data while
 * revalidating silently in the background on next visit).
 */
export function invalidateClientCache(prefix?: string): void {
  for (const [key, entry] of responseCache.entries()) {
    if (!prefix || key.startsWith(prefix)) {
      entry.stale = true;
    }
  }
}

/**
 * Completely clears all cached responses (used on company switch or sign-out).
 */
export function clearClientCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
}

export async function fetchCached<T>(
  url: string,
  options?: { force?: boolean; staleTimeMs?: number }
): Promise<T> {
  const force = options?.force ?? false;
  const staleTimeMs = options?.staleTimeMs ?? DEFAULT_STALE_TIME_MS;

  if (!force && isCacheFresh(url, staleTimeMs)) {
    return responseCache.get(url)!.data as T;
  }

  const existing = inFlightRequests.get(url);
  if (existing && !force) {
    return existing as Promise<T>;
  }

  const promise = fetch(url, {
    headers: { "Content-Type": "application/json" },
  })
    .then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          (json as { error?: string }).error ||
            `Erro na requisição (${res.status})`
        );
      }
      setCacheEntry(url, json);
      return json as T;
    })
    .finally(() => {
      if (inFlightRequests.get(url) === promise) {
        inFlightRequests.delete(url);
      }
    });

  inFlightRequests.set(url, promise);
  return promise;
}

/**
 * Silently warms the client cache on link hover/focus so clicking feels instant.
 */
export function prefetchUrl(
  url: string,
  staleTimeMs = DEFAULT_STALE_TIME_MS
): void {
  if (typeof window === "undefined") return;
  if (isCacheFresh(url, staleTimeMs) || inFlightRequests.has(url)) return;
  void fetchCached(url, { staleTimeMs }).catch(() => {
    // Silent prefetch failure — page will handle errors on actual navigation
  });
}

export interface CachedQueryResult<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  setError: (err: string | null) => void;
  reload: (opts?: { silent?: boolean }) => Promise<T | null>;
}

export function useCachedQuery<T>(
  url: string | null,
  options?: {
    enabled?: boolean;
    staleTimeMs?: number;
    errorMessage?: string;
  }
): CachedQueryResult<T> {
  const enabled = options?.enabled ?? true;
  const staleTimeMs = options?.staleTimeMs ?? DEFAULT_STALE_TIME_MS;
  const errorMessage = options?.errorMessage ?? "Erro ao carregar dados.";

  const [data, setData] = useState<T | null>(() =>
    url && enabled ? peekCache<T>(url) : null
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(url && enabled && !peekCache<T>(url))
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeUrlRef = useRef(url);
  activeUrlRef.current = url;

  const runFetch = useCallback(
    async (targetUrl: string, force: boolean) => {
      const hasCached = Boolean(peekCache<T>(targetUrl));
      if (hasCached) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const fresh = await fetchCached<T>(targetUrl, { force, staleTimeMs });
        if (activeUrlRef.current === targetUrl) {
          setData(fresh);
        }
        return fresh;
      } catch (err) {
        if (activeUrlRef.current === targetUrl) {
          setError(err instanceof Error ? err.message : errorMessage);
        }
        return null;
      } finally {
        if (activeUrlRef.current === targetUrl) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [staleTimeMs, errorMessage]
  );

  useEffect(() => {
    if (!url || !enabled) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const cached = peekCache<T>(url);
    if (cached !== null) {
      setData(cached);
      setLoading(false);
      // If cache is still fresh, no need to hit the network at all!
      if (isCacheFresh(url, staleTimeMs)) {
        setRefreshing(false);
        return;
      }
      // Stale-while-revalidate silently in background
      void runFetch(url, true);
      return;
    }

    setData(null);
    void runFetch(url, false);
  }, [url, enabled, staleTimeMs, runFetch]);

  const reload = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!url || !enabled) return null;
      if (!opts?.silent && !peekCache<T>(url)) {
        setLoading(true);
      }
      return runFetch(url, true);
    },
    [url, enabled, runFetch]
  );

  return { data, loading, refreshing, error, setError, reload };
}
