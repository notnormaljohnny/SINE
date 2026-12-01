# Architektura SINE

Vstupní bod `src/main.tsx` připojí React k dokumentu. `App.tsx` skládá úvodní stránku a přehled plánovaných modulů. Verze se čte z `package.json`.

## Hranice modulů

- `features/recorder` řídí průběh nahrávání a přehrávání.
- `features/analyzer` zobrazí výsledky analýzy z DSP vrstvy.
- `features/synthesizer` spravuje parametry sinusových složek a předá je výpočtu a přehrávači.
- `features/education` obsahuje výukový obsah a scénáře experimentů.
- `features/assistant` zprostředkuje předem připravenou kontextovou nápovědu.

Funkční moduly smějí využívat prezentační komponenty, audio vrstvu, DSP a pracovní vlákna. Audio vrstva a reprezentace PCM jsou nezávislé na Reactu. Budoucí DSP výpočty pracují s PCM a nepotřebují `AudioContext`.

## Audio, soukromí a kompatibilita

Přístup k mikrofonu vyžádej až po akci uživatele a počítej s odmítnutím oprávnění i nedostupným zařízením. Při ukončení nebo chybě zastav stopy a uvolni prostředky. Nahrávka má mít nejvýše pět sekund. Při importu ověř velikost, podporovaný formát a po dekódování délku. Audio zpracovávej lokálně. Detekuj dostupnost potřebných API a formátů, zejména na mobilních prohlížečích.

## DSP a výkon

Rozhraní DSP musí uvádět jednotky a vzorkovací frekvenci. Testuj známé signály, normalizaci, okénkování, DC složku, Nyquistovu frekvenci, fázi a toleranci rekonstrukce. Spektrum popisuje složky signálu a samo o sobě neurčuje fyzické zdroje zvuku. Výpočetně náročné úlohy přesuň po změření výkonu do Web Workeru. Ošetři zastaralé výsledky při rychlé změně vstupů a u přenosu bufferů stanov vlastnictví dat.

## Pipeline mikrofonu v SINE-002

1. `useRecorder` drží stav modulu a pomocí `AbortController` vlastní právě jednu operaci. Kliknutí vyvolá `getUserMedia` pouze pro audio. Při zrušení se uvolní i stream získaný po pozdním udělení oprávnění.
2. `MediaRecorder.isTypeSupported` vybírá z WebM/Opus, Ogg/Opus a MP4. Pokud prohlížeč nepotvrdí žádnou volbu, zvolí výchozí formát sám. Části zakódovaného záznamu mají limit 8 MiB. Pětisekundový časovač začne událostí `start`. Po požadavku na zastavení zůstávají stopy aktivní, dokud rekordér nepředá poslední `dataavailable` a neoznámí `stop`. Při chybě, zrušení nebo vypršení čekání se stopy uvolní okamžitě. Pokud prohlížeč zpozdí časovač nebo kodek přidá vzorky, finální limit vynucuje PCM.
3. `AudioContext.decodeAudioData` dekóduje kompletní záznam do `AudioBuffer`. `microphonePcm` ověří vzorky a zprůměruje dodané kanály po jednotlivých snímcích do mono. Výstup má nejvýše `floor(5 × sampleRate)` vzorků. Vzorkovací frekvence pochází z dekódovaného bufferu, který může Web Audio převzorkovat na frekvenci dekódovacího kontextu.
4. `PcmSignal` uchovává frekvenci v Hz, počet kanálů, počet vzorků na kanál, délku odvozenou dělením počtu vzorků frekvencí, samostatná pole `Float32Array` a původ signálu. Pravidelně vzorkované amplitudy se známou frekvencí umožňují přiřadit Fourierovým složkám fyzikální frekvenci. Mikrofon dostává preferenci jednoho kanálu. Pokud prohlížeč dodá více kanálů, průměr zachová společnou složku a protifázové složky se mohou částečně vyrušit. Mono se při přehrávání směruje na stereo výstup běžným mixem Web Audio.
5. Přehrávání vytvoří z PCM nový `AudioBufferSourceNode` až po kliknutí uživatele. Po dokončení či zastavení se uzel odpojí a audio kontext zavře. Při odchodu z modulu nebo smazání nahrávky se aktivní operace zruší. Nahrávka se nedrží v objektové URL ani v trvalém úložišti.

6. Živý Canvas graf čte skutečná data z krátkého okna `AnalyserNode`. Mikrofonní uzel není připojený k reproduktorům. Při zastavení se ukončí animace a uvolní se uzly i kontext. Statický graf po dekódování používá všechny vzorky mono PCM a při zmenšení rozlišení zachovává minima a maxima.

Podpora zakódování a dekódování se může lišit i v jednom prohlížeči. Chyba dekódování se zobrazí uživateli. Vypnutí potlačení ozvěny, šumu a automatické regulace zisku aplikace žádá jako preferenci. Prohlížeč, operační systém nebo zařízení je mohou nadále používat. Při uspání stránky může časovač reagovat později, zatímco limit zpracovaných vzorků platí vždy.
