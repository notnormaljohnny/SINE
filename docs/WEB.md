# Webové nasazení a PWA

SINE je statická React aplikace s lokálním DSP, bez backendu a bez přenosu nahrávek nebo výukových výsledků na vzdálenou službu. Běžný hosting může zaznamenat technické údaje požadavku při načtení stránky, například IP adresu. Výukové zdroje, knihovny, ikony a ukázky jsou v lokálním buildu.

## Vývoj a produkce

Použij Node.js 24 a npm 11.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Příkaz preview skutečně servíruje soubory pod http://127.0.0.1:4173/SINE/. Pro zkoušku vlastní domény lze nastavit `SINE_WEB_MOUNT=/ npm run preview`. Port lze změnit proměnnou `PORT`. Aplikace nevyžaduje URL router. Vite používá relativní base URL a AudioWorklet se načítá z téhož originu. Vývojový Vite server službu offline neinstaluje.

## GitHub Pages

Předpokládaná produkční adresa je `https://notnormaljohnny.github.io/SINE/`. Nasazení vyžaduje schválení autora.

1. Po schválení změn v repozitáři otevři **Settings → Pages**.
2. V části **Build and deployment → Source** vyber **GitHub Actions**.
3. V **Settings → Environments → github-pages** omez deployment na výchozí větev `main`, případně nastav požadované schválení.
4. V **Actions** otevři **Deploy SINE to Pages**, zvol Run workflow, větev main a potvrď spuštění.
5. Ověř výslednou adresu přímo přes HTTPS, mikrofon a přípravu offline režimu.

Workflow je ruční, obě úlohy jsou omezené na main. CI pro pull request provádí samostatnou kontrolu a nepublikuje web. Viz [oficiální dokumentace GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Offline režim a aktualizace

Manifest má český popis, `start_url` a `scope` relativní k umístění aplikace, standalone režim a ikony včetně maskovatelné varianty. Instalace přes nabídku prohlížeče je volitelná.

Service worker je generovaný z výsledného buildu. Identifikátor vychází z obsahu prostředků a šablony workeru. Před instalací se prostředky kontrolují pomocí SHA-256, ukládají se pouze známé distribuované URL. Nahrávky se ukládají do IndexedDB. Aplikace označí offline režim jako připravený, až když aktivní pracovník potvrdí dostupnost celé své sady prostředků. Před první úspěšnou online návštěvou není aplikace offline dostupná.

Nový worker čeká, dokud jsou otevřené stránky používající předchozí worker. Rozpracovaný kvíz, zvuk ani experiment se automaticky nereloadují. Po zavření všech karet a novém otevření se používá nový build. Nepoužívej v DevTools volbu Skip waiting během aktivního experimentu. Staré cache se po aktivaci smažou jen pro odpovídající scope.

Pokud prohlížeč vymaže cache, offline připravenost se při kontrole ztratí. Při dostupné síti se chybějící soubory stejného buildu mohou znovu stáhnout s ověřením integrity. Pokud se server mezitím změnil, zavři všechny karty a znovu otevři aplikaci online. Pokud potíže trvají, odregistruj worker v prohlížečových vývojářských nástrojích a otevři aplikaci znovu. Mazání celých dat webu odstraní i místní nahrávku, motiv a pokrok.

## Zvuk, kompatibilita a soukromí

Mikrofon vyžaduje HTTPS nebo důvěryhodný localhost. Oprávnění vyžaduje kliknutí. Aplikace preferuje skutečné mono PCM z AudioWorkletu. Pokud nelze worklet spustit před sběrem dat, použije MediaRecorder. Formát se vybírá podle možností zařízení a výsledek se dekóduje na mono PCM. Maximální délka je 10 sekund. Při skrytí stránky nebo opuštění experimentu se uvolní vstup a zastaví poslech. V Safari na macOS známé kolísání hlasitosti mikrofonu zůstává k ověření na fyzickém zařízení.

Cílem jsou současné Chrome, Edge, Firefox, Safari, Chrome na Androidu a Safari na iOS/iPadOS. Playwright testuje Chromium, Firefox a WebKit s místním syntetickým vstupem, včetně náhradní nahrávací cesty tam, kde ji engine poskytuje. Linuxová sestava WebKit v CI nemá nativní MediaRecorder, proto ověřuje AudioWorklet a srozumitelnou chybu při nedostupnosti obou cest. Testy dále kontrolují offline načtení, ukládání a obnovu. Reálné prohlížeče a konkrétní telefony vyžadují ruční zkoušku. Základní mobilní zobrazení nemění rozsah kurzu.

CSP v produkčním HTML dovoluje skripty, styly, workery a potřebné prostředky z vlastního originu. Inline styly potřebuje existující rozhraní grafů. Meta CSP nemůže vynutit `frame-ancestors` a nenahrazuje konfiguraci bezpečnostních HTTP hlaviček. Statický Pages hosting nemá v tomto projektu vlastní nastavení těchto hlaviček.

Úložiště je svázáno s prohlížečovým profilem a originem. Přechod mezi localhostem, produkční doménou nebo starým desktopovým originem `app://sine` nepřenese data. Schémata IndexedDB a LocalStorage v rámci stejného webového originu se zachovávají. Lokální data nejsou synchronizovaná a při vymazání webu mohou být nenávratně odstraněna.

## Ověření a licence

```sh
npm ci
npx playwright install chromium firefox webkit
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run test:artifact
npm run test:smoke
npm run test:browsers
npm audit --audit-level=high
```

Smoke test projde původní laboratorní a výukové regrese v Chromium s offline restartem trvalého testovacího profilu. Cross-browser test doplňuje průchod všemi lekcemi, záznam syntetického vstupu a fallback. Linuxové CI připravuje testovací virtuální výstup PulseAudio pro headless prohlížeče. Test aktualizace vytváří dva skutečné Vite buildy a kontroluje čekání workeru, výměnu cache a zachování dat. Test HTTPS používá dočasný samopodepsaný certifikát pouze v odděleném testovacím prohlížeči. Vizuální audit spustíš příkazem `SINE_WEB_SCREENSHOTS_DIR=/tmp/sine-snimky node scripts/web-visual.mjs`.

Distribuce obsahuje MIT licenci SINE a vygenerovaný soubor THIRD_PARTY_LICENSES.txt pro skutečně přibalené moduly. Kontrola webového artefaktu odmítne binární soubory Electronu, FFmpegu i WASM. Testovací prohlížeče a jejich součásti patří jen do vývojového prostředí. Webová distribuce FFmpeg nepřibaluje; licenční otázky historického DMG jsou samostatné. Historická implementace je v commitu `8ca2c4575acff9a544c47c4d81252131fa837287`.
