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
