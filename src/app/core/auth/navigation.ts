import { findProduct, productForPath } from '../../../products/registry';
import type { AuthUser } from '../../types/authTypes';
import { canAnalyzeAndSimulate } from './permissions';

const invitation = /^\/memory\/groups#invite=([A-Za-z0-9_-]{32})$/;

export function invitationCode(hash: string) {
  return invitation.exec('/memory/groups' + hash)?.[1] ?? '';
}

export function isCompanionIntent(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const [path, query] = value.split(/[?#]/);
  return path === '/companion' || path === '/companion/register' || path === '/memory' || path.startsWith('/memory/') ||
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
  if (path === '/memory/choose') return query === 'create=1' ? '/memory/choose?create=1' : path;
  if (path === '/memory/profile') return path;
  if (path === '/memory/companion' || path === '/memory' || path === '/companion') return '/memory';
  if (path.includes('%') || path.includes('#')) return fallback;
  if (/^\/memory\/groups(?:\/[1-9]\d*)?$/.test(path) && !query) return path;
  if (['/', '/connections', '/integrations'].includes(path) && !query) return path;
  if (isCompanionIntent(requested) && path !== '/home') return '/memory';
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
  const next = new URLSearchParams(search).get('next');
  if (/^\/companion(?:\/register)?\/?$/i.test(pathname) && !isCompanionIntent(next)) return '/memory';
  if (next === '/memory/groups' && invitationCode(hash)) return '/memory/groups' + hash;
  return next ?? (state as { from?: unknown } | null)?.from;
}

export function authLink(path: '/login' | '/register', requested: unknown) {
  const target = isCompanionIntent(requested) ? (path === '/login' ? '/companion' : '/companion/register') : path;
  if (requested === '/memory' || requested === '/companion' || requested === '/memory/companion') return target;
  // Keep invitation secrets out of HTTP requests during sign-in and registration.
  if (typeof requested === 'string' && invitation.test(requested)) return target + '?next=%2Fmemory%2Fgroups' + requested.slice(requested.indexOf('#'));
  return typeof requested === 'string' ? `${target}?next=${encodeURIComponent(requested)}` : path;
}
export function sapiensDirectoryPath(role: string): '/admin' | '/home' {
  return role === 'admin' ? '/admin' : '/home';
}

