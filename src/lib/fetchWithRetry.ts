export class UpstreamError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "UpstreamError";
    this.status = status;
  }
}

export interface FetchWithRetryOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  init?: RequestInit;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetches JSON with an AbortController timeout (<= 7s) and bounded retries
 * with exponential backoff on 5xx responses or network/timeout errors.
 */
export async function fetchJsonWithRetry<T>(
  url: string,
  options: FetchWithRetryOptions = {}
): Promise<T> {
  const timeoutMs = Math.min(7000, options.timeoutMs ?? 6500);
  const maxRetries = Math.min(2, options.maxRetries ?? 2);
  const baseDelayMs = options.baseDelayMs ?? 300;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options.init,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(options.init?.headers ?? {}),
        },
      });

      if (!response.ok) {
        if (response.status >= 500 && attempt < maxRetries) {
          throw new UpstreamError(`Upstream ${response.status}`, response.status);
        }
        throw new UpstreamError(`Upstream returned ${response.status}`, response.status);
      }

      return (await response.json()) as T;
    } catch (err) {
      lastError = err;
      const isClient4xx =
        err instanceof UpstreamError && err.status !== undefined && err.status < 500;
      if (isClient4xx || attempt >= maxRetries) {
        break;
      }
      await sleep(baseDelayMs * Math.pow(2, attempt));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Upstream fetch failed");
}
