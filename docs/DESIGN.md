# SINE Resonance

Resonance je vizuální systém pro českou laboratoř zvuku. Student začíná pozorováním a může přejít k vlastnímu měření. Učitel se může při výkladu dostat přímo ke grafu nebo simulaci. Rozhraní má klid měřicího přístroje a nabízí dost prostoru pro popisky i na školním projektoru. Název SINE, webové rozhraní a lokální zpracování signálů jsou součástí identity.

## Barvy a režimy

Jediným zdrojem konkrétních hodnot je [resonance.css](../src/styles/resonance.css). Tmavá je výchozí. Světlá paleta používá samostatně vybrané odstíny dat a stavů. Téma se aplikuje na kořen dokumentu před vykreslením Reactu na obrazovku. Nastavení si pamatuje samostatný klíč `sine.preferences.v1`.

| Role a tokeny                                                      | Tmavá                       | Světlá                      |
| ------------------------------------------------------------------ | --------------------------- | --------------------------- |
| Pozadí `background`, lišta `navigation`, pracovní plocha `surface` | #101C2C / #162536 / #1D3043 | #FFFFFF / #F3F6F9 / #F8FAFC |
| Primární text `text`, pomocný `muted`                              | #E6EDF4 / #A8B8C8           | #182B3D / #526577           |
| Oddělení `border`, okraj ovládání `control-border`                 | #34495E / #71879B           | #D5DFE8 / #637D93           |
| Akce `accent`, text na akci `on-accent`, zaměření `focus`          | #65C9D0 / #102535 / #8BE2E4 | #176D7A / #FFFFFF / #176D7A |
| Stavy `success`, `warning`, `error` a `recording`                  | #8FD7AE / #EFBE7B / #FFABA4 | #17664E / #854700 / #9C2823 |
| Graf `plot`, mřížka `plot-grid`, osa `plot-axis`                   | #101E2D / #34495E / #849AAF | #F8FAFC / #D5DFE8 / #647D94 |
| Primární `data-1` a druhá `data-2` řada                            | #87C4F6 / #C9B5ED           | #155E9A / #684493           |

Doplňkové tokeny zahrnují `field`, `hover`, `active`, `disabled`, `selected`, `plot-text`, `plot-neutral`, `plot-fill`, `plot-select`, `data-3` až `data-5` a `data-filtered`. Vzorník vzhledu potřebuje ukázat obě barvy současně. Jeho dvě pevné hodnoty odpovídají výchozím pozadím palet. Poloprůhledné zastínění patří skutečnému dialogu.

## Typografie, rozestupy a geometrie

Systémové bezpatkové písmo včetně Segoe UI je pro rozhraní a výuku. Systémové monospace je pro verzi, fázi a kompaktní technické hodnoty. Běžný text má 16 px, ovládání 15 px, pomocný text 12–14 px, sekční nadpis 20 px a nadpis stránky až 30 px. Výukový blok drží přibližně 70 znaků na řádek. Hodnoty se mění s tabulárními číslicemi tam, kde přeskakování ruší čtení.

Používej škálu 4, 8, 12, 16, 24, 32 a 48 px. Ovládání má poloměr 5 px, samostatné plochy 8 px. Kruhový bod EQ představuje uzel grafu. Úrovně obsahu odděluje mezera nebo jemná linka. Stín a překryv patří skutečné vrstvě rozhraní.

## Ikony, navigace a obrazovky

Značka vychází z průběhu sinusovky. Čtyři vlastní obrysové ikony s textem rozlišují Přehled, Výuku, Laboratoř a Nastavení. Samostatná ikona akce vyžaduje přístupný název. Ikony se v nejužší navigaci skryjí a text zůstane.

Lišta má na desktopu 212 px. Pod 783 px nebo při velmi nízkém okně se přesune nad obsah. Aktivní položka používá lištu, vyšší váhu textu a `aria-current`. Laboratorní nástroje tvoří vlastní skupinu záložek se šipkami, Home a End. Pokus se zobrazí uvnitř aktuální části lekce. Při změně části se zaměření přesune na nový nadpis. Přehled nabízí jednu hlavní výukovou akci, skutečné dokončené lekce a přímé vstupy do nástrojů. Jeho sinusovka ukazuje dvě periody podle fáze a zůstává statická.

Ve Výuce je titul, obsah a kvíz v jednom čtecím sloupci. V laboratoři dostávají šířku samotné grafy a nástroje. Úkol a hlavní ovládání zůstávají před doplňujícími vysvětlivkami. Přednost mají nativní vstupy, tlačítka, posuvníky, volby, rozbalovací vysvětlivky a indikátory. Základní semantické styly jsou společné pro obě palety.

## Grafy a vysvětlivky

Graf má čitelnou osu, jednotku nebo relativní stupnici a slovní rozlišení řad. Mřížka je podružná. Je-li barev více, použij také podpisy, označení bodů nebo typy čar. Výběr, kurzor a reference mají vlastní role. Křivky a výřezy vycházejí ze skutečných vzorků nebo z výslovně označeného modelu. Změna motivu překreslí barvy, včetně zastaveného grafu. Geometrie, data a výpočty nástrojů jsou oddělené.

Vysvětluj nejprve, co má student sledovat. Podklady pro hlubší pochopení patří do existujících rozbalovacích vysvětlivek. Technické detaily jako dBFS a oknování ponech přímo u grafu, pokud mění jeho interpretaci.

## Přístupnost, stav a pohyb

Návrhovým cílem je WCAG 2.2 AA. Kontroluj poměr 4,5 : 1 pro běžný text a 3 : 1 pro důležité netextové prvky a velký text. Viz test kontrastu a kontrola na skutečných plochách. Výběr a stav musí být srozumitelné bez barev. Klávesnicové zaměření má výrazný vnější obrys. U dialogů používej přístupný název, klávesnicové zavření a návrat zaměření ke spouštěči. Stávající reset výuky je místní potvrzení s volbou zrušit a přístupným hlášením.

Při chybě popiš následek a dostupnou další akci. Fourierův rozklad bez záznamu odkazuje na rekordér. Nedostupné ukládání motivu pojmenuje omezení na aktuální relaci. Stav nahrávání sděluje text a čas. Při zúžení grafu zůstává instrukce k rozšíření. Animaci v simulaci lze pozastavit a při preferovaném omezeném pohybu je na počátku vypnutá. Shell nepoužívá trvale animované dekorace.

## Co vyřadit při vizuálním review

Vyřaď neonové a barevné stíny, rozmazaná pozadí, gradientové nadpisy, glassmorphism, generické dekorativní karty nebo ikony, reklamu uvnitř pracovního rozhraní, náhodné či dekorativní metriky a statistiky. U každého zvýraznění má být zřejmé, proč pomáhá orientaci, akci nebo porozumění fyzice.

- [ ] Spusť skutečnou aplikaci a otevři každou hlavní obrazovku v obou režimech. Zahrň prázdný rekordér, uloženou nahrávku, rozehranou lekci a kvíz.
- [ ] Ověř dominantní akci, hierarchii nadpisů, délku řádků, zarovnání a dost místa pro grafy.
- [ ] Ověř čitelnost, klávesnicovou navigaci, focus po návratu, chybovou zprávu a popisky ovládání.
- [ ] Ověř malé okno, nízkou výšku, zvětšení, změnu rozměrů a omezený pohyb.
- [ ] Ověř, že vykreslené hodnoty, jednotky a uložení odpovídají skutečnému stavu.

## Zdroje a rozhodnutí

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) je normativní podklad pro kontrast a klávesnicové ovládání. Lokální kontroly nenahrazují nezávislý audit.
- [Apple HIG – principy](https://developer.apple.com/design/human-interface-guidelines/design-principles.md), [macOS](https://developer.apple.com/design/human-interface-guidelines/designing-for-macos.md) a [layout](https://developer.apple.com/design/human-interface-guidelines/layout.md) a [Microsoft – Windows design](https://learn.microsoft.com/en-us/windows/apps/design/) jsou doporučení pro hierarchii, změnu velikosti a nativní práci s oknem.
- [NN/G – prototypování](https://www.nngroup.com/articles/ai-prototyping/), [konkrétní zadávání](https://www.nngroup.com/articles/vague-prototyping/) a [minimalismus](https://www.nngroup.com/articles/characteristics-minimalism/) popisují případové poznatky a heuristiky. [Tematický přehled NN/G](https://www.nngroup.com/topic/ui-design/) slouží jako rozcestník.
- [Guriță a Vatavu, DIS 2025](https://mintviz.usv.ro/publications/2025.DIS.2.pdf) hodnotí 90 rozhraní ze dvou nástrojů a rozhovory s osmi designéry. Rozsah studie omezuje zobecnění. Příklady komerčních vzorců nabízejí [Lookjar](https://lookjar.com/blog/website-looks-ai-generated), [StrictThemes](https://strictthemes.com/guides/ai-slop-ui-tells/) a [Design Lounge](https://www.designlounge.live/ai-slop). Dodané video nebylo při rešerši dostupné.

Výuka má stejný nárok na přímý vstup jako laboratoř. Na Přehledu proto sdílí jeden údaj o pokroku a statické schéma s jasným popisem. Lišta nezabírá místo v úzkém okně a otevření pokusu ponechá ovládání zvuku uživateli. Zůstává k ručnímu schválení, jaká hustota ovládání nejlépe vyhovuje učebně a výuce s projektorem. Vnitřní uspořádání nástrojů patří pozdější etapě.

## Části lekcí

Výuková cesta používá tematické sekce, společnou osu pořadí a skutečný stav. Segmentovaná navigace používá tlačítka s nejméně 44 CSS px tam, kde to rozměry dovolují. V případě úzkého okna pokračují na dalším řádku. Zelená čára a ✓ značí dokončení, tyrkysový akcent a aria-current aktuální pozici. Název části se zobrazí v samostatném řádku pod segmenty při najetí nebo zaměření. Zachovej jedno krátké uvedení a dopřej experimentu větší šířku než textu. Jedna plocha obsahuje model s popiskem. Úkol stojí hned u skutečných ovladačů a nápověda se rozbaluje na vyžádání. Stav a chybu označuje text i sémantická barva. Kvíz používá nativní přepínače odpovědí a po potvrzení přesune zaměření na vysvětlení. Datové řady v časových a spektrálních grafech odlišuj popisem a stylem čáry. Uvolni grafům dostupnou šířku, zatímco vysvětlení zůstává v čtecím sloupci. Přehrávání a výukový mikrofon mají vlastní ovládání vedle příslušného grafu. Přehled experimentů obsahuje [dokumentace výuky](EDUCATION.md).

## Web a instalace

Manifest používá námořnické pozadí a vlastní sinusovou značku SINE v běžné i maskovatelné variantě. Instalace je volitelná a využívá ovládání prohlížeče. Přehled a Nastavení uvádějí skutečný stav přípravy offline režimu a čekající aktualizaci. Mobilní viewport dovoluje zoom a respektuje bezpečné okraje. Běžné sekce si zachovávají stávající rozvržení.
