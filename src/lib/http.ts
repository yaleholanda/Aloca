import { invalidateClientCache } from "@/lib/client-cache";

export async function apiFetch<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errorMsg =
      typeof data.error === "string" && data.error
        ? data.error
        : `Erro na requisição (${res.status})`;
    throw new Error(errorMsg);
  }

  const method = (options?.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && typeof window !== "undefined") {
    invalidateClientCache();
  }

  return data as T;
}
