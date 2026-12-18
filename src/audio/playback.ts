import { peakAmplitude, type EqSettings } from '../dsp/equalizer';
import {
  createPlaybackEqualizer,
  type EqualizerTaps,
} from './playbackEqualizer';
import type { PcmSignal } from '../dsp/pcm';

export type PlaybackPosition = () => number | null;
export interface PlaybackSession {
  position: PlaybackPosition;
  seek: (seconds: number) => void;
  setLoop: (enabled: boolean) => void;
  setEqualizer?: (settings: EqSettings) => void;
  taps?: EqualizerTaps;
}

export async function playPcm(
  pcm: PcmSignal,
  signal: AbortSignal,
  initialOffset: () => number,
  onStart: (session: PlaybackSession) => void,
  preview?: { loop: boolean; gain: number },
  readEqualizer?: () => EqSettings,
) {
  signal.throwIfAborted();
  // Use the source rate for both measured FFTs and the plotted filter response.
  const context =
    readEqualizer && pcm.sampleRate >= 8000 && pcm.sampleRate <= 96000
      ? new AudioContext({ sampleRate: pcm.sampleRate })
      : new AudioContext();
  let equalizer: ReturnType<typeof createPlaybackEqualizer> | undefined;
  let source: AudioBufferSourceNode | undefined;
  let finish: (() => void) | undefined;
  let closed = false;
  let rejectInterrupted: (() => void) | undefined;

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
    equalizer?.close();
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  }

  function onAbort() {
    disconnect(true);
    finish?.();
    close();
  }

  function onStateChange() {
    if (!closed && context.state !== 'running') rejectInterrupted?.();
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
    pcm.channels.forEach((samples, index) => {
      const output = buffer.getChannelData(index);
      output.set(samples);
      if (!preview) return;
      // Taper only the playback copy, for at most 0.5 ms at each boundary.
      const last = samples.length - 1;
      const fade = Math.min(
        Math.round(pcm.sampleRate * 0.0005),
        Math.floor(last / 2),
      );
      for (let frame = 0; frame <= last; frame++) {
        const edge =
          fade > 0 ? Math.min(1, frame / fade, (last - frame) / fade) : 1;
        output[frame] *= preview.gain * edge;
      }
    });

    await new Promise<void>((resolve, reject) => {
      rejectInterrupted = () => reject(new Error('AudioContext byl přerušen.'));
      context.addEventListener?.('statechange', onStateChange);
      let started = 0;
      let settings = readEqualizer?.();
      const supportedRate = context.sampleRate === pcm.sampleRate;
      const inputPeak = settings ? peakAmplitude(pcm.channels[0]) : 0;
      let offset = 0;
      finish = resolve;
      let loop = preview?.loop ?? false;

      function setLoop(enabled: boolean) {
        loop = enabled;
        if (source) source.loop = enabled;
      }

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
          if (preview || loop) node.loop = loop;
          equalizer?.close();
          equalizer =
            settings && supportedRate
              ? createPlaybackEqualizer(context, settings, inputPeak)
              : undefined;
          node.connect(equalizer?.input ?? context.destination);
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
      if (source)
        onStart({
          position,
          seek,
          setLoop,
          setEqualizer(next) {
            settings = next;
            equalizer?.update(next);
          },
          taps: equalizer && {
            sampleRate: context.sampleRate,
            read: (original, filtered) =>
              equalizer?.taps.read(original, filtered),
          },
        });
    });
  } finally {
    signal.removeEventListener('abort', onAbort);
    context.removeEventListener?.('statechange', onStateChange);
    disconnect(true);
    close();
  }
}
