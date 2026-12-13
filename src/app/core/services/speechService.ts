import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../config/apiConfig';

export interface SpeechAvailability {
  available: boolean;
  max_duration_seconds: number;
}

export interface SpeechTranscript {
  text: string;
  languages: string[];
}

export async function getSpeechAvailability(sapienId: string, signal: AbortSignal): Promise<SpeechAvailability> {
  const { data } = await apiClient.get<SpeechAvailability>(API_ENDPOINTS.sapienSpeech(sapienId), { signal });
  return data;
}

export async function transcribeSpeech(sapienId: string, audio: Blob, signal: AbortSignal): Promise<string> {
  const { data } = await apiClient.postBinary<SpeechTranscript>(API_ENDPOINTS.sapienSpeech(sapienId), audio, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]), rateLimitBucket: 'speech',
  });
  if (typeof data.text !== 'string') throw new Error('Voice input returned an unreadable result. Please try again.');
  return data.text.trim();
}
