import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { authSession, resourceSession } from '../core/auth/authSession';
import { getSpeechAvailability, readReplyAloud } from '../core/services/speechService';
import type { ChatMessage } from '../types/sapiensTypes';

/** One player per open chat. Audio is temporary and never saved to browser storage. */
export function useSpokenReplies(sapienId: string | undefined, chatId: string | null, scope: string, enabled: boolean) {
  const audio = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController | null>(null);
  const cache = useRef(new Map<string, string>());
  const attempt = useRef(0);
  const [available, setAvailable] = useState(false);
  const [languages, setLanguages] = useState<Record<string, string>>({});
  const [language, setLanguage] = useState('en-IN');
  const [limit, setLimit] = useState(2500);
  const [loading, setLoading] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [clip, setClip] = useState<{ url: string; attempt: number; version: number } | null>(null);
  const [notice, setNotice] = useState('');

  const stop = useCallback(() => {
    attempt.current += 1;
    request.current?.abort();
    request.current = null;
    audio.current?.pause();
    if (audio.current?.src) audio.current.currentTime = 0;
    setLoading(false);
  }, []);

  const clear = useCallback(() => {
    stop();
    if (audio.current) { audio.current.removeAttribute('src'); audio.current.load(); }
    for (const url of cache.current.values()) URL.revokeObjectURL(url);
    cache.current.clear();
    setClip(null);
    setNotice('');
  }, [stop]);

  useLayoutEffect(() => {
    clear();
    setAvailable(false);
    setSelectedMessageId(null);
    setLanguage('en-IN');
    return clear;
  }, [scope, enabled, clear]);

  useEffect(() => {
    if (!enabled || !sapienId) return;
    const controller = new AbortController();
    void getSpeechAvailability(sapienId, controller.signal).then(config => {
      if (controller.signal.aborted) return;
      setAvailable(config.playback_available === true);
      setLanguages(config.playback_languages ?? {});
      setLimit(config.playback_max_characters ?? 2500);
    }).catch(() => { /* Optional playback never prevents chat or voice typing. */ });
    return () => controller.abort();
  }, [sapienId, scope, enabled]);

  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener(resourceSession.accessEvent, clear);
    window.addEventListener(authSession.expiredEvent, clear);
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener(resourceSession.accessEvent, clear);
      window.removeEventListener(authSession.expiredEvent, clear);
      window.removeEventListener('pagehide', clear);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [clear, stop]);

  function selectLanguage(value: string) {
    clear();
    setLanguage(value);
  }

  async function listen(message: ChatMessage) {
    if (!enabled || !available || !sapienId || !chatId || document.hidden) return;
    if (request.current && selectedMessageId === message.id) return;
    stop();
    setSelectedMessageId(message.id);
    setClip(null);
    setNotice('');
    if (Array.from(message.content).length > limit) {
      setNotice('This reply is too long for voice playback. You can read the full text in chat.');
      return;
    }
    const version = resourceSession.version;
    const token = attempt.current;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && attempt.current === token && version === resourceSession.version;
    const key = JSON.stringify([message.id, message.content, language]);
    setLoading(true);
    try {
      let url = cache.current.get(key);
      if (!url) {
        const clip = await readReplyAloud(sapienId, chatId, message.id, language, controller.signal);
        if (!current()) return;
        // Keep only two clips (at most 20 MB) in this chat; Replay reuses them.
        if (cache.current.size >= 2) {
          const oldest = cache.current.keys().next().value as string;
          URL.revokeObjectURL(cache.current.get(oldest)!);
          cache.current.delete(oldest);
        }
        url = URL.createObjectURL(clip);
        cache.current.set(key, url);
      }
      if (!current()) return;
      setClip({ url, attempt: token, version });
    } catch (error) {
      if (current()) setNotice(error instanceof Error ? error.message : 'Could not create audio. Try again or read the reply.');
    } finally {
      if (current()) { request.current = null; setLoading(false); }
    }
  }

  // The player moves with the selected reply. Start only after its element mounts,
  // including an immediate cache hit; cancellation still invalidates this attempt.
  useEffect(() => {
    if (!clip || !audio.current) return;
    let disposed = false;
    const current = () => !disposed && clip.attempt === attempt.current
      && clip.version === resourceSession.version && !document.hidden;
    if (current()) void audio.current.play().catch(() => {
      if (current()) setNotice('Audio is ready. Press Play to listen.');
    });
    return () => { disposed = true; };
  }, [clip]);

  function playbackFailed() {
    stop();
    setNotice('This browser could not play the audio. You can still read the reply.');
  }

  return { audio, available, languages, language, selectLanguage, loading, selectedMessageId, clip, notice, stop, listen, playbackFailed };
}
