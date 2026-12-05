const SERVER_API = process.env.API_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parse<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body?.error?.message ?? `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return body as T;
}

/** Server components: talk to FastAPI directly. */
export async function getServer<T>(path: string, revalidate = 0): Promise<T> {
  const res = await fetch(`${SERVER_API}/api${path}`, {
    cache: revalidate > 0 ? "force-cache" : "no-store",
    next: revalidate > 0 ? { revalidate } : undefined,
  });
  return parse<T>(res);
}

/** Browser components: same-origin /api is rewritten to FastAPI in next.config.ts. */
export async function getClient<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${path}`, { signal, cache: "no-store" });
  return parse<T>(res);
}

export async function postClient<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  return parse<T>(res);
}
