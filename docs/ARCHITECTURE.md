# Architektura SINE

Vstupní bod `src/main.tsx` připojí React k dokumentu. `App.tsx` sdílí stav rekordéru mezi záložkami pro nahrávání, spektrum a rozklad a spravuje přepínání zvukových experimentů. Verze se čte z `package.json`.

## Hranice modulů

- `features/recorder` řídí průběh nahrávání a přehrávání.
- `features/analyzer` zobrazí výsledky analýzy z DSP vrstvy.
- `features/synthesizer` řídí ovládací prvky aditivní syntézy a používá stejnou funkci pro grafy i generování PCM.
- `storage/recordings.ts` zprostředkuje lokální úložiště přes rozhraní nezávislé na Reactu.
- `features/education` obsahuje výukový obsah a scénáře experimentů.
- `features/assistant` zprostředkuje předem připravenou kontextovou nápovědu.

Funkční moduly smějí využívat prezentační komponenty, audio vrstvu, DSP a pracovní vlákna. Audio vrstva a reprezentace PCM jsou nezávislé na Reactu. Budoucí DSP výpočty pracují s PCM a nepotřebují `AudioContext`.

## Audio, soukromí a kompatibilita

Přístup k mikrofonu vyžádej až po akci uživatele a počítej s odmítnutím oprávnění i nedostupným zařízením. Při ukončení nebo chybě zastav stopy a uvolni prostředky. Nahrávka má mít nejvýše deset sekund. Při importu ověř velikost, podporovaný formát a po dekódování délku. Audio zpracovávej lokálně. Detekuj dostupnost potřebných API a formátů, zejména na mobilních prohlížečích.

## DSP a výkon

Rozhraní DSP musí uvádět jednotky a vzorkovací frekvenci. Testuj známé signály, normalizaci, okénkování, DC složku, Nyquistovu frekvenci, fázi a toleranci rekonstrukce. Spektrum popisuje složky signálu a samo o sobě neurčuje fyzické zdroje zvuku. Výpočetně náročné úlohy přesuň po změření výkonu do Web Workeru. Ošetři zastaralé výsledky při rychlé změně vstupů a u přenosu bufferů stanov vlastnictví dat.

## Záznam mikrofonu a graf

Kliknutí zahájí aktivaci Web Audio a žádost pouze o mikrofon. Mono je preference vstupu. U voleb AGC, potlačení šumu a ozvěny, které prohlížeč zná, aplikace nejprve požaduje vypnutí pomocí `exact: false`. Pokud zařízení těmto omezením nevyhoví, opakuje žádost s `ideal: false`. Nastavení viditelná pro web nezaručují vypnutí zpracování v systému či zařízení. `AbortController` řídí zrušení a pozdě získaný stream se uvolní.

Hlavní cesta používá `AudioWorklet`. Procesor čte PCM bloky z mikrofonního uzlu, průměruje dostupné kanály a zastaví sběr po `floor(10 × sampleRate)` skutečně přijatých vzorcích nebo po ručním zastavení. Poslední rozpracovaný blok odešle před dokončením. Výstupní audio uzel má tichý výstup a spojení s destinací pouze udržuje graf aktivní. PCM používá skutečnou frekvenci audio kontextu, nikoli požadovanou frekvenci zařízení. Délka je počet vzorků dělený touto frekvencí. Čekání na start ani mezery, kdy procesor nedostane vstupní data, nevytvářejí doplněné vzorky.

Při chybě nebo odpojení zařízení se záznam ukončí s chybou. Dokončení i zrušení odpojí uzly, zavře port a audio kontext a uvolní mikrofonní stopy. Přehrávač načítá původní mono PCM bez úpravy hlasitosti.

MediaRecorder je náhradní cesta, pokud AudioWorklet chybí nebo jeho inicializace selže před připojením mikrofonního zdroje. UI zobrazí přípravu až do prvního PCM bloku nebo události `start` MediaRecorderu. Zrušení během přípravy uvolní vstup a audio kontext. Časovač běží od jeho události `start`, poslední blok se zpracuje před uvolněním stop a dekódování poskytne skutečné PCM. Kodek, případné převzorkování a odlišné časování prohlížeče mohou ovlivnit délku. Při dřívějším pětisekundovém limitu test na MacBooku naměřil 4,3–4,7 s. Bez časové stopy prohlížeče a původního zakódovaného záznamu nelze určit, zda tato odchylka vznikala při náběhu vstupu, kódování nebo dekódování. Přímý sběr odstraňuje rozdíl mezi časovačem a počtem přijatých vzorků i závislost na kodeku.

AudioWorklet předává PCM po blocích přibližně 10 ms a hlavní vlákno je připojuje do jednoho předem alokovaného bufferu. Počet přijatých vzorků určuje polohu grafu i odpočet. Canvas kontroluje nové vzorky přes `requestAnimationFrame` a při změně dopočítá pouze nové minimum a maximum pro každý sloupec v rozlišení Canvasu. Při změně rozměrů znovu agreguje dosavadní data. Když se snímek opozdí, další snímek zpracuje celý dosud nevykreslený úsek. Odpočet se aktualizuje nezávisle po desetinách sekundy.

Živá osa má rozsah 0–10 s. U MediaRecorderu je živý náhled z analyzéru časově vzorkovaný a mezery může vynechat. Výsledný graf vychází z uloženého PCM. Svislé měřítko je vizuální a relativní vůči největší dosavadní špičce, se spodní mezí 0,001, aby nulový signál i velmi slabý šum zůstaly blízko středu.

## Fourierův rozklad v 0.4.0

Výběr v časovém grafu pracuje s indexy PCM a je nezávislý na pozici přehrávání. Délka 10, 50 nebo 100 ms se zaokrouhlí na nejbližší počet vzorků. Kratší nahrávka použije všechny dostupné vzorky. Při posunutí se celý výběr drží mezi začátkem a koncem nahrávky.

Rozklad aplikuje Hannovo okno na vybraný výřez a doplní nuly alespoň na 4096 bodů, případně na nejbližší vyšší mocninu dvou. Inverzní příspěvky vybraných FFT koeficientů skládají aproximaci oknovaného signálu. Sčítají se pouze zaškrtnuté složky. Původní výřez pro graf i poslech vychází z neoknovaného PCM. Přesnost závisí na délce výřezu, poloze tónů vůči FFT mřížce a obsahu signálu. Živé spektrum při přehrávání má nadále samostatné 4096bodové okno.

Přehrávač srovnání vytváří jeden zdroj pro aktivní výřez a opakování řídí příznakem Web Audio. Do bufferu kopíruje stejná data, která používá graf. Oba výřezy mají společný strop amplitudy proti přebuzení a na kopii pro poslech se uplatní nejvýše půlmilisekundové přechody na krajích. Změna analyzovaného výběru nebo složek ukončí aktivní zdroj.

## Záložky, syntéza a místní úložiště v 0.5.0

Aplikace udržuje nastavení experimentů při změně záložky. Přechod pozastaví přehrávání celé nahrávky nebo ukončí poslech krátkého výřezu či syntézy. Pokud probíhá nahrávání nebo žádost o mikrofon, přechod ji zruší. Samostatné grafy a překryv používají společnou časovou osu. Výpočet syntézy převádí fázi na radiány a pro grafy i PCM používá stejnou sinusovou funkci. Společné zeslabení omezuje horní odhad špičky při poslechu na 0,8. Jen přehrávaná ukázka má na obou koncích 15 ms přechod.

Úložiště zapisuje jedinou položku se vzorky Float32 a vzorkovací frekvencí. Čtení i změny čekají na dokončení transakce a požadavky v jedné instanci jdou postupně. Stav rekordéru odmítne pozdní načtení po uložení nebo smazání. Chyba zápisu nechá nahrávku v paměti a UI nabízí nový pokus. Vymazání se týká pouze položky nahrávky. Datová vrstva nemá závislost na Reactu. Všechny potřebné soubory se sestavují lokálně pro běh bez internetu z lokálního serveru a pro budoucí zabalení do Electronu.

## Desktop v 0.6.0

Electron main process vytvoří izolovaný a sandboxovaný renderer bez Node.js a preloadu. Produkční protokol `app://sine` servíruje soubory z distribučního adresáře uvnitř ASAR. Vrací přísnou CSP, session blokuje síťové a souborové požadavky a okno odmítá cizí navigaci i vyskakovací okna. Vývojový režim načítá pouze lokální Vite se samostatným profilem.

Oprávnění je vyhrazeno hlavnímu rámci aplikace a mikrofonu. macOS používá žádost Electronu a český popis v Info.plist. AudioWorklet se načítá ze stejného originu jako renderer. Default session má trvalý profil a IndexedDB používá stabilní origin. Packager přenáší do macOS aplikace stávající webové licence a oficiální oznámení z distribučního archivu Electronu a Chromia.

## Ekvalizér v 0.7.2

Přehrávač rekordéru vede původní buffer přes dolní policový filtr, špičkový filtr s Q = 1 a horní policový filtr. Obě police používají sklon S = 1. GainNode a automatizace AudioParam plynule přepínají aktivaci jednotlivých filtrů a celkový bypass. Přepnutí ani tažení nerestartuje zdroj. Posun přehrávání vytvoří nový zdroj a vynuluje historii filtrů. Při zesilování pásem odhaduje výstupní rezervu ze špičky původního PCM a součtu kladných nastavení aktivních filtrů. Měkký omezovač zachytí zbývající špičky. Zcela vypnutá filtrace vede původní signál přímo.

V živém režimu dva AnalyserNode poskytují časová okna před filtry a na konečném výstupu pro stejnou Hannovu FFT. Okna končí u posledního dostupného audio bloku. Při zastavení se pro statický náhled zpracuje pouze vybrané okno s nanejvýš 150 ms vzorků na ustálení filtrů. Kód statického filtru a teoretické charakteristiky používá [Audio EQ Cookbook](https://www.w3.org/TR/audio-eq-cookbook/). Charakteristika v dB vychází z přenosů aktivních filtrů před ochranou hlasitosti. Naměřená spektra používají samostatnou stupnici dBFS. V grafu se 20 Hz shoduje s levou hranou a hodnota křivky na okraji vzniká interpolací. Zobrazí se nejvýš jedno spektrum a případně charakteristika EQ. Sonda uvádí skutečný FFT bin vybraného spektra.

Limit nahrávky se zvýšil na deset sekund. IndexedDB dál používá stejnou položku se vzorky a vzorkovací frekvencí. Stávající kratší nahrávky nepotřebují migraci.

Společné CSS ponechává rozložení záložek a ovládacích prvků, osy grafů, překryvy pro kurzory a výběr úseku a viditelné zaměření klávesnicí. Grafy používají bílé pozadí a světlé pomocné čáry, barevné křivky rozlišují data.

## Fyzika zvuku v 0.8.0

Výchozí záložka používá modul `features/education/physics`. `waveModel.ts` počítá periodu, vlnovou délku, rozlišení výřezu a harmonickou vlnu nezávisle na Reactu. `SoundPhysics.tsx` drží parametry i společnou fázi zdroje. Jediná smyčka `requestAnimationFrame` kreslí z jednoho okamžiku do tří Canvasů pomocí `drawWave.ts`. Po opuštění záložky nebo skrytí dokumentu se smyčka zastaví. Pokračuje ze zachované fáze. ResizeObserver upravuje rozlišení plátna podle rozměrů a hustoty pixelů.

Jednorozměrná postupná vlna používá fázi θ = 2π(ft − x/λ). Částice kmitá podle sin θ, relativní tlak nebo komprese podle cos θ. Maximum komprese je tam, kde prostorová derivace výchylky dosahuje záporného extrému. Maximální zobrazovaná výchylka je menší z 30 % rozestupu částic a λ/(8π). Model tak zachová jejich pořadí při libovolné fázi. Poměr modelového a zobrazovaného času je 1:500, 1:1000 nebo 1:2000. Měřítko amplitudy je bezrozměrné a společné pro oba grafy.

Fyzikální simulace používá výukový rozsah 20–500 Hz a začíná na 200 Hz. Automatické měřítko zobrazuje tři vlnové délky. Pevné zachová vzdálenost v metrech. Výchozí rozsah ve vzduchu je 5,145 m. Počet sloupců částic vychází z počtu vlnových délek, s nejméně deseti sloupci na vlnovou délku, rozestupem alespoň 3 CSS px a stropem 180 sloupců na řadu. Z aktuálního rozestupu se odvozuje velikost částic i omezení jejich výchylky. Při výchozím pevném rozsahu ve vzduchu stačí k zobrazení 500 Hz Canvas široký alespoň 287 CSS px včetně okrajů. Prostorová křivka má vlastní limit 12 CSS px na vlnovou délku a může zůstat viditelná i bez částic. Při překročení limitu se nabídne návrat k automatickému měřítku. Časový graf zůstává dostupný. Virtuální sonda při zmenšení rozsahu zůstane uvnitř výřezu. Její časová křivka analyticky ukazuje poslední tři periody při aktuálních parametrech. Identický modelový vzorek tvoří její pravý bod a bod na prostorové křivce. Vakuum používá pouze kmitání zdroje.

Prostředí jsou samostatné homogenní modely s orientačními rychlostmi 343, 1480 a 5960 m/s pro vzduch při 20 °C, vodu a podélnou elastickou vlnu v oceli. Model nepočítá přechody mezi prostředími. V oceli používá relativní kompresi jako popis podélného stlačení. Simulace nepoužívá mikrofon ani zvukový výstup.

## Výukové experimenty v 0.8.0

`features/education/wavePresets.ts` ukládá šest předvoleb pod stálými identifikátory. Po zvolení se parametry zkopírují do jediného stavu syntézy. Ruční úprava odpojí popis původního experimentu. Změna předvolby také zastaví případný poslech. Nativní rozbalovací vysvětlivky v jednotlivých nástrojích sdílejí komponentu `LearningNote`.

Graf používá matematický součet bez úpravy pro poslech. PCM vychází ze stejného součtu se společným ochranným zeslabením a krátkými přechody. Krátký pohled pokrývá tři periody nejnižšího aktivního tónu, dlouhý jednu sekundu. U dvou nenulových blízkých tónů je frekvence rázů absolutní rozdíl frekvencí. Horní a dolní obálka se počítá z amplitud obou tónů a jejich okamžitého rozdílu fází. Husté stopy místo spojování jednotlivých bodů kreslí rozsah vzorků v každém sloupci. Obdélníkový průběh je omezená aproximace pěti lichými harmonickými a zachovává překmity.
