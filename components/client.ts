/** Browser-side fetch helpers. Every API route answers { error } on failure, so show that sentence as is. */
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Could not reach the app server. Is npm run dev still running?');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json as T;
}

export const getJson = <T,>(url: string) => call<T>(url, { cache: 'no-store' });
export const postJson = <T,>(url: string, body: unknown) =>
  call<T>(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
