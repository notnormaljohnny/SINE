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

Úložiště zapisuje jedinou položku se vzorky Float32 a vzorkovací frekvencí. Čtení i změny čekají na dokončení transakce a požadavky v jedné instanci jdou postupně. Stav rekordéru odmítne pozdní načtení po uložení nebo smazání. Chyba zápisu nechá nahrávku v paměti a UI nabízí nový pokus. Vymazání se týká pouze položky nahrávky. Datová vrstva nemá závislost na Reactu. Všechny potřebné soubory se sestavují lokálně pro webový běh a připravují se v offline cache.

## Webová distribuce a PWA v 0.9.0

Aplikace používá standardní webová API. React, DSP, IndexedDB a AudioWorklet nepotřebují Electron. Vite vytváří statickou distribuci s relativní base URL `./`, stejný výstup lze provozovat pod `/SINE/` nebo v kořeni vlastní domény. Vývojový server má vlastní origin.

`webDistribution.ts` při sestavení vytvoří identifikátor buildu z jeho souborů a zdrojové šablony service workeru. Generovaný manifest offline souborů obsahuje integritu SHA-256 každého statického prostředku včetně workletu. Service worker dokončí instalaci až po uložení všech souborů. Obsluhuje jen známé statické prostředky a vstupní dokument z cache příslušného buildu. Chybějící prostředek lze obnovit z dostupné sítě pouze při ověřené integritě. Aktualizace čeká na zavření všech ovládaných stránek. Cache jiných originů, IndexedDB a LocalStorage se při přechodu nemění.

Webová CSP je deklarována v produkčním HTML. Povolené skripty, workery, data i síťové požadavky jsou místní. Inline styly jsou nutné pro grafy a rozhraní. Meta CSP neobsahuje `frame-ancestors`, které vyžaduje HTTP hlavičku. Bezpečné webové prostředí a oprávnění řídí prohlížeč. Při skrytí stránky nebo události `pagehide` se zruší probíhající vstup a zastaví nebo pozastaví přehrávání. Návrat z pozadí zvuk automaticky nespouští.

Historická desktopová distribuce je dostupná ve výchozím commitu `8ca2c4575acff9a544c47c4d81252131fa837287`. Její zvláštní origin `app://sine` má vlastní uživatelská data. Webová distribuce neobsahuje Electron ani jeho FFmpeg. Historické licenční podmínky DMG tím nezanikají. Podrobnosti viz [webová dokumentace](WEB.md).

## Ekvalizér v 0.7.2

Přehrávač rekordéru vede původní buffer přes dolní policový filtr, špičkový filtr s Q = 1 a horní policový filtr. Obě police používají sklon S = 1. GainNode a automatizace AudioParam plynule přepínají aktivaci jednotlivých filtrů a celkový bypass. Přepnutí ani tažení nerestartuje zdroj. Posun přehrávání vytvoří nový zdroj a vynuluje historii filtrů. Při zesilování pásem odhaduje výstupní rezervu ze špičky původního PCM a součtu kladných nastavení aktivních filtrů. Měkký omezovač zachytí zbývající špičky. Zcela vypnutá filtrace vede původní signál přímo.

V živém režimu dva AnalyserNode poskytují časová okna před filtry a na konečném výstupu pro stejnou Hannovu FFT. Okna končí u posledního dostupného audio bloku. Při zastavení se pro statický náhled zpracuje pouze vybrané okno s nanejvýš 150 ms vzorků na ustálení filtrů. Kód statického filtru a teoretické charakteristiky používá [Audio EQ Cookbook](https://www.w3.org/TR/audio-eq-cookbook/). Charakteristika v dB vychází z přenosů aktivních filtrů před ochranou hlasitosti. Naměřená spektra používají samostatnou stupnici dBFS. V grafu se 20 Hz shoduje s levou hranou a hodnota křivky na okraji vzniká interpolací. Zobrazí se nejvýš jedno spektrum a případně charakteristika EQ. Sonda uvádí skutečný FFT bin vybraného spektra.

Limit nahrávky se zvýšil na deset sekund. IndexedDB dál používá stejnou položku se vzorky a vzorkovací frekvencí. Stávající kratší nahrávky nepotřebují migraci.

Společné CSS ponechává rozložení záložek a ovládacích prvků, osy grafů, překryvy pro kurzory a výběr úseku a viditelné zaměření klávesnicí. Obě palety používají sémantické tokeny pro plochu, mřížku, osy i datové řady. React kontext vyvolá překreslení Canvasů při změně motivu.

## Fyzika zvuku v 0.8.0

Laboratorní simulace používá modul `features/education/physics`. `waveModel.ts` počítá periodu, vlnovou délku, rozlišení výřezu a harmonickou vlnu nezávisle na Reactu. `SoundPhysics.tsx` drží parametry i společnou fázi zdroje. Jediná smyčka `requestAnimationFrame` kreslí z jednoho okamžiku do tří Canvasů pomocí `drawWave.ts`. Po opuštění záložky nebo skrytí dokumentu se smyčka zastaví. Pokračuje ze zachované fáze. ResizeObserver upravuje rozlišení plátna podle rozměrů a hustoty pixelů.

### Fyzikální model a jednotky

Ustálená harmonická podélná vlna v homogenním prostředí vychází z frekvence `f` v hertzích a rychlosti šíření `v` v metrech za sekundu. Perioda `T = 1/f` je v sekundách. Vlnová délka `λ = v/f` a rovnovážná poloha `x` jsou v metrech. Úhlová frekvence `ω = 2πf` je v rad/s a vlnové číslo `k = 2π/λ` v rad/m. Volíme fázi `θ = ωt − kx`, kde `t` je modelový čas v sekundách. Body stejné fáze se pohybují doprava rychlostí `ω/k = λf`. Modelový čas běží 500×, 1 000× nebo 2 000× pomaleji než čas obrazovky. Změny parametrů přepočítají ustálenou vlnu při zachované fázi zdroje.

Ovladač amplitudy v procentech určuje bezrozměrné `a = procenta / 100`. Pro názorné zobrazení volíme maximální modelovou deformaci `εmax = 0,1` a `ε = a × εmax`. Jde o výukové zvětšení. Podélná výchylka je `ξ(x,t) = (ε/k) sin θ` v modelových metrech a poloha bodu `X = x + ξ`. Používáme tytéž hodnoty v metrech pro mapování bodů a prostoru. Normalizovaná komprese v grafu je `C = a cos θ = −(∂ξ/∂x)/εmax`. V tekutinách lineární vztah `p′ = −B ∂ξ/∂x` spojuje kompresi s odchylkou tlaku. `B` je objemový modul v pascalech. Ve vzduchu a vodě graf označujeme jako relativní tlak, v oceli jako relativní podélnou kompresi. Graf má bezrozměrnou osu od −1 do +1 a amplitudu nekalibrujeme v Pa, dB ani W/m². Maximu tlaku odpovídá největší záporný gradient výchylky. Krajní výchylka nastává o čtvrt periody jinde.

Z derivace `∂X/∂x = 1 − ε cos θ ≥ 0,9` plyne zachování pořadí bodů. V jedné řadě jsou středy od sebe alespoň 90 % rovnovážného rozestupu. Dva největší symboly mají dohromady poloměry nejvýše 64 % rozestupu. Tato podmínka brání překryvu i při maximální modelové kompresi. Nulová amplituda znamená nulovou výchylku a kompresi.

### Prostorová geometrie a sonda

Automatický výřez má vždy `L = 3λ`. Obě prostorové vizualizace převádějí metry na pixely lineárně jako `x_px = levýOkraj + x × šířkaGrafu / L`. Pro animované body se dosazuje `X`. Preferovaná mřížka má 60 sloupců a tři řady. Rozestup 3 CSS px může počet sloupců deterministicky snížit podle šířky. Pod 24 čitelných sloupců se zobrazí výzva k rozšíření okna a na dostatečně širokém Canvasu zůstává prostorový graf. Index sloupce identifikuje reprezentativní vzorek spojitého prostředí. Při změně `L` se změní jeho rovnovážná souřadnice v metrech. Grafické indexy nesledují skutečné molekuly v neměnném objemu.

Virtuální sonda má jednu polohu v modelových metrech. Při zmenšení rozsahu se případně omezí na jeho konec. Časová křivka analyticky ukazuje poslední tři periody při aktuálních parametrech. Identický modelový vzorek tvoří její pravý bod a bod na prostorové křivce. Srovnávací graf kreslí vždy jednu periodu aktuální a referenční vlny při 200 Hz. Obě mají společnou lineární osu od nuly k delší vlnové délce a jednotnou schematickou výšku. Poměr jejich šířek je `λ / λref = 200 / f`. Porovnání je statické.

### Referenční údaje a předpoklady

- Harmonický průběh, směr postupné vlny, vztahy mezi `v`, `ω`, `k` a `λ` a čtvrtperiodový posun výchylky vůči tlaku popisuje [OpenStax University Physics 17.1](https://openstax.org/books/university-physics-volume-1/pages/17-1-sound-waves). Znaménko vztahu mezi tlakem a změnou objemu vychází z objemového modulu v [OpenStax 17.3](https://openstax.org/books/university-physics-volume-1/pages/17-3-sound-intensity).
- Vzduch při 20 °C používá 343 m/s, sladká voda při 20 °C 1 480 m/s a podélná objemová vlna v oceli referenčně 5 960 m/s. Hodnoty vycházejí z rovnice 17.7 a tabulky 17.1 v [OpenStax 17.2](https://openstax.org/books/university-physics-volume-1/pages/17-2-speed-of-sound). Rychlost vody závisí mimo jiné na teplotě a složení, rychlost v oceli na slitině a zpracování. Rozsahy u různých druhů oceli uvádí [KARL DEUTSCH](https://www.karldeutsch.de/ndt-knowledge/basic-knowledge/basic-knowledge-about-ultrasonic-testing/?lang=en).

Výukový rozsah je 20–500 Hz s výchozí hodnotou 200 Hz. Prostředí jsou samostatné homogenní modely bez přechodových jevů, srážek molekul, tepelného pohybu, útlumu, odrazů a lomu. Vakuum zobrazuje pouze kmitající zdroj. Simulace běží bez mikrofonu, zvukového výstupu a síťového načítání zdrojů.

## Výukové experimenty v 0.8.0

`features/education/wavePresets.ts` ukládá šest předvoleb pod stálými identifikátory. Po zvolení se parametry zkopírují do jediného stavu syntézy. Ruční úprava odpojí popis původního experimentu. Změna předvolby také zastaví případný poslech. Nativní rozbalovací vysvětlivky v jednotlivých nástrojích sdílejí komponentu `LearningNote`.

Graf používá matematický součet bez úpravy pro poslech. PCM vychází ze stejného součtu se společným ochranným zeslabením a krátkými přechody. Krátký pohled pokrývá tři periody nejnižšího aktivního tónu, dlouhý jednu sekundu. U dvou nenulových blízkých tónů je frekvence rázů absolutní rozdíl frekvencí. Horní a dolní obálka se počítá z amplitud obou tónů a jejich okamžitého rozdílu fází. Husté stopy místo spojování jednotlivých bodů kreslí rozsah vzorků v každém sloupci. Obdélníkový průběh je omezená aproximace pěti lichými harmonickými a zachovává překmity.

### Lekce, kvízy a místní pokrok

`lessonCatalog.ts` obsahuje české názvy, výukové cíle, otázky a stabilní identifikátory. `course/curriculum.ts` propojuje části s ovladači, úkoly a původními kvízy. Výuka používá společné fyzikální výpočty, DSP a audio API s odděleným stavem ovladačů. Výukový rekordér předává audio enginu úložiště v paměti a při změně části dočasné PCM uvolní. Nahrávání i poslech vyžadují vlastní uživatelskou akci. Laboratorní simulace se při otevření Výuky pozastaví.

`LessonQuiz.tsx` potvrzuje jednu odpověď najednou a vysvětluje výsledek. `learningProgress.ts` ukládá jen stav lekcí pod verzovaným klíčem `sine.education.progress.v1` v localStorage. Volba segmentu a postupná navigace sdílejí změnu aktuální pozice. Pouhý přechod segmentem nezaznamenává dokončení části. Rozpracovaný kvíz má samostatný stav a při návratu se obnoví. Stav nahrávky nadále patří do IndexedDB. Při nepřístupném úložišti zůstává pokrok dostupný v paměti běžící aplikace. Podrobnosti a ověřené odborné zdroje uvádí [dokumentace výuky](EDUCATION.md).

## Aplikační shell v 0.9.0

`App.tsx` drží aktivní sekci, vybraný nástroj a jedinou instanci výukového stavu pro Přehled i Výuku. Nástroje si ponechávají stav při skrytí. Přechod z laboratoře ukončí náhled a pozastaví přehrávání. Standardní navigace umožňuje přejít mezi Výukou a Laboratoří. Každá sekce obnovuje vlastní pracovní stav a výukové pokusy zůstávají uvnitř Výuky.

`shell/theme.ts` ukládá motiv pod `sine.preferences.v1` a před vykreslením nastavuje motiv kořene dokumentu. Existující `sine.education.progress.v1` a databáze `sine` v IndexedDB zachovávají stejné identifikátory; data jsou vázaná na webový origin a profil. Vizuální pravidla uvádí [SINE Resonance](DESIGN.md).
