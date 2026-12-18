# Technická rozhodnutí

## SINE-001

1. **Statický klient.** React, Vite a vlastní CSS pokrývají první obrazovku a produkční sestavení bez backendu. Závislosti jsou uzamčené pomocí npm.
2. **Node.js 24 a npm 11.** Vývoj i CI používají stejnou hlavní verzi, aby instalace a kontroly měly srovnatelné podmínky.
3. **Audio a DSP oddělené od rozhraní.** Adresáře vymezují odpovědnosti pro další úkoly. Knihovnu FFT vybereme po stanovení požadavků na výpočet a ověření licence.
4. **CI s oprávněním ke čtení.** Instalace používá `npm ci`. Audit kontroluje závislosti a blokuje nálezy s vysokou nebo kritickou závažností. CodeQL vyhodnotíme po připojení GitHub repozitáře podle jeho dostupnosti.
5. **Verze v manifestu.** Úvodní obrazovka využívá verzi z `package.json`, takže se označení aktualizuje spolu s balíčkem.

## SINE-002

1. **Přímý mono PCM přes AudioWorklet.** AudioWorklet je hlavní cesta a předává skutečné vzorky. Odpočet vychází z jejich počtu a automatické ukončení nastane při dosažení pěti sekund.
2. **MediaRecorder jako náhradní cesta.** Použije se při nedostupnosti AudioWorkletu nebo selhání jeho inicializace před připojením zdroje. Enkódovaný záznam se dekóduje na mono PCM s limitem pěti sekund. Výsledný graf vychází z PCM.
3. **Prostředky vázané na operaci.** Zrušení invaliduje nedokončené operace a uvolňuje získaný mikrofon nebo přehrávač. Výsledek žije v paměti modulu.
4. **Integrační testy v jsdom.** Vitest vykresluje skutečný React modul a testuje kliknutí i změny stavu s náhradami pro audio API. Fyzický mikrofon a kodeky vyžadují ruční ověření.

## SINE-002-FIX-001

1. **Časování podle událostí rekordéru.** Odpočet začíná událostí `start`. Mikrofonní stopy se uvolní až po doručení finálního bloku a události `stop`, případně při chybě či zrušení. Délka vychází z dekódovaných vzorků, bez doplnění ticha.
2. **Mono pro mikrofonní MVP.** Požadavek preferuje jeden kanál. Více dekódovaných kanálů se průměruje a přehrávač dostává monofonní buffer.
3. **Živý a výsledný průběh.** Živý graf zobrazuje krátké okno analyzéru a výsledný graf kompletní PCM záznam. Živý audio graf nemá cestu k reproduktorům.

## SINE-004

1. **Rozklad nahrávky ve verzi 0.4.0.** Rozklad i detail časového grafu používají stejný výběr PCM. Doplnění nul zahustí frekvenční mřížku, skutečné rozlišení však určuje délka výběru.
2. **Aproximace z dominantních složek.** Z blízkých špiček Hannova okna vybereme jednu a z její amplitudy a fáze odhadneme kosinusovou složku. Výsledný graf sčítá pouze zaškrtnuté složky.
3. **Vlastní syntéza ve verzi 0.5.0.** Nastavování parametrů vlastních sinusoid, generování jejich PCM a jeho přehrávání jsou odložené do další etapy.

## SINE-005

1. **Záložky bez routeru.** Rekordér sdílí jeden stav s rozkladem a změna záložky ukončí skrytý zvuk. Nastavení experimentů zůstávají v paměti otevřené aplikace.
2. **Jedna lokální nahrávka.** IndexedDB ukládá aktuální mono PCM a jeho vzorkovací frekvenci. Zápis a mazání potvrzuje dokončená transakce.
3. **Aditivní syntéza.** Společná funkce řídí časové grafy i přehrávané PCM. Zeslabení používá stejný poměr pro všechny složky.

## SINE-007

1. **Deset sekund mono PCM.** Limitu dosáhne AudioWorklet počtem nasbíraných vzorků. MediaRecorder se zastaví časovačem a dekódované PCM se omezí podle skutečné vzorkovací frekvence. Schéma IndexedDB zůstává kompatibilní se staršími nahrávkami.
2. **Grafický ekvalizér v rekordéru.** Jeden přehrávací řetězec s aktualizovatelnými biquady umožňuje měnit EQ bez restartu zvuku. Živé spektrum se měří před filtry a za ochranou hlasitosti. V klidu se filtruje jen vybraný výřez. Upravené vzorky aplikace neukládá.
3. **Vykreslení od 20 Hz.** Hranice datové oblasti je 20 Hz. Křivka začíná interpolací mezi sousedními biny a sonda nadále ukazuje data vybraného FFT binu.

## SINE-008A

1. **Jeden analytický model a jedna fáze.** Výuková ilustrace sdílí okamžik mezi částicemi, prostorovým grafem a časovým grafem. Časová křivka se po změně parametrů přepočítá z modelu.
2. **Pevná pravidla zobrazení.** Automatický rozsah obsahuje tři vlnové délky, pevný je v metrech. Příliš husté vlny skryjeme s vysvětlením. Panel respektuje omezení pohybu systému a drží stav pouze v otevřené aplikaci.
3. **Záložky podle identifikátoru.** Aktivní panel i přechod z Fourierova rozkladu se řídí názvem. Pořadí tabulátoru a šipky vycházejí z jediného seznamu záložek.

## SINE-008B

1. **Výukové předvolby v existující syntéze.** Stabilní identifikátor spojuje parametry se stručným pokusem. Nastavení se po načtení upravuje stejnými ovladači jako ruční syntéza. Lekce mohou později použít stejnou definici.
2. **Samostatné měřítko času a ochrana poslechu.** Dlouhý pohled ukazuje obálku dvojice blízkých tónů. U ostatních hustých průběhů ukazuje rozsah po sloupcích. Společný ochranný násobek patří pouze do poslechu.

## SINE-009W

1. **Statický web jako primární platforma.** Relativní base URL umožňuje provoz pod /SINE/ i na vlastní doméně. Pages workflow vyžaduje ruční spuštění z main.
2. **Offline soubory podle obsahu buildu.** Service worker ukládá statické prostředky s kontrolou integrity a čeká s aktualizací na uzavření starých klientů. Uživatelská data zůstávají v původních schématech webového originu.
3. **Regrese v prohlížečích.** Playwright je vývojová závislost. Původní rozsáhlý desktopový smoke test běží v Chromium a doplňuje ho samostatné cross-browser ověření.
