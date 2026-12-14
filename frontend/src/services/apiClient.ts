export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      } else if (typeof body?.message === "string") {
        detail = body.message;
      }
    } catch {
      // Ignore JSON parse failures on error responses
    }
    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

export function getWebSocketUrl(): string {
  const wsBase = API_BASE_URL.replace(/^http/i, "ws");
  return `${wsBase}/ws`;
}
