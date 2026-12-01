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

Verze 0.1.0 zobrazuje responzivní českou úvodní stránku s přehledem modulů. Plánované moduly zahrnují nahrávání a import zvuku, analýzu signálu včetně Fourierovy analýzy, syntézu zvuku, výuku akustiky a výukového pomocníka.

## Struktura

| Umístění                         | Odpovědnost                                                            |
| -------------------------------- | ---------------------------------------------------------------------- |
| `src/components/`, `src/styles/` | Komponenty a styly rozhraní                                            |
| `src/features/`                  | Budoucí výukové a experimentální moduly                                |
| `src/audio/`, `src/dsp/`         | Budoucí práce se zvukem a výpočty signálů                              |
| `src/workers/`, `src/utils/`     | Budoucí práce na pozadí a sdílené pomocné funkce                       |
| `public/`                        | Statické soubory                                                       |
| `tests/`                         | Automatizované testy                                                   |
| `docs/`                          | [Architektura](docs/ARCHITECTURE.md) a [rozhodnutí](docs/DECISIONS.md) |
| `.github/workflows/`             | Průběžná integrace                                                     |

## Pravidla vývoje

Pracuj v tematických větvích a před pull requestem spusť lokální kontroly. Změny závislostí ukládej spolu s lockfilem a prověř jejich licenci i známé zranitelnosti. Přístupové údaje nepatří do repozitáře ani do klientského kódu. Zásadní technická rozhodnutí zapisuj do `docs/DECISIONS.md`.
