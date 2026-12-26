// Shared sign-in plumbing. Sign-in is a full-page redirect: popups are blocked
// on many phones, and Google's pages cut a popup off from its opener.
export type Provider = 'spotify' | 'youtube';

export class SignInRequired extends Error {}

/** An error whose message is written for the listener. */
export class ExportError extends Error {}

interface Pending {
  provider: Provider;
  state: string;
  verifier?: string;
}

const PENDING_KEY = 'mewflo_signin';

export function randomToken(bytes = 48): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function beginSignIn(pending: Pending, url: string): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  window.location.assign(url);
}

/** Checks the redirect belongs to a sign-in this tab started. */
export function finishSignIn(params: URLSearchParams): Pending & { code: string } {
  const pending: Pending | null = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null');
  sessionStorage.removeItem(PENDING_KEY);
  if (!pending || pending.state !== params.get('state')) {
    throw new ExportError('That sign-in link has expired. Start the export again.');
  }
  const code = params.get('code');
  if (!code) throw new ExportError('Sign-in was cancelled. Nothing was exported.');
  return { ...pending, code };
}

export class TokenStore {
  constructor(private readonly prefix: Provider) {}
  get access() {
    return localStorage.getItem(`${this.prefix}_access_token`);
  }
  get refresh() {
    return localStorage.getItem(`${this.prefix}_refresh_token`);
  }
  save(tokens: { access_token: string; refresh_token?: string }) {
    localStorage.setItem(`${this.prefix}_access_token`, tokens.access_token);
    if (tokens.refresh_token) localStorage.setItem(`${this.prefix}_refresh_token`, tokens.refresh_token);
  }
  clear() {
    localStorage.removeItem(`${this.prefix}_access_token`);
    localStorage.removeItem(`${this.prefix}_refresh_token`);
  }
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
