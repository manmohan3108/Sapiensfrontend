/* Runs on the audio thread so the recording stays bounded even if UI timers stall. */
class VoiceRecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.samples = new Float32Array(Math.floor(sampleRate * options.processorOptions.maxSeconds));
    this.length = 0;
    this.finished = false;
    this.port.onmessage = () => this.finish();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const samples = this.samples.slice(0, this.length);
    this.samples = null;
    this.port.postMessage({ samples: samples.buffer, sampleRate }, [samples.buffer]);
  }

  process(inputs) {
    if (this.finished) return false;
    const channel = inputs[0]?.[0];
    if (channel) {
      const count = Math.min(channel.length, this.samples.length - this.length);
      this.samples.set(channel.subarray(0, count), this.length);
      this.length += count;
      if (this.length === this.samples.length) this.finish();
    }
    // Leave output silent: never play the microphone back to the user.
    return !this.finished;
  }
}

registerProcessor('voice-recorder', VoiceRecorderProcessor);
