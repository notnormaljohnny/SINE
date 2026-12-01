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
