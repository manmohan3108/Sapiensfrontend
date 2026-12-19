import { certificateReminder } from '../services/microsoftSetup';
import type { ConnectionsResponse } from '../../types/connectionTypes';

export const CONNECTION_REQUESTS_UPDATED = 'sapiens:connection-requests-updated';

export function pendingConnectionCount(data: ConnectionsResponse): number {
  const renewals = data.connections.filter(account => account.sapien_id === data.sapien_id &&
    account.metadata.authorization_confirmed && certificateReminder(account.metadata.certificate_expiry));
  return renewals.length + new Set(data.requests.filter(request => request.sapien_id === data.sapien_id && request.status === 'pending').map(request => request.id)).size;
}
