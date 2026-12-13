const OUTPUT_RATE = 16_000;
const STOP_TIMEOUT_MS = 5_000;

/** Owns one temporary microphone session, including permission that resolves after cancellation. */
export class VoiceRecorder {
  private context?: AudioContext;
  private stream?: MediaStream;
  private node?: AudioWorkletNode;
  private cancelled = false;
  private stopTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly maxSeconds: number,
    private readonly onComplete: (samples: Float32Array, sampleRate: number) => void,
    private readonly onError: () => void,
  ) {}

  async start(): Promise<void> {
    const context = new AudioContext();
    this.context = context;
    context.onstatechange = () => {
      const state = String(context.state);
      // Initial suspension is normal; losing audio during capture is not.
      if (state === 'interrupted' || state === 'closed' || (state === 'suspended' && this.node)) this.fail();
    };
    // Resume in the click gesture, before waiting for permission.
    const resumed = context.resume();
    // Attach rejection handling immediately, including when permission remains open.
    void resumed.catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    if (this.cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
    this.stream = stream;
    await resumed;
    if (this.cancelled) return;
    await context.audioWorklet.addModule(new URL('./voiceRecorder.worklet.js?no-inline', import.meta.url).href);
    if (this.cancelled) return;
    if (context.state !== 'running') { this.fail(); return; }
    const node = new AudioWorkletNode(context, 'voice-recorder', {
      channelCount: 1, channelCountMode: 'explicit',
      processorOptions: { maxSeconds: this.maxSeconds },
    });
    this.node = node;
    node.port.onmessage = (event: MessageEvent<{ samples: ArrayBuffer; sampleRate: number }>) => {
      if (this.cancelled) return;
      this.cancel();
      this.onComplete(new Float32Array(event.data.samples), event.data.sampleRate);
    };
    node.onprocessorerror = () => this.fail();
    stream.getAudioTracks().forEach(track => {
      track.onended = () => this.fail();
    });
    context.createMediaStreamSource(stream).connect(node);
    node.connect(context.destination);
  }

  stop(): void {
    if (this.cancelled || this.stopTimer !== undefined) return;
    if (!this.node || this.context?.state !== 'running') { this.fail(); return; }
    // A stalled worklet must not leave the composer waiting before the HTTP timeout starts.
    this.stopTimer = setTimeout(() => this.fail(), STOP_TIMEOUT_MS);
    this.node.port.postMessage('finish');
  }

  private fail(): void {
    if (this.cancelled) return;
    this.cancel();
    this.onError();
  }

  cancel(): void {
    this.cancelled = true;
    clearTimeout(this.stopTimer);
    this.stopTimer = undefined;
    if (this.context) this.context.onstatechange = null;
    this.stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    this.node?.disconnect();
    this.node?.port.close();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.stream = undefined;
    this.node = undefined;
    this.context = undefined;
  }
}

/** Browser resampling keeps the backend format portable without a server audio decoder. */
export async function encodeVoiceRecording(samples: Float32Array, sampleRate: number): Promise<Blob> {
  const frames = Math.floor(samples.length * OUTPUT_RATE / sampleRate);
  if (!frames) throw new Error('No audio was captured. Please record again.');
  const rendering = new OfflineAudioContext(1, frames, OUTPUT_RATE);
  const input = rendering.createBuffer(1, samples.length, sampleRate);
  input.getChannelData(0).set(samples);
  const source = rendering.createBufferSource();
  source.buffer = input;
  source.connect(rendering.destination);
  source.start();
  const audio = (await rendering.startRendering()).getChannelData(0);
  const buffer = new ArrayBuffer(44 + audio.length * 2);
  const view = new DataView(buffer);
  function label(offset: number, value: string) {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  }
  label(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true);
  label(8, 'WAVE'); label(12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, OUTPUT_RATE, true); view.setUint32(28, OUTPUT_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  label(36, 'data'); view.setUint32(40, audio.length * 2, true);
  for (let index = 0; index < audio.length; index++) {
    const sample = Math.max(-1, Math.min(1, audio[index]));
    view.setInt16(44 + index * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}
