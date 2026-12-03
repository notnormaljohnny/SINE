# Architektura SINE

Vstupní bod `src/main.tsx` připojí React k dokumentu. `App.tsx` skládá úvodní stránku s odkazem na funkční modul nahrávání. Verze se čte z `package.json`.

## Hranice modulů

- `features/recorder` řídí průběh nahrávání a přehrávání.
- `features/analyzer` zobrazí výsledky analýzy z DSP vrstvy.
- `features/education` obsahuje výukový obsah a scénáře experimentů.
- `features/assistant` zprostředkuje předem připravenou kontextovou nápovědu.

Funkční moduly smějí využívat prezentační komponenty, audio vrstvu, DSP a pracovní vlákna. Audio vrstva a reprezentace PCM jsou nezávislé na Reactu. Budoucí DSP výpočty pracují s PCM a nepotřebují `AudioContext`.

## Audio, soukromí a kompatibilita

Přístup k mikrofonu vyžádej až po akci uživatele a počítej s odmítnutím oprávnění i nedostupným zařízením. Při ukončení nebo chybě zastav stopy a uvolni prostředky. Nahrávka má mít nejvýše pět sekund. Při importu ověř velikost, podporovaný formát a po dekódování délku. Audio zpracovávej lokálně. Detekuj dostupnost potřebných API a formátů, zejména na mobilních prohlížečích.

## DSP a výkon

Rozhraní DSP musí uvádět jednotky a vzorkovací frekvenci. Testuj známé signály, normalizaci, okénkování, DC složku, Nyquistovu frekvenci, fázi a toleranci rekonstrukce. Spektrum popisuje složky signálu a samo o sobě neurčuje fyzické zdroje zvuku. Výpočetně náročné úlohy přesuň po změření výkonu do Web Workeru. Ošetři zastaralé výsledky při rychlé změně vstupů a u přenosu bufferů stanov vlastnictví dat.

## Záznam mikrofonu a graf

Kliknutí zahájí aktivaci Web Audio a žádost pouze o mikrofon. Mono je preference vstupu. U voleb AGC, potlačení šumu a ozvěny, které prohlížeč zná, aplikace nejprve požaduje vypnutí pomocí `exact: false`. Pokud zařízení těmto omezením nevyhoví, opakuje žádost s `ideal: false`. Nastavení viditelná pro web nezaručují vypnutí zpracování v systému či zařízení. `AbortController` řídí zrušení a pozdě získaný stream se uvolní.

Hlavní cesta používá `AudioWorklet`. Procesor čte PCM bloky z mikrofonního uzlu, průměruje dostupné kanály a zastaví sběr po `floor(5 × sampleRate)` skutečně přijatých vzorcích nebo po ručním zastavení. Poslední rozpracovaný blok odešle před dokončením. Výstupní audio uzel má tichý výstup a spojení s destinací pouze udržuje graf aktivní. PCM používá skutečnou frekvenci audio kontextu, nikoli požadovanou frekvenci zařízení. Délka je počet vzorků dělený touto frekvencí. Čekání na start ani mezery, kdy procesor nedostane vstupní data, nevytvářejí doplněné vzorky.

Při chybě nebo odpojení zařízení se záznam ukončí s chybou. Dokončení i zrušení odpojí uzly, zavře port a audio kontext a uvolní mikrofonní stopy. Přehrávač načítá původní mono PCM bez úpravy hlasitosti.

MediaRecorder je náhradní cesta, pokud AudioWorklet chybí nebo jeho inicializace selže před připojením mikrofonního zdroje. UI zobrazí přípravu až do prvního PCM bloku nebo události `start` MediaRecorderu. Zrušení během přípravy uvolní vstup a audio kontext. Časovač běží od jeho události `start`, poslední blok se zpracuje před uvolněním stop a dekódování poskytne skutečné PCM. Kodek, případné převzorkování a odlišné časování prohlížeče mohou ovlivnit délku. Test na MacBooku ukázal 4,3–4,7 s po uplynutí časovače. Bez časové stopy prohlížeče a původního zakódovaného záznamu nelze určit, zda tato odchylka vznikala při náběhu vstupu, kódování nebo dekódování. Přímý sběr odstraňuje rozdíl mezi časovačem a počtem přijatých vzorků i závislost na kodeku.

AudioWorklet předává PCM po blocích přibližně 10 ms a hlavní vlákno je připojuje do jednoho předem alokovaného bufferu. Počet přijatých vzorků určuje polohu grafu i odpočet. Canvas kontroluje nové vzorky přes `requestAnimationFrame` a při změně dopočítá pouze nové minimum a maximum pro každý sloupec v rozlišení Canvasu. Při změně rozměrů znovu agreguje dosavadní data. Když se snímek opozdí, další snímek zpracuje celý dosud nevykreslený úsek. Odpočet se aktualizuje nezávisle po desetinách sekundy.

Osa zůstává 0–5 s. U MediaRecorderu je živý náhled z analyzéru časově vzorkovaný a mezery může vynechat. Výsledný graf vychází z uloženého PCM. Svislé měřítko je vizuální a relativní vůči největší dosavadní špičce, se spodní mezí 0,001, aby nulový signál i velmi slabý šum zůstaly blízko středu.

## Fourierův rozklad v 0.4.0

Výběr v časovém grafu pracuje s indexy PCM a je nezávislý na pozici přehrávání. Délka 10, 50 nebo 100 ms se zaokrouhlí na nejbližší počet vzorků. Kratší nahrávka použije všechny dostupné vzorky. Při posunutí se celý výběr drží mezi začátkem a koncem nahrávky.

Rozklad aplikuje Hannovo okno na vybraný výřez a doplní nuly alespoň na 4096 bodů, případně na nejbližší vyšší mocninu dvou. Inverzní příspěvky vybraných FFT koeficientů skládají aproximaci oknovaného signálu. Sčítají se pouze zaškrtnuté složky. Původní výřez pro graf i poslech vychází z neoknovaného PCM. Přesnost závisí na délce výřezu, poloze tónů vůči FFT mřížce a obsahu signálu. Živé spektrum při přehrávání má nadále samostatné 4096bodové okno.

Přehrávač srovnání vytváří jeden zdroj pro aktivní výřez a opakování řídí příznakem Web Audio. Do bufferu kopíruje stejná data, která používá graf. Oba výřezy mají společný strop amplitudy proti přebuzení a na kopii pro poslech se uplatní nejvýše půlmilisekundové přechody na krajích. Změna analyzovaného výběru nebo složek ukončí aktivní zdroj.
