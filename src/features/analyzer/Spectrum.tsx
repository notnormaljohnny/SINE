import { useEffect, useMemo, useRef } from 'react';
import type { PlaybackPosition } from '../../audio/playback';
import type { PcmSignal } from '../../dsp/pcm';
import { createSpectrumAnalyzer, FFT_SIZE } from '../../dsp/spectrum';

const MIN_HZ = 20;
const MIN_DB = -90;
const SMOOTHING_MS = 70;
const frequencies = [100, 1000, 5000];
const format = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

export default function Spectrum({
  pcm,
  position,
}: {
  pcm: PcmSignal;
  position?: PlaybackPosition;
}) {
  const { channels, sampleRate } = pcm;
  const analyzer = useMemo(
    () => createSpectrumAnalyzer(channels[0], sampleRate),
    [channels, sampleRate],
  );
  const maxHz = Math.min(20_000, sampleRate / 2);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useMemo(() => {
    const initial = analyzer?.atFrame(0);
    if (!initial) return null;
    return { levels: initial.amplitudes.slice() };
  }, [analyzer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !analyzer || !view || maxHz <= MIN_HZ) return;

    const { binWidth } = analyzer;
    const firstBin = Math.ceil(MIN_HZ / binWidth);
    const lastBin = Math.min(
      view.levels.length - 1,
      Math.floor(maxHz / binWidth),
    );
    const scale = Math.log(maxHz / MIN_HZ);
    const xRatios = Float64Array.from(
      { length: Math.max(0, lastBin - firstBin + 1) },
      (_, index) => Math.log(((firstBin + index) * binWidth) / MIN_HZ) / scale,
    );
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
      context.lineWidth = ratio;
      context.strokeStyle = '#345360';
      context.beginPath();
      for (let line = 0; line < 4; line++) {
        const y = Math.max(0.5, Math.min(height - 0.5, (height * line) / 3));
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      context.stroke();

      const baseline = height - 0.5;
      const y = (amplitude: number) =>
        Math.max(
          0.5,
          Math.min(baseline, ((Math.log10(amplitude) * 20) / MIN_DB) * height),
        );
      context.beginPath();
      let column = -1;
      let peak = 0;
      let firstX = 0;
      function point() {
        const x = column + 0.5;
        if (column === firstX) context.moveTo(x, y(peak));
        else context.lineTo(x, y(peak));
      }

      // Keep the strongest measured bin if several frequencies share a pixel.
      for (let index = 0; index < xRatios.length; index++) {
        const x = Math.min(
          width - 1,
          Math.max(0, Math.floor(xRatios[index] * width)),
        );
        if (x !== column) {
          if (column >= 0) point();
          else firstX = x;
          column = x;
          peak = 0;
        }
        peak = Math.max(peak, levels[firstBin + index]);
      }
      if (column < 0) return;
      point();
      context.strokeStyle = '#8ceadc';
      context.stroke();
      context.lineTo(column + 0.5, baseline);
      context.lineTo(firstX + 0.5, baseline);
      context.closePath();
      context.fillStyle = 'rgba(95, 220, 202, 0.20)';
      context.fill();
    }

    const render = () => draw(canvas, context, view.levels);
    const observer = new ResizeObserver(render);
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
    render();
    if (position) frameId = requestAnimationFrame(animate);
    return () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [analyzer, view, maxHz, position, sampleRate]);

  const ticks = frequencies.filter((frequency) => frequency < maxHz / 1.5);
  return (
    <section className="spectrum" aria-labelledby="spectrum-title">
      <h3 id="spectrum-title">Frekvenční spektrum</h3>
      {view && analyzer && maxHz > MIN_HZ ? (
        <figure className="waveform">
          <figcaption>
            {position
              ? 'Živý analyzér právě přehrávaného úseku.'
              : 'Při přehrávání graf sleduje aktuální úsek. V klidu zůstává poslední zobrazené spektrum.'}{' '}
            Úsek má {format.format((analyzer.frameCount / sampleRate) * 1000)}{' '}
            ms. Rozestup bodů FFT je {format.format(analyzer.binWidth)} Hz.
            {analyzer.frameCount < FFT_SIZE &&
              ' Krátký záznam má nižší rozlišení i po doplnění nul.'}
          </figcaption>
          <p>Amplituda v dBFS (0 dBFS = plná amplituda sinusového tónu)</p>
          <div className="spectrum-chart">
            <div className="spectrum-marks" aria-hidden="true">
              <span>0</span>
              <span>−30</span>
              <span>−60</span>
              <span>−90</span>
            </div>
            <div>
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Logaritmické spektrum od 20 do ${format.format(maxHz)} Hz se stupnicí od −90 do 0 dBFS.`}
              />
              <div className="spectrum-axis" aria-hidden="true">
                <span>20 Hz</span>
                {ticks.map((frequency) => (
                  <span
                    key={frequency}
                    style={{
                      left: `${(100 * Math.log(frequency / MIN_HZ)) / Math.log(maxHz / MIN_HZ)}%`,
                    }}
                  >
                    {frequency >= 1000 ? `${frequency / 1000} k` : frequency}
                  </span>
                ))}
                <span>
                  {maxHz >= 1000
                    ? `${format.format(maxHz / 1000)} kHz`
                    : `${format.format(maxHz)} Hz`}
                </span>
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
