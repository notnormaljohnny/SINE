# Technická rozhodnutí

## SINE-001

1. **Statický klient.** React, Vite a vlastní CSS pokrývají první obrazovku a produkční sestavení bez backendu. Závislosti jsou uzamčené pomocí npm.
2. **Node.js 24 a npm 11.** Vývoj i CI používají stejnou hlavní verzi, aby instalace a kontroly měly srovnatelné podmínky.
3. **Audio a DSP oddělené od rozhraní.** Adresáře vymezují odpovědnosti pro další úkoly. Knihovnu FFT vybereme po stanovení požadavků na výpočet a ověření licence.
4. **CI s oprávněním ke čtení.** Instalace používá `npm ci`. Audit kontroluje závislosti a blokuje nálezy s vysokou nebo kritickou závažností. CodeQL vyhodnotíme po připojení GitHub repozitáře podle jeho dostupnosti.
5. **Verze v manifestu.** Úvodní obrazovka využívá verzi z `package.json`, takže se označení aktualizuje spolu s balíčkem.
