import { MAX_RECORDING_SECONDS, monoPcm, type PcmSignal } from '../dsp/pcm';

export interface PcmPreview {
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly frameCount: number;
}

export function preparePcmCapture() {
  if (
    typeof AudioWorkletNode !== 'function' ||
    typeof AudioContext !== 'function'
  )
    return;
  const context = new AudioContext();
  if (!context.audioWorklet) {
    void context.close().catch(() => undefined);
    return;
  }
  // Request activation in the original click, before the permissions prompt.
  const resumed = context.resume().then(
    () => true,
    () => false,
  );
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    void context.close().catch(() => undefined);
  }

  function capture(stream: MediaStream, signal: AbortSignal) {
    const tracks = stream.getTracks();
    const sampleRate = context.sampleRate;
    const limit = Math.floor(MAX_RECORDING_SECONDS * sampleRate);
    const samples = new Float32Array(limit);
    let used = 0;
    const preview: PcmPreview = {
      samples,
      sampleRate,
      get frameCount() {
        return used;
      },
    };
    let input: MediaStreamAudioSourceNode | undefined;
    let node: AudioWorkletNode | undefined;
    let watchdog: ReturnType<typeof setTimeout>;
    let stopRequested = false;
    let cleanupListeners = () => {};
    const result = new Promise<PcmSignal>((resolve, reject) => {
      const fail = () =>
        reject(
          new Error(
            'Záznam PCM se nepodařilo dokončit. Zkontrolujte mikrofon a zkuste znovu.',
          ),
        );

      function timeout() {
        clearTimeout(watchdog);
        watchdog = setTimeout(fail, 4000);
      }

      function abort() {
        reject(signal.reason);
      }

      signal.addEventListener('abort', abort, { once: true });
      for (const track of tracks) track.addEventListener('ended', fail);
      timeout();

      async function start() {
        signal.throwIfAborted();
        if (
          !tracks.length ||
          tracks.some((track) => track.readyState === 'ended')
        )
          throw new Error();
        await context.audioWorklet.addModule(
          `${import.meta.env.BASE_URL}pcm-recorder.js`,
        );
        if (!(await resumed) || context.state !== 'running' || closed)
          throw new Error();
        signal.throwIfAborted();

        input = context.createMediaStreamSource(stream);
        node = new AudioWorkletNode(context, 'sine-pcm-recorder', {
          outputChannelCount: [1],
          processorOptions: { limit, batchSize: Math.ceil(sampleRate / 100) },
        });
        node.onprocessorerror = fail;
        node.port.onmessage = ({
          data,
        }: MessageEvent<Float32Array | 'done'>) => {
          timeout();
          try {
            if (data === 'done') {
              resolve(monoPcm(samples.subarray(0, used), sampleRate));
              return;
            }
            if (
              !(data instanceof Float32Array) ||
              used + data.length > limit ||
              !data.every(Number.isFinite)
            )
              throw new Error();
            samples.set(data, used);
            used += data.length;
          } catch {
            fail();
          }
        };
        input.connect(node);
        if (stopRequested) node.port.postMessage('stop');
        node.connect(context.destination);
      }

      void start().catch(fail);
      cleanupListeners = () => {
        signal.removeEventListener('abort', abort);
        for (const track of tracks) track.removeEventListener('ended', fail);
      };
    });

    return {
      preview,
      stop: () => {
        stopRequested = true;
        node?.port.postMessage('stop');
      },
      result: result.finally(() => {
        clearTimeout(watchdog);
        cleanupListeners();
        if (node) {
          node.port.onmessage = null;
          node.port.close();
          node.onprocessorerror = null;
          node.disconnect();
        }
        input?.disconnect();
        for (const track of tracks) track.stop();
        close();
      }),
    };
  }

  return { capture, close };
}
