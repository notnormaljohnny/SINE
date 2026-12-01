import { useEffect, useRef, useState } from 'react';
import {
  captureMicrophone,
  decodeMicrophone,
  openMicrophone,
} from '../../audio/microphone';
import { createLiveWaveform } from '../../audio/liveWaveform';
import {
  PcmInitializationError,
  preparePcmCapture,
  type PcmPreview,
} from '../../audio/pcmCapture';
import { playPcm, type PlaybackPosition } from '../../audio/playback';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';

type RecorderState =
  | { status: 'idle' | 'requesting-permission' | 'initializing' | 'processing' }
  | {
      status: 'recording';
      remaining: number;
      analyser?: AnalyserNode;
      preview?: PcmPreview;
    }
  | { status: 'ready'; pcm: PcmSignal }
  | { status: 'playing'; pcm: PcmSignal; position?: PlaybackPosition }
  | { status: 'error'; message: string; pcm?: PcmSignal };

export function useRecorder() {
  const [state, setState] = useState<RecorderState>({ status: 'idle' });
  const operation = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);

  function cancel() {
    const active = operation.current;
    operation.current = null;
    stopCapture.current = null;
    active?.abort();
  }

  useEffect(() => cancel, []);

  async function record() {
    if (operation.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    operation.current = controller;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let clock: ReturnType<typeof setInterval> | undefined;
    setState({ status: 'requesting-permission' });

    function clearTimers() {
      clearTimeout(limit);
      clearInterval(clock);
    }

    let direct: ReturnType<typeof preparePcmCapture>;
    let live: ReturnType<typeof createLiveWaveform>;
    let ownedStream: MediaStream | undefined;
    function cleanup() {
      clearTimers();
      for (const track of ownedStream?.getTracks() ?? []) track.stop();
      ownedStream = undefined;
      live?.close();
      direct?.close();
    }

    signal.addEventListener('abort', cleanup, { once: true });

    try {
      direct = preparePcmCapture();
      if (!direct) live = createLiveWaveform();
      const stream = await openMicrophone(signal, !!direct);
      ownedStream = stream;
      signal.throwIfAborted();
      setState({ status: 'initializing' });

      if (direct) {
        const capture = direct.capture(stream, signal, (preview) => {
          const updateClock = () =>
            setState({
              status: 'recording',
              remaining: Math.max(
                0,
                MAX_RECORDING_SECONDS -
                  Math.floor((preview.frameCount * 10) / preview.sampleRate) /
                    10,
              ),
              preview,
            });
          stopCapture.current = () => {
            stopCapture.current = null;
            clearTimers();
            setState({ status: 'processing' });
            capture.stop();
          };
          updateClock();
          clock = setInterval(updateClock, 100);
        });
        try {
          const pcm = await capture.result;
          if (!signal.aborted) setState({ status: 'ready', pcm });
          return;
        } catch (error) {
          if (!(error instanceof PcmInitializationError) || signal.aborted)
            throw error;
          await direct.close();
          signal.throwIfAborted();
          if (typeof MediaRecorder !== 'function') {
            throw new Error(
              'Přímý záznam zvuku se nepodařilo spustit a prohlížeč nepodporuje MediaRecorder. Zkuste jiný prohlížeč.',
              { cause: error },
            );
          }
          live = createLiveWaveform();
        }
      }
      // MediaRecorder owns the stream from here, including on setup failure.
      ownedStream = undefined;
      const capture = captureMicrophone(stream, signal, () => {
        const started = performance.now();
        const duration = MAX_RECORDING_SECONDS * 1000;
        const analyser = live?.connect(stream);
        const update = (remaining: number) =>
          setState({ status: 'recording', remaining, analyser });

        stopCapture.current = () => {
          stopCapture.current = null;
          cleanup();
          setState({ status: 'processing' });
          capture.stop();
        };

        update(MAX_RECORDING_SECONDS);
        clock = setInterval(() => {
          update(Math.max(0, duration - (performance.now() - started)) / 1000);
        }, 100);
        limit = setTimeout(() => stopCapture.current?.(), duration);
      });
      const blob = await capture.result;
      const pcm = await decodeMicrophone(blob, signal);
      if (!signal.aborted) setState({ status: 'ready', pcm });
    } catch (error) {
      if (!signal.aborted) {
        setState({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Nahrávání selhalo. Zkuste znovu.',
        });
      }
    } finally {
      cleanup();
      signal.removeEventListener('abort', cleanup);
      if (operation.current === controller) {
        operation.current = null;
        stopCapture.current = null;
      }
    }
  }

  async function play() {
    if (operation.current || !('pcm' in state) || !state.pcm) return;
    const { pcm } = state;
    const controller = new AbortController();
    operation.current = controller;
    setState({ status: 'playing', pcm });
    try {
      await playPcm(pcm, controller.signal, (position) => {
        setState({ status: 'playing', pcm, position });
      });
      if (!controller.signal.aborted) setState({ status: 'ready', pcm });
    } catch {
      if (!controller.signal.aborted) {
        setState({
          status: 'error',
          pcm,
          message:
            'Přehrávání selhalo. Zkontrolujte zvukový výstup a zkuste přehrát znovu.',
        });
      }
    } finally {
      if (operation.current === controller) operation.current = null;
    }
  }

  function stopPlayback() {
    if (state.status !== 'playing') return;
    cancel();
    setState({ status: 'ready', pcm: state.pcm });
  }

  function reset() {
    cancel();
    setState({ status: 'idle' });
  }

  return {
    state,
    record,
    stopRecording: () => stopCapture.current?.(),
    play,
    stopPlayback,
    reset,
  };
}
