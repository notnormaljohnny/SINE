import type { PcmSignal } from '../dsp/pcm';

export async function playPcm(pcm: PcmSignal, signal: AbortSignal) {
  signal.throwIfAborted();
  const context = new AudioContext();
  let source: AudioBufferSourceNode | undefined;
  let finish: (() => void) | undefined;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  }

  function onAbort() {
    if (source) {
      source.stop();
      finish?.();
    } else {
      close();
    }
  }

  signal.addEventListener('abort', onAbort, { once: true });
  try {
    await context.resume();
    signal.throwIfAborted();
    if (context.state !== 'running')
      throw new Error('AudioContext není aktivní.');

    const buffer = context.createBuffer(
      pcm.channelCount,
      pcm.frameCount,
      pcm.sampleRate,
    );
    pcm.channels.forEach((samples, index) =>
      buffer.getChannelData(index).set(samples),
    );
    const node = context.createBufferSource();
    source = node;
    node.buffer = buffer;
    node.connect(context.destination);

    await new Promise<void>((resolve) => {
      finish = resolve;
      node.onended = () => resolve();
      node.start();
    });
  } finally {
    signal.removeEventListener('abort', onAbort);
    if (source) {
      source.onended = null;
      source.disconnect();
    }
    close();
  }
}
