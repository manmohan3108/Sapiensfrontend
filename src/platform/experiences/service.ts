import { authenticatedFetch } from '../../app/core/auth/authSession';
import { apiConfig } from '../../app/core/config/apiConfig';
import type { SapienExperience } from './types';

async function request(sapienId: string, signal: AbortSignal, body?: object): Promise<SapienExperience> {
  const response = await authenticatedFetch(`${apiConfig.baseUrl}/sapien/${sapienId}/experience`, {
    method: body ? 'PUT' : 'GET', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || 'Setup is unavailable. Reload to try again.');
  }
  const result: SapienExperience = await response.json();
  if (result.sapien_id !== Number(sapienId) || typeof result.product !== 'string'
      || !Number.isInteger(result.revision) || result.revision < 0
      || typeof result.configured !== 'boolean' || !result.onboarding
      || typeof result.onboarding !== 'object' || Array.isArray(result.onboarding)) {
    throw new Error('Unexpected setup response. Reload to try again.');
  }
  for (const progress of Object.values(result.onboarding)) {
    if (!progress || !Number.isInteger(progress.version) || !Array.isArray(progress.completed_steps)
        || progress.completed_steps.some(step => typeof step !== 'string')) {
      throw new Error('Unexpected setup progress. Reload to try again.');
    }
  }
  return result;
}
export const experienceService = {
  read: (id: string, signal: AbortSignal) => request(id, signal),
  save: (id: string, current: SapienExperience, product: string, version: number, steps: string[], signal: AbortSignal) =>
    request(id, signal, { product, version, completed_steps: steps, expected_revision: current.revision }),
};
