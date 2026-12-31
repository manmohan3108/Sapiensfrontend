import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigationMemory } from '../components/navigation/NavigationState';
import { authSession, resourceSession } from '../core/auth/authSession';
import { useRateLimitCountdown } from '../core/api/rateLimits';
import { VoiceRecorder, encodeVoiceRecording } from '../core/audio/voiceRecorder';
import { getSpeechAvailability, transcribeSpeech } from '../core/services/speechService';
import type { ApiError } from '../types/apiTypes';

type Phase = 'idle' | 'starting' | 'recording' | 'transcribing';
const CHECKING_AVAILABILITY = 'Checking voice input…';

function browserVoiceIssue(): string | null {
  if (!window.isSecureContext) return 'Voice input needs HTTPS. Open this site using a secure address.';
  const missing = [
    ['microphone access', !!navigator.mediaDevices?.getUserMedia],
    ['AudioContext', !!window.AudioContext],
    ['AudioWorkletNode', !!window.AudioWorkletNode],
    ['OfflineAudioContext', !!window.OfflineAudioContext],
    ['AbortSignal.any', typeof AbortSignal.any === 'function'],
    ['AbortSignal.timeout', typeof AbortSignal.timeout === 'function'],
  ].filter(([, supported]) => !supported).map(([name]) => name);
  return missing.length
    ? `This browser is missing voice input support (${missing.join(', ')}). Check browser restrictions or update your device software.`
    : null;
}

function availabilityFailure(error: unknown): string {
  const status = (error as ApiError | null)?.status;
  const detail = typeof status === 'number' ? ` (HTTP ${status})` : '';
  return `Could not check voice availability${detail}. Reload the page to retry.`;
}

export function useVoiceInput(
  sapienId: string | undefined, scope: string, enabled: boolean, onTranscript: (text: string) => void, speechEndpoint?: string,
) {
  const [availabilityIssue, setAvailabilityIssue] = useState<string | null>(CHECKING_AVAILABILITY);
  const [showAvailabilityIssue, setShowAvailabilityIssue] = useState(false);
  const [maxSeconds, setMaxSeconds] = useState(30);
  const [phase, setPhase] = useState<Phase>('idle');
  const { chatDrafts } = useNavigationMemory();
  useLayoutEffect(() => {
    if (phase === 'idle') return;
    chatDrafts.activeDictation.add(scope);
    return () => { chatDrafts.activeDictation.delete(scope); };
  }, [chatDrafts, scope, phase]);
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
    setShowAvailabilityIssue(false);
    setSeconds(0);
  }, [dispose]);

  useLayoutEffect(() => {
    cancel();
    setAvailabilityIssue(CHECKING_AVAILABILITY);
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
    if (!sapienId || !enabled) return;
    const browserIssue = browserVoiceIssue();
    if (browserIssue) { setAvailabilityIssue(browserIssue); return; }
    const controller = new AbortController();
    void getSpeechAvailability(sapienId, controller.signal, speechEndpoint).then(config => {
      if (controller.signal.aborted) return;
      if (config.available === true && Number.isFinite(config.max_duration_seconds) && config.max_duration_seconds > 0) {
        setMaxSeconds(Math.min(30, config.max_duration_seconds));
        setAvailabilityIssue(null);
      } else {
        setAvailabilityIssue(config.available === false
          ? 'Voice input is not enabled on the server. Ask your administrator to check speech configuration.'
          : 'The server returned unreadable voice settings. Reload the page to retry.');
      }
    }).catch(error => {
      if (!controller.signal.aborted) setAvailabilityIssue(availabilityFailure(error));
    });
    return () => controller.abort();
  }, [sapienId, scope, enabled, speechEndpoint]);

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
      const text = await transcribeSpeech(sapienId, audio, controller.signal, speechEndpoint);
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
    if (!sapienId || !enabled || retrySeconds || busy.current) return;
    if (availabilityIssue !== null) { setShowAvailabilityIssue(true); return; }
    setShowAvailabilityIssue(false);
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

  return { phase, seconds, maxSeconds, retrySeconds,
    notice: showAvailabilityIssue ? (availabilityIssue ?? 'Voice input is ready. Tap the microphone to record.') : notice,
    busy: phase !== 'idle', start, stop, cancel };
}
