import type { PcmSignal } from '../dsp/pcm';

export type PlaybackPosition = () => number | null;
export interface PlaybackSession {
  position: PlaybackPosition;
  seek: (seconds: number) => void;
}

export async function playPcm(
  pcm: PcmSignal,
  signal: AbortSignal,
  initialOffset: () => number,
  onStart: (session: PlaybackSession) => void,
) {
  signal.throwIfAborted();
  const context = new AudioContext();
  let source: AudioBufferSourceNode | undefined;
  let finish: (() => void) | undefined;
  let closed = false;

  function disconnect(stop: boolean) {
    const node = source;
    if (!node) return;
    source = undefined;
    node.onended = null;
    if (stop) node.stop();
    node.disconnect();
  }

  function close() {
    if (closed) return;
    closed = true;
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  }

  function onAbort() {
    disconnect(true);
    finish?.();
    close();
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

    await new Promise<void>((resolve, reject) => {
      let started = 0;
      let offset = 0;
      finish = resolve;

      function seek(seconds: number) {
        disconnect(true);
        offset = seconds;
        if (offset >= pcm.duration) {
          resolve();
          return;
        }

        try {
          const node = context.createBufferSource();
          source = node;
          node.buffer = buffer;
          node.connect(context.destination);
          node.onended = () => {
            if (source !== node) return;
            disconnect(false);
            resolve();
          };
          started = context.currentTime;
          node.start(started, offset);
        } catch (error) {
          disconnect(false);
          reject(error);
        }
      }

      function position() {
        if (!source || signal.aborted) return null;
        const timestamp = context.getOutputTimestamp?.();
        const outputTime = timestamp?.contextTime ?? NaN;
        const measuredAt = timestamp?.performanceTime ?? NaN;
        const now = context.currentTime;
        const audioTime =
          context.state === 'running' &&
          Number.isFinite(outputTime) &&
          Number.isFinite(measuredAt) &&
          measuredAt > 0
            ? Math.min(
                now,
                outputTime + Math.max(0, performance.now() - measuredAt) / 1000,
              )
            : now;
        return Math.max(
          offset,
          Math.min(pcm.duration, offset + audioTime - started),
        );
      }

      seek(initialOffset());
      if (source) onStart({ position, seek });
    });
  } finally {
    signal.removeEventListener('abort', onAbort);
    disconnect(false);
    close();
  }
}
