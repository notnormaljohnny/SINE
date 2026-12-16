import { chartPalette, useTheme } from '../../shell/theme';
import LearningNote from '../education/LearningNote';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlaybackPosition } from '../../audio/playback';
import type { EqualizerTaps } from '../../audio/playbackEqualizer';
import {
  eqCoefficients,
  filterWindow,
  EQ_LIMIT,
  EQ_MIN_DB,
  EQ_PRESETS,
  peakAmplitude,
  responseDb,
  type EqSettings,
} from '../../dsp/equalizer';
import {
  EqualizerBandControls,
  EqualizerPresetControls,
  EqualizerPoints,
  EQ_TICKS,
  EQ_TRACE,
  FILTERED_TRACE,
  gainRatio,
} from '../equalizer/EqualizerControls';
import type { PcmSignal } from '../../dsp/pcm';
import { createSpectrumAnalyzer, FFT_SIZE } from '../../dsp/spectrum';

import {
  amplitudeAtFrequency,
  formatDbfs,
  formatFrequency,
  frequencyAt,
  frequencyRatio,
  MIN_DB,
  MIN_HZ,
  nearestBin,
  spectrumY,
  tooltipHorizontal,
  tooltipTop,
} from './spectrumScale';

const SMOOTHING_MS = 70;
const frequencies = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
const levelsDb = [0, -20, -40, -60, -80];
const formatGain = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const responseRatio = (db: number) => (EQ_LIMIT - db) / (EQ_LIMIT - EQ_MIN_DB);
const format = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

export default function Spectrum({
  pcm,
  position,
  offset,
  equalizer,
  preset,
  onEqualizer,
  taps,
}: {
  pcm: PcmSignal;
  position?: PlaybackPosition;
  offset: number;
  equalizer: EqSettings;
  preset: number | null;
  onEqualizer: (settings: EqSettings, preset: number | null) => void;
  taps?: EqualizerTaps;
}) {
  const theme = useTheme();
  const { channels, sampleRate } = pcm;
  const analyzer = useMemo(
    () => createSpectrumAnalyzer(channels[0], sampleRate),
    [channels, sampleRate],
  );
  const maxHz = Math.min(20_000, sampleRate / 2);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const guideRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLOutputElement>(null);
  const rangeRef = useRef<HTMLParagraphElement>(null);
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

  const inputPeak = useMemo(() => peakAmplitude(channels[0]), [channels]);
  const [selection, selectSpectrum] = useState<'original' | 'filtered' | null>(
    'filtered',
  );
  const [presetRevision, refreshPresetInputs] = useState(0);
  function choosePreset(index: number) {
    const next = EQ_PRESETS[index];
    if (!next) return;
    // Keep the neutral values visible while the disabled bands bypass the PCM.
    onEqualizer({ ...next.settings, enabled: true }, index);
    selectSpectrum(index === 0 ? 'original' : 'filtered');
    refreshPresetInputs((revision) => revision + 1);
  }
  function changeBand(settings: EqSettings) {
    onEqualizer(settings, null);
  }

  const [characteristic, showCharacteristic] = useState(true);
  const spectrum = equalizer.enabled ? selection : 'original';
  const display = useRef({ equalizer, spectrum, characteristic });
  const refresh = useRef<() => void>(undefined);

  useEffect(() => {
    display.current = { equalizer, spectrum, characteristic };
    refresh.current?.();
  }, [equalizer, spectrum, characteristic]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    const guide = guideRef.current;
    const tooltip = tooltipRef.current;
    const axis = axisRef.current;
    const rangeNotice = rangeRef.current;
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

    const ink = chartPalette();
    const gridColor = ink('plot-grid');
    const axisColor = ink('plot-axis');
    const originalColor = ink('data-1');
    const filteredColor = ink(FILTERED_TRACE);
    const responseColor = ink(EQ_TRACE);
    const spectrumFill = ink('plot-fill');
    const warning = ink('warning');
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
    let previewId: number | undefined;
    const queuedOutput = new Float32Array(analyzer.frameCount);
    const previewAnalyzer = createSpectrumAnalyzer(queuedOutput, sampleRate);
    const drySamples = new Float32Array(FFT_SIZE);
    const audibleSamples = new Float32Array(FFT_SIZE);
    const dryAnalyzer =
      taps && createSpectrumAnalyzer(drySamples, taps.sampleRate);
    const audibleAnalyzer =
      taps && createSpectrumAnalyzer(audibleSamples, taps.sampleRate);
    let filteredLevels: Float64Array | undefined;
    let curveSettings: EqSettings | undefined;
    const response = new Float64Array(257);
    let responseOutside = false;
    let coefficients: ReturnType<typeof eqCoefficients> = [];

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
      context.strokeStyle = gridColor;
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
      const { equalizer, spectrum, characteristic } = display.current;
      if (spectrum === 'original') trace(levels, originalColor, true);
      if (spectrum === 'filtered' && filteredLevels)
        trace(filteredLevels, filteredColor, false);

      const showResponse = equalizer.enabled && characteristic;
      if (showResponse) {
        if (curveSettings !== equalizer) {
          coefficients = eqCoefficients(equalizer, sampleRate);
          for (let i = 0; i < response.length; i++) {
            const hz = frequencyAt(i / (response.length - 1), maxHz);
            response[i] = responseDb(coefficients, hz, sampleRate);
          }
          responseOutside = response.some(
            (db) => db > EQ_LIMIT || db < EQ_MIN_DB,
          );
          curveSettings = equalizer;
        }
        context.beginPath();
        context.strokeStyle = axisColor;
        context.moveTo(0, gainRatio(0) * height);
        context.lineTo(width, gainRatio(0) * height);
        context.stroke();
        context.beginPath();
        context.strokeStyle = responseColor;
        context.lineWidth = 2 * ratio;
        for (let i = 0; i < response.length; i++) {
          const x = (width * i) / (response.length - 1);
          const y = responseRatio(response[i]) * height;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        // Canvas clips the path at the plot boundary. Dashes mark portions
        // beyond that boundary without flattening the actual curve.
        context.stroke();
        if (responseOutside) {
          context.fillStyle = responseColor;
          const step = 7 * ratio;
          for (let x = 0; x < width; x += step) {
            const index = (x / width) * (response.length - 1);
            const left = Math.floor(index);
            const db =
              response[left] +
              (response[left + 1] - response[left]) * (index - left);
            if (db > EQ_LIMIT || db < EQ_MIN_DB) {
              context.fillRect(
                x,
                db > EQ_LIMIT ? 0 : height - 3 * ratio,
                4 * ratio,
                3 * ratio,
              );
            }
          }
        }
      }
      const hideNotice = !showResponse || !responseOutside;
      if (rangeNotice && rangeNotice.hidden !== hideNotice)
        rangeNotice.hidden = hideNotice;

      function trace(levels: Float64Array, color: string, fill: boolean) {
        const baseline = height - 0.5;
        const firstX = xRatios[0] * width;
        const lastX = xRatios[xRatios.length - 1] * width;
        context.beginPath();
        let previousX = firstX;
        let previousY = spectrumY(levels[firstBin], height);
        context.moveTo(
          0,
          spectrumY(amplitudeAtFrequency(levels, MIN_HZ, binWidth), height),
        );
        if (firstX > 0) context.lineTo(previousX, previousY);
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
        context.strokeStyle = color;
        context.stroke();
        if (fill) {
          context.lineTo(lastX, baseline);
          context.lineTo(0, baseline);
          context.closePath();
          context.fillStyle = spectrumFill;
          context.fill();
        }

        // Values clipped by the vertical viewport are marked above the curve.
        context.fillStyle = warning;
        for (let index = 0; index < xRatios.length; index++) {
          if (levels[firstBin + index] <= 1) continue;
          const x = Math.max(0, Math.min(width - 1, xRatios[index] * width));
          context.fillRect(x, 0, ratio, 4 * ratio);
        }
      }
    }

    function updateProbe() {
      if (!tooltip || !canvas || !guide || !view) return;
      const point = probe.current;
      const { spectrum, equalizer, characteristic } = display.current;
      const showResponse = equalizer.enabled && characteristic;
      const measuredLevels =
        spectrum === 'filtered'
          ? filteredLevels
          : spectrum === 'original'
            ? view.measured
            : undefined;
      if (
        point === null ||
        (!measuredLevels && !showResponse) ||
        firstBin > lastBin
      ) {
        guide.hidden = true;
        tooltip.hidden = true;
        return;
      }
      const pointerHz = 'x' in point ? frequencyAt(point.x, maxHz) : null;
      const bin =
        'bin' in point
          ? point.bin
          : nearestBin(pointerHz ?? MIN_HZ, binWidth, firstBin, lastBin);
      const measured = measuredLevels?.[bin];
      const range =
        measured !== undefined && measured > 1 ? ' (nad rozsahem grafu)' : '';
      const db = showResponse
        ? responseDb(coefficients, pointerHz ?? bin * binWidth, sampleRate)
        : undefined;
      const responseRange =
        db !== undefined && (db > EQ_LIMIT || db < EQ_MIN_DB)
          ? ' (mimo rozsah grafu)'
          : '';
      const fftText = `FFT bin ${bin} (${formatFrequency(bin * binWidth, binWidth)})`;
      const valueText = [
        measured === undefined
          ? ''
          : `${fftText} · ${formatDbfs(measured)} okamžitě${range}`,
        db === undefined
          ? ''
          : `Účinek ekvalizéru ${formatGain.format(db)} dB${responseRange}`,
      ]
        .filter(Boolean)
        .join(' · ');
      const frequency =
        pointerHz === null
          ? measured === undefined
            ? `${formatFrequency(bin * binWidth, binWidth)} · `
            : ''
          : `Kurzor ${formatFrequency(pointerHz, binWidth)} · `;
      const text = `${frequency}${valueText}${measured !== undefined && position && spectrum === 'original' ? ' · křivka vyhlazená' : ''}`;
      if (tooltip.textContent !== text) tooltip.textContent = text;
      if (canvas.getAttribute('aria-valuenow') !== String(bin))
        canvas.setAttribute('aria-valuenow', String(bin));
      const accessibleValue =
        measured === undefined ? `${fftText} · ${valueText}` : valueText;
      if (canvas.getAttribute('aria-valuetext') !== accessibleValue)
        canvas.setAttribute('aria-valuetext', accessibleValue);
      const x =
        measured === undefined && pointerHz !== null
          ? frequencyRatio(pointerHz, maxHz)
          : xRatios[bin - firstBin];
      const y =
        measured === undefined
          ? gainRatio(db ?? 0)
          : spectrumY(
              spectrum === 'original' ? view.levels[bin] : measured,
              canvas.height,
            ) / canvas.height;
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
    function preview() {
      if (
        !selected ||
        !previewAnalyzer ||
        !display.current.equalizer.enabled ||
        display.current.spectrum !== 'filtered'
      )
        return;
      filterWindow(
        channels[0],
        selected.startFrame,
        queuedOutput,
        display.current.equalizer,
        sampleRate,
        inputPeak,
      );
      filteredLevels = previewAnalyzer.atFrame(0, true)?.amplitudes;
    }

    function animate(timestamp: number) {
      const seconds = position?.();
      if (seconds == null) return;
      let spectrum = analyzer?.atFrame(seconds * sampleRate);
      const measured =
        display.current.equalizer.enabled &&
        taps &&
        dryAnalyzer &&
        audibleAnalyzer;
      if (measured) {
        taps.read(drySamples, audibleSamples);
        spectrum = dryAnalyzer.atFrame(0, true);
        filteredLevels =
          display.current.spectrum === 'filtered'
            ? audibleAnalyzer.atFrame(0, true)?.amplitudes
            : undefined;
      } else {
        filteredLevels = undefined;
      }
      if (spectrum && view) {
        view.measured = spectrum.amplitudes;
        const alpha =
          lastTimestamp === undefined
            ? 1
            : 1 - Math.exp(-(timestamp - lastTimestamp) / SMOOTHING_MS);
        for (let bin = Math.floor(MIN_HZ / binWidth); bin <= lastBin; bin++) {
          view.levels[bin] +=
            alpha * (spectrum.amplitudes[bin] - view.levels[bin]);
        }
        render();
      }
      lastTimestamp = timestamp;
      frameId = requestAnimationFrame(animate);
    }
    refresh.current = () => {
      // Draw the transfer immediately. Analyze only the latest settings in
      // the next repaint, and only the selected window plus filter warmup.
      render();
      if (
        !position &&
        previewId === undefined &&
        display.current.equalizer.enabled &&
        display.current.spectrum === 'filtered'
      ) {
        previewId = requestAnimationFrame(() => {
          previewId = undefined;
          preview();
          render();
        });
      }
    };
    view.measured = selected?.amplitudes ?? view.levels;
    if (!position) preview();
    resize();
    if (position) frameId = requestAnimationFrame(animate);
    return () => {
      refresh.current = undefined;
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      if (previewId !== undefined) cancelAnimationFrame(previewId);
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
    channels,
    inputPeak,
    taps,
    view,
    firstBin,
    lastBin,
    maxHz,
    offset,
    position,
    sampleRate,
    ticks,
    theme,
  ]);

  return (
    <section className="spectrum" aria-labelledby="spectrum-title">
      <h3 id="spectrum-title" tabIndex={-1}>
        Frekvenční spektrum
      </h3>
      {view && analyzer && maxHz > MIN_HZ ? (
        <figure className="waveform">
          <figcaption>
            {position
              ? 'Živý analyzér právě přehrávaného úseku.'
              : 'Spektrum úseku u vybrané pozice. Při přehrávání graf sleduje aktuální úsek.'}{' '}
            Úsek má {format.format((analyzer.frameCount / sampleRate) * 1000)}{' '}
            ms. Rozestup bodů FFT je {format.format(analyzer.binWidth)} Hz. V
            basech jsou body na logaritmické ose řidší. Křivka je pouze graficky
            spojuje. Na hranici 20 Hz je křivka dopočtená mezi sousedními body.
            {analyzer.frameCount < FFT_SIZE &&
              ' U krátkého úseku jsou amplituda a poloha špičky pouze odhady. Doplnění nul nezvyšuje rozlišení.'}
          </figcaption>
          <p id="spectrum-probe-help">
            Amplituda v dBFS. Hnědé značky u horního okraje označují hodnoty nad
            0 dBFS. Křivka je při přehrávání časově vyhlazená. Sonda ukazuje
            okamžitou hodnotu FFT binu. Sondu lze ovládat šipkami, myší nebo
            klepnutím.
          </p>
          <EqualizerPresetControls
            preset={preset}
            enabled={equalizer.enabled}
            toggle={(enabled) => onEqualizer({ ...equalizer, enabled }, preset)}
            choose={choosePreset}
          />
          <div className="spectrum-units">
            <span>Spektrum (dBFS)</span>
            {equalizer.enabled && <span>Účinek EQ (dB)</span>}
          </div>
          <div
            className={`spectrum-chart${equalizer.enabled ? ' spectrum-chart--eq' : ''}`}
          >
            <div className="spectrum-marks" aria-hidden="true">
              {levelsDb.map((level) => (
                <span key={level} style={{ top: `${(100 * level) / MIN_DB}%` }}>
                  {level}
                </span>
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
                {equalizer.enabled && (
                  <EqualizerPoints
                    settings={equalizer}
                    change={changeBand}
                    rate={sampleRate}
                    maxHz={maxHz}
                  />
                )}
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
            {equalizer.enabled && (
              <div
                className="spectrum-marks spectrum-marks--gain"
                aria-hidden="true"
              >
                {EQ_TICKS.map((db) => (
                  <span key={db} style={{ top: `${100 * gainRatio(db)}%` }}>
                    {db > 0 ? '+' : ''}
                    {db}
                  </span>
                ))}
              </div>
            )}
          </div>
          {equalizer.enabled && (
            <ul className="eq-legend">
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={selection === 'original'}
                    onChange={(event) =>
                      selectSpectrum(
                        event.currentTarget.checked ? 'original' : null,
                      )
                    }
                  />{' '}
                  Původní zvuk
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={selection === 'filtered'}
                    onChange={(event) =>
                      selectSpectrum(
                        event.currentTarget.checked ? 'filtered' : null,
                      )
                    }
                  />{' '}
                  <span style={{ color: `var(--${FILTERED_TRACE})` }}>
                    Upravený zvuk
                  </span>
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={characteristic}
                    onChange={(event) =>
                      showCharacteristic(event.currentTarget.checked)
                    }
                  />{' '}
                  <span style={{ color: `var(--${EQ_TRACE})` }}>
                    Účinek ekvalizéru
                  </span>
                </label>
              </li>
            </ul>
          )}
          <p ref={rangeRef} role="status" hidden>
            Fialové značky na okraji ukazují, kde účinek ekvalizéru pokračuje
            mimo rozsah −48 až +12 dB. Skutečnou hodnotu ukáže sonda.
          </p>
          <EqualizerBandControls
            key={presetRevision}
            settings={equalizer}
            change={changeBand}
            rate={sampleRate}
          />
          {equalizer.enabled && (
            <p>
              {position
                ? 'Upravené spektrum ukazuje měřený výstup včetně ochrany hlasitosti.'
                : 'Upravené spektrum je náhled z vybraného úseku včetně ochrany hlasitosti.'}{' '}
              Charakteristika v dB ukazuje účinek filtrů před touto ochranou. V
              sondě patří dBFS zobrazenému signálu a dB účinku ekvalizéru.
            </p>
          )}
        </figure>
      ) : (
        <p>V tomto pásmu není k dispozici platné spektrum.</p>
      )}
      <LearningNote topic="Frekvenční spektrum">
        <p>
          Časový graf ukazuje, jak se signál mění v čase. Spektrum ukazuje, jaké
          frekvence jsou ve zvuku zastoupené. Nízké frekvence odpovídají
          pomalejším kmitům a hlubším čistým tónům. Vysoké frekvence odpovídají
          rychlejším kmitům a vyšším čistým tónům.
        </p>
        <p>
          Výrazný vrchol označuje silnější frekvenční složku v daném krátkém
          úseku. Hlas má obvykle více vrcholů. Stupnice dBFS porovnává úroveň
          signálu s digitálním maximem 0 dBFS. Hlasitost v místnosti závisí také
          na přehrávání a prostředí.
        </p>
      </LearningNote>
      <LearningNote topic="Ekvalizér">
        <p>
          Přidáním basů zvýrazníš hluboké složky, změnou středů ovlivníš
          například oblast hlasu a ubráním výšek můžeš potlačit sykavky.
          Předvolby Pod vodou, Vysílačka a Telefon jsou výukové zvukové efekty.
        </p>
        <p>
          Spektrum ukazuje složení zvuku. Charakteristika ekvalizéru ukazuje, o
          kolik filtr každou frekvenci zesílí nebo zeslabí. Pro Fourierův
          rozklad se stále používá původní uložená nahrávka.
        </p>
      </LearningNote>
    </section>
  );
}
