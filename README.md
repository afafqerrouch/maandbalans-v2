# Maandbalans — Persoonlijke Budgetplanner

Schoolproject Syntra West, Full Stack Development — Geïntegreerde praktijkopdracht.
**Duo 3: Jens en Afaf.** Demonstratie en verdediging: donderdag 3 december 2026.

Maandbalans is een webapplicatie waarmee iemand zijn inkomsten en uitgaven registreert, per categorie een maandbudget instelt en gewaarschuwd wordt voor hij dat budget overschrijdt. Elke gebruiker heeft een eigen account en ziet enkel zijn eigen gegevens.

> Enkel voor fictieve gegevens. Dit is een schoolproject, niet bedoeld voor echte financiële gegevens.

---

## Technologieën

| Technologie | Waarvoor |
| --- | --- |
| HTML | Structuur van de 8 pagina's |
| Tailwind CSS v4 | Vormgeving, responsive lay-out (eigen kleuren in `src/style.css`) |
| TypeScript | Alle logica: CRUD, validatie, zoeken, filteren, businessregels |
| Vite | Ontwikkelserver (`npm run dev`) en bouwstap (`npm run build` → map `dist/`); zet TypeScript om en bundelt Tailwind en Supabase |
| PostgreSQL + SQL | Relationele database (6 tabellen, 3NV) |
| Supabase | Online PostgreSQL + echte login (Supabase Auth) + Row Level Security |
| Git + GitHub | Versiebeheer, samenwerking, publicatie via GitHub Pages |

## Architectuur

```
Gebruiker -> Frontend (GitHub Pages, HTTPS) -> Supabase Auth (login, token)
                                            -> PostgreSQL met RLS (enkel eigen rijen)
Lokale PostgreSQL (zelfde scripts 01-04)    -> afzonderlijke demo met psql/pgAdmin (PDF §6.3)
```

- De **beveiliging zit in de database** (RLS), niet in de frontend. Ook wie de frontendcode aanpast of zelf verzoeken stuurt, krijgt enkel zijn eigen rijen.
- Wachtwoorden worden door Supabase Auth als bcrypt-hash bewaard; onze tabellen bevatten geen wachtwoorden.
- De **publishable key** staat in de frontend en mag publiek zijn. De **secret key** gebruiken we nergens en komt nooit in dit project.

## Projectstructuur

```
index.html, login.html, registreren.html          publieke pagina's
contact.html                                      contact en hulp (met en zonder login)
dashboard.html, transacties.html, budgetten.html, rekeningen.html  beschermde pagina's (login nodig)
src/                      BRONCODE (hier werk je in)
  config.ts               Supabase-URL en publishable key
  style.css               Tailwind + designsysteem (kleuren, knoppen, kaarten)
  lib/types.ts            interfaces = tabellen uit de database
  lib/geld.ts             bedragen in centen, datums
  lib/budgetregels.ts     businessregels BR-01 t.e.m. BR-04 (pure functies)
  lib/validatie.ts        formuliervalidatie
  lib/supabase.ts         verbinding met Supabase
  lib/auth.ts             registreren, inloggen, uitloggen, beschermde pagina's
  lib/data.ts             datalaag: ALLE databasevragen
  lib/ui.ts               meldingen, bevestigingsvenster, kop
  lib/componenten.ts      herbruikbare blokken (budgetbalk, transactierij)
  pagina/*.ts             1 script per pagina
vite.config.ts            Vite-instellingen: de 8 pagina's, Tailwind-plugin, base './'
public/img/               logo.svg en favicon.svg (Vite kopieert public/ ongewijzigd naar dist/)
fonts/                    lettertype Anton (OFL-licentie)
dist/                     GEGENEREERD door "npm run build" (staat niet in Git; GitHub bouwt zelf)
database/
  01_schema.sql           6 tabellen, sleutels, integriteitsregels
  02_seed.sql             fictieve testgegevens (lokaal)
  03_queries.sql          9 demonstratiequery's
  04_tests.sql            18 integriteitstests (PASS/FAIL)
  05_beveiliging.sql      ENKEL Supabase: categorieën, koppeling met auth, RLS
  06_uitbreiding.sql      ENKEL een bestaand Supabase-project: extra categorieën + tabel contactbericht
  07_overdracht.sql       ENKEL een bestaand project: categorieën OVV/OVN voor het overzetten van een overschot (BR-04)
  extra/rls_test_lokaal.sql  13 tests: kan gebruiker A de gegevens van B zien?
```

---

## Installatie (op elke computer)

### De website lokaal openen (met Vite)

Eén keer (Node.js 20+ nodig), in de projectmap:

```
npm install
```

Daarna, telkens je wilt werken:

```
npm run dev
```

Open de link die verschijnt (meestal http://localhost:5173). Vite zet de TypeScript en Tailwind meteen om en herlaadt de pagina bij elke bewaarde wijziging in `src/` of in een HTML-bestand.

### De gebouwde versie testen

```
npm run build      (tsc controleert de types, daarna maakt Vite de map dist/)
npm run preview    (opent de gebouwde versie uit dist/, zoals ze online zal staan)
```

Vite geeft elk JS- en CSS-bestand een unieke naam (bv. `assets/transacties-a1b2c3.js`), dus de browser laadt na een nieuwe versie nooit oude bestanden.

### Stap 1 — Lokale database (PDF §6.3, voor de demo)

In een terminal (PowerShell), vanuit de map `database`:

```
cd database
createdb -U postgres budgetplanner
psql -U postgres -d budgetplanner -f 01_schema.sql
psql -U postgres -d budgetplanner -f 02_seed.sql
psql -U postgres -d budgetplanner -f 04_tests.sql
psql -U postgres -d budgetplanner -f 03_queries.sql
```

Verwacht: `04_tests.sql` toont 24 keer `PASS`. `03_queries.sql` toont 11 resultaten; het verwachte resultaat staat telkens als commentaar onder de query.

**Beveiliging lokaal testen (aparte database):**

```
createdb -U postgres budgetplanner_rls
psql -U postgres -d budgetplanner_rls -f 01_schema.sql
psql -U postgres -d budgetplanner_rls -f extra/rls_test_lokaal.sql
```

Verwacht: 18 keer `PASS` (ISO-01 tot ISO-18).

### Stap 2 — Supabase-project (één keer, door één van ons)

1. Maak een gratis account en een nieuw project op supabase.com (regio: Europa). Bewaar het databasewachtwoord in een wachtwoordbeheerder, **niet** in dit project.
2. **SQL Editor** → plak en voer uit: eerst `database/01_schema.sql`, daarna `database/05_beveiliging.sql`.
3. **Authentication → Sign In / Providers → Email**: zet *Confirm email* **uit** (de gratis e-maildienst stuurt enkel naar teamleden, 2 mails per uur). Zet de minimale wachtwoordlengte op **8**.
4. Controleer in **Table Editor** dat bij alle 6 tabellen "RLS enabled" staat.
   (Bestond het project al vóór 30/11/2026 22:00? Voer dan ook `database/06_uitbreiding.sql` uit. Bestond het al vóór 1/12/2026? Voer dan ook `database/07_overdracht.sql` uit.)
5. **Project Settings → API Keys**: kopieer de **Project URL** en de **publishable key** (`sb_publishable_...`).

### Stap 3 — Supabase koppelen

Vul de URL en de publishable key in **`src/config.ts`** in.
Start daarna `npm run dev` en registreer twee testaccounts (bv. `lotte.test@example.com` en `ruben.test@example.com`).

### Stap 4 — Publiceren op GitHub Pages

1. Repository: https://github.com/afafqerrouch/maandbalans-v2 (publiek). `node_modules` en `dist` gaan niet mee.
2. GitHub → **Settings → Pages** → Source: **GitHub Actions**. De workflow `.github/workflows/deploy.yml` doet bij elke push naar `main` zelf `npm ci` en `npm run build`, en zet `dist/` online.
3. Supabase → Authentication → URL Configuration → Redirect URLs: `https://afafqerrouch.github.io/maandbalans-v2/` toevoegen.
4. Live: https://afafqerrouch.github.io/maandbalans-v2/

---

## Businessregels

| ID | Regel | Code |
| --- | --- | --- |
| BR-01 Budgetbewaking | Onder 80 % = binnen budget, 80 % tot onder 100 % = "bijna op", 100 % of meer = overschreden | `budgetStatus()` in `src/lib/budgetregels.ts`; query Q5 |
| BR-02 Saldo per maand | Saldo = inkomsten − uitgaven; negatief saldo geeft een waarschuwing | `berekenTotalen()`; query Q3 |
| BR-03 Controle bij invoer | Een uitgave die een budget overschrijdt, vraagt eerst bevestiging met het bedrag erboven. Exact het budget bereiken mag | `controleerOverschrijding()`, gebruikt in `src/pagina/transacties.ts` |
| BR-04 Overschot overzetten | Enkel als de gebruiker op de knop klikt: het overschot (> 0) van de vorige maand gaat naar de gekozen maand. Dat zijn 2 transacties in 1 opdracht op dezelfde rekening: OVN op de laatste dag van de vorige maand (−) en OVV op de 1e dag van deze maand (+). De vorige maand komt op € 0, het rekeningsaldo blijft gelijk. Ongedaan maken verwijdert beide helften. Niet naar een maand in de toekomst | `teOverdragen()`, `maakOverdracht()`, `zoekPartner()` in `src/lib/budgetregels.ts`; knop in `src/pagina/dashboard.ts`; SQL-test T24 |

Bedragen worden in TypeScript als **centen** (gehele getallen) bewaard en in PostgreSQL als `NUMERIC(10,2)`: zo blijft 0,10 + 0,20 exact 0,30.

## Testresultaten (uitgevoerd op 30/11/2026, testomgeving van Claude)

| Testreeks | Resultaat | Waar uitgevoerd |
| --- | --- | --- |
| `04_tests.sql` integriteit (NOT NULL, CHECK, UNIQUE, FK, IDENTITY, RESTRICT, SET NULL, NUMERIC, overdracht) | 24/24 PASS | PostgreSQL 16, Linux-testserver |
| `03_queries.sql` resultaten vs. verwachting | 11/11 juist | idem |
| `extra/rls_test_lokaal.sql` gebruikersisolatie | 18/18 PASS | idem, met nagebootste Supabase Auth |
| Logica (geld, BR-01/02/03/04, validatie, getypte maand) | 57/57 PASS | Node 22 |
| Toegankelijkheid automatisch (axe-core, WCAG 2.1 AA) op alle 8 pagina's | 0 fouten | Playwright + axe-core 4 |
| Firefox / Safari (Mac) gesimuleerd: maandveld als tekstvak (getypte maand, ongeldige maand, pijlen) | in orde | Playwright, Chromium |
| Browsertest overschot overzetten (knop, annuleren, november € 0, december + € 30, ongedaan maken, 360 px) | 25/25 PASS | Playwright, Chromium |
| Toegankelijkheid senioren: tekstgrootte A−/A+ (100–150 %, onthouden), knoppen ≥ 44 px, geen horizontale scroll (8 pagina's × 360/1280 px × 100/150 %), toon wachtwoord, vorige/volgende maand | 145/145 PASS | Playwright, Chromium |
| Responsief: 9 pagina's × 6 breedtes (360–1920 px), Playwright | 54/54 | Chromium |
| Contactbericht live in Supabase: sturen 201, lezen 401, als ander 401 | geslaagd | echte Supabase |
| TypeScript strict (tsc) + Vite-build (8 pagina's) | geslaagd, 0 fouten | Node 22 |
| Vite-build in submap /maandbalans-v2/ (zoals GitHub Pages): 8 pagina's op 375 en 1366 px, lettertype, logo, geen 404 | geslaagd, 0 consolefouten, geen horizontale scroll | Chromium (01/12/2026) |

**Nog NIET uitgevoerd** (moeten Jens en Afaf zelf doen en noteren):
- alles hierboven op **beide** eigen computers (Windows);
- de echte Supabase-koppeling: registreren, inloggen, CRUD, isolatie met 2 echte accounts (testplan AUTH-01–07, ISO-01–06);
- de online versie op GitHub Pages;
- browsers: Chrome, Firefox, Edge.

## Bekende beperkingen

- Automatische "wachtwoord vergeten"-mail en e-mailverificatie: niet geactiveerd (gratis e-maildienst van Supabase is te beperkt). Hulp via de contactpagina.
- Geen terugkerende transacties, geen jaaroverzicht en geen import van bankbestanden; geen spambeveiliging op het contactformulier.
- Export: de transactielijst (met de gekozen filters) kan als CSV-bestand voor Excel gedownload worden.
- De melding "Met dit e-mailadres bestaat al een account" verraadt dat een adres geregistreerd is; aanvaard voor een schoolproject.
- Categorieën zijn een vaste, gedeelde lijst van 14; gebruikers kunnen geen eigen categorieën maken.
- Een account verwijderen kan niet zelf vanuit de app (ON DELETE RESTRICT beschermt de gegevens); aanvragen via de contactpagina.
- Supabase Free pauzeert een project na 7 dagen zonder activiteit.
- Bedragen met meer dan 2 decimalen weigert het formulier; de database zelf zou ze stilzwijgend afronden.

## Kosten

| Dienst | Kost | Beperking |
| --- | --- | --- |
| GitHub + GitHub Pages | € 0 | publieke repository nodig |
| Supabase Free | € 0 | 500 MB database, pauzeert na 7 dagen inactiviteit |
| PostgreSQL, Node.js, Vite, Tailwind, TypeScript, lettertype Anton (OFL) | € 0 | — |
| **Totaal** | **€ 0** | |
#   m a a n d b a l a n s - v 2  
 