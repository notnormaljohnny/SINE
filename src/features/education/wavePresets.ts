import type { SineComponent } from '../../dsp/synthesis';

interface WavePreset {
  id: string;
  title: string;
  explanation: string;
  experiment: string;
  timeView: 'short' | 'long';
  components: readonly SineComponent[];
}

function sine(frequency: number, amplitude: number, phase = 0): SineComponent {
  return { frequency, amplitude, phase, enabled: true };
}

export const wavePresets = [
  {
    id: 'pure-tone',
    title: 'Čistý tón',
    explanation:
      'Čistý tón má tvar sinusovky a obsahuje jedinou frekvenci. V běžných zvucích se často skládá mnoho složek.',
    experiment:
      'Změň frekvenci a potom amplitudu. Porovnej graf, výšku tónu a hlasitost.',
    timeView: 'short',
    components: [sine(440, 0.4)],
  },
  {
    id: 'constructive-interference',
    title: 'Konstruktivní interference',
    explanation:
      'Obě vlny mají vrcholy i údolí ve stejném okamžiku. Součet má dvojnásobnou amplitudu jedné složky. Tento násobek popisuje graf a sám neurčuje, jak hlasitý se zvuk zdá.',
    experiment:
      'Vypni jednu složku a porovnej výšku vrcholů ve společném měřítku.',
    timeView: 'short',
    components: [sine(440, 0.4), sine(440, 0.4)],
  },
  {
    id: 'destructive-interference',
    title: 'Destruktivní interference',
    explanation:
      'Vrchol jedné vlny potkává stejně hluboké údolí druhé. Výsledkem je rovná čára. Úplné vyrušení v tomto modelu vyžaduje stejnou frekvenci i amplitudu a opačné fáze. U dvou reproduktorů závisí součet také na místě poslechu.',
    experiment: 'Posouvej fázi druhé složky od 180° k 0° a sleduj návrat vlny.',
    timeView: 'short',
    components: [sine(440, 0.4), sine(440, 0.4, 180)],
  },
  {
    id: 'beats',
    title: 'Rázy',
    explanation:
      'Dva blízké tóny se chvíli zesilují a chvíli zeslabují, protože se jejich vrcholy postupně rozcházejí a zase setkávají. Obálka ukazuje velikost kmitání. Při 440 a 444 Hz má čtyři maxima za sekundu.',
    experiment:
      'Změň 444 Hz na 442 Hz a potom na 448 Hz. Sleduj a poslechni si změnu rychlosti kolísání.',
    timeView: 'long',
    components: [sine(440, 0.4), sine(444, 0.4)],
  },
  {
    id: 'harmonics',
    title: 'Harmonické složky',
    explanation:
      'Vyšší složky v této ukázce kmitají dvakrát, třikrát a čtyřikrát rychleji než základní složka. Mění tvar vlny i barvu tónu. U hudebních nástrojů ovlivňuje barvu také to, jak se zvuk rozvíjí a doznívá.',
    experiment: 'Postupně vypínej vyšší složky a porovnávej graf a barvu tónu.',
    timeView: 'short',
    components: [
      sine(220, 0.4),
      sine(440, 0.2),
      sine(660, 0.4 / 3),
      sine(880, 0.1),
    ],
  },
  {
    id: 'square-wave-approximation',
    title: 'Aproximace obdélníkové vlny',
    explanation:
      'Pět sinusovek s lichými násobky základní frekvence přiblíží tvar obdélníku. U přechodů se součet přirozeně zhoupne. S pěti složkami zůstává tvar zaoblený a přechody mají konečnou šířku.',
    experiment:
      'Nech zapnutou první složku a potom zapínej další. Sleduj, jak se mění ploché části a hrany.',
    timeView: 'short',
    components: [1, 3, 5, 7, 9].map((multiple) =>
      sine(200 * multiple, 0.4 / multiple),
    ),
  },
] as const satisfies readonly WavePreset[];
