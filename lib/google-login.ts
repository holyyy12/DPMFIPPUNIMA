import { authRequest, authCookieOptions } from './supabase/auth';

/** Holds the proof that the same browser started the Google login. */
export const LOGIN_COOKIE = 'dpm_login';
export const loginCookieOptions = {
  ...authCookieOptions,
  path: '/',
  maxAge: 600,
};
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const newVerifier = () =>
  base64url(crypto.getRandomValues(new Uint8Array(32)));
export const challenge = async (verifier: string) =>
  base64url(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
    ),
  );

/** The button only shows when Google login is switched on in Supabase. */
export async function googleEnabled() {
  try {
    const response = await authRequest('settings', {
      signal: AbortSignal.timeout(4000),
    });
    const settings = (await response.json()) as {
      external?: { google?: boolean };
    };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}
