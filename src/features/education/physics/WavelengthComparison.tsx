import { compareWavelengths, DEFAULT_HZ, TAU, type Wave } from './waveModel';

const metres = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 5 });
const PLOT_WIDTH = 600;

export default function WavelengthComparison({ wave }: { wave: Wave }) {
  const comparison = compareWavelengths(wave);
  if (!comparison) return null;
  const { reference, current, extent } = comparison;
  const ratio = current / reference;
  return (
    <figure className="physics-figure wavelength-comparison">
      <figcaption>Porovnání vlnových délek</figcaption>
      {[
        { label: 'Referenční', hz: DEFAULT_HZ, length: reference },
        { label: 'Aktuální', hz: wave.hz, length: current },
      ].map(({ label, hz, length }) => {
        const end = (length / extent) * PLOT_WIDTH;
        const path = Array.from({ length: 65 }, (_, i) => {
          const fraction = i / 64;
          return `${i === 0 ? 'M' : 'L'} ${fraction * end} ${24 - 17 * Math.cos(TAU * fraction)}`;
        }).join(' ');
        return (
          <div className="wavelength-row" key={label}>
            <span>
              {label} · {hz} Hz · {metres.format(length)} m
            </span>
            <svg
              viewBox={`0 0 ${PLOT_WIDTH} 56`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <line
                x1={0}
                x2={PLOT_WIDTH}
                y1={24}
                y2={24}
                stroke="var(--plot-axis)"
              />
              <path
                d={path}
                fill="none"
                stroke="var(--data-1)"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={`M 0 46 V 52 H ${end} V 46`}
                fill="none"
                stroke="var(--plot-text)"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        );
      })}
      <div className="waveform-axis" aria-label="Společná osa vzdálenosti">
        <span>0 m</span>
        <span>{metres.format(extent)} m</span>
      </div>
      <p>
        Výška křivek je sjednocená pro porovnání vzdálenosti.
        {wave.hz === DEFAULT_HZ
          ? ' Obě vlny mají stejnou délku.'
          : ` Aktuální vlna má ${metres.format(ratio * 100)} % referenční délky.`}{' '}
        Při stejné rychlosti šíření má vyšší frekvence kratší vlnu.
      </p>
    </figure>
  );
}
