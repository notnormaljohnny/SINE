import { firstSteps, type CourseStep, type DemoMode } from './firstLesson';

const demo = (
  id: string,
  title: string,
  text: string,
  mode: DemoMode,
  practice?: string,
): CourseStep => ({
  id,
  title,
  text,
  content: { kind: 'demo', mode, practice },
  task: practice ? id : undefined,
});
const review = (text: string): CourseStep => ({
  id: 'review',
  title: 'Shrnutí a kvíz',
  text,
  content: { kind: 'quiz' },
});

export const curriculum = {
  'what-is-sound': firstSteps,
  'sound-propagation': [
    demo(
      'transfer',
      'Cesta zvuku',
      '**Mechanická porucha** se předává mezi sousedními částmi látky. Sleduj membránu a postup vrcholů doprava. Model ukazuje už ustálenou vlnu.',
      'propagation',
    ),
    demo(
      'density',
      'Zhuštění a zředění',
      'Kde jsou částice blíž k sobě, vzniká **zhuštění**. Pod vrcholy tlakové křivky jsou stlačenější oblasti, pod údolími zředěné.',
      'propagation',
    ),
    demo(
      'longitudinal',
      'Podélný pohyb',
      'Částice kmitá rovnoběžně se směrem šíření. Zvýrazněný bod se vrací k rovnováze, oblast zhuštění postupuje dál.',
      'tracking',
    ),
    demo(
      'speed',
      'Rychlost na stejné dráze',
      '**Rychlost šíření** říká, jak daleko porucha dojde za sekundu. Závisí na pružnosti i hustotě. Na společné dráze 10 m platí t = s/v.',
      'travel',
    ),
    demo(
      'materials',
      'Vzduch, voda a ocel',
      'Změň prostředí. Graf ustálené vlny vždy ukazuje tři vlnové délky. Pro srovnání rychlostí použij časy na stejné dráze.',
      'materials',
      'Najdi prostředí, ve kterém porucha urazí 10 m nejrychleji.',
    ),
    demo(
      'empty',
      'Když látka chybí',
      'Ve vakuu se zdroj může hýbat. Bez částic se mechanická porucha nepředává a dobu průchodu nelze vypočítat.',
      'vacuum',
      'Vyber prostředí, kterým mechanická vlna neprojde.',
    ),
    review(
      'Částice kmitají kolem rovnováhy. Porucha postupuje rychlostí danou prostředím.',
    ),
  ],
  'sound-properties': [
    demo(
      'pitch',
      'Co dělá tón vyšším?',
      '**Frekvence** je počet kmitů za sekundu. Jeden hertz znamená jeden kmit za sekundu. Porovnej tóny při stejné úrovni modelu.',
      'tone',
    ),
    demo(
      'period',
      'Doba jednoho kmitu',
      '**Perioda** trvá T = 1/f. Při 200 Hz má jeden kmit 5 ms, při 400 Hz 2,5 ms. Graf stále ukazuje stejných 20 ms.',
      'tone',
      'Zdvojnásob výchozích 200 Hz, aby se perioda zkrátila na polovinu.',
    ),
    demo(
      'level',
      'Výška tónu a amplituda',
      'Amplituda udává krajní odchylku. Měň ji bez změny frekvence. Subjektivní hlasitost závisí i na sluchu a frekvenci.',
      'level',
      'Zvětši amplitudu nad 35 % a ponech 200 Hz.',
    ),
    demo(
      'length',
      'Délka v prostoru',
      '**Vlnová délka** je vzdálenost stejných míst sousedních kmitů. Ve stejném prostředí platí λ = v/f. Tady jsou obě vlny na společné ose v metrech.',
      'length',
    ),
    demo(
      'relation',
      'Když se frekvence zdvojnásobí',
      'Za jednu periodu urazí porucha jednu vlnovou délku. Odtud v = fλ. Při neměnné rychlosti má dvojnásobná frekvence poloviční vlnovou délku.',
      'length',
      'Nastav vlnovou délku na polovinu oproti referenci 200 Hz.',
    ),
    review(
      'Časový graf ukazuje periodu v sekundách. Prostorový graf ukazuje vlnovou délku v metrech.',
    ),
  ],
  'wave-superposition': [
    demo(
      'sum',
      'Dvě vlny se setkají',
      '**Superpozice** znamená součet okamžitých hodnot. Zkontroluj dvě složky a výsledek na společném měřítku.',
      'constructive',
    ),
    demo(
      'together',
      'Vlny ve stejné fázi',
      'Při stejné frekvenci a stejné fázi se maxima sejdou. Dvě stejně velké vlny dávají dvojnásobnou amplitudu matematického součtu.',
      'constructive',
      'Nastav obě amplitudy na stejnou nenulovou hodnotu a fázový rozdíl na 0°.',
    ),
    demo(
      'opposite',
      'Vlny v protifázi',
      'Při posunu 180° mají dvě stejně velké složky opačné hodnoty. V jedné pozici se mohou vyrušit. V místnosti to neplatí všude.',
      'destructive',
      'Dosáhni téměř nulového součtu při obou nenulových složkách.',
    ),
    demo(
      'unequal',
      'Co zbude po vyrušení',
      'Když se amplitudy liší, zůstane jejich rozdíl. Změň jen druhou amplitudu při 180°.',
      'destructive',
    ),
    demo(
      'beats',
      'Kolísání síly tónu',
      'U blízkých frekvencí se součet střídavě zesiluje a zeslabuje. **Rázy** mají frekvenci |f₁ − f₂|. Obálka ukazuje velikost kmitání.',
      'beats',
      'Ponech první tón 440 Hz a nastav čtyři rázy za sekundu.',
    ),
    review(
      'Interference se mění s relativní fází. Úplné vyrušení vyžaduje stejnou velikost opačných hodnot.',
    ),
  ],
  'sound-timbre': [
    demo(
      'pure',
      'Jedna sinusová složka',
      'Čistý tón tvoří jediná frekvence. Použij ho jako referenci pro porovnání složených tónů.',
      'pure',
    ),
    demo(
      'partials',
      'Základ a harmonické',
      '**Harmonické** jsou celočíselné násobky základní frekvence. Při 220 Hz jsou další složky 440, 660 a 880 Hz.',
      'harmonics',
      'Ponech základ a zapni druhou a třetí harmonickou. Čtvrtou vypni.',
    ),
    demo(
      'square',
      'Liché složky mění tvar',
      'První, třetí, pátá a další liché harmonické přibližují symetrickou obdélníkovou vlnu. Jejich amplitudy klesají jako 1/n. Konečný počet složek dává aproximaci.',
      'square',
    ),
    demo(
      'envelope',
      'Stejné frekvence, jiný náběh',
      '**Obálka** říká, jak se mění velikost zvuku. Porovnej dva ilustrativní náběhy a dozvuky stejného syntetického tónu.',
      'envelope',
    ),
    review(
      'Barvu zvuku ovlivňuje spektrum, náběh a dozvuk. Skutečné nástroje mohou mít i neharmonické a šumové složky.',
    ),
  ],
  'digital-sound': [
    demo(
      'measure',
      'Od mikrofonu k číslům',
      'Mikrofon převádí změny tlaku na elektrický signál. Převodník jej měří v pravidelných okamžicích. Každé takové číslo je **vzorek**.',
      'sampling',
    ),
    demo(
      'sample',
      'Spojitý signál a vzorky',
      'Čára je modelový sinus, body jsou skutečné hodnoty v časech n/fₛ. Zde jde o pomalé modelové hodnoty v jednotkách Hz.',
      'sampling',
    ),
    demo(
      'alias',
      'Když měříme příliš pomalu',
      'Pro ideální rekonstrukci pásmově omezeného signálu musí být fₛ větší než dvojnásobek nejvyšší složky. **Nyquistova frekvence** je fₛ/2. Antialiasingový filtr omezuje vstupní pásmo.',
      'sampling',
      'Nastav vzorkovací frekvenci tak nízko, aby se objevil alias.',
    ),
    demo(
      'quantize',
      'Zaokrouhlení velikosti',
      '**Kvantování** vybírá nejbližší povolenou amplitudovou úroveň. Porovnej skutečné hodnoty vzorků se zaokrouhlenými. Model představuje rovnoměrné úrovně, konkrétní převodník může pracovat jinak.',
      'quantize',
    ),
    demo(
      'spectrum',
      'Časový průběh a spektrum',
      'Časový graf ukazuje průběh, spektrum ukazuje zastoupené frekvence. dBFS se vztahuje k digitálnímu plnému rozsahu. Akustická hladina dB SPL vyžaduje kalibrované měření tlaku.',
      'recording',
    ),
    demo(
      'own',
      'Vlastní krátký zvuk',
      'Porovnej samohlásku a tlesknutí. Mikrofon je volitelný. Při odmítnutí oprávnění nebo bez zařízení použij připravený místní signál.',
      'recording',
      'Zobraz spektrum skutečného vzorkovaného signálu a odečti dominantní frekvenci.',
    ),
    review(
      'Vzorkování vybírá okamžiky měření, kvantování vybírá dovolené úrovně. Každý graf odpovídá na jinou otázku.',
    ),
  ],
  'fourier-analysis': [
    demo(
      'known',
      'Součet známých tónů',
      'Ze známých sinusových složek vznikne jediný časový průběh. Sleduj, kde se známé frekvence objeví v jeho spektru.',
      'known',
    ),
    demo(
      'transform',
      'Od průběhu ke složkám',
      '**DFT** rozebírá konečný seznam vzorků. **FFT** je rychlý algoritmus pro stejný výpočet. Podívej se na vypočtené složky, jejich amplitudy a fáze.',
      'components',
    ),
    demo(
      'window',
      'Co mění délka úseku',
      'Krátký úsek může blízké tóny slít. Hannovo okno zeslabuje okraje. Jemnější mřížka doplněním nul nenahradí delší skutečné měření.',
      'components',
    ),
    demo(
      'rebuild',
      'Skládání zpět',
      'Vyber vypočtené složky a porovnej výsledek s původním úsekem na stejných osách. Amplitudy samy nestačí, záleží také na fázích.',
      'reconstruction',
      'Nech zapnutou jen nejsilnější nalezenou složku a ověř změnu součtu.',
    ),
    demo(
      'real',
      'Rozklad jiného zvuku',
      'Vyzkoušej známý signál nebo vlastní krátkou výukovou nahrávku. Několik dominantních složek dává aproximaci oknovaného úseku, zvlášť u proměnlivého zvuku.',
      'reconstruction',
    ),
    review(
      'Rozklad závisí na vzorkování, délce úseku, okně a obsahu signálu. Frekvence neurčuje původní zdroj.',
    ),
  ],
  'sound-equalization': [
    demo(
      'two-tones',
      'Který tón se změní?',
      'Syntetický signál obsahuje hluboký a vysoký tón i složky mezi nimi. **Ekvalizér** mění amplitudy podle frekvence.',
      'highshelf',
    ),
    demo(
      'db',
      'Co znamená změna v dB',
      'Amplitudový poměr je G = 10^(dB/20). Změna 0 dB dává 1, −6 dB asi 0,501 a +6 dB asi 1,995. Jde o amplitudu, ne přímé měřítko vnímané hlasitosti.',
      'highshelf',
      'Zeslab vysoký tón alespoň o 6 dB víc než hluboký.',
    ),
    demo(
      'lows',
      'Dolní police',
      'Dolní police upraví hlavně frekvence pod zvolenou oblastí. Sleduj rozdíl mezi skutečným spektrem a účinkem filtru.',
      'lowshelf',
    ),
    demo(
      'middle',
      'Středy pod lupou',
      'Špičkový filtr mění oblast kolem zvoleného středu. I bez vstupního tónu v daném místě má filtr definovanou charakteristiku.',
      'peaking',
      'Zvýrazni kolem 1 kHz alespoň o 3 dB proti hlubokému tónu.',
    ),
    demo(
      'effects',
      'Telefon, vysílačka a pod vodou',
      'Předvolby představují ilustrativní změny pásma. Porovnej původní a upravený zvuk. Charakteristika v dB popisuje filtr, spektrum v dBFS popisuje konkrétní signál.',
      'effects',
    ),
    review(
      'Ekvalizér mění poměr složek přehrávaného zvuku. Původní vzorky si můžeš porovnat s výstupem.',
    ),
  ],
} satisfies Record<string, readonly CourseStep[]>;
