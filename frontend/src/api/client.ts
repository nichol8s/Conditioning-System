const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const WS_BASE = (import.meta.env.VITE_WS_BASE_URL || "ws://127.0.0.1:8000").replace(/\/$/, "");

export function getApiBase(): string {
  return API_BASE;
}

export function getWsUrl(assetId: number, clientId: string): string {
  return `${WS_BASE}/api/v1/ws/assets/${assetId}?client_id=${encodeURIComponent(clientId)}`;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? { ...(init?.headers as Record<string, string>) }
    : { "Content-Type": "application/json", ...(init?.headers as Record<string, string>) };

  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody.detail ? (typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail)) : detail;
    } catch {
      // keep status text
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}
