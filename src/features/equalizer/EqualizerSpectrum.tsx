import { useEffect, useMemo, useRef } from 'react';
import { recordingSpectrum } from '../../dsp/equalizer';
import type { PcmSignal } from '../../dsp/pcm';
import {
  amplitudeAtFrequency,
  formatFrequency,
  frequencyRatio,
  MIN_DB,
  MIN_HZ,
  spectrumY,
} from '../analyzer/spectrumScale';

const levels = [0, -20, -40, -60, MIN_DB];
const colors = ['#9caeca', '#8ceadc'] as const;

export default function EqualizerSpectrum({
  original,
  filtered,
}: {
  original: PcmSignal;
  filtered: PcmSignal;
}) {
  const originalSpectrum = useMemo(
    () => recordingSpectrum(original),
    [original],
  );
  const filteredSpectrum = useMemo(
    () =>
      original === filtered ? originalSpectrum : recordingSpectrum(filtered),
    [filtered, original, originalSpectrum],
  );
  const maxHz = Math.min(20_000, original.sampleRate / 2);
  const ticks = useMemo(
    () => [
      MIN_HZ,
      ...[100, 1000, 10000].filter(
        (hz) => hz < maxHz && frequencyRatio(hz, maxHz) < 0.8,
      ),
      maxHz,
    ],
    [maxHz],
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (
      !canvas ||
      !context ||
      !originalSpectrum ||
      !filteredSpectrum ||
      maxHz <= MIN_HZ
    )
      return;
    const source = canvas;
    const plot = context;
    const { binWidth } = originalSpectrum;
    const first = Math.ceil(MIN_HZ / binWidth);
    const last = Math.floor(maxHz / binWidth);
    const series = [originalSpectrum.amplitudes, filteredSpectrum.amplitudes];

    function draw() {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(source.clientWidth * ratio));
      const height = Math.max(1, Math.round(source.clientHeight * ratio));
      if (source.width !== width) source.width = width;
      if (source.height !== height) source.height = height;
      plot.clearRect(0, 0, width, height);
      plot.lineWidth = ratio;
      plot.strokeStyle = '#345360';
      plot.beginPath();
      for (const level of levels) {
        const y = spectrumY(10 ** (level / 20), height);
        plot.moveTo(0, y);
        plot.lineTo(width, y);
      }
      for (const hz of ticks) {
        const x = Math.max(
          0.5,
          Math.min(width - 0.5, frequencyRatio(hz, maxHz) * width),
        );
        plot.moveTo(x, 0);
        plot.lineTo(x, height);
      }
      plot.stroke();

      series.forEach((amplitudes, index) => {
        plot.beginPath();
        plot.moveTo(
          0,
          spectrumY(amplitudeAtFrequency(amplitudes, MIN_HZ, binWidth), height),
        );
        for (let bin = first; bin <= last; bin++) {
          plot.lineTo(
            frequencyRatio(bin * binWidth, maxHz) * width,
            spectrumY(amplitudes[bin], height),
          );
        }
        plot.lineTo(
          width,
          spectrumY(amplitudeAtFrequency(amplitudes, maxHz, binWidth), height),
        );
        plot.strokeStyle = colors[index];
        // The wider original trace remains visible when both curves coincide.
        plot.lineWidth = (index === 0 ? 4 : 2) * ratio;
        plot.stroke();
      });
    }
    const observer = new ResizeObserver(draw);
    observer.observe(source);
    draw();
    return () => observer.disconnect();
  }, [originalSpectrum, filteredSpectrum, maxHz, ticks]);

  return (
    <figure className="waveform">
      <figcaption>Porovnání spekter celé nahrávky</figcaption>
      <p>
        Graf porovnává úrovně v dBFS z krátkých úseků napříč nahrávkou. Vyšší
        křivka znamená silnější zastoupení frekvence. Velmi krátký záznam
        poskytuje hrubší odhad.
      </p>
      {maxHz > MIN_HZ && originalSpectrum && filteredSpectrum ? (
        <>
          <div className="spectrum-chart">
            <div className="spectrum-marks" aria-hidden="true">
              {levels.map((level) => (
                <span key={level}>{level}</span>
              ))}
            </div>
            <div>
              <canvas
                ref={canvasRef}
                role="img"
                aria-label="Původní a upravené spektrum na společné logaritmické ose frekvencí a stupnici dBFS"
              />
              <div className="spectrum-axis" aria-hidden="true">
                {ticks.map((hz) => (
                  <span
                    key={hz}
                    style={
                      hz === maxHz
                        ? undefined
                        : { left: `${100 * frequencyRatio(hz, maxHz)}%` }
                    }
                  >
                    {formatFrequency(hz)}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <ul className="equalizer-legend">
            {['Původní spektrum', 'Upravené spektrum'].map((name, index) => (
              <li key={name}>
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: colors[index] }}
                />
                {name}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>V tomto pásmu není k dispozici platné spektrum.</p>
      )}
    </figure>
  );
}
