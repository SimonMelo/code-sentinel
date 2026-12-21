export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  if (res.status === 401) {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') window.location.href = '/';
    throw new Error('Não autenticado');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
    throw new Error(Array.isArray(body.message) ? body.message.join(', ') : (body.message ?? res.statusText));
  }
  return res.json() as Promise<T>;
}
