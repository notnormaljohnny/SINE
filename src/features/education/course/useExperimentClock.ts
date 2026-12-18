import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { advancePhase } from '../physics/waveModel';

export function useExperimentClock(
  active: boolean,
  slowdown: number,
  paint: (phase: number) => void,
) {
  const phase = useRef(0);
  const [snapshot, setSnapshot] = useState(0);
  const [running, setRunning] = useState(false);
  const draw = useEffectEvent(() => paint(phase.current));

  useEffect(() => {
    if (!active) return;
    let frame: number | undefined;
    let last: number | undefined;
    const stop = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      last = undefined;
    };
    function tick(time: number) {
      if (last !== undefined)
        phase.current = advancePhase(
          phase.current,
          Math.min(50, time - last),
          1,
          slowdown,
        );
      last = time;
      draw();
      frame = requestAnimationFrame(tick);
    }
    function syncVisibility() {
      stop();
      if (document.hidden) return;
      draw();
      if (running) frame = requestAnimationFrame(tick);
    }
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [active, running, slowdown]);

  function move(value: number) {
    setRunning(false);
    phase.current = value;
    setSnapshot(value);
    paint(value);
  }

  return {
    phase,
    snapshot,
    running,
    move,
    toggle() {
      if (running) setSnapshot(phase.current);
      setRunning(!running);
    },
  };
}

export type ExperimentClock = ReturnType<typeof useExperimentClock>;
