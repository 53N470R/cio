import { QueryClient } from "@tanstack/react-query";
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchInterval: 21_600_000,
      refetchIntervalInBackground: false,
      staleTime: 21_600_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export let researchDataIsStale = false;
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = "Unable to reach the research workspace.";
    try {
      message =
        ((await response.json()) as { error?: string }).error ?? message;
    } catch {}
    throw new ApiError(response.status, message);
  }
  if (response.headers.get("X-CIO-Data-Stale") === "1") {
    researchDataIsStale = true;
    window.dispatchEvent(new Event("cio-research-stale"));
  }
  return response.json();
}
export async function write<T = unknown>(
  path: string,
  method = "POST",
  body?: unknown,
): Promise<T> {
  return api<T>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
export function params(value: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(value))
    if (v !== undefined && v !== null && v !== "" && v !== false)
      query.set(k, String(v));
  return query.size ? `?${query}` : "";
}
export const invalidate = () => queryClient.invalidateQueries();
