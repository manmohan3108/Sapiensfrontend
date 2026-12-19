import { findProduct, products } from '../../../products/registry';
import type { AuthUser } from '../../types/authTypes';
import { canAnalyzeAndSimulate } from './permissions';

// Only known application destinations survive authentication. Never accept an
// external URL, encoded path separator, or arbitrary return-to value.
export function authDestination(user: AuthUser, requested: unknown): string {
  const fallback = sapiensDirectoryPath(user.role);
  if (typeof requested !== 'string' || !requested.startsWith('/') || /[\\\s]/.test(requested) || requested.startsWith('//')) return fallback;
  const [path, query = ''] = requested.split('?');
  if (/^\/it\/setup\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(requested)) return requested;
  if (path.includes('%') || path.includes('#')) return fallback;
  if (['/', '/workspace', '/companion', '/connections', '/integrations', '/employee/access'].includes(path) && !query) return path;
  if (user.role === 'admin' && path === '/admin') return requested;
  if (canAnalyzeAndSimulate(user)) {
    if (/^\/analyse(?:\/[^/?#]+)?$/.test(path)) return requested;
    if (['/engram', '/engine-bus'].includes(path) && !query) return path;
    if (/^\/admin(?:\/analyse(?:\/[^/?#]+)?|\/simulations(?:\/[^/?#]+\/world(?:\/[^?#]*)?)?)$/.test(path)) return requested;
  }
  if ((products.some(product => product.destination === path) || path === '/experience') && !query) return path;
  if (path === '/experience' && query === 'open=1') return '/experience?open=1';
  if (path.startsWith('/setup/') && !query && findProduct(path.slice('/setup/'.length))) return path;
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

export function readAuthIntent(search: string, state: unknown): unknown {
  return new URLSearchParams(search).get('next') ?? (state as { from?: unknown } | null)?.from;
}

export function authLink(path: '/login' | '/register', requested: unknown) {
  return typeof requested === 'string' ? `${path}?next=${encodeURIComponent(requested)}` : path;
}
export function sapiensDirectoryPath(role: string): '/admin' | '/home' {
  return role === 'admin' ? '/admin' : '/home';
}

