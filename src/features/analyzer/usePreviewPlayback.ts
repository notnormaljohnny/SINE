import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { playPcm, type PlaybackSession } from '../../audio/playback';
import type { PcmSignal } from '../../dsp/pcm';

export type PreviewKind = 'original' | 'sum' | 'synthesis';

export function usePreviewPlayback() {
  const operation = useRef<{
    kind: PreviewKind;
    controller: AbortController;
    loop: boolean;
    session?: PlaybackSession;
  } | null>(null);
  const [active, setActive] = useState<PreviewKind | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => () => operation.current?.controller.abort(), []);
  const stopInBackground = useEffectEvent(() => {
    if (operation.current) stop();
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

  function stop() {
    const previous = operation.current;
    operation.current = null;
    previous?.controller.abort();
    setActive(null);
    setError(false);
  }

  async function play(
    kind: PreviewKind,
    pcm: PcmSignal,
    options?: { loop: boolean; gain: number },
  ) {
    stop();
    const controller = new AbortController();
    const current: NonNullable<typeof operation.current> = {
      kind,
      controller,
      loop: options?.loop ?? false,
    };
    operation.current = current;
    setActive(kind);
    try {
      await playPcm(
        pcm,
        controller.signal,
        () => 0,
        (session) => {
          current.session = session;
          if (options) session.setLoop(current.loop);
        },
        options,
      );
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setActive(null);
      }
    }
  }

  function setLoop(kind: PreviewKind, enabled: boolean) {
    const current = operation.current;
    if (current?.kind !== kind) return;
    current.loop = enabled;
    current.session?.setLoop(enabled);
  }

  return { active, error, play, stop, setLoop };
}
