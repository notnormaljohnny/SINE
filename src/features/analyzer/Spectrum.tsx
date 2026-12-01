import { useEffect, useMemo, useRef } from 'react';
import type { PlaybackPosition } from '../../audio/playback';
import type { PcmSignal } from '../../dsp/pcm';
import { createSpectrumAnalyzer, FFT_SIZE } from '../../dsp/spectrum';

import {
  formatDbfs,
  formatFrequency,
  frequencyAt,
  frequencyRatio,
  MIN_DB,
  MIN_HZ,
  nearestBin,
  toDbfs,
  tooltipHorizontal,
  tooltipTop,
} from './spectrumScale';

function spectrumY(amplitude: number, height: number) {
  return Math.max(
    0.5,
    Math.min(height - 0.5, (toDbfs(amplitude) / MIN_DB) * height),
  );
}

const SMOOTHING_MS = 70;
const frequencies = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
const levelsDb = [0, -20, -40, -60, -80];
const format = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

export default function Spectrum({
  pcm,
  position,
  offset,
}: {
  pcm: PcmSignal;
  position?: PlaybackPosition;
  offset: number;
}) {
  const { channels, sampleRate } = pcm;
  const analyzer = useMemo(
    () => createSpectrumAnalyzer(channels[0], sampleRate),
    [channels, sampleRate],
  );
  const maxHz = Math.min(20_000, sampleRate / 2);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const guideRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLOutputElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  const probe = useRef<{ x: number; y: number } | { bin: number } | null>(null);
  const firstBin = analyzer ? Math.ceil(MIN_HZ / analyzer.binWidth) : 0;
  const lastBin = analyzer
    ? Math.min(FFT_SIZE / 2, Math.floor(maxHz / analyzer.binWidth))
    : 0;
  const ticks = useMemo(
    () => [
      MIN_HZ,
      ...frequencies.filter((frequency) => frequency < maxHz),
      maxHz,
    ],
    [maxHz],
  );
  const view = useMemo(() => {
    const initial = analyzer?.atFrame(0);
    if (!initial) return null;
    return { levels: initial.amplitudes.slice(), measured: initial.amplitudes };
  }, [analyzer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    const guide = guideRef.current;
    const tooltip = tooltipRef.current;
    const axis = axisRef.current;
    if (
      !canvas ||
      !context ||
      !analyzer ||
      !view ||
      !guide ||
      !tooltip ||
      !axis ||
      maxHz <= MIN_HZ
    )
      return;

    const { binWidth } = analyzer;
    const xRatios = Float64Array.from(
      { length: Math.max(0, lastBin - firstBin + 1) },
      (_, index) => frequencyRatio((firstBin + index) * binWidth, maxHz),
    );
    const gridRatios = ticks.map((frequency) =>
      frequencyRatio(frequency, maxHz),
    );
    const selected = analyzer.atFrame(offset * sampleRate);
    if (selected) view.levels.set(selected.amplitudes);
    else view.levels.fill(0);
    let frameId: number | undefined;
    let lastTimestamp: number | undefined;

    function draw(
      canvas: HTMLCanvasElement,
      context: CanvasRenderingContext2D,
      levels: Float64Array,
    ) {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      if (xRatios[0] > 0) {
        context.fillStyle = 'rgba(147, 177, 188, 0.10)';
        context.fillRect(0, 0, xRatios[0] * width, height);
      }
      context.lineWidth = ratio;
      context.strokeStyle = '#345360';
      context.beginPath();
      for (const level of levelsDb) {
        const y = Math.max(
          0.5,
          Math.min(height - 0.5, (height * level) / MIN_DB),
        );
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      for (const ratio of gridRatios) {
        const x = Math.max(0.5, Math.min(width - 0.5, width * ratio));
        context.moveTo(x, 0);
        context.lineTo(x, height);
      }
      context.stroke();

      if (!xRatios.length) return;
      const baseline = height - 0.5;
      const firstX = xRatios[0] * width;
      const lastX = xRatios[xRatios.length - 1] * width;
      context.beginPath();
      let previousX = firstX;
      let previousY = spectrumY(levels[firstBin], height);
      context.moveTo(previousX, previousY);
      for (let index = 1; index < xRatios.length; index++) {
        const bin = firstBin + index;
        const x = xRatios[index] * width;
        const y = spectrumY(levels[bin], height);
        if (bin * binWidth <= 120) {
          // Ordered control points keep the segment between its two measured levels.
          const third = (x - previousX) / 3;
          context.bezierCurveTo(
            previousX + third,
            previousY,
            x - third,
            y,
            x,
            y,
          );
        } else {
          context.lineTo(x, y);
        }
        previousX = x;
        previousY = y;
      }
      context.strokeStyle = '#8ceadc';
      context.stroke();
      context.lineTo(lastX, baseline);
      context.lineTo(firstX, baseline);
      context.closePath();
      context.fillStyle = 'rgba(95, 220, 202, 0.20)';
      context.fill();

      // Values clipped by the vertical viewport are marked above the curve.
      context.fillStyle = '#f5cd7a';
      for (let index = 0; index < xRatios.length; index++) {
        if (levels[firstBin + index] <= 1) continue;
        const x = Math.max(0, Math.min(width - 1, xRatios[index] * width));
        context.fillRect(x, 0, ratio, 4 * ratio);
      }
    }

    function updateProbe() {
      if (!tooltip || !canvas || !guide || !view) return;
      const point = probe.current;
      if (point === null || firstBin > lastBin) {
        guide.hidden = true;
        tooltip.hidden = true;
        return;
      }
      const pointerHz = 'x' in point ? frequencyAt(point.x, maxHz) : null;
      const bin =
        'bin' in point
          ? point.bin
          : nearestBin(pointerHz ?? MIN_HZ, binWidth, firstBin, lastBin);
      const measured = view.measured[bin];
      const range = measured > 1 ? ' (nad rozsahem grafu)' : '';
      const valueText = `FFT bin ${bin} (${formatFrequency(bin * binWidth, binWidth)}) · ${formatDbfs(measured)} okamžitě${range}`;
      const cursor =
        pointerHz === null
          ? ''
          : `Kurzor ${formatFrequency(pointerHz, binWidth)} · `;
      const text = `${cursor}${valueText}${position ? ' · křivka vyhlazená' : ''}`;
      if (tooltip.textContent !== text) tooltip.textContent = text;
      if (canvas.getAttribute('aria-valuenow') !== String(bin))
        canvas.setAttribute('aria-valuenow', String(bin));
      if (canvas.getAttribute('aria-valuetext') !== valueText)
        canvas.setAttribute('aria-valuetext', valueText);
      const x = xRatios[bin - firstBin];
      const y = spectrumY(view.levels[bin], canvas.height) / canvas.height;
      guide.style.left = `${x * 100}%`;
      guide.style.top = `${y * 100}%`;
      guide.hidden = false;
      tooltip.hidden = false;

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const horizontal = tooltipHorizontal(
        width,
        ('x' in point ? point.x : x) * width,
        x * width,
      );
      tooltip.style.inlineSize = `${horizontal.width}px`;
      tooltip.style.left = `${horizontal.left}px`;
      tooltip.style.top = `${tooltipTop(height, ('y' in point ? point.y : y) * height, y * height, tooltip.offsetHeight, horizontal.beside)}px`;
    }

    function pointAt(event: PointerEvent) {
      if (!canvas) return;
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width <= 0) return;
      probe.current = {
        x: Math.max(
          0,
          Math.min(1, (event.clientX - bounds.left) / bounds.width),
        ),
        y:
          bounds.height > 0
            ? Math.max(
                0,
                Math.min(1, (event.clientY - bounds.top) / bounds.height),
              )
            : 0.5,
      };
      updateProbe();
    }

    function hover(event: PointerEvent) {
      if (event.pointerType !== 'touch') pointAt(event);
    }

    function leave(event: PointerEvent) {
      if (
        event.pointerType === 'touch' ||
        (probe.current && 'bin' in probe.current)
      )
        return;
      probe.current = null;
      updateProbe();
    }

    function focus() {
      if (!probe.current) probe.current = { bin: firstBin };
      updateProbe();
    }

    function blur() {
      if (probe.current && 'bin' in probe.current) {
        probe.current = null;
        updateProbe();
      }
    }

    function keyDown(event: KeyboardEvent) {
      const current = Number(canvas?.getAttribute('aria-valuenow') ?? firstBin);
      let bin: number;
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowDown':
          bin = Math.max(firstBin, current - 1);
          break;
        case 'ArrowRight':
        case 'ArrowUp':
          bin = Math.min(lastBin, current + 1);
          break;
        case 'Home':
          bin = firstBin;
          break;
        case 'End':
          bin = lastBin;
          break;
        default:
          return;
      }
      event.preventDefault();
      probe.current = { bin };
      updateProbe();
    }

    const render = () => {
      draw(canvas, context, view.levels);
      updateProbe();
    };
    function resize() {
      if (axis) {
        const labels = Array.from(axis.children) as HTMLElement[];
        const first = labels[0]?.getBoundingClientRect();
        const last = labels.at(-1)?.getBoundingClientRect();
        let right = first?.right ?? 0;
        for (const label of labels.slice(1, -1)) {
          const bounds = label.getBoundingClientRect();
          const fits =
            bounds.left > right + 5 && bounds.right + 5 < (last?.left ?? 0);
          label.style.visibility = fits ? 'visible' : 'hidden';
          if (fits) right = bounds.right;
        }
      }
      render();
    }

    canvas.addEventListener('focus', focus);
    canvas.addEventListener('blur', blur);
    canvas.addEventListener('keydown', keyDown);
    canvas.addEventListener('pointermove', hover);
    canvas.addEventListener('pointerdown', pointAt);
    canvas.addEventListener('pointerleave', leave);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    function animate(timestamp: number) {
      const seconds = position?.();
      if (seconds == null) return;
      const spectrum = analyzer?.atFrame(seconds * sampleRate);
      if (spectrum && view) {
        const alpha =
          lastTimestamp === undefined
            ? 1
            : 1 - Math.exp(-(timestamp - lastTimestamp) / SMOOTHING_MS);
        for (let bin = firstBin; bin <= lastBin; bin++) {
          view.levels[bin] +=
            alpha * (spectrum.amplitudes[bin] - view.levels[bin]);
        }
        render();
      }
      lastTimestamp = timestamp;
      frameId = requestAnimationFrame(animate);
    }
    resize();
    if (position) frameId = requestAnimationFrame(animate);
    return () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      observer.disconnect();
      canvas.removeEventListener('focus', focus);
      canvas.removeEventListener('blur', blur);
      canvas.removeEventListener('keydown', keyDown);
      canvas.removeEventListener('pointermove', hover);
      canvas.removeEventListener('pointerdown', pointAt);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [
    analyzer,
    view,
    firstBin,
    lastBin,
    maxHz,
    offset,
    position,
    sampleRate,
    ticks,
  ]);

  return (
    <section className="spectrum" aria-labelledby="spectrum-title">
      <h3 id="spectrum-title">Frekvenční spektrum</h3>
      {view && analyzer && maxHz > MIN_HZ ? (
        <figure className="waveform">
          <figcaption>
            {position
              ? 'Živý analyzér právě přehrávaného úseku.'
              : 'Spektrum úseku u vybrané pozice. Při přehrávání graf sleduje aktuální úsek.'}{' '}
            Úsek má {format.format((analyzer.frameCount / sampleRate) * 1000)}{' '}
            ms. Rozestup bodů FFT je {format.format(analyzer.binWidth)} Hz. V
            basech jsou body na logaritmické ose řidší. Křivka je pouze graficky
            spojuje a šedý okraj označuje úsek před prvním zobrazeným bodem.
            {analyzer.frameCount < FFT_SIZE &&
              ' U krátkého úseku jsou amplituda a poloha špičky pouze odhady. Doplnění nul nezvyšuje rozlišení.'}
          </figcaption>
          <p id="spectrum-probe-help">
            Amplituda v dBFS. Žluté značky u horního okraje označují hodnoty nad
            0 dBFS. Křivka je při přehrávání časově vyhlazená. Sonda ukazuje
            okamžitou hodnotu FFT binu. Sondu lze ovládat šipkami, myší nebo
            klepnutím.
          </p>
          <div className="spectrum-chart">
            <div className="spectrum-marks" aria-hidden="true">
              {levelsDb.map((level) => (
                <span key={level}>{level}</span>
              ))}
            </div>
            <div>
              <div className="spectrum-plot">
                <canvas
                  ref={canvasRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Frekvenční sonda"
                  aria-describedby="spectrum-probe-help"
                  aria-valuemin={firstBin}
                  aria-valuemax={lastBin}
                  aria-valuenow={firstBin}
                  aria-valuetext={`FFT bin ${firstBin}`}
                />
                <span
                  ref={guideRef}
                  className="spectrum-guide"
                  aria-hidden="true"
                  hidden
                />
                <output
                  ref={tooltipRef}
                  className="spectrum-tooltip"
                  aria-live="off"
                  hidden
                />
              </div>
              <div ref={axisRef} className="spectrum-axis" aria-hidden="true">
                {ticks.map((frequency) => (
                  <span
                    key={frequency}
                    style={
                      frequency === maxHz
                        ? undefined
                        : {
                            left: `${100 * frequencyRatio(frequency, maxHz)}%`,
                          }
                    }
                  >
                    {formatFrequency(frequency)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </figure>
      ) : (
        <p>V tomto pásmu není k dispozici platné spektrum.</p>
      )}
      <p>
        Frekvence říká, kolikrát za sekundu se kmit opakuje. Měří se v hertzech
        (Hz). Časový graf ukazuje, jak se zvuk mění v čase. Fourierova
        transformace z krátkého úseku určí, jak silně jsou v něm zastoupené
        jednotlivé frekvence. Velmi blízké frekvence může krátký úsek slít do
        jedné špičky. Při řeči kmitají hlasivky a dutiny úst a nosu zdůrazňují
        různé složky, takže ve spektru vidíme více frekvencí. Tón 440 Hz vytvoří
        výraznou špičku poblíž 440 Hz.
      </p>
    </section>
  );
}
