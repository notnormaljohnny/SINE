import { useEffect, useRef, useState } from 'react';
import {
  captureMicrophone,
  decodeMicrophone,
  openMicrophone,
} from '../../audio/microphone';
import { createLiveWaveform } from '../../audio/liveWaveform';
import { playPcm } from '../../audio/playback';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';

type RecorderState =
  | { status: 'idle' | 'requesting-permission' | 'processing' }
  | { status: 'recording'; remaining: number; analyser?: AnalyserNode }
  | { status: 'ready' | 'playing'; pcm: PcmSignal }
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

    const live = createLiveWaveform();
    function cleanup() {
      clearTimers();
      live?.close();
    }

    signal.addEventListener('abort', cleanup, { once: true });

    try {
      const stream = await openMicrophone(signal);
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
      await playPcm(pcm, controller.signal);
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
