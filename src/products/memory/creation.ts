import { apiClient } from '../../app/core/api/apiClient';
import type { CreateSapiensResponse } from '../../app/types/sapiensTypes';

type CreatedCompanion = { sapien_id: number; name: string; created_at: string };

export async function createCompanion(name: string): Promise<CreateSapiensResponse> {
  const { data } = await apiClient.post<CreatedCompanion>('/companion/start', { new_name: name }, {
    rateLimitBucket: 'create_sapien', signal: AbortSignal.timeout(20000),
  });
  if (!Number.isSafeInteger(data.sapien_id) || data.sapien_id <= 0 || !data.name || !data.created_at) {
    throw new Error('Companion creation was not confirmed.');
  }
  return { sapiensId: String(data.sapien_id), name: data.name, createdAt: data.created_at };
}
