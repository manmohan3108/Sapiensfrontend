import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { authSession, resourceSession } from '../core/auth/authSession';
import { useRateLimitCountdown } from '../core/api/rateLimits';
import { VoiceRecorder, encodeVoiceRecording } from '../core/audio/voiceRecorder';
import { getSpeechAvailability, transcribeSpeech } from '../core/services/speechService';
import type { ApiError } from '../types/apiTypes';

type Phase = 'idle' | 'starting' | 'recording' | 'transcribing';

export function useVoiceInput(
  sapienId: string | undefined, scope: string, enabled: boolean, onTranscript: (text: string) => void,
) {
  const [available, setAvailable] = useState(false);
  const [maxSeconds, setMaxSeconds] = useState(30);
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState('');
  const retrySeconds = useRateLimitCountdown('speech');
  const attempt = useRef(0);
  const recorder = useRef<VoiceRecorder | null>(null);
  const request = useRef<AbortController | null>(null);
  const startingAt = useRef(0);
  const busy = useRef(false);

  const dispose = useCallback(() => {
    attempt.current += 1;
    recorder.current?.cancel();
    recorder.current = null;
    request.current?.abort();
    request.current = null;
    busy.current = false;
  }, []);

  const cancel = useCallback(() => {
    dispose();
    setPhase('idle');
    setNotice('');
    setSeconds(0);
  }, [dispose]);

  useLayoutEffect(() => {
    cancel();
    setAvailable(false);
    const version = resourceSession.version;
    const onAccess = () => {
      if (version !== resourceSession.version || resourceSession.accessState !== 'verified') cancel();
    };
    const onVisibility = () => { if (document.hidden) cancel(); };
    window.addEventListener(resourceSession.accessEvent, onAccess);
    window.addEventListener(authSession.expiredEvent, cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      dispose();
      window.removeEventListener(resourceSession.accessEvent, onAccess);
      window.removeEventListener(authSession.expiredEvent, cancel);
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [scope, enabled, cancel, dispose]);

  useEffect(() => {
    if (!sapienId || !enabled || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia
        || !window.AudioContext || !window.AudioWorkletNode || !window.OfflineAudioContext) return;
    const controller = new AbortController();
    void getSpeechAvailability(sapienId, controller.signal).then(config => {
      if (controller.signal.aborted) return;
      if (config.available && Number.isFinite(config.max_duration_seconds) && config.max_duration_seconds > 0) {
        setMaxSeconds(Math.min(30, config.max_duration_seconds));
        setAvailable(true);
      }
    }).catch(() => { /* Typed chat remains available if voice configuration cannot be read. */ });
    return () => controller.abort();
  }, [sapienId, scope, enabled]);

  const stop = useCallback(() => {
    if (!recorder.current) return;
    setPhase('transcribing');
    recorder.current.stop();
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const tick = window.setInterval(() => {
      const elapsed = Math.floor((performance.now() - startingAt.current) / 1000);
      setSeconds(Math.min(elapsed, maxSeconds));
      if (elapsed >= maxSeconds) stop();
    }, 250);
    return () => window.clearInterval(tick);
  }, [phase, maxSeconds, stop]);

  function isCurrent(token: number, version: number): boolean {
    return token === attempt.current && version === resourceSession.version;
  }

  function fail(token: number, version: number, message: string) {
    if (!isCurrent(token, version)) return;
    dispose();
    setPhase('idle');
    setNotice(message);
  }

  async function complete(samples: Float32Array, sampleRate: number, token: number, version: number) {
    if (!sapienId || !isCurrent(token, version)) return;
    recorder.current = null;
    setPhase('transcribing');
    const controller = new AbortController();
    request.current = controller;
    try {
      const audio = await encodeVoiceRecording(samples, sampleRate);
      if (!isCurrent(token, version)) return;
      const text = await transcribeSpeech(sapienId, audio, controller.signal);
      if (!isCurrent(token, version)) return;
      if (text) {
        onTranscript(text);
        setNotice('Added to your draft. Review it before sending.');
      } else {
        setNotice('No speech was recognised. Try again or type your message.');
      }
      busy.current = false;
      request.current = null;
      setPhase('idle');
    } catch (error) {
      fail(token, version, (error as ApiError).message || 'Could not transcribe the recording. Try again or type your message.');
    }
  }

  async function start() {
    if (!sapienId || !available || !enabled || retrySeconds || busy.current) return;
    busy.current = true;
    const token = ++attempt.current;
    const version = resourceSession.version;
    setNotice('');
    setSeconds(0);
    setPhase('starting');
    const capture = new VoiceRecorder(maxSeconds,
      (samples, rate) => { void complete(samples, rate, token, version); },
      () => fail(token, version, 'Recording stopped unexpectedly. Try again or type your message.'));
    recorder.current = capture;
    try {
      await capture.start();
      if (!isCurrent(token, version)) return;
      startingAt.current = performance.now();
      setPhase('recording');
    } catch (error) {
      const denied = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name);
      fail(token, version, denied ? 'Allow microphone access in your browser to use voice input. You can still type.'
        : 'Could not open the microphone. Check that it is connected and not in use.');
    }
  }

  return { available, phase, seconds, maxSeconds, retrySeconds, notice,
    busy: phase !== 'idle', start, stop, cancel };
}
