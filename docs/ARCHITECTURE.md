# Architektura SINE

Vstupní bod `src/main.tsx` připojí React k dokumentu. `App.tsx` skládá úvodní stránku a přehled plánovaných modulů. Verze se čte z `package.json`.

## Hranice modulů

- `features/recorder` bude řídit uživatelský průběh nahrávání, importu a přehrávání.
- `features/analyzer` zobrazí výsledky analýzy z DSP vrstvy.
- `features/synthesizer` spravuje parametry sinusových složek a předá je výpočtu a přehrávači.
- `features/education` obsahuje výukový obsah a scénáře experimentů.
- `features/assistant` zprostředkuje předem připravenou kontextovou nápovědu.

Funkční moduly smějí využívat prezentační komponenty, audio vrstvu, DSP a pracovní vlákna. Audio vrstva a DSP jsou nezávislé na Reactu. DSP pracuje s číselnými daty a nevyžaduje prohlížeč ani `AudioContext`.

## Audio, soukromí a kompatibilita

Přístup k mikrofonu vyžádej až po akci uživatele a počítej s odmítnutím oprávnění i nedostupným zařízením. Při ukončení nebo chybě zastav stopy a uvolni prostředky. Nahrávka má mít nejvýše pět sekund. Při importu ověř velikost, podporovaný formát a po dekódování délku. Audio zpracovávej lokálně. Detekuj dostupnost potřebných API a formátů, zejména na mobilních prohlížečích.

## DSP a výkon

Rozhraní DSP musí uvádět jednotky a vzorkovací frekvenci. Testuj známé signály, normalizaci, okénkování, DC složku, Nyquistovu frekvenci, fázi a toleranci rekonstrukce. Spektrum popisuje složky signálu a samo o sobě neurčuje fyzické zdroje zvuku. Výpočetně náročné úlohy přesuň po změření výkonu do Web Workeru. Ošetři zastaralé výsledky při rychlé změně vstupů a u přenosu bufferů stanov vlastnictví dat.

## Podklad pro SINE-002

Pro první audio funkci navrhni stavový model nahrávání a rozhraní audio služby. Definuj datový formát PCM včetně vzorkovací frekvence a počtu kanálů. Připrav ověření odmítnutého oprávnění, pětisekundového limitu a uvolnění stop při ukončení.
