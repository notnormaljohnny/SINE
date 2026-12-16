import { MEDIA } from './physics/waveModel';
import type { wavePresets } from './wavePresets';

export type WavePresetId = (typeof wavePresets)[number]['id'];
export type ExperimentTarget =
  | { tool: 'physics' | 'recorder' | 'fourier' | 'equalizer' }
  | { tool: 'synthesis'; preset: WavePresetId };

export interface Experiment {
  id: string;
  title: string;
  target: ExperimentTarget;
  steps: readonly string[];
  observe: string;
  result: string;
}

export interface Question {
  id: string;
  prompt: string;
  options: readonly { id: string; label: string }[];
  correct: string;
  explanation: string;
}

export interface Lesson {
  id: string;
  title: string;
  goal: string;
  intro: string;
  diagram?: 'period' | 'sampling';
  sections: readonly { title: string; paragraphs: readonly string[] }[];
  experiments: readonly Experiment[];
  summary: readonly string[];
  quiz: readonly Question[];
}

function question(
  id: string,
  prompt: string,
  labels: [string, string, string],
  correct: 'a' | 'b' | 'c',
  explanation: string,
): Question {
  return {
    id,
    prompt,
    options: labels.map((label, index) => ({
      id: ['a', 'b', 'c'][index],
      label,
    })),
    correct,
    explanation,
  };
}

export const lessons = [
  {
    id: 'what-is-sound',
    title: 'Co je vlastně zvuk?',
    goal: 'Rozliš pohyb zdroje, kmitání prostředí a šíření zvuku.',
    intro:
      'Proč struna kytary vydává zvuk, když ji brnkneš, a ztichne, když ji přidržíš?',
    sections: [
      {
        title: 'Pohyb tam a zpět',
        paragraphs: [
          'Brnknutím vychýlíš strunu z klidové polohy. Napětí ji táhne zpět, ale struna tuto polohu setrvačností překročí. Opakovanému pohybu kolem rovnovážné polohy říkáme kmitání. Stejně si můžeš rozkmitat pravítko přesahující okraj stolu.',
          'Zdroj zvuku je těleso, které předává kmitání okolí. U reproduktoru se pohybuje membrána. Při znělé řeči kmitají hlasivky a rozkmitávají proudící vzduch.',
        ],
      },
      {
        title: 'Od zdroje k uchu',
        paragraphs: [
          'Při pohybu dopředu membrána místně stlačí vzduch. Při pohybu zpět vznikne oblast nižšího tlaku. Tyto změny se předávají dál látkou. Tak vzniká mechanické vlnění.',
          'Změny tlaku dorazí ke zvukovodu a rozkmitají bubínek. Jeho pohyb se přenese do vnitřního ucha a nakonec vznikne nervový signál. Ve vakuu se zdroj může hýbat, ale chybí látka, která by rozruch předávala.',
        ],
      },
    ],
    experiments: [
      {
        id: 'source',
        title: 'Pozoruj zdroj a okolí',
        target: { tool: 'physics' },
        steps: [
          'Ve vzduchu zapni zvýraznění bodů a sleduj membránu i jednu tečku.',
          'Pozastav animaci a ručně posouvej fázi, tedy místo v cyklu.',
          'Stáhni amplitudu na 0 % a porovnej pohyb i graf tlaku.',
        ],
        observe:
          'Co se stane s tečkami a grafem, když amplituda klesne na nulu?',
        result:
          'Tečky se vrátí do rovnováhy a relativní tlak je nulový. Tečky jsou reprezentativní vzorky prostředí. Každá se pohybuje kolem svého místa.',
      },
    ],
    summary: [
      'Zdroj kmitá kolem rovnovážné polohy.',
      'Zvukem se přenáší mechanický rozruch látkou.',
      'Bubínek zachytí změny tlaku ve vzduchu.',
    ],
    quiz: [
      question(
        'sound-source',
        'Proč struna po přidržení ztichne?',
        [
          'Vzduch kolem struny změní složení.',
          'Přidržením utlumíš kmitání zdroje.',
          'Rychlost zvuku klesne na nulu.',
        ],
        'b',
        'Přidržením zmenšíš kmitání struny, takže do vzduchu předává méně rozruchu.',
      ),
      question(
        'sound-oscillation',
        'Který pohyb je kmitání?',
        [
          'Pravítko se opakovaně ohýbá na obě strany od klidové polohy.',
          'Pravítko padá na podlahu.',
          'Pravítko leží bez pohybu.',
        ],
        'a',
        'Kmitání je opakovaný pohyb kolem rovnovážné polohy. Jednorázový pád tuto podmínku nesplňuje.',
      ),
      question(
        'sound-ear',
        'Co mezi reproduktorem a bubínkem předává rozruch?',
        ['Bubínek sám.', 'Vakuum.', 'Vzduch mezi nimi.'],
        'c',
        'Membrána je zdroj, bubínek je přijímač a vzduch je prostředí, kterým vlna projde.',
      ),
      question(
        'sound-silence',
        'Co v simulaci znamená amplituda 0 %?',
        [
          'Zvýší se tlak v celém prostoru.',
          'Výchylka i relativní změna tlaku jsou nulové.',
          'Polovina bodů přestane existovat.',
        ],
        'b',
        'Amplituda určuje rozsah modelového kmitání. Při nule zůstávají body ve svých rovnovážných polohách.',
      ),
    ],
  },
  {
    id: 'sound-propagation',
    title: 'Jak se zvuk šíří?',
    goal: 'Vysvětli podélné vlnění a vliv prostředí na rychlost zvuku.',
    intro:
      'Jak slyšíš člověka na druhém konci místnosti, i když od něj nefouká vítr?',
    sections: [
      {
        title: 'Co se pohybuje',
        paragraphs: [
          'Vedlejší oblasti vzduchu si předávají stlačení. Zhuštění je místo, kde jsou sousední části prostředí blíž k sobě než obvykle. Při zředění jsou dál. Ve vzduchu odpovídají tyto oblasti vyššímu a nižšímu tlaku.',
          'V podélné vlně kmitají části prostředí rovnoběžně se směrem šíření. Představ si řadu lidí, kteří se lehce přiblíží k sousedovi a vrátí se zpět. Místo přiblížení postupuje podél řady, zatímco lidé zůstávají poblíž svých míst.',
        ],
      },
      {
        title: 'Rychlost rozruchu',
        paragraphs: [
          'Rychlost šíření vyjadřuje, kolik metrů urazí rozruch za sekundu. Závisí na pružnosti i hustotě prostředí. Hustota sama tedy nestačí k předpovědi.',
          `SINE používá orientačně ${MEDIA.air.speed} m/s ve vzduchu při 20 °C, ${MEDIA.water.speed} m/s ve sladké vodě při 20 °C a ${MEDIA.steel.speed} m/s pro podélnou vlnu v oceli. Ve vakuu chybí látka pro předávání rozruchu.`,
        ],
      },
    ],
    experiments: [
      {
        id: 'media',
        title: 'Jedna frekvence ve třech látkách',
        target: { tool: 'physics' },
        steps: [
          'Nastav 200 Hz a postupně přepni vzduch, vodu a ocel.',
          'Čti rychlost šíření, vlnovou délku a čísla na prostorové ose.',
          'Přepni na vakuum a sleduj zdroj.',
        ],
        observe: 'Co se změní při výměně prostředí a co zůstane stejné?',
        result:
          'Frekvence zdroje zůstane. V rychlejší látce urazí rozruch za jeden kmit delší vzdálenost. Automatický výřez má stále tři vlnové délky, takže skutečný rozsah čti v metrech. Samotná rychlost kreslené animace závisí i na zvoleném zpomalení.',
      },
    ],
    summary: [
      'Kmitání částí prostředí je podélné.',
      'Šíří se zhuštění a zředění.',
      'Ve vakuu mechanická zvuková vlna nevzniká.',
    ],
    quiz: [
      question(
        'propagation-motion',
        'Jak se pohybuje jedna tečka ve vzduchu?',
        [
          'Cestuje od zdroje až k sondě.',
          'Kmitá nahoru a dolů.',
          'Kmitá kolem svého místa podél směru šíření.',
        ],
        'c',
        'Tečka vzorkuje podélné kmitání. Putuje vzor zhuštění a zředění.',
      ),
      question(
        'propagation-compression',
        'Co pozoruješ v oblasti zhuštění vzduchu?',
        [
          'Vyšší tlak a menší rozestupy.',
          'Nižší tlak a menší rozestupy.',
          'Vyšší tlak a větší rozestupy.',
        ],
        'a',
        'Při stlačení zabírá stejná látka menší objem, takže místní tlak v akustické vlně stoupne.',
      ),
      question(
        'propagation-speed',
        'Ocel a vzduch dostávají stejnou frekvenci. Jak porovnáš rychlosti?',
        [
          'Z rychlosti teček na obrazovce.',
          'Podle hodnot v m/s, protože výřezy mají různé délky.',
          'Z počtu vln na obrazovce.',
        ],
        'b',
        'Automatické měřítko ukazuje tři vlny v každé látce. Číselný údaj v m/s přímo popisuje rychlost šíření.',
      ),
      question(
        'propagation-vacuum',
        'Co se stane se zdrojem ve vakuu?',
        [
          'Může kmitat, ale chybí prostředí pro mechanickou vlnu.',
          'Přestane kmitat kvůli nulové frekvenci.',
          'Zvuk se šíří rychleji než v oceli.',
        ],
        'a',
        'Zdroj může být poháněn dál. Bez látky se jeho mechanické kmitání nepřenese k posluchači.',
      ),
    ],
  },
  {
    id: 'sound-properties',
    title: 'Proč každý zvuk zní jinak?',
    goal: 'Spoj frekvenci, periodu, amplitudu a vlnovou délku s tím, co pozoruješ.',
    intro:
      'Když na kytaře zkrátíš kmitající část struny, tón se zvýší. Co se na vlně změnilo?',
    diagram: 'period',
    sections: [
      {
        title: 'Počet kmitů a doba jednoho kmitu',
        paragraphs: [
          'Frekvence f říká, kolik kmitů proběhne za sekundu. Jednotka je hertz (Hz). Při 100 Hz proběhne 100 kmitů za sekundu. Perioda T je doba jednoho kmitu. Platí T = 1/f. Při 200 Hz vyjde 0,005 s, tedy 5 ms.',
          'U čistých tónů vyšší frekvence obvykle působí jako vyšší tón. Amplituda určuje největší výchylku od rovnováhy. Stejný tón při větší amplitudě obvykle vnímáme hlasitěji, ale vjem závisí i na frekvenci, uchu a poslechu.',
        ],
      },
      {
        title: 'Jak dlouhá je jedna vlna',
        paragraphs: [
          'Vlnová délka λ je vzdálenost mezi nejbližšími stejnými místy v cyklu vlny, třeba mezi dvěma vrcholy. Rychlost v říká, jak rychle se šíří rozruch. Za jednu periodu urazí jednu vlnovou délku. Proto λ = v/f a v = λf.',
          'Ve stejné látce má vlna při dvojnásobné frekvenci poloviční délku. Procenta amplitudy v SINE vyjadřují sílu modelové vlny. Tlak v pascalech nebo akustickou hladinu v decibelech by určilo až kalibrované měření.',
        ],
      },
    ],
    experiments: [
      {
        id: 'wavelength',
        title: 'Porovnej tři vlnové délky',
        target: { tool: 'physics' },
        steps: [
          'Ve vzduchu přepínej 100, 200 a 400 Hz.',
          'Čti periodu a porovnání vlnových délek na společné ose.',
        ],
        observe: 'Kolikrát je vlna při 400 Hz kratší než při 200 Hz?',
        result:
          'Perioda i vlnová délka klesnou na polovinu. Hlavní animace se přiblíží, aby stále ukazovala tři vlny. Skutečný poměr délek vidíš v porovnávacím grafu.',
      },
      {
        id: 'pitch',
        title: 'Měň výšku a amplitudu čistého tónu',
        target: { tool: 'synthesis', preset: 'pure-tone' },
        steps: [
          'Změň frekvenci z 440 na 880 Hz a prohlédni si časovou osu.',
          'Vrať původní frekvenci a změň amplitudu. Poslech spusť, pokud chceš tóny porovnat sluchem.',
        ],
        observe: 'Který ovladač mění délku kmitu a který jeho velikost?',
        result:
          'Frekvence mění periodu i vnímanou výšku jednoduchého tónu. Amplituda mění výšku křivky a za stejných podmínek ovlivňuje vnímanou hlasitost.',
      },
    ],
    summary: [
      'T = 1/f určuje dobu jediného kmitu.',
      'λ = v/f určuje prostorovou délku jednoho cyklu.',
      'Vyšší amplituda a vyšší frekvence popisují různé změny.',
    ],
    quiz: [
      question(
        'properties-period',
        'Jak dlouho trvá jeden kmit při 200 Hz?',
        ['200 ms.', '5 ms.', '0,5 s.'],
        'b',
        'Vyděl sekundu frekvencí. Výsledek 1/200 s je 0,005 s neboli 5 ms.',
      ),
      question(
        'properties-length',
        'Ve stejné látce změníš 200 Hz na 400 Hz. Co udělá vlnová délka?',
        ['Zdvojnásobí se.', 'Zůstane stejná.', 'Klesne na polovinu.'],
        'c',
        'Rychlost v se nemění. Podle λ = v/f má dvojnásobný jmenovatel poloviční výsledek.',
      ),
      question(
        'properties-amplitude',
        'Zvětšíš amplitudu čistého tónu při stejné frekvenci. Co určitě uvidíš?',
        [
          'Vyšší vrcholy relativního signálu.',
          'Více kmitů za sekundu.',
          'Přesně dvojnásobnou subjektivní hlasitost.',
        ],
        'a',
        'Amplituda je velikost kmitu. Počet kmitů řídí frekvence a hlasitost je vjem.',
      ),
      question(
        'properties-hertz',
        'Co znamená údaj 100 Hz?',
        [
          'Jeden kmit každých 100 sekund.',
          'Sto kmitů za sekundu.',
          'Vlna dlouhá 100 metrů.',
        ],
        'b',
        'Hertz vyjadřuje počet cyklů za sekundu. Pro délku vlny potřebuješ znát také rychlost prostředí.',
      ),
    ],
  },
  {
    id: 'wave-superposition',
    title: 'Co se stane, když se zvuky potkají?',
    goal: 'Předpověz zesílení, vyrušení i rytmus rázů.',
    intro:
      'Dva reproduktory mohou na stejném místě zvuk zesílit. Dokážou ho tam také zeslabit?',
    sections: [
      {
        title: 'Sečti hodnoty v jednom okamžiku',
        paragraphs: [
          'Když ve stejném místě působí dvě malé změny tlaku, v lineárním modelu je sečteme. Dva vrcholy dají vyšší vrchol. Vrchol a stejně hluboké údolí se v daném okamžiku vyruší. Tomuto sčítání říkáme superpozice.',
          'Fáze udává, kde je vlna v cyklu. U dvou vln stejné frekvence ve stejné fázi připadnou vrcholy na stejný okamžik. Vzniká konstruktivní interference. Při posunu o půl cyklu (180°) připadne vrchol na údolí. Stejné amplitudy se v ideálním součtu vyruší, tomu říkáme destruktivní interference. Při různých amplitudách zbude rozdíl.',
          'V místnosti se fáze i amplitudy u posluchače mění se vzdáleností od zdrojů a odrazy. Vyrušení na jednom místě proto nestačí k předpovědi ticha všude.',
        ],
      },
      {
        title: 'Rázy',
        paragraphs: [
          'U dvou blízkých frekvencí se vrcholy postupně rozcházejí a zase setkávají. Zvuk kolísá v síle. Pro 440 Hz a 444 Hz je četnost tohoto kolísání |444 − 440| = 4 za sekundu.',
          'Dlouhý pohled ukazuje obálku, tedy průběh velikosti rychlých kmitů. Lineární součet obsahuje původní dva tóny. Čtyři za sekundu je rychlost změn obálky.',
        ],
      },
    ],
    experiments: [
      {
        id: 'add',
        title: 'Sečti soufázové vlny',
        target: { tool: 'synthesis', preset: 'constructive-interference' },
        steps: [
          'Zapni pohled na součet se složkami.',
          'Vypni jednu složku a porovnej výšku vrcholů.',
        ],
        observe: 'Co udělá vrchol, když obě složky zase zapneš?',
        result:
          'Dvě stejně velké soufázové složky dají dvojnásobnou matematickou amplitudu jedné složky.',
      },
      {
        id: 'cancel',
        title: 'Sečti protifázové vlny',
        target: { tool: 'synthesis', preset: 'destructive-interference' },
        steps: [
          'Prohlédni si téměř nulový součet.',
          'Posuň fázi jedné složky od 180° nebo změň její amplitudu.',
        ],
        observe: 'Zůstane součet rovný nule po změně?',
        result:
          'Přesné vyrušení vyžaduje stejnou frekvenci, stejnou amplitudu a protifázi. Po porušení jedné z těchto podmínek uvidíš zbylou vlnu.',
      },
      {
        id: 'beating',
        title: 'Porovnej pomalé a rychlé rázy',
        target: { tool: 'synthesis', preset: 'beats' },
        steps: [
          'Sleduj maxima obálky v dlouhém časovém pohledu.',
          'Změň druhý tón z 444 Hz nejprve na 442 Hz a potom na 448 Hz.',
        ],
        observe: 'Která dvojice mění hlasitost nejrychleji?',
        result:
          'Rozdíly frekvencí jsou 4, 2 a 8 Hz. Proto má dvojice 440 a 448 Hz nejvíce maxim obálky za sekundu.',
      },
    ],
    summary: [
      'Superpozice sčítá okamžité hodnoty.',
      'Výsledek závisí na fázi a amplitudách.',
      'Rychlost rázů je rozdíl dvou blízkých frekvencí.',
    ],
    quiz: [
      question(
        'waves-sum',
        'V jednom okamžiku mají složky hodnoty +0,3 a −0,1. Jaký je součet?',
        ['+0,2.', '+0,4.', '−0,2.'],
        'a',
        'Hodnoty sčítáme se znaménky. Záporná hodnota část kladné vyruší.',
      ),
      question(
        'waves-phase',
        'Co popisuje posun o 180° u dvou sinusovek stejné frekvence?',
        ['Rozdíl 180 Hz.', 'Posun o půl cyklu.', 'Dvojnásobnou amplitudu.'],
        'b',
        'Celý cyklus má 360°. Posun o polovinu přiloží vrchol jedné vlny k údolí druhé.',
      ),
      question(
        'waves-cancel',
        'Jak úplně vyrušíš jednu sinusovku druhou v tomto součtu?',
        [
          'Stačí použít vyšší frekvenci.',
          'Stačí libovolná amplituda při 180°.',
          'Stejná frekvence a amplituda, posun 180°.',
        ],
        'c',
        'Stejná frekvence udrží opačné fáze a stejné amplitudy zajistí přesné vyrušení každé okamžité hodnoty.',
      ),
      question(
        'waves-beats',
        'Kolik maxim obálky za sekundu má dvojice 440 a 448 Hz?',
        ['8.', '444.', '888.'],
        'a',
        'Rázy sledují absolutní rozdíl frekvencí. 448 − 440 = 8.',
      ),
    ],
  },
  {
    id: 'sound-timbre',
    title: 'Proč poznáme kytaru od klavíru?',
    goal: 'Vysvětli rozdíl mezi výškou tónu a jeho barvou.',
    intro:
      'Kytara i klavír mohou zahrát stejný tón. Podle čeho je poznáš se zavřenýma očima?',
    sections: [
      {
        title: 'Jedna složka a celý zvuk',
        paragraphs: [
          'Čistý sinusový tón má jedinou frekvenci. Periodický složený zvuk se opakuje a rychlost tohoto opakování je jeho základní frekvence. Harmonické jsou její celočíselné násobky. K základu 220 Hz tedy patří 440, 660 a 880 Hz jako druhá, třetí a čtvrtá harmonická.',
          'Přidáním harmonické se změní tvar součtu. Pokud je přítomný stejný základ a přidáváš jeho celé násobky, všechny složky se společně opakují po původní periodě.',
        ],
      },
      {
        title: 'Barva zahrnuje i začátek a konec',
        paragraphs: [
          'Barva je vlastnost, díky níž odlišíš zdroje i při podobné výšce tónu a hlasitosti. Přispívá k ní poměr složek i jejich vývoj v čase. Úder kladívka klavíru má jiný začátek než tón hraný smyčcem.',
          'Skutečné zvuky mohou obsahovat i šum, složky mimo celé násobky a krátké přechodové děje. Předvolby SINE ukazují jednoduché součty, ze kterých lze pochopit vliv jednotlivých složek.',
        ],
      },
    ],
    experiments: [
      {
        id: 'sine',
        title: 'Prohlédni si čistý tón',
        target: { tool: 'synthesis', preset: 'pure-tone' },
        steps: ['Sleduj tvar jediné vlny. Případně ji přehraj.'],
        observe: 'Jak vypadá opakování jediné sinusovky?',
        result:
          'Všechny cykly jsou stejné. Křivka je hladká a obsahuje jedinou frekvenci.',
      },
      {
        id: 'partials',
        title: 'Odebírej vyšší harmonické',
        target: { tool: 'synthesis', preset: 'harmonics' },
        steps: [
          'Nech aktivní 220 Hz.',
          'Vypínej a zapínej 440, 660 a 880 Hz a sleduj tvar součtu.',
        ],
        observe: 'Co se změní po odebrání vyšších složek?',
        result:
          'Tvar v jednom cyklu i barva se mění. Přítomných 220 Hz určuje společnou periodu, protože ostatní složky jsou celé násobky.',
      },
      {
        id: 'square',
        title: 'Přibliž obdélníkovou vlnu',
        target: { tool: 'synthesis', preset: 'square-wave-approximation' },
        steps: [
          'Vypni všechno kromě 200 Hz.',
          'Postupně přidávej liché násobky.',
        ],
        observe: 'Jak se mění hrany a ploché části součtu?',
        result:
          'Liché harmonické v této předvolbě přibližují plochy a strmé hrany. Pět složek dává aproximaci. Překmity kolem hran jsou vlastností konečného součtu.',
      },
    ],
    summary: [
      'Harmonické jsou celé násobky základu.',
      'Různé složky mění tvar a barvu.',
      'K barvě přispívá i náběh, doznívání a šum.',
    ],
    quiz: [
      question(
        'timbre-fundamental',
        'Jaký základ má sada 220, 440, 660 a 880 Hz?',
        ['110 Hz.', '440 Hz.', '220 Hz.'],
        'c',
        '220 Hz je přítomný první člen a ostatní jsou jeho druhý, třetí a čtvrtý násobek.',
      ),
      question(
        'timbre-harmonic',
        'Která frekvence je třetí harmonickou k 220 Hz?',
        ['440 Hz.', '660 Hz.', '880 Hz.'],
        'b',
        'Třetí harmonická má frekvenci 3 × 220 Hz.',
      ),
      question(
        'timbre-attack',
        'Dva tóny mají stejnou výšku. Proč mohou znít odlišně?',
        [
          'Mají jiné poměry složek nebo odlišný náběh a doznívání.',
          'Každý stejně vysoký tón má vždy stejnou barvu.',
          'Jediným rozdílem bývá rychlost zvuku ve vzduchu.',
        ],
        'a',
        'Barvu ovlivňuje spektrum i časový vývoj, například začátek úderu do struny.',
      ),
      question(
        'timbre-square',
        'Co získáš sečtením pěti složek obdélníkové předvolby?',
        [
          'Přesný obdélník bez překmitů.',
          'Záznam konkrétního nástroje.',
          'Aproximaci se strmějšími hranami a překmity.',
        ],
        'c',
        'Konečný počet harmonických mění tvar směrem k obdélníku. Ostrý skok přesně tímto konečným součtem nevznikne.',
      ),
    ],
  },
  {
    id: 'digital-sound',
    title: 'Jak počítač zachytí zvuk?',
    goal: 'Vysvětli vznik vzorků a rozdíl mezi časovým grafem a spektrem.',
    intro:
      'Hlas zazní na okamžik, ale telefon ho přehraje později. Co si uložil?',
    diagram: 'sampling',
    sections: [
      {
        title: 'Od vzduchu k číslům',
        paragraphs: [
          'Zvuková vlna působí na citlivou část mikrofonu. Mikrofon převádí její mechanický pohyb na elektrický signál. Zařízení v pravidelných okamžicích měří hodnotu signálu. Každé takové měření tvoří jeden vzorek.',
          'Vzorkovací frekvence určuje počet vzorků za sekundu. 48 000 Hz například dává 48 000 vzorků za sekundu. Skutečná frekvence závisí na zařízení a zvukové cestě. SINE ji zobrazí u hotové nahrávky.',
          'Nyquistova frekvence je polovina vzorkovací frekvence. Při 48 000 Hz je 24 000 Hz. Aby se vysoké frekvence při vzorkování nepřevlékly za nižší, vstup se před vzorkováním filtruje a zaznamenávané pásmo končí pod touto hranicí.',
        ],
      },
      {
        title: 'Dva pohledy na stejný záznam',
        paragraphs: [
          'Časový průběh ukáže, kdy se v nahrávce ozvalo tlesknutí. Spektrum krátkého úseku ukáže, které frekvence v něm mají výrazné zastoupení. Při přehrávání sleduje spektrum aktuální úsek.',
          'Stupnice dBFS vztahuje velikost digitálního signálu k plné digitální škále. Akustická hladina u posluchače závisí i na reproduktorech, hlasitosti přehrávání a prostoru.',
        ],
      },
    ],
    experiments: [
      {
        id: 'record',
        title: 'Porovnej samohlásku a tlesknutí',
        target: { tool: 'recorder' },
        steps: [
          'Použij uloženou nahrávku nebo vědomě spusť nový záznam samohlásky a tlesknutí.',
          'Najdi oba úseky v časovém grafu a sleduj jejich spektrum při přehrávání.',
        ],
        observe:
          'Který děj v čase trvá déle a kde ve spektru čekáš výraznější špičky?',
        result:
          'Pravidelná znělá samohláska často dává řadu harmonických špiček. Krátké tlesknutí má obvykle širší rozložení energie. Záleží na skutečném záznamu a vybraném okamžiku.',
      },
      {
        id: 'no-mic',
        title: 'Náhradní pokus bez mikrofonu',
        target: { tool: 'synthesis', preset: 'pure-tone' },
        steps: [
          'Prohlédni si časový graf sinusovky a přečti údaj 440 Hz.',
          'Představ si měření výšky této křivky v pravidelných časových krocích.',
        ],
        observe:
          'Co ukáže časový graf a kde by měl ideální čistý tón vrchol ve spektru?',
        result:
          'Časový graf ukazuje jednotlivé kmity. Ideální dlouhý čistý tón má složku 440 Hz. Tento pokus používá syntézu a představuje princip bez potřeby nahrávky.',
      },
    ],
    summary: [
      'Vzorky jsou pravidelně zaznamenané hodnoty signálu.',
      'Časový graf ukáže, kdy se něco stalo. Spektrum popíše zastoupené frekvence.',
      'dBFS je digitální reference.',
    ],
    quiz: [
      question(
        'digital-mic',
        'Co dělá mikrofon před digitalizací?',
        [
          'Převádí mechanický zvukový děj na elektrický signál.',
          'Převádí kmitání přímo na seznam hudebních nástrojů.',
          'Přehrává už uložené vzorky.',
        ],
        'a',
        'Mikrofon je převodník. Elektrický signál pak lze pravidelně vzorkovat.',
      ),
      question(
        'digital-rate',
        'Co znamená vzorkovací frekvence 48 000 Hz?',
        [
          'Nahrávka nemůže obsahovat ticho.',
          'Celá nahrávka má délku 48 000 s.',
          'Za sekundu se získá 48 000 hodnot signálu.',
        ],
        'c',
        'Vzorkovací frekvence je počet vzorků za sekundu. Její polovina je Nyquistova frekvence.',
      ),
      question(
        'digital-time',
        'Ve kterém grafu najdeš okamžik tlesknutí?',
        [
          'Ve frekvenční charakteristice filtru.',
          'V časovém průběhu.',
          'V seznamu harmonických předvoleb.',
        ],
        'b',
        'Časový graf má na vodorovné ose čas, takže v něm najdeš polohu krátké události.',
      ),
      question(
        'digital-spectrum',
        'Co znamená výrazná špička spektra u 440 Hz?',
        [
          'Daný úsek obsahuje silnou složku poblíž 440 Hz.',
          'Zvuk byl zaznamenán přesně v čase 440 s.',
          'Na 440 Hz známe tlak v pascalech.',
        ],
        'a',
        'Vodorovná osa spektra je frekvence a výška popisuje velikost složky v daném úseku.',
      ),
    ],
  },
  {
    id: 'fourier-analysis',
    title: 'Dá se zvuk rozebrat na součástky?',
    goal: 'Rozliš hledání frekvenčních složek a přibližnou rekonstrukci.',
    intro: 'Když ze sinusovek umíme složit složitou vlnu, dá se cesta obrátit?',
    sections: [
      {
        title: 'Hledání složek',
        paragraphs: [
          'Při skládání znáš vlny předem a sčítáš je. Při rozkladu máš hotový signál a zkoumáš, které frekvence jsou v něm zastoupené. Představ si porovnání úseku se zkušebními vlnami, které se liší frekvencí i tím, kde začínají v cyklu.',
          'Fourierova analýza je obecný způsob rozkladu na frekvence. Fourierova transformace popisuje přechod k frekvenčnímu pohledu. Pro konečný seznam digitálních vzorků používáme diskrétní Fourierovu transformaci (DFT). FFT je rychlý algoritmus pro výpočet téže DFT.',
          'Výsledek popisuje amplitudu a fázi složek. Amplituda určuje jejich velikost a fáze jejich posun v čase. Dva nástroje mohou přispívat ke stejné frekvenci, takže ze samotného rozkladu nelze jednoznačně určit původ každé složky.',
        ],
      },
      {
        title: 'Co změní výběr úseku',
        paragraphs: [
          'Když analyzuješ jen krátký kousek, dva blízké tóny mohou splývat. Delší úsek zpřesní rozlišení, pokud jsou v něm tóny dostatečně stálé. Přidání nul vyplní jemnější síť grafu, ale nepřidá nové měření.',
          'SINE pro rozklad zeslabí okraje úseku Hannovým oknem, aby omezila rozlití energie výrazné složky k okolním frekvencím. Zobrazený součet využívá vybrané dominantní složky oknovaného úseku. Když část složek vynecháš nebo se zvuk v úseku mění, součet se může od originálu lišit.',
        ],
      },
    ],
    experiments: [
      {
        id: 'decompose',
        title: 'Odeber složky ze součtu',
        target: { tool: 'fourier' },
        steps: [
          'Otevři uložený záznam. Pokud chybí, přejdi přes tlačítko nástroje do rekordéru a záznam spusť ručně.',
          'Vyber úsek a porovnej různé délky. Sleduj frekvence, amplitudy a fáze.',
          'Vypínej složky a porovnej součet s původním průběhem. Případný poslech spusť ručně.',
        ],
        observe: 'Co z původního průběhu zůstane po vypnutí výrazné složky?',
        result:
          'Ze součtu zmizí její příspěvek. Nástroj vybírá dominantní složky z konečného oknovaného úseku, takže výsledný průběh je přiblížení.',
      },
      {
        id: 'reverse',
        title: 'Vyzkoušej opačný postup bez nahrávky',
        target: { tool: 'synthesis', preset: 'harmonics' },
        steps: [
          'Prohlédni si známé frekvence.',
          'Odebírej složky a sleduj jejich příspěvek k součtu.',
        ],
        observe: 'Co bys při rozkladu hledal, kdybys znal jen součet?',
        result:
          'Hledal bys frekvence, jejich velikosti a fáze. Pokus pracuje s předem známými složkami a ukazuje opačný směr než rozklad.',
      },
    ],
    summary: [
      'DFT popisuje frekvenční složky konečného seznamu vzorků.',
      'FFT počítá DFT efektivně.',
      'Součet vybraných složek dává přiblížení.',
    ],
    quiz: [
      question(
        'fourier-goal',
        'Na jakou otázku odpovídá Fourierův rozklad?',
        [
          'Jaký mikrofon byl použit?',
          'Které frekvence a s jakým příspěvkem v signálu vystupují?',
          'Kolik metrů je zdroj daleko?',
        ],
        'b',
        'Rozklad odhalí frekvenční obsah včetně velikostí a fází. Sám neurčuje přístroj ani vzdálenost.',
      ),
      question(
        'fourier-fft',
        'Jaký je vztah DFT a FFT?',
        [
          'FFT je rychlý postup pro výpočet DFT.',
          'FFT je vyhrazená pro mikrofony, DFT pro reproduktory.',
          'Každá vytváří jiný fyzikální druh vlny.',
        ],
        'a',
        'DFT určuje výsledek transformace. FFT je způsob, jak jej spočítat s menším množstvím operací.',
      ),
      question(
        'fourier-reconstruction',
        'Proč se součet několika složek může lišit od záznamu?',
        [
          'Každá frekvence se při výpočtu zdvojnásobí.',
          'Fáze složek nikdy nemá vliv.',
          'Používáme jen vybrané složky konečného oknovaného úseku.',
        ],
        'c',
        'Vynechané složky v součtu chybějí. Okno navíc tlumí okraje analyzovaného úseku.',
      ),
      question(
        'fourier-window',
        'Co obvykle pomůže rozlišit dva blízké stálé tóny?',
        [
          'Přidat jen více nul.',
          'Analyzovat delší úsek obsahující oba tóny.',
          'Zobrazit spektrum s větší svislou osou.',
        ],
        'b',
        'Delší skutečný úsek obsahuje více informace o tónech. Nuly zjemní body spektra, ale stejné tóny fyzikálně neoddělí.',
      ),
    ],
  },
  {
    id: 'sound-equalization',
    title: 'Jak můžeme změnit zvuk?',
    goal: 'Předpověz, které části spektra změní ekvalizér.',
    intro: 'Proč je řeč po telefonu tenčí než řeč člověka přímo vedle tebe?',
    sections: [
      {
        title: 'Filtry mění poměr složek',
        paragraphs: [
          'Ekvalizér různě zesiluje a zeslabuje části frekvenčního pásma. Basy obvykle označují dolní část, středy prostřední a výšky horní. Hranice volíme podle zvuku a účelu úpravy.',
          'Dolní police (low-shelf) upravuje hlavně oblast pod zvolenou frekvencí. Špičkový filtr (peaking) působí kolem nastaveného středu. Horní police (high-shelf) mění hlavně oblast nad zvolenou frekvencí.',
          'Zesílení 0 dB odpovídá poměru amplitud 1. Převod je G = 10^(dB/20), takže +6 dB dává přibližně dvojnásobnou amplitudu. Vnímaná hlasitost se podle tohoto násobku přímo neurčuje.',
        ],
      },
      {
        title: 'Co ukazují dva různé grafy',
        paragraphs: [
          'Spektrum popisuje konkrétní vstupní nebo upravený zvuk. Charakteristika filtru říká, jakým poměrem filtr změní každou frekvenci. I když na vstupu není žádný tón v daném pásmu, filtr má v tomto pásmu definovaný účinek.',
          'SINE mění přehrávaný signál a původní uložený záznam zůstává k dispozici. Pod vodou, Vysílačka a Telefon jsou názorné zvukové efekty. Tlačítko pro původní zvuk vrátí poslech bez nastavených úprav.',
        ],
      },
      {
        title: 'Řešený příklad bez nahrávky',
        paragraphs: [
          'Představ si hluboký a vysoký tón o stejné amplitudě. Nastavíš horní polici. Na frekvenci vysokého tónu ukazuje charakteristika filtru přibližně −6 dB, proto jeho amplituda klesne asi na polovinu. Na frekvenci dostatečně hlubokého tónu je křivka blízko 0 dB, takže jeho amplituda zůstane téměř stejná.',
          'Údaj −6 dB jsme odečetli pro konkrétní frekvenci. V přechodové oblasti se účinek police mění s frekvencí. Poloviční amplituda také neznamená přesně poloviční vnímanou hlasitost.',
        ],
      },
    ],
    experiments: [
      {
        id: 'filter',
        title: 'Porovnej původní a upravené spektrum',
        target: { tool: 'equalizer' },
        steps: [
          'Použij uloženou nahrávku. Pokud ji nemáš nebo nemůžeš nahrávat, projdi řešený příklad výše.',
          'Zapni ekvalizér, zeslab nejprve dolní a potom horní police a porovnej charakteristiku i spektra.',
          'Volitelně spusť poslech, zkus předvolby a nakonec obnov původní zvuk.',
        ],
        observe:
          'Které složky se změní po zeslabení výšek? Co čekáš u signálu složeného z hlubokého a vysokého tónu?',
        result:
          'Horní police ztlumí vyšší tón vzhledem k hlubokému. Charakteristika ukáže nastavené zeslabení, i kdyby záznam v tomto pásmu žádný tón neměl. Původní vzorky se tím nepřepíšou.',
      },
    ],
    summary: [
      'Ekvalizér mění složky podle frekvence.',
      'Spektrum popisuje signál a charakteristika účinek filtru.',
      'Úpravy poslechu ponechávají původní záznam k dispozici.',
    ],
    quiz: [
      question(
        'eq-shelf',
        'Který filtr použiješ k zeslabení frekvencí hlavně nad zvolenou hranicí?',
        ['Horní polici.', 'Dolní polici.', 'Špičkový filtr nastavený na basy.'],
        'a',
        'Horní police se nastavuje pro oblast vysokých frekvencí.',
      ),
      question(
        'eq-neutral',
        'Co znamená nastavit zesílení filtru na 0 dB?',
        [
          'Záznam úplně ztichne.',
          'Amplituda se zdvojnásobí.',
          'Poměr amplitud je 1.',
        ],
        'c',
        'Zesílení 0 dB znamená násobení amplitudy jedničkou. Ticho by vyžadovalo nulový výstup.',
      ),
      question(
        'eq-graphs',
        'Který graf ukáže, co filtr udělá s případným tónem 1 000 Hz?',
        [
          'Časový průběh původní nahrávky.',
          'Frekvenční charakteristika filtru.',
          'Spektrum původního zvuku.',
        ],
        'b',
        'Charakteristika ukazuje zesílení či útlum pro danou frekvenci bez ohledu na obsah aktuálního vstupu.',
      ),
      question(
        'eq-original',
        'Co zůstane uložené po úpravě výšek?',
        [
          'Původní záznam, který lze přehrát i bez úprav.',
          'Jen odfiltrované výšky.',
          'Předvolba namísto zvuku.',
        ],
        'a',
        'V SINE se filtruje přehrávání. Původní uložené vzorky zůstávají dostupné i pro rozklad.',
      ),
    ],
  },
] as const satisfies readonly Lesson[];
