# SINE

SINE je maturitní projekt z IVT a interaktivní laboratoř zvuku pro středoškolské studenty. Jejím cílem je propojit výklad akustiky, mechanického vlnění a zpracování signálů s experimenty, které lze pozorovat a poslouchat.

## Spuštění

Vyžaduje Node.js 24 a npm 11. Uživatelské rozhraní používá React, TypeScript, Vite a vlastní CSS. Kvalitu kódu kontrolují ESLint, Prettier, TypeScript a Vitest.

```sh
npm ci
npm run dev
```

Otevři místní adresu, kterou vypíše Vite. Pro produkční sestavení použij `npm run build`. Vite uloží výstup do `dist/`.

## Kontroly

| Příkaz                         | Účel                                      |
| ------------------------------ | ----------------------------------------- |
| `npm run typecheck`            | Statická kontrola typů v přísném režimu   |
| `npm run lint`                 | Kontrola zdrojového kódu                  |
| `npm run format:check`         | Kontrola formátování                      |
| `npm test`                     | Jednorázové spuštění testů Vitest         |
| `npm audit --audit-level=high` | Kontrola známých zranitelností závislostí |

GitHub Actions spouští kontroly při pull requestu a při pushi do větve `main`.

## Stav vývoje

Verze 0.9.0 se otevírá na **Přehledu** se stavem výuky a přímým vstupem do nástrojů. V **Nastavení** lze změnit výchozí tmavý režim na světlý. Volba zůstává uložená místně. V sekci **Laboratoř** najdeš všechny čtyři nástroje. Simulace **Fyzika zvuku** propojuje pohyb zdroje a částic s prostorovým grafem a časovým grafem virtuální sondy. Ukazuje podélnou harmonickou vlnu ve vzduchu, vodě a oceli a kmitající zdroj ve vakuu. Používá zpomalený čas, zvětšené výchylky a relativní tlak či kompresi. Rychlosti jsou orientační. Každé prostředí je homogenní. SINE-008A byla ručně vyzkoušena. SINE-008B přidává výukové předvolby a kontextové vysvětlivky. V části **Výuka** najdeš osm lekcí rozdělených na 51 částí, s přímou navigací i pokusy přímo ve Výuce a se čtyřmi otázkami na lekci. Všechny pokusy lze absolvovat offline a ke každému měření s mikrofonem je k dispozici místní syntetický signál. Pokrok zůstává v místním profilu a lze jej potvrzeným resetem vymazat nezávisle na nahrávce. Scénář ručního ověření a odborné zdroje uvádí [dokumentace výuky](docs/EDUCATION.md).

**Nahrávání a spektrum** nabízí nahrávání z mikrofonu, živý náhled, přehrávání a údaje o dekódovaném signálu. Monofonní nahrávka má nejvýše deset sekund a ukládá se místně v prohlížeči.

Při přehrávání záznamu sleduje spektrum aktuální úsek uloženého mono PCM. Používá až 4096 skutečných vzorků, Hannovo okno a logaritmickou osu od 20 Hz do 20 kHz nebo Nyquistovy frekvence. Osa amplitudy je v dBFS a časové vyhlazení ovlivňuje jen graf. Najetím nebo klepnutím na spektrum zjistíš hodnotu nejbližšího FFT binu. Kliknutím, přetažením nebo klávesnicí na časovém grafu posuneš přehrávací pozici. Při pauze lze pozici měnit bez spuštění zvuku. Krátký záznam má nižší skutečné frekvenční rozlišení i po doplnění nul pro FFT.

Ve **Fourierově rozkladu nahrávky** zvol 10, 50 nebo 100 ms. Kliknutím do časového grafu, přetažením obdélníku nebo šipkami na zaměřeném obdélníku vyber úsek. Rozklad analyzuje přímo jeho vzorky. Složky lze překrýt nebo zobrazit v samostatných řádcích. Zaškrtávátka určují, které složky se sečtou. U grafů můžeš přehrát nebo opakovat původní úsek i součet. Součet používá vybrané FFT koeficienty po Hannově oknování, takže může znít tišeji nebo mít jinou barvu než originál. Obě ukázky mají stejné nastavení hlasitosti.

**Nahrávání a spektrum** a **Fourierův rozklad** sdílejí původní nahrávku. Ve **Skládání vln** nastavíš frekvenci, amplitudu a fázi jedné až pěti sinusoid, zobrazíš jejich vlny a přehraješ součet. Přepnutí záložky zastaví zvuk a ponechá nastavení.

**Výukové předvolby ve Skládání vln** nastaví čistý tón, konstruktivní a destruktivní interferenci, rázy, harmonické složky nebo aproximaci obdélníkové vlny. Po úpravě složky zůstane nastavení označené jako vlastní. Krátký pohled ukazuje jednotlivé kmity. Dlouhý pohled ukazuje jednu sekundu a u dvou blízkých tónů obálku součtu. Poslech spustíš samostatným tlačítkem. Rozbalovací vysvětlivky u nástrojů popisují význam grafů a navrhují, co vyzkoušet.

Rozhraní používá systémové ovládací prvky a společné palety pro text, grafy a stavy. Pravidla pro další vývoj uvádí [SINE Resonance](docs/DESIGN.md).

**Grafický ekvalizér** je součástí spektra rekordéru. Všechny tři body nastavují frekvenci a zesílení. Basy (20–12 000 Hz) a výšky (100–20 000 Hz) používají policové filtry a středy (100–8 000 Hz) používají špičkový filtr. Rozsah všech tří pásem je −48 až +12 dB. Horní meze respektují vzorkovací frekvenci. Body lze táhnout nebo upravit klávesnicí a číselnými poli. Zvukové předvolby najdeš přímo nad grafem hotové nahrávky. Pod vodou, Vysílačka a Telefon slouží jako výukové ilustrace. Původní zvuk vypne všechny filtry a ruční změna se označí jako Vlastní. Na levé ose v dBFS lze zobrazit původní nebo upravené spektrum. Charakteristiku filtrů na pravé ose v dB lze skrýt samostatně. Při poslechu lze filtry měnit nebo vypnout bez změny pozice. Fourierův rozklad i úložiště dál používají původní PCM.

SINE ukládá poslední mono nahrávku do IndexedDB pro tentýž prohlížeč a adresu aplikace. Nová nahrávka nahradí předchozí. **Smazat nahrávku** vyčistí paměť aplikace i její uloženou nahrávku. Soukromý režim, nastavení prohlížeče nebo vymazání jeho dat mohou ovlivnit dostupnost úložiště.

Desktopová aplikace spouští všechny potřebné soubory včetně AudioWorkletu z místního balíku. Webová verze může běžet i z lokálního serveru.

## Desktop pro macOS

V již vytvořeném balíku otevři v Finderu **SINE.app**. Z obrazu **SINE.dmg** přesuň aplikaci do složky Aplikace. Pro běžný provoz stačí aplikace samotná. Node.js, prohlížeč a internet jsou potřeba jen podle zvoleného postupu vývoje nebo stažení balíčku.

Příkazy pro sestavení na Macu s Node.js 24 a npm 11:

| Příkaz                   | Výsledek                                                  |
| ------------------------ | --------------------------------------------------------- |
| `npm ci`                 | Instalace vývojových závislostí                           |
| `npm run desktop:dev`    | Electron s lokálním Vite a odděleným vývojovým profilem   |
| `npm run build`          | Produkční webové soubory v `dist/`                        |
| `npm run desktop:build`  | `release/SINE-darwin-<arch>/SINE.app`                     |
| `npm run desktop:dmg`    | Aplikace a obraz `release/SINE-0.9.0-macos-<arch>.dmg`    |
| `npm run desktop:verify` | Kontrola podpisu, údajů aplikace a licencí v balíku       |
| `npm run desktop:smoke`  | Ověření zabalené aplikace bez sítě se syntetickým vstupem |

První sestavení stáhne Electron z jeho oficiální distribuce. Sestavení obsahuje připnuté zdroje FFmpegu a licenční oznámení. Desktopové DMG je zatím jen pro místní testování a CI jej nezveřejňuje. Podrobnosti k ověření binárky, zdrojům a zbývající kontrole sestavení i náhrady knihovny jsou v [oznámení FFmpeg](licenses/FFMPEG_SOURCE_NOTICE.txt). Balík je testovací, podepsaný ad hoc bez placeného certifikátu a bez notarizace. Gatekeeper může staženou kopii na jiném Macu zablokovat. Případné omezení řeš běžným postupem macOS nebo použij vlastní lokální sestavení.

Při první akci **Spustit nahrávání** může macOS zobrazit žádost o mikrofon. Po odmítnutí lze oprávnění změnit v **Nastavení systému → Soukromí a zabezpečení → Mikrofon** a SINE znovu spustit. Ruční kontrola zahrnuje povolení i odmítnutí na zabalené aplikaci a pořízení záznamu přes skutečný mikrofon.

Nahrávka je v IndexedDB profilu SINE na originu `app://sine`. Profil vývojového Electronu a profil webového prohlížeče mají vlastní data.

## Ruční ověření fyziky zvuku

1. Otevři zabalenou aplikaci bez sítě. Ve **Fyzice zvuku** pozoruj hnědé částice a jejich rysky. Částice se pohybují vodorovně, zhuštění se posouvá doprava.
2. Pozastav animaci, měň fázi a pohni sondou. Zelené tečky v obou grafech mají stejnou relativní výšku. Nastav amplitudu na 0 % a sleduj vodorovnou nulovou křivku.
3. Ve vzduchu nastav 200, 259, 260, 261, 400 a 500 Hz. Počet teček má při stejné velikosti okna zůstat stálý a hlavní graf má ukazovat tři vlnové délky. Přepni na vodu a ocel. Frekvence a perioda zůstanou stejné. Ve vakuu se zobrazí jen zdroj.
4. V porovnání vlnových délek zkus 100, 200 a 400 Hz. Aktuální vlna má být dvojnásobně dlouhá, stejně dlouhá a poloviční vůči referenci 200 Hz ve stejném prostředí.
5. V úzkém okně změň rychlost, pokračuj v animaci a přepni klávesnicí do rekordéru. Po návratu zkontroluj nastavení a vyzkoušej reset.

## Ruční ověření nahrávání

1. Na localhostu nebo přes HTTPS otevři modul **Nahrávání mikrofonem**. Ověř, že prohlížeč vyžádá oprávnění až po kliknutí na **Spustit nahrávání**.
2. Oprávnění nejprve zamítni a ověř českou chybu. Potom přístup povol v nastavení webu a nahraj krátkou řeč nebo tón. Ověř odpočet a ruční zastavení.
3. Pořiď další záznam a nech vypršet deset sekund. Výsledný počet vzorků na kanál nesmí překročit desetinásobek zobrazené vzorkovací frekvence.
4. Přehraj záznam, zastav ho a ověř, že nové přehrání začne od začátku. Nech přehrávání i přirozeně doběhnout. Smaž záznam a ověř, že zmizely údaje i ovládání přehrávání.
5. Zruš čekající žádost a teprve poté ji v prohlížeči potvrď. Mikrofon se musí uvolnit. Ověř také odchod ze stránky během záznamu a odpojení externího mikrofonu.
6. Pro Fourierův rozklad nahraj dva různé tóny po sobě. Přesuň výběr mezi tóny, ověř změnu frekvence, vystřídej všechny tři délky i oba režimy grafu a vypni složky v součtu. Poslechni si oba výřezy, zkus opakování a ověř, že po vypnutí všech složek je součet tichý.
7. Obnov stránku, přehraj obnovenou nahrávku a přepni na Fourierův rozklad. Potom nahrávku smaž a obnov stránku znovu. Rozklad má vyzvat k novému záznamu. Ve skládání vln změň fázi, přehraj součet a přepni záložku. Zvuk má skončit a nastavení zůstat.
8. Kroky zopakuj v Chrome, Edge, Firefoxu a Safari a na Androidu a iOS podle dostupnosti. Pro test na telefonu použij důvěryhodné HTTPS. Zkontroluj také ovládání klávesnicí, čtečku obrazovky a úzký displej.

### Ruční ověření ekvalizéru

Nahraj větu s výraznými sykavkami a krátkým hlubokým zvukem. Zapni ekvalizér ve spektru rekordéru, vyzkoušej předvolby a spusť přehrávání. Táhni všemi třemi body a přepni ekvalizér do původního poslechu. Zvuk má pokračovat ze stejné pozice. Ověř šipky na zaměřeném bodu, číselná pole a vypínání jednotlivých filtrů. V úzkém okně zkontroluj obě osy a sondu u levé hrany. Kurzor má na hraně uvádět přibližně 20 Hz spolu s nejbližším viditelným FFT binem.

### Regresní kontrola na macOS

- V prohlížeči na localhostu pořiď alespoň tři automaticky ukončené nahrávky. Střídej ticho, řeč a tlesknutí. Průběh se má postupně vykreslovat na ose 0–10 s, po jedné sekundě zhruba do první desetiny. Ověř, že je ticho blízko středové osy a tichá řeč je viditelná díky automatickému měřítku. Po ukončení má graf vycházet z celé nahrávky. Zapiš prohlížeč, verzi a skutečnou délku. S AudioWorkletem očekávej deset sekund a přesný počet vzorků. Náhradní MediaRecorder může v závislosti na prohlížeči a kodeku vrátit kratší záznam.
- Při nastaveném stereo výstupu a vycentrovaném vyvážení macOS si poslechni konec záznamu přes reproduktory i sluchátka podle dostupnosti. Zvuk má zůstat uprostřed. Rozhraní má uvést jeden PCM kanál.
- Opakuj s ručním zastavením a ověř, že po dokončení končí indikátor mikrofonu. Jakmile nahrávku smažeš, má zmizet i její graf.

### Známé omezení

V Safari na macOS může během nahrávání nežádoucím způsobem kolísat hlasitost mikrofonu. Příčina zatím není potvrzená. Nahrávání ve Firefoxu bylo ručně ověřeno jako funkční.

## Struktura

| Umístění                         | Odpovědnost                                                            |
| -------------------------------- | ---------------------------------------------------------------------- |
| `src/components/`, `src/styles/` | Komponenty a styly rozhraní                                            |
| `src/features/`                  | Výukové lekce a laboratorní nástroje                                   |
| `src/audio/`, `src/dsp/`         | Budoucí práce se zvukem a výpočty signálů                              |
| `src/workers/`, `src/utils/`     | Budoucí práce na pozadí a sdílené pomocné funkce                       |
| `public/`                        | Statické soubory                                                       |
| `tests/`                         | Automatizované testy                                                   |
| `docs/`                          | [Architektura](docs/ARCHITECTURE.md) a [rozhodnutí](docs/DECISIONS.md) |
| `.github/workflows/`             | Průběžná integrace                                                     |

## Pravidla vývoje

Pracuj v tematických větvích a před pull requestem spusť lokální kontroly. Změny závislostí ukládej spolu s lockfilem a prověř jejich licenci i známé zranitelnosti. Přístupové údaje nepatří do repozitáře ani do klientského kódu. Zásadní technická rozhodnutí zapisuj do `docs/DECISIONS.md`.

## Licence

SINE je bezplatný open-source projekt pod [licencí MIT](LICENSE). Produkční balík obsahuje vlastní licenci `LICENSE` i úplná příslušná oznámení v `THIRD_PARTY_LICENSES.txt`. Sestavení vychází z modulů přibalených do výsledného JavaScriptu a při nezkontrolované závislosti skončí chybou. Oba soubory patří i do případné desktopové distribuce.
