import { useEffect, useRef, useState } from 'react';
import { playPcm, type PlaybackSession } from '../../audio/playback';
import { monoPcm } from '../../dsp/pcm';

export type PreviewKind = 'original' | 'sum';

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

  function stop() {
    const previous = operation.current;
    operation.current = null;
    previous?.controller.abort();
    setActive(null);
    setError(false);
  }

  async function play(
    kind: PreviewKind,
    samples: Float32Array,
    sampleRate: number,
    loop: boolean,
    gain: number,
  ) {
    stop();
    const controller = new AbortController();
    const current: NonNullable<typeof operation.current> = {
      kind,
      controller,
      loop,
    };
    operation.current = current;
    setActive(kind);
    try {
      await playPcm(
        monoPcm(samples, sampleRate),
        controller.signal,
        () => 0,
        (session) => {
          current.session = session;
          session.setLoop(current.loop);
        },
        { loop, gain },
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
