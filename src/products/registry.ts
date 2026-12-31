import { accounting } from './accounting/manifest';
import { employee } from './employee/manifest';
import { memory } from './memory/manifest';
import { general } from './general/manifest';
import type { ProductManifest } from './types';
import type { SetupProgress } from '../platform/experiences/types';

export const products: readonly ProductManifest[] = [general, employee, accounting, memory];
export function findProduct(id: string | null | undefined) {
  return products.find(product => product.id === id);
}

export function productForPath(path: string) {
  path = path.replace(/\/+$/, '');
  if (path.startsWith('/setup/')) return findProduct(path.slice('/setup/'.length));
  return products.find(product => product.destination === path || product.accessPath === path);
}

export function directoryPath(product: ProductManifest) {
  if (product.id === 'memory') return '/companion/home';
  return '/home?product=' + product.id;
}

export function setupPath(product: ProductManifest) {
  return product.id === 'memory' || !product.steps.length ? product.destination : '/setup/' + product.id;
}

export function completedSteps(product: ProductManifest, progress?: SetupProgress): string[] {
  if (!progress) return [];
  if (progress.version !== product.version || progress.completed_steps.length > product.steps.length
      || progress.completed_steps.some((step, index) => step !== product.steps[index]?.id)) {
    throw new Error('This setup version is not supported. Please reload or contact support.');
  }
  return progress.completed_steps;
}
