export type ApiErrorKind =
  | "offline"
  | "timeout"
  | "validation_error"
  | "not_found"
  | "server_error"
  | "http_error";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly endpoint: string;
  readonly detail: string;

  constructor(kind: ApiErrorKind, message: string, status: number | null, endpoint: string) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.endpoint = endpoint;
    this.detail = message;
  }
}

const CONFIGURED_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const CONFIGURED_WS_ORIGIN = (import.meta.env.VITE_WS_BASE_URL || "ws://127.0.0.1:8000").replace(/\/$/, "");

/**
 * In Vite development mode, route requests through the local dev proxy (/api/v1 & /ws)
 * so localhost vs 127.0.0.1 cross-origin friction never breaks requests.
 * In production builds, use the configured VITE_API_BASE_URL unless same-origin is desired.
 */
export function getConfiguredBackendAddress(): string {
  return CONFIGURED_ORIGIN;
}

export function getApiBase(): string {
  if (import.meta.env.DEV) {
    return "";
  }
  return CONFIGURED_ORIGIN;
}

export function getWsUrl(assetId: number, clientId: string): string {
  if (import.meta.env.DEV && typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws/assets/${assetId}?client_id=${encodeURIComponent(clientId)}`;
  }
  return `${CONFIGURED_WS_ORIGIN}/api/v1/ws/assets/${assetId}?client_id=${encodeURIComponent(clientId)}`;
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiFetch<T>(path: string, init?: ApiFetchOptions): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const timeoutMs = init?.timeoutMs ?? (isFormData ? 45000 : path.includes("/assistant") ? 50000 : 12000);
  const maxRetries = init?.retries ?? (method === "GET" ? 2 : 0);

  const headers: Record<string, string> = isFormData
    ? { ...(init?.headers as Record<string, string>) }
    : { "Content-Type": "application/json", ...(init?.headers as Record<string, string>) };

  const url = `${getApiBase()}/api/v1${path}`;
  let lastErr: ApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    const externalSignal = init?.signal;
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener("abort", onExternalAbort);

    try {
      const res = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });

      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const errBody = await res.json();
          detail = errBody.detail
            ? typeof errBody.detail === "string"
              ? errBody.detail
              : JSON.stringify(errBody.detail)
            : detail;
        } catch {
          // keep HTTP status fallback
        }
        const kind: ApiErrorKind =
          res.status === 422 || res.status === 400
            ? "validation_error"
            : res.status === 404
            ? "not_found"
            : res.status >= 500
            ? "server_error"
            : "http_error";
        throw new ApiError(kind, detail, res.status, path);
      }

      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof ApiError) {
        lastErr = err;
        // Do not retry 4xx validation or not_found errors
        if (err.status && err.status < 500) {
          throw err;
        }
      } else if (err instanceof DOMException && err.name === "AbortError") {
        lastErr = new ApiError("timeout", `Request timed out after ${timeoutMs}ms`, null, path);
      } else {
        lastErr = new ApiError(
          "offline",
          `Cannot reach VERTEX backend at ${CONFIGURED_ORIGIN}`,
          null,
          path
        );
      }

      if (attempt < maxRetries) {
        await sleep(300 * Math.pow(2, attempt));
      }
    } finally {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw lastErr ?? new ApiError("offline", "Unknown network failure", null, path);
}
