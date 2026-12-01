import type { PcmSignal } from '../dsp/pcm';

export type PlaybackPosition = () => number | null;

export async function playPcm(
  pcm: PcmSignal,
  signal: AbortSignal,
  onStart: (position: PlaybackPosition) => void,
) {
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
      let active = true;
      finish = () => {
        active = false;
        resolve();
      };
      node.onended = finish;
      const started = context.currentTime;
      node.start(started);
      onStart(() => {
        if (!active || signal.aborted) return null;
        const timestamp = context.getOutputTimestamp?.();
        const outputTime = timestamp?.contextTime ?? NaN;
        const outputMeasuredAt = timestamp?.performanceTime ?? NaN;
        // Prefer the output clock while the context is actively rendering.
        const position =
          context.state === 'running' &&
          Number.isFinite(outputTime) &&
          Number.isFinite(outputMeasuredAt) &&
          outputMeasuredAt > 0
            ? Math.min(
                context.currentTime,
                outputTime +
                  Math.max(0, performance.now() - outputMeasuredAt) / 1000,
              )
            : context.currentTime;
        return Math.max(0, Math.min(pcm.duration, position - started));
      });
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
