import { authenticatedFetch } from '../auth/authSession';
import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS, apiConfig } from '../config/apiConfig';

export interface SpeechAvailability {
  available: boolean;
  playback_available?: boolean;
  playback_max_characters?: number;
  playback_languages?: Record<string, string>;
  max_duration_seconds: number;
}

export interface SpeechTranscript {
  text: string;
  languages: string[];
}

export async function getSpeechAvailability(sapienId: string, signal: AbortSignal, endpoint = API_ENDPOINTS.sapienSpeech(sapienId)): Promise<SpeechAvailability> {
  const { data } = await apiClient.get<SpeechAvailability>(endpoint, { signal });
  return data;
}

export async function transcribeSpeech(sapienId: string, audio: Blob, signal: AbortSignal, endpoint = API_ENDPOINTS.sapienSpeech(sapienId)): Promise<string> {
  const { data } = await apiClient.postBinary<SpeechTranscript>(endpoint, audio, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]), rateLimitBucket: 'speech',
  });
  if (typeof data.text !== 'string') throw new Error('Voice input returned an unreadable result. Please try again.');
  return data.text.trim();
}

export async function readReplyAloud(sapienId: string, chatId: string, messageId: string, language: string, signal: AbortSignal): Promise<Blob> {
  const path = [sapienId, 'speech', chatId, messageId].map(encodeURIComponent).join('/');
  const response = await authenticatedFetch(`${apiConfig.baseUrl}/sapien/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]), rateLimitBucket: 'speech',
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error || 'Could not create audio. Try again or read the reply.');
  }
  const clip = await response.blob();
  signal.throwIfAborted();
  if (clip.type !== 'audio/mpeg' || !clip.size || clip.size > 10_000_000) {
    throw new Error('The audio response was unreadable. You can still read the reply.');
  }
  return clip;
}
