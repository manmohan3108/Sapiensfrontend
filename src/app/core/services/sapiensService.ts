import type { ChatPageQuery } from '../../types/sapiensTypes';
import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../config/apiConfig';
import {
  CreateSapiensRequest,
  CreateSapiensResponse,
  LoadSapiensRequest,
  LearnFolderRequest,
  UploadAcceptance,
  TextInputRequest,
  ChatRequest,
  ChatApiResponse,
  UserSignalPayload,
  Sapiens,
  SapienActivity,
  ActivityState,
  ChatHistoryResponse,
  ChatDetail,
  AwarenessResponse,
  AwarenessBeatsResponse,
} from '../../types/sapiensTypes';
import { logger } from '../../utils/logger';
import type { AwarenessRunsResponse, AwarenessRunDetail } from '../../types/awarenessRunTypes';
import { ACCESS_CHECK_TIMEOUT_MS, verifyResourceAccess } from '../auth/authSession';
import type { SapiensDirectoryEntry as BackendSapiens } from '../../types/sapiensTypes';

interface BackendCreateSapiensResponse {
  id: number | string;
  name: string;
  role?: string;
  created_at?: string;
  simulation_enabled?: boolean;
}

function transformSapiens(backendSapiens: BackendSapiens): Sapiens {
  return {
    id: backendSapiens.id.toString(),
    memberChat: backendSapiens.member_chat,
    canManageSapien: backendSapiens.can_manage_sapien,
    name: backendSapiens.name,
    role: backendSapiens.role,
    createdAt: backendSapiens.created_at,
    lastModified: backendSapiens.created_at,
    active: backendSapiens.active,
    activityState: backendSapiens.activity_state ?? (backendSapiens.active === undefined ? undefined : backendSapiens.active ? 'active' : 'inactive'),
    draining: backendSapiens.draining ?? false,
    scheduledPauseAt: backendSapiens.scheduled_pause_at ?? null,
    activityUnavailableReason: backendSapiens.activity_unavailable_reason,
    simulationEnabled: backendSapiens.simulation_enabled,
    simulationAvailable: backendSapiens.simulation_available,
    simulationUnavailableReason: backendSapiens.simulation_unavailable_reason === 'runtime_reserved'
      ? 'Busy, reserved, or awaiting review.'
      : backendSapiens.simulation_unavailable_reason === 'simulation_disabled'
        ? 'Simulation is not enabled in Django admin.'
        : backendSapiens.simulation_unavailable_reason,
  };
}

interface BackendSapienActivity {
  sapien_id: number;
  active: boolean;
  activity_state?: ActivityState;
  draining?: boolean;
  chat_available?: boolean;
  scheduled_pause_at?: string | null;
  activity_unavailable_reason: string | null;
}

function transformActivity(sapienId: string, data: BackendSapienActivity): SapienActivity {
  if (String(data.sapien_id) !== sapienId || typeof data.active !== 'boolean'
    || (data.activity_unavailable_reason !== null && typeof data.activity_unavailable_reason !== 'string')) {
    throw new Error('The server did not confirm this Sapien\u2019s activity state.');
  }
  const activityState = data.activity_state ?? (data.active ? 'active' : 'inactive');
  if (!['active', 'paused', 'inactive'].includes(activityState)
    || data.active !== (activityState === 'active')
    || (data.draining !== undefined && typeof data.draining !== 'boolean')
    || (data.chat_available !== undefined && typeof data.chat_available !== 'boolean')
    || (data.scheduled_pause_at != null && (typeof data.scheduled_pause_at !== 'string'
      || !Number.isFinite(Date.parse(data.scheduled_pause_at))))) {
    throw new Error('The server returned an inconsistent activity state. Refresh to check again.');
  }
  return { active: data.active, activityState, draining: data.draining ?? false, chatAvailable: data.chat_available,
    scheduledPauseAt: data.scheduled_pause_at ?? null, activityUnavailableReason: data.activity_unavailable_reason };
}

class SapiensService {
  async getActivity(sapienId: string, signal: AbortSignal): Promise<SapienActivity> {
    const response = await apiClient.get<BackendSapienActivity>(API_ENDPOINTS.sapienActivity(sapienId),
      { signal: AbortSignal.any([signal, AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS)]) });
    return transformActivity(sapienId, response.data);
  }

  async setActivity(sapienId: string, activityState: ActivityState, signal: AbortSignal): Promise<SapienActivity> {
    const response = await apiClient.post<BackendSapienActivity>(API_ENDPOINTS.sapienActivity(sapienId), { activity_state: activityState },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS)]),
        rateLimitBucket: activityState === 'active' ? 'api_write' : 'control' });
    return transformActivity(sapienId, response.data);
  }

  async schedulePause(sapienId: string, minutes: number | null, signal: AbortSignal): Promise<SapienActivity> {
    const response = await apiClient.post<BackendSapienActivity>(API_ENDPOINTS.sapienActivity(sapienId), { pause_after_minutes: minutes },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS)]) });
    return transformActivity(sapienId, response.data);
  }

  async createSapiens(request: CreateSapiensRequest): Promise<CreateSapiensResponse> {
    const response = await apiClient.post<BackendCreateSapiensResponse>(
      API_ENDPOINTS.createSapiens,
      {
        name: request.name,
        ...(request.product ? { product: request.product } : {}),
        ...(request.feature_overrides ? { feature_overrides: request.feature_overrides } : {}),
        ...(request.role ? { role: request.role } : {}),
        ...(request.simulation_enabled !== undefined
          ? { simulation_enabled: request.simulation_enabled }
          : {}),
      }
    );
    const data = response.data;

    if (data.id === undefined || data.id === null || !/^\d+$/.test(String(data.id))) {
      throw new Error('Creation response did not confirm an identity.');
    }

    return {
      sapiensId: String(data.id),
      name: data.name,
      role: data.role,
      createdAt: data.created_at ?? new Date().toISOString(),
      simulationEnabled: data.simulation_enabled,
    };
  }

  async loadSapiens(request: LoadSapiensRequest): Promise<Sapiens> {
    const response = await apiClient.post<Sapiens>(
      API_ENDPOINTS.loadSapiens,
      { sapiens_id: request.sapiensId }
    );
    return response.data;
  }

  async uploadFolder(request: LearnFolderRequest): Promise<UploadAcceptance> {
    const formData = new FormData();
    formData.append('sapiens_id', request.sapiensId);
    request.files.forEach((file) => {
      const filePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      formData.append('files', file, file.name);
      if ((file as File & { webkitRelativePath?: string }).webkitRelativePath) {
        formData.append('file_paths', filePath);
      }
    });
    const response = await apiClient.postFormData<UploadAcceptance>(API_ENDPOINTS.learnFolder, formData);
    if (response.data?.status !== 'accepted' || !Array.isArray(response.data.documents) || !response.data.documents.length) {
      throw new Error('The server did not confirm any documents were accepted.');
    }
    return response.data;
  }

  /**
   * POST /api/chat
   * Turn 1: session_id = null  → backend starts new thread, returns thread_id
   * Turn 2+: session_id = thread_id from previous response → continues thread
   */
  async sendTextInput(
    request: TextInputRequest & { sessionId?: string | null; requestId: string; replacesMessageId?: string;
      workspaceScope?: string; workMonth?: string; inReplyToMessageId?: string; attachments?: string[]; confirmedRunId?: string }
  ): Promise<ChatApiResponse> {
    const body: ChatRequest = {
      ...(request.workMonth ? { work_month: request.workMonth } : {}),
      ...(request.workspaceScope ? { workspace_scope: request.workspaceScope } : {}),
      ...(request.confirmedRunId ? { confirmed_run_id: request.confirmedRunId } : {}),
      sapien_id: parseInt(request.sapiensId, 10),
      session_id: request.sessionId ?? null,
      message: request.text,
      request_id: request.requestId,
      ...(request.attachments ? { attachments: request.attachments } : {}),
      ...(request.replacesMessageId ? { replaces_message_id: request.replacesMessageId } : {}),
      ...(request.inReplyToMessageId ? { in_reply_to_message_id: request.inReplyToMessageId } : {}),
    };
    const endpoint = request.replacesMessageId
      ? `${API_ENDPOINTS.sapienChats(request.sapiensId)}/${encodeURIComponent(request.sessionId ?? '')}/messages/${encodeURIComponent(request.replacesMessageId)}/edit`
      : API_ENDPOINTS.chat;
    const response = await apiClient.post<ChatApiResponse>(endpoint, body);
    return response.data;
  }

  async retryChatReply(sapiensId: string, threadId: string, messageId: string): Promise<void> {
    const chat = API_ENDPOINTS.sapienChats(sapiensId);
    await apiClient.post(`${chat}/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/retry`, {});
  }

  async sendUserSignal(payload: UserSignalPayload): Promise<void> {
    try {
      await apiClient.post(API_ENDPOINTS.chatSignal, payload);
    } catch (err) {
      logger.warn('User signal could not be sent to backend', err);
    }
  }

  async findAcceptedTurn(sapiensId: string, requestId: string): Promise<ChatApiResponse | null> {
    const response = await apiClient.get<{ sapien_id: number; accepted?: ChatApiResponse | null }>(
      `${API_ENDPOINTS.sapienChats(sapiensId)}?request_id=${encodeURIComponent(requestId)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (String(response.data.sapien_id) !== sapiensId) throw new Error('Unexpected Sapien in acceptance lookup');
    return response.data.accepted ?? null;
  }

  async getLatestChat(sapiensId: string, signal?: AbortSignal, scope?: string): Promise<ChatDetail | null> {
    const response = await apiClient.get<{ sapien_id: number; chat: ChatDetail | null; workspace_scope?: string }>(
      `${API_ENDPOINTS.sapienChats(sapiensId)}?latest=1&limit=20${scope ? `&workspace_scope=${encodeURIComponent(scope)}` : ''}`, { signal });
    const { chat } = response.data;
    if (scope && (chat?.workspace_scope ?? response.data.workspace_scope) !== scope) {
      throw new Error('Could not confirm this workspace. Refresh before sending.');
    }
    if (String(response.data.sapien_id) !== sapiensId || chat === undefined
      || (chat !== null && (String(chat.sapien_id) !== sapiensId || !chat.thread_id || chat.paging?.mode !== 'latest'))) {
      throw new Error('Could not load the latest conversation. Retry or select a conversation from History.');
    }
    return chat;
  }

  async getChatHistory(sapiensId: string, limit = 20, signal?: AbortSignal, offset = 0): Promise<ChatHistoryResponse> {
    const response = await apiClient.get<ChatHistoryResponse>(
      `${API_ENDPOINTS.sapienChats(sapiensId)}?limit=${limit}&offset=${offset}`, { signal }
    );
    return response.data;
  }

  async getChatDetail(sapiensId: string, threadId: string, signal?: AbortSignal, page: ChatPageQuery = {}): Promise<ChatDetail> {
    const query = new URLSearchParams({ limit: Object.keys(page).length ? '40' : '20' });
    for (const [key, value] of Object.entries(page)) if (value) query.set(key, value);
    const response = await apiClient.get<ChatDetail>(
      `${API_ENDPOINTS.sapienChats(sapiensId)}/${encodeURIComponent(threadId)}?${query}`, { signal }
    );
    if (String(response.data.sapien_id) !== sapiensId || response.data.thread_id !== threadId) {
      throw new Error('The conversation response did not match the requested Sapien and thread.');
    }
    const mode = page.after_message_id ? 'after' : page.before_message_id ? 'before' : page.around_message_id ? 'around' : 'latest';
    if (response.data.paging && (response.data.paging.mode !== mode
      || (response.data.paging.has_more_after && (!response.data.paging.after_message_id
        || response.data.paging.after_message_id === page.after_message_id)))) {
      throw new Error('The conversation page did not match the requested cursor.');
    }
    return response.data;
  }

  async getAwareness(sapiensId: string, limit = 10): Promise<AwarenessResponse> {
    const response = await apiClient.get<AwarenessResponse>(
      `${API_ENDPOINTS.sapienAwareness(sapiensId)}?limit=${limit}`
    );
    return response.data;
  }

  async getAwarenessBeats(sapiensId: string, limit = 20, thoughtId?: string): Promise<AwarenessBeatsResponse> {
    const boundedLimit = Math.min(20, Math.max(1, limit));
    const response = await apiClient.get<AwarenessBeatsResponse>(
      `${API_ENDPOINTS.sapienAwarenessBeats(sapiensId)}?limit=${boundedLimit}${thoughtId ? `&thought_id=${encodeURIComponent(thoughtId)}` : ''}`
    );
    return response.data;
  }

  async getAwarenessRuns(sapiensId: string, offset = 0, signal?: AbortSignal,
    filters: { trigger?: string; search?: string } = {}): Promise<AwarenessRunsResponse> {
    const trigger = filters.trigger || '';
    const search = (filters.search || '').trim();
    const query = new URLSearchParams({ offset: String(offset), limit: '20' });
    if (trigger) query.set('trigger', trigger);
    if (search) query.set('q', search);
    const response = await apiClient.get<AwarenessRunsResponse>(
      `${API_ENDPOINTS.sapienAwarenessRuns(sapiensId)}?${query}`, { signal }
    );
    if (Number(response.data.sapien_id) !== Number(sapiensId) || response.data.inspection_mode !== 'stored'
      || response.data.offset !== offset || !Array.isArray(response.data.items)
      || (response.data.filters?.trigger || '') !== trigger || (response.data.filters?.search || '') !== search) {
      throw new Error('The response did not match the requested Sapien, page and filters.');
    }
    return response.data;
  }

  async getAwarenessRun(sapiensId: string, runId: string, signal?: AbortSignal): Promise<AwarenessRunDetail> {
    const response = await apiClient.get<AwarenessRunDetail>(
      `${API_ENDPOINTS.sapienAwarenessRuns(sapiensId)}/${encodeURIComponent(runId)}`, { signal }
    );
    if (Number(response.data.sapien_id) !== Number(sapiensId) || response.data.inspection_mode !== 'stored'
      || response.data.run?.id !== runId) {
      throw new Error('The response did not match the requested Awareness run.');
    }
    return response.data;
  }

  async runEngine(sapiensId: string): Promise<void> {
    await apiClient.post(API_ENDPOINTS.runEngine, {
      sapien_id: parseInt(sapiensId, 10),
    });
  }

  async listSapiens(product?: string): Promise<Sapiens[]> {
    const endpoint = API_ENDPOINTS.listSapiens + (product ? '?product=' + encodeURIComponent(product) : '');
    const response = await apiClient.get<{ sapiens: BackendSapiens[]; product?: string }>(
      endpoint, { signal: AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS) }
    );
    if (product && response.data.product !== product) throw new Error('Product directory unavailable.');
    return response.data.sapiens.map(transformSapiens);
  }

  async verifyAccess(sapienId: string): Promise<Sapiens> {
    return transformSapiens(await verifyResourceAccess(sapienId));
  }
}

export const sapiensService = new SapiensService();
