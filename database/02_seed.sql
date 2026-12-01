-- =====================================================================
-- 02_seed.sql — representatieve, FICTIEVE testgegevens (lokale demo)
-- Uitvoeren NA 01_schema.sql, op dezelfde database:
--   psql -U postgres -d budgetplanner -f 02_seed.sql
--
-- Inhoud:
--   16 categorieën (3 inkomst, 13 uitgave; OVV/OVN = overdracht)
--   2 gebruikers: Lotte en Ruben (verzonnen namen)
--   3 rekeningen (Lottes spaarrekening heeft bewust 0 transacties)
--   2 maanden: oktober en november 2026
--   5 budgetten: onder de grens, in de waarschuwingszone en overschreden
--   2 contactberichten (van een bezoeker zonder account en van Lotte)
--
-- Niet bedoeld voor Supabase: daar maken echte gebruikers hun eigen
-- gegevens aan via de app (zie 05_beveiliging.sql voor de categorieën).
-- =====================================================================

BEGIN;

-- 1. Categorieën (gedeelde lijst)
INSERT INTO categorie (categorie_code, categorienaam, type) VALUES
    ('SAL', 'Salaris',             'inkomst'),
    ('OVI', 'Overige inkomsten',   'inkomst'),
    ('OVV', 'Overdracht van vorige maand', 'inkomst'),
    ('HUU', 'Huur',                'uitgave'),
    ('BOO', 'Boodschappen',        'uitgave'),
    ('NUT', 'Energie en water',    'uitgave'),
    ('VER', 'Vervoer',             'uitgave'),
    ('VRY', 'Vrije tijd',          'uitgave'),
    ('KLE', 'Kleding',             'uitgave'),
    ('GEZ', 'Gezondheid',          'uitgave'),
    ('VRZ', 'Verzekeringen',       'uitgave'),
    ('TEL', 'Telecom en abonnementen', 'uitgave'),
    ('KIN', 'Kinderen en school',  'uitgave'),
    ('SPA', 'Sparen',              'uitgave'),
    ('OVU', 'Overige uitgaven',    'uitgave'),
    ('OVN', 'Overdracht naar volgende maand', 'uitgave');

-- 2. Gebruikers (vaste UUID's zodat de query's en tests ze terugvinden)
INSERT INTO gebruiker (gebruiker_id, voornaam, achternaam) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Lotte', 'Peeters'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Ruben', 'Claes');

-- 3. Rekeningen (rekening_id wordt automatisch gegenereerd)
INSERT INTO rekening (gebruiker_id, rekeningnaam, rekeningtype) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Dagelijkse rekening', 'zicht'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Spaarrekening',       'spaar'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Dagelijkse rekening', 'zicht');

-- 4. Transacties van Lotte (op haar dagelijkse rekening).
--    We zoeken het rekening_id op via naam + eigenaar,
--    in plaats van te gokken welk nummer PostgreSQL gaf.
INSERT INTO transactie (rekening_id, categorie_code, datum, omschrijving, bedrag)
SELECT r.rekening_id, t.categorie_code, t.datum, t.omschrijving, t.bedrag
FROM rekening r
CROSS JOIN (VALUES
    ('SAL', DATE '2026-10-01', 'Loon oktober',       2150.00),
    ('HUU', DATE '2026-10-03', 'Huur oktober',        750.00),
    ('BOO', DATE '2026-10-09', 'Supermarkt',           52.80),
    ('NUT', DATE '2026-10-10', 'Energiefactuur',       95.00),
    ('VRY', DATE '2026-10-18', 'Zwembad',              18.00),
    ('BOO', DATE '2026-10-24', 'Supermarkt',           45.40),
    ('SAL', DATE '2026-11-01', 'Loon november',      2150.00),
    ('HUU', DATE '2026-11-03', 'Huur november',       750.00),
    ('BOO', DATE '2026-11-08', 'Supermarkt',           64.35),
    ('NUT', DATE '2026-11-10', 'Energiefactuur',       95.00),
    ('VRY', DATE '2026-11-15', 'Bioscoop',             23.50),
    ('BOO', DATE '2026-11-22', 'Supermarkt',           82.10)
) AS t (categorie_code, datum, omschrijving, bedrag)
WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  AND r.rekeningnaam = 'Dagelijkse rekening';

-- 5. Transacties van Ruben
INSERT INTO transactie (rekening_id, categorie_code, datum, omschrijving, bedrag)
SELECT r.rekening_id, t.categorie_code, t.datum, t.omschrijving, t.bedrag
FROM rekening r
CROSS JOIN (VALUES
    ('SAL', DATE '2026-10-01', 'Loon oktober',       1890.00),
    ('HUU', DATE '2026-10-02', 'Huur oktober',        620.00),
    ('BOO', DATE '2026-10-14', 'Supermarkt',          133.75),
    ('SAL', DATE '2026-11-01', 'Loon november',      1890.00),
    ('HUU', DATE '2026-11-02', 'Huur november',       620.00),
    ('VER', DATE '2026-11-05', 'Busabonnement',        49.00),
    ('BOO', DATE '2026-11-12', 'Supermarkt',          120.40),
    ('OVI', DATE '2026-11-20', 'Verkoop oude fiets',  150.00)
) AS t (categorie_code, datum, omschrijving, bedrag)
WHERE r.gebruiker_id = 'bbbbbbbb-0000-4000-8000-000000000002'
  AND r.rekeningnaam = 'Dagelijkse rekening';

-- 6. Budgetten (maand = altijd de 1e van de maand)
INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'BOO', '2026-10-01', 150.00), -- 98,20 verbruikt  -> OK
    ('aaaaaaaa-0000-4000-8000-000000000001', 'BOO', '2026-11-01', 150.00), -- 146,45 verbruikt -> waarschuwing
    ('aaaaaaaa-0000-4000-8000-000000000001', 'VRY', '2026-11-01',  20.00), -- 23,50 verbruikt  -> overschreden
    ('bbbbbbbb-0000-4000-8000-000000000002', 'BOO', '2026-11-01', 150.00), -- 120,40 verbruikt -> waarschuwing
    ('bbbbbbbb-0000-4000-8000-000000000002', 'VRY', '2026-11-01',  50.00); -- 0,00 verbruikt   -> OK

-- 7. Contactberichten: één van een bezoeker zonder account, één van Lotte
INSERT INTO contactbericht (gebruiker_id, naam, email, onderwerp, bericht, verstuurd_op, status) VALUES
    (NULL, 'Sam Wouters', 'sam.wouters@example.com', 'vraag',
     'Kan ik Maandbalans ook op mijn smartphone gebruiken?', '2026-11-25 10:15+01', 'beantwoord'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Lotte Peeters', 'lotte.test@example.com', 'probleem',
     'Mijn budget voor vrije tijd staat in het rood, maar ik vind de uitgave niet terug.', '2026-11-28 19:40+01', 'nieuw');

COMMIT;
