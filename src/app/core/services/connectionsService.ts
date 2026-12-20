import { apiConfig } from '../config/apiConfig';
import type {
  ConnectionsResponse,
  CreateConnectionPayload,
  UpdateConnectionPayload,
  SapiensConnection,
  SapiensConnectionRequest,
} from '../../types/connectionTypes';
import { authenticatedFetch } from '../auth/authSession';

interface ConnectionResponse { connection: SapiensConnection }
interface VerifyResponse extends ConnectionResponse { verified: boolean }
interface RequestResponse { request: SapiensConnectionRequest }
export interface AuthorizationStart extends ConnectionResponse { authorization_url: string; state: string }

export class ConnectionRequestError extends Error {
  constructor(message: string, public readonly connection?: SapiensConnection, public readonly field?: string,
    public readonly status?: number) {
    super(message);
    this.name = 'ConnectionRequestError';
  }
}

export async function connectionFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(`${apiConfig.baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  const json = response.headers.get('content-type')?.includes('application/json');
  if (!response.ok) {
    // Preserve the HTTP status even if a gateway returns an incomplete error body.
    const body = json ? await response.json().catch(() => null) : null;
    throw new ConnectionRequestError(body?.error ?? `Request failed (HTTP ${response.status})`, body?.connection, body?.field, response.status);
  }
  return (json ? await response.json() : null) as T;
}

const collectionPath = (sapienId: number) => `/sapien/${sapienId}/connections`;

const authorizationPath = (sapienId: number) => `${collectionPath(sapienId)}/authorization`;

export const connectionsService = {
  authorizationPath,
  prepareApp(sapienId: number, payload: UpdateConnectionPayload): Promise<ConnectionResponse> {
    return connectionFetch(authorizationPath(sapienId), {
      method: 'POST', body: JSON.stringify({ ...payload, action: 'prepare_app' }),
    });
  },

  startAuthorization(sapienId: number, payload: UpdateConnectionPayload): Promise<AuthorizationStart> {
    return connectionFetch(authorizationPath(sapienId), {
      method: 'POST', body: JSON.stringify({ ...payload, action: 'start' }),
    });
  },

  cancelAuthorization(sapienId: number, connectionId: number, state: string): Promise<ConnectionResponse> {
    return connectionFetch(authorizationPath(sapienId), {
      method: 'POST', body: JSON.stringify({ action: 'cancel', connection_id: connectionId, state }),
    });
  },

  get(sapienId: number, connectionId: number, signal?: AbortSignal): Promise<ConnectionResponse> {
    return connectionFetch(`${collectionPath(sapienId)}/${connectionId}`, { signal });
  },

  discardAuthorization(sapienId: number, connectionId: number, attempt: string): Promise<ConnectionResponse> {
    return connectionFetch(authorizationPath(sapienId), {
      method: 'POST', body: JSON.stringify({ action: 'discard', connection_id: connectionId, attempt }),
    });
  },

  confirmAuthorization(sapienId: number, connectionId: number, attempt: string, requestId?: number, approvalHint = '', sample?: string): Promise<ConnectionResponse> {
    return connectionFetch(authorizationPath(sapienId), {
      method: 'POST', body: JSON.stringify({ action: 'confirm', attempt, sample, connection_id: connectionId, request_id: requestId, approval_hint: approvalHint }),
    });
  },

  list(sapienId: number, signal?: AbortSignal): Promise<ConnectionsResponse> {
    return connectionFetch<ConnectionsResponse>(collectionPath(sapienId), { signal });
  },

  create(sapienId: number, payload: CreateConnectionPayload): Promise<ConnectionResponse> {
    return connectionFetch<ConnectionResponse>(collectionPath(sapienId), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  chatChoices(sapienId: number, connectionId: number): Promise<{ choices: { resource: string; label: string }[] }> {
    return connectionFetch(`${collectionPath(sapienId)}/${connectionId}`, {
      method: 'POST', body: JSON.stringify({ action: 'chat_choices' }),
    });
  },

  configureSubscriptions(sapienId: number, connectionId: number, resources: string[]): Promise<{ subscription_setup: string }> {
    return connectionFetch(`${collectionPath(sapienId)}/${connectionId}`, {
      method: 'POST', body: JSON.stringify({ action: 'subscriptions', resources }),
    });
  },

  verify(sapienId: number, connectionId: number): Promise<VerifyResponse> {
    return connectionFetch<VerifyResponse>(`${collectionPath(sapienId)}/${connectionId}`, { method: 'POST' });
  },

  update(sapienId: number, connectionId: number, payload: UpdateConnectionPayload): Promise<ConnectionResponse> {
    return connectionFetch<ConnectionResponse>(`${collectionPath(sapienId)}/${connectionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  disconnect(sapienId: number, connectionId: number): Promise<{ deleted: true; connection_id: number; remote_cleanup_confirmed?: boolean }> {
    return connectionFetch(`${collectionPath(sapienId)}/${connectionId}`, { method: 'DELETE' });
  },

  fulfillRequest(sapienId: number, requestId: number, connectionId: number, approvalHint = ''): Promise<RequestResponse & ConnectionResponse> {
    return connectionFetch(`/sapien/${sapienId}/connection-requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'fulfill', connection_id: connectionId, approval_hint: approvalHint }),
    });
  },

  updateRequest(sapienId: number, requestId: number, action: 'reject' | 'reopen', denialReason = ''): Promise<RequestResponse> {
    return connectionFetch<RequestResponse>(`/sapien/${sapienId}/connection-requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ action, ...(action === 'reject' ? { denial_reason: denialReason } : {}) }),
    });
  },
};
