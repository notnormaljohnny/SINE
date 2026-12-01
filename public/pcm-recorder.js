/* global AudioWorkletProcessor, registerProcessor */
class PcmRecorder extends AudioWorkletProcessor {
  constructor({ processorOptions: { limit, batchSize } }) {
    super();
    this.remaining = limit;
    this.batch = new Float32Array(batchSize);
    this.used = 0;
    this.finished = false;
    this.port.onmessage = () => this.finish();
  }

  flush() {
    if (!this.used) return;
    const samples = this.batch.slice(0, this.used);
    this.port.postMessage(samples, [samples.buffer]);
    this.used = 0;
  }

  finish() {
    if (this.finished) return;
    this.flush();
    this.finished = true;
    this.port.postMessage('done');
  }

  process(inputs) {
    if (this.finished) return false;
    const channels = inputs[0];
    const count = Math.min(channels[0]?.length ?? 0, this.remaining);
    for (let frame = 0; frame < count; frame++) {
      let sum = 0;
      for (const channel of channels) sum += channel[frame];
      this.batch[this.used++] = sum / channels.length;
      if (this.used === this.batch.length) this.flush();
    }
    this.remaining -= count;
    if (this.remaining === 0) this.finish();
    // Output buffers stay silent. The graph connection only drives processing.
    return !this.finished;
  }
}

registerProcessor('sine-pcm-recorder', PcmRecorder);
