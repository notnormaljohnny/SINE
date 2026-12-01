import { useEffect, useMemo, useRef } from 'react';
import type { PcmSignal } from '../../dsp/pcm';
import { analyzeSpectrum, FFT_SIZE } from '../../dsp/spectrum';

const format = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const time = new Intl.NumberFormat('cs-CZ', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

export default function Spectrum({ pcm }: { pcm: PcmSignal }) {
  const { channels, sampleRate } = pcm;
  const spectrum = useMemo(
    () => analyzeSpectrum(channels[0], sampleRate),
    [channels, sampleRate],
  );
  const maxHz = Math.min(5000, sampleRate / 2);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const lastBin = spectrum
    ? Math.min(
        spectrum.amplitudes.length - 1,
        Math.floor(maxHz / spectrum.binWidth),
      )
    : 0;
  let dominantBin = 0;
  if (spectrum) {
    for (let bin = 1; bin <= lastBin; bin++) {
      if (spectrum.amplitudes[bin] > spectrum.amplitudes[dominantBin])
        dominantBin = bin;
    }
  }
  const maximum = spectrum?.amplitudes[dominantBin] ?? 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !spectrum) return;

    const { amplitudes, binWidth } = spectrum;
    function draw(
      canvas: HTMLCanvasElement,
      context: CanvasRenderingContext2D,
    ) {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      canvas.width = width;
      canvas.height = height;
      context.strokeStyle = '#52717b';
      context.lineWidth = ratio;
      context.beginPath();
      for (const fraction of [0, 0.5, 1]) {
        const y = Math.max(0.5, Math.min(height - 0.5, height * fraction));
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      context.stroke();

      if (maximum === 0) return;
      const columns = new Float64Array(width);
      for (let bin = 0; bin <= lastBin; bin++) {
        const x = Math.min(
          width - 1,
          Math.floor(((bin * binWidth) / maxHz) * width),
        );
        columns[x] = Math.max(columns[x], amplitudes[bin]);
      }
      context.strokeStyle = '#8ceadc';
      context.beginPath();
      columns.forEach((value, x) => {
        if (value === 0) return;
        context.moveTo(x + 0.5, height - 0.5);
        context.lineTo(x + 0.5, Math.max(0.5, (1 - value / maximum) * height));
      });
      context.stroke();
    }

    const render = () => draw(canvas, context);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [spectrum, maxHz, lastBin, maximum]);

  return (
    <section className="spectrum" aria-labelledby="spectrum-title">
      <h3 id="spectrum-title">Frekvenční spektrum</h3>
      {spectrum ? (
        <figure className="waveform">
          <figcaption>
            Střed nahrávky, {time.format(spectrum.startFrame / sampleRate)} až{' '}
            {time.format(
              (spectrum.startFrame + spectrum.frameCount) / sampleRate,
            )}{' '}
            s{' · '}
            {format.format(spectrum.frameCount)} skutečných vzorků. Rozestup
            bodů FFT {format.format(spectrum.binWidth)} Hz.
            {spectrum.frameCount < FFT_SIZE &&
              ' Krátký úsek: FFT je doplněna nulami, což nepřidává frekvenční detail.'}
          </figcaption>
          <p>Relativní amplituda (% maxima v zobrazeném pásmu)</p>
          <div className="spectrum-chart">
            <div className="spectrum-marks" aria-hidden="true">
              <span>100 %</span>
              <span>50 %</span>
              <span>0 %</span>
            </div>
            <div>
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`Spektrum od 0 do ${format.format(maxHz)} Hz. Výška špičky udává amplitudu vůči nejvyšší špičce v tomto pásmu.`}
              />
              <div className="waveform-axis" aria-hidden="true">
                <span>0 Hz</span>
                <span>{format.format(maxHz / 2)} Hz</span>
                <span>{format.format(maxHz)} Hz</span>
              </div>
            </div>
          </div>
          <p>
            {maximum === 0
              ? 'Analyzovaný úsek je tichý.'
              : dominantBin === 0
                ? 'Nejsilnější složka je na 0 Hz (stejnosměrná složka).'
                : `Nejsilnější složka v pásmu: přibližně ${format.format(dominantBin * spectrum.binWidth)} Hz.`}
          </p>
        </figure>
      ) : (
        <p>Spektrum nelze vypočítat z neplatných nebo prázdných dat.</p>
      )}
      <p>
        Frekvence říká, kolikrát za sekundu se kmit opakuje. Měří se v hertzech
        (Hz). Časový graf ukazuje, jak se zvuk mění v čase. Fourierova
        transformace z naměřeného úseku vypočítá, jak silně jsou v něm
        zastoupené jednotlivé frekvence. Při řeči kmitají hlasivky a dutiny úst
        a nosu zesilují různé složky, takže ve spektru vidíme více frekvencí.
        Čistý tón 440 Hz vytvoří výraznou špičku poblíž 440 Hz.
      </p>
    </section>
  );
}
