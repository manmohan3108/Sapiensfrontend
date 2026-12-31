import { findProduct, productForPath } from '../../../products/registry';
import type { AuthUser } from '../../types/authTypes';
import { canAnalyzeAndSimulate } from './permissions';

export function legacyCompanionPath(path: string) {
  const clean = path.replace(/\/+$/, '');
  if (clean === '/memory') return '/companion';
  if (clean === '/memory/companion') return '/companion/chat';
  if (clean === '/memory/choose') return '/companion/home';
  if (/^\/memory\/(profile|groups(?:\/[1-9]\d*)?)$/.test(clean)) return clean.replace('/memory/', '/companion/');
  return null;
}

const invitation = /^\/companion\/groups#invite=([A-Za-z0-9_-]{32})$/;

export function invitationCode(hash: string) {
  return invitation.exec('/companion/groups' + hash)?.[1] ?? '';
}

export function isCompanionIntent(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const [path, query] = value.split(/[?#]/);
  return path === '/companion' || path.startsWith('/companion/') ||
    (path === '/home' && new URLSearchParams(query).get('product') === 'memory');
}

// Only known application destinations survive authentication. Never accept an
// external URL, encoded path separator, or arbitrary return-to value.
export function authDestination(user: AuthUser, requested: unknown): string {
  const fallback = sapiensDirectoryPath(user.role);
  if (typeof requested !== 'string' || !requested.startsWith('/') || /[\\\s]/.test(requested) || requested.startsWith('//')) return fallback;
  if (invitation.test(requested)) return requested;
  const [path, query = ''] = requested.split('?');
  if (/^\/it\/setup\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(requested)) return requested;
  if (/^\/companion\/home\?open=[1-9]\d*&thread=[0-9a-f-]{36}$/.test(requested)) return requested;
  if (path === '/companion/home') return query === 'create=1' ? '/companion/home?create=1' : path;
  if (path === '/companion/profile') return path;
  if (path === '/companion/chat' || path === '/companion/open' || path === '/companion') return '/companion/open';
  if (path.includes('%') || path.includes('#')) return fallback;
  if (/^\/companion\/groups(?:\/[1-9]\d*)?$/.test(path) && !query) return path;
  if (['/', '/connections', '/integrations'].includes(path) && !query) return path;
  if (isCompanionIntent(requested) && path !== '/home') return '/companion/open';
  if (user.role === 'admin' && path === '/admin') return requested;
  if (canAnalyzeAndSimulate(user)) {
    if (/^\/analyse(?:\/[^/?#]+)?$/.test(path)) return requested;
    if (['/engram', '/engine-bus'].includes(path) && !query) return path;
    if (/^\/admin(?:\/analyse(?:\/[^/?#]+)?|\/simulations(?:\/[^/?#]+\/world(?:\/[^?#]*)?)?)$/.test(path)) return requested;
  }
  if ((productForPath(path) || path === '/experience') && !query) return path;
  if (path === '/experience' && query === 'open=1') return '/experience?open=1';
  if (path === '/home') {
    const params = new URLSearchParams(query);
    const product = findProduct(params.get('product'));
    const safe = new URLSearchParams();
    if (params.get('create') === '1') safe.set('create', '1');
    if (product) safe.set('product', product.id);
    return '/home' + (safe.size ? '?' + safe.toString() : '');
  }
  return fallback;
}

export function readAuthIntent({ pathname, search, state, hash }: { pathname: string; search: string; state: unknown; hash: string }): unknown {
  const raw = new URLSearchParams(search).get('next');
  const [path, query] = (raw ?? '').split('?');
  const legacy = legacyCompanionPath(path);
  const next = legacy ? legacy + (query ? '?' + query : '') : raw;
  if (/^\/companion(?:\/register)?\/?$/i.test(pathname) && !isCompanionIntent(next)) return '/companion/open';
  if (next === '/companion/groups' && invitationCode(hash)) return next + hash;
  return next ?? (state as { from?: unknown } | null)?.from;
}

export function authLink(path: '/login' | '/register', requested: unknown) {
  const target = isCompanionIntent(requested) ? (path === '/login' ? '/companion' : '/companion/register') : path;
  if (requested === '/companion/open' || requested === '/companion' || requested === '/companion/chat') return target;
  // Keep invitation secrets out of HTTP requests during sign-in and registration.
  if (typeof requested === 'string' && invitation.test(requested)) return target + '?next=%2Fcompanion%2Fgroups' + requested.slice(requested.indexOf('#'));
  return typeof requested === 'string' ? `${target}?next=${encodeURIComponent(requested)}` : path;
}
export function sapiensDirectoryPath(role: string): '/admin' | '/home' {
  return role === 'admin' ? '/admin' : '/home';
}

