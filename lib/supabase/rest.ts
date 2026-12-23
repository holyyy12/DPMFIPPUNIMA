import { serviceKey } from '@/lib/notifications/channels';

type RequestOptions = { noStore?: boolean; accessToken?: string };

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const expected = process.env.EXPECTED_SUPABASE_PROJECT_REF;
  const actual = /^https:\/\/([a-z0-9-]+)\.supabase\.co$/i.exec(url ?? '')?.[1];
  if (
    !url ||
    !anon ||
    !expected ||
    actual !== expected ||
    /YOUR_NEW_PROJECT|SET_IN_SECRET/.test(`${url}${anon}${expected}`)
  )
    throw new Error('BACKEND_NOT_CONFIGURED');
  return { url, anon };
}

/** The gateway only accepts the server key when both headers carry it. */
function keys(anon: string, token = anon) {
  return {
    apikey: token === serviceKey() ? token : anon,
    Authorization: `Bearer ${token}`,
  };
}

export async function supabaseRequest<T>(
  path: string,
  init: RequestInit = {},
  options: RequestOptions = {},
) {
  const { url, anon } = supabaseConfig();
  const requestHeaders = new Headers(init.headers);
  for (const [name, value] of Object.entries(keys(anon, options.accessToken)))
    requestHeaders.set(name, value);
  requestHeaders.set('Accept', 'application/json');
  const response = await fetch(`${url}${path}`, {
    ...init,
    headers: requestHeaders,
    cache: options.noStore ? 'no-store' : init.cache,
  });
  if (!response.ok) throw new Error(`SUPABASE_REST_${response.status}`);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function supabaseRpc<T>(
  name: string,
  payload: Record<string, unknown>,
  options: RequestOptions = {},
) {
  const { url, anon } = supabaseConfig();
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      ...keys(anon, options.accessToken),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    cache: options.noStore ? 'no-store' : 'default',
  });
  if (!response.ok) {
    // Database rules answer with a short code such as INVALID_TRANSITION.
    const body = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    const code = /^[A-Z][A-Z_]{2,60}$/.exec(body?.message ?? '')?.[0];
    throw new Error(code ?? `SUPABASE_RPC_${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/**
 * What visitors send. It goes out with the server key, so the database can
 * refuse the same call from anyone who skips the site and its limits.
 */
export const visitorRpc = <T>(name: string, payload: Record<string, unknown>) =>
  supabaseRpc<T>(name, payload, {
    accessToken: serviceKey() || undefined,
    noStore: true,
  });
