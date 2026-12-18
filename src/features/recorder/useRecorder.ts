import { useEffect, useEffectEvent, useRef, useState } from 'react';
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
import { playPcm, type PlaybackSession } from '../../audio/playback';
import { DEFAULT_EQ, type EqSettings } from '../../dsp/equalizer';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';
import type { RecordingStorage } from '../../storage/recordings';

type RecorderState =
  | { status: 'idle' | 'requesting-permission' | 'initializing' | 'processing' }
  | {
      status: 'recording';
      remaining: number;
      analyser?: AnalyserNode;
      preview?: PcmPreview;
    }
  | { status: 'ready' | 'paused' | 'playing'; pcm: PcmSignal }
  | { status: 'error'; message: string; pcm?: PcmSignal };

export function useRecorder(storage: RecordingStorage) {
  const [state, setState] = useState<RecorderState>({ status: 'idle' });
  const [offset, setOffset] = useState(0);
  const positionRef = useRef(0);
  const session = useRef<PlaybackSession | null>(null);
  const [playback, setPlayback] = useState<PlaybackSession | null>(null);
  const eqRef = useRef(DEFAULT_EQ);
  const operation = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);

  const lastRecording = useRef<PcmSignal>(undefined);
  const revision = useRef(0);
  const [storageState, setStorageState] = useState<
    | 'loading'
    | 'pending'
    | 'ready'
    | 'load-error'
    | 'save-error'
    | 'delete-error'
  >('loading');

  useEffect(() => {
    let obsolete = false;
    const version = revision.current;
    void storage.load().then(
      (pcm) => {
        if (obsolete || version !== revision.current) return;
        lastRecording.current = pcm;
        setState((current) =>
          pcm && current.status === 'idle' ? { status: 'ready', pcm } : current,
        );
        setStorageState('ready');
      },
      () => {
        if (!obsolete && version === revision.current)
          setStorageState('load-error');
      },
    );
    return () => {
      obsolete = true;
    };
  }, [storage]);

  function persist(pcm?: PcmSignal) {
    const version = ++revision.current;
    setStorageState('pending');
    const write = pcm ? storage.save(pcm) : storage.remove();
    void write.then(
      () => {
        if (version === revision.current) setStorageState('ready');
      },
      () => {
        if (version === revision.current)
          setStorageState(pcm ? 'save-error' : 'delete-error');
      },
    );
  }

  function publish(pcm: PcmSignal) {
    lastRecording.current = pcm;
    setState({ status: 'ready', pcm });
    persist(pcm);
  }

  function cancel() {
    const active = operation.current;
    operation.current = null;
    stopCapture.current = null;
    session.current = null;
    active?.abort();
  }

  useEffect(() => cancel, []);

  const stopInBackground = useEffectEvent(() => {
    if (state.status === 'playing') pause();
    else if (operation.current) reset();
  });
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopInBackground();
    };
    const onPageHide = () => stopInBackground();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  async function record() {
    if (operation.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    operation.current = controller;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let clock: ReturnType<typeof setInterval> | undefined;
    updateOffset(0);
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
          if (!signal.aborted) publish(pcm);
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
      if (!signal.aborted) publish(pcm);
    } catch (error) {
      if (!signal.aborted) {
        setState({
          status: 'error',
          pcm: lastRecording.current,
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

  function updateOffset(seconds: number) {
    positionRef.current = seconds;
    setOffset(seconds);
  }

  function seek(seconds: number) {
    if (!('pcm' in state) || !state.pcm || !Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(state.pcm.duration, seconds));
    updateOffset(target);
    session.current?.seek(target);
  }

  async function play() {
    if (operation.current || !('pcm' in state) || !state.pcm) return;
    const { pcm } = state;
    if (positionRef.current >= pcm.duration) updateOffset(0);
    const controller = new AbortController();
    operation.current = controller;
    setState({ status: 'playing', pcm });
    try {
      await playPcm(
        pcm,
        controller.signal,
        () => positionRef.current,
        (next) => {
          session.current = next;
          setPlayback(next);
        },
        undefined,
        () => eqRef.current,
      );
      if (!controller.signal.aborted) {
        updateOffset(pcm.duration);
        setState({ status: 'ready', pcm });
      }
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
      if (operation.current === controller) {
        operation.current = null;
        session.current = null;
        setPlayback(null);
      }
    }
  }

  function stopPlayback() {
    if (state.status !== 'playing' && state.status !== 'paused') return;
    cancel();
    setPlayback(null);
    updateOffset(0);
    setState({ status: 'ready', pcm: state.pcm });
  }

  function pause() {
    if (state.status !== 'playing') return;
    const seconds = session.current?.position() ?? positionRef.current;
    cancel();
    setPlayback(null);
    updateOffset(seconds);
    setState({ status: 'paused', pcm: state.pcm });
  }

  function reset() {
    cancel();
    setPlayback(null);
    updateOffset(0);
    const pcm = lastRecording.current;
    setState(pcm ? { status: 'ready', pcm } : { status: 'idle' });
  }

  function removeRecording() {
    lastRecording.current = undefined;
    reset();
    persist();
  }

  function setEqualizer(settings: EqSettings) {
    eqRef.current = settings;
    session.current?.setEqualizer?.(settings);
  }

  return {
    setEqualizer,
    taps: playback?.taps,
    storageState,
    removeRecording,
    retryStorage: () => persist(lastRecording.current),
    state,
    record,
    stopRecording: () => stopCapture.current?.(),
    play,
    pause,
    seek,
    offset,
    position: playback?.position,
    stopPlayback,
    reset,
  };
}
