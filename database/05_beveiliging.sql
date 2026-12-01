-- =====================================================================
-- 05_beveiliging.sql — ENKEL VOOR SUPABASE
-- Uitvoeren in de Supabase SQL Editor, NA 01_schema.sql.
--
-- Wat dit script doet:
--   1. de vaste lijst categorieën invullen
--   2. GEBRUIKER koppelen aan het echte account in Supabase Auth (1-op-1)
--   3. rechten instellen: niet-ingelogd (anon) mag enkel een contactbericht
--      sturen, ingelogd (authenticated) mag enkel wat de policies toelaten
--   4. Row Level Security (RLS) aanzetten op alle 6 tabellen
--   5. policies: elke gebruiker ziet en wijzigt ENKEL zijn eigen rijen
--
-- auth.uid() = het id van de gebruiker die nu ingelogd is.
-- USING      = welke BESTAANDE rijen je mag zien/wijzigen/verwijderen
-- WITH CHECK = welke NIEUWE of GEWIJZIGDE rijen je mag wegschrijven
-- =====================================================================

BEGIN;

-- 1. Categorieën (zelfde lijst als in 02_seed.sql)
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

-- 2. Elke GEBRUIKER-rij hoort bij precies 1 account in Supabase Auth.
--    E-mail en wachtwoord-hash staan in auth.users, niet in onze tabel.
ALTER TABLE gebruiker
    ADD CONSTRAINT gebruiker_auth_fkey
    FOREIGN KEY (gebruiker_id) REFERENCES auth.users (id) ON DELETE RESTRICT;

-- 3. Rechten: eerst alles weg, dan enkel geven wat nodig is.
REVOKE ALL ON gebruiker, rekening, categorie, transactie, budget, contactbericht FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE         ON gebruiker  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON rekening   TO authenticated;
GRANT SELECT                         ON categorie  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON transactie TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON budget     TO authenticated;
-- contactbericht: iedereen mag een bericht STUREN, niemand mag ze lezen via de app
GRANT INSERT                         ON contactbericht TO anon, authenticated;

-- 4. Row Level Security aan. Zonder policy geeft een tabel daarna 0 rijen.
ALTER TABLE gebruiker  ENABLE ROW LEVEL SECURITY;
ALTER TABLE rekening   ENABLE ROW LEVEL SECURITY;
ALTER TABLE categorie  ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactie ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget     ENABLE ROW LEVEL SECURITY;
ALTER TABLE contactbericht ENABLE ROW LEVEL SECURITY;

-- 5. Policies

-- GEBRUIKER: enkel je eigen profiel (geen DELETE-policy = verwijderen kan niet)
CREATE POLICY eigen_profiel ON gebruiker
    FOR ALL TO authenticated
    USING      (gebruiker_id = (SELECT auth.uid()))
    WITH CHECK (gebruiker_id = (SELECT auth.uid()));

-- REKENING: enkel rekeningen waarvan jij de eigenaar bent
CREATE POLICY eigen_rekeningen ON rekening
    FOR ALL TO authenticated
    USING      (gebruiker_id = (SELECT auth.uid()))
    WITH CHECK (gebruiker_id = (SELECT auth.uid()));

-- CATEGORIE: iedereen die ingelogd is mag de lijst lezen (niemand wijzigt)
CREATE POLICY categorieen_lezen ON categorie
    FOR SELECT TO authenticated
    USING (true);

-- TRANSACTIE: de eigenaar volgt uit de rekening.
-- WITH CHECK zorgt ervoor dat niemand een transactie op de rekening
-- van iemand anders kan zetten of ernaartoe kan verplaatsen.
CREATE POLICY eigen_transacties ON transactie
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM rekening r
        WHERE r.rekening_id  = transactie.rekening_id
          AND r.gebruiker_id = (SELECT auth.uid())
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM rekening r
        WHERE r.rekening_id  = transactie.rekening_id
          AND r.gebruiker_id = (SELECT auth.uid())
    ));

-- BUDGET: enkel je eigen budgetten, en enkel voor een UITGAVE-categorie.
-- Zo wordt die bedrijfsregel ook op de server afgedwongen.
CREATE POLICY eigen_budgetten ON budget
    FOR ALL TO authenticated
    USING (gebruiker_id = (SELECT auth.uid()))
    WITH CHECK (
        gebruiker_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM categorie c
            WHERE c.categorie_code = budget.categorie_code
              AND c.type = 'uitgave'
        )
    );

-- CONTACTBERICHT: enkel toevoegen, nooit lezen/wijzigen/verwijderen via de app.
-- Een bezoeker zonder account stuurt zonder gebruiker_id; een ingelogde
-- gebruiker mag enkel zijn eigen id meegeven (geen bericht "als" iemand anders).
-- De beheerder leest de berichten in het Supabase-dashboard.
CREATE POLICY bericht_bezoeker ON contactbericht
    FOR INSERT TO anon
    WITH CHECK (gebruiker_id IS NULL AND status = 'nieuw');

CREATE POLICY bericht_gebruiker ON contactbericht
    FOR INSERT TO authenticated
    WITH CHECK ((gebruiker_id IS NULL OR gebruiker_id = (SELECT auth.uid())) AND status = 'nieuw');

COMMIT;
