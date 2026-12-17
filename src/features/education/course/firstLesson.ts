export type DemoMode =
  | 'propagation'
  | 'tracking'
  | 'travel'
  | 'materials'
  | 'vacuum'
  | 'tone'
  | 'level'
  | 'length'
  | 'constructive'
  | 'destructive'
  | 'beats'
  | 'pure'
  | 'harmonics'
  | 'square'
  | 'envelope'
  | 'sampling'
  | 'quantize'
  | 'recording'
  | 'known'
  | 'components'
  | 'reconstruction'
  | 'lowshelf'
  | 'peaking'
  | 'highshelf'
  | 'effects';

type StepContent =
  | { kind: 'illustration' }
  | { kind: 'string'; mode: 'motion' | 'position' | 'amplitude' }
  | { kind: 'wave'; mode: 'compression' | 'tracking' | 'vacuum' }
  | { kind: 'quiz' }
  | { kind: 'demo'; mode: DemoMode; practice?: string };

export interface CourseStep<Id extends string = string> {
  id: Id;
  title: string;
  text: string;
  content: StepContent;
  task?: Id;
}

export const firstLessonId = 'what-is-sound';
export const firstSteps = [
  {
    id: 'source',
    title: 'Kde se bere zvuk?',
    text: 'Brnkni v představě na strunu. Struna se pohne tam a zpět a rozhýbe okolní vzduch. Podobně předává pohyb okolí membrána bubnu nebo reproduktoru. Zvuk může vzniknout i krátkým, nepravidelným rozruchem, například při tlesknutí.',
    content: { kind: 'illustration' },
  },
  {
    id: 'oscillation',
    title: 'Co je kmitání?',
    text: 'Spusť pohyb a sleduj bod uprostřed struny. Střídavě míjí místo, kde by byl na struně v klidu. Tomuto opakovanému pohybu kolem rovnovážné polohy říkáme kmitání.',
    content: { kind: 'string', mode: 'motion' },
  },
  {
    id: 'displacement',
    title: 'Rovnovážná poloha a výchylka',
    text: 'Přerušovaná čára značí rovnováhu. Výchylka říká, jak daleko a na kterou stranu se bod právě odchýlil. Nad čarou je kladná, pod čarou záporná.',
    content: { kind: 'string', mode: 'position' },
    task: 'displacement',
  },
  {
    id: 'amplitude',
    title: 'Jak daleko až kmit dosáhne?',
    text: 'Amplituda A je největší velikost výchylky od rovnováhy. Změň ji a porovnej hranice pohybu. Procenta patří pouze k tomuto modelu. Hlasitost závisí i na dalších vlastnostech zvuku a na sluchu.',
    content: { kind: 'string', mode: 'amplitude' },
    task: 'amplitude',
  },
  {
    id: 'compression',
    title: 'Od kmitání ke zvuku',
    text: 'Membrána střídavě stlačuje a uvolňuje vzduch. Kde se části vzduchu přiblíží, vzniká zhuštění. Kde se vzdálí, vzniká zředění. Tato změna se předává dál.',
    content: { kind: 'wave', mode: 'compression' },
  },
  {
    id: 'propagation',
    title: 'Částice kmitá, porucha postupuje',
    text: 'Sleduj zvýrazněnou částici a jedno zhuštění. Částice se pohybuje jen kolem svého místa. Oblast zhuštění postupuje doprava, přestože se jednotlivé částice drží poblíž rovnováhy.',
    content: { kind: 'wave', mode: 'tracking' },
  },
  {
    id: 'vacuum',
    title: 'Co se stane bez vzduchu?',
    text: 'Nejdřív si výsledek tipni. Potom v modelu porovnej vzduch a vakuum. Zdroj může v obou případech kmitat.',
    content: { kind: 'wave', mode: 'vacuum' },
    task: 'vacuum',
  },
  {
    id: 'review',
    title: 'Co už o zvuku víš',
    text: 'Zdroj předává okolí mechanickou poruchu. Částice kmitají kolem rovnováhy a porucha se šíří prostředím. Výchylka popisuje okamžitou polohu a amplituda krajní odchylku.',
    content: { kind: 'quiz' },
  },
] as const satisfies readonly CourseStep[];

export type StepId = (typeof firstSteps)[number]['id'];
export const quizStepId: StepId = 'review';
export const predictionOptions = [
  ['source-only', 'Membrána kmitá, ale porucha se nešíří.'],
  ['both', 'Membrána kmitá a porucha se šíří dál.'],
  ['neither', 'Membrána přestane kmitat.'],
] as const;
export type Prediction = (typeof predictionOptions)[number][0];

export const courseGroups = [
  {
    title: 'Základy zvuku',
    ids: [firstLessonId, 'sound-propagation', 'sound-properties'],
  },
  {
    title: 'Skládání zvukových vln',
    ids: ['wave-superposition', 'sound-timbre'],
  },
  {
    title: 'Digitální zvuk',
    ids: ['digital-sound', 'fourier-analysis', 'sound-equalization'],
  },
] as const;
