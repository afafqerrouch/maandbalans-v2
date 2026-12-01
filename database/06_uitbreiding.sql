-- =====================================================================
-- 06_uitbreiding.sql — ENKEL VOOR EEN BESTAANDE SUPABASE-DATABASE
-- Uitvoeren in de Supabase SQL Editor als 01 + 05 al eerder liepen
-- (30/11/2026). Een nieuwe installatie heeft dit NIET nodig: daar zitten
-- deze wijzigingen al in 01_schema.sql en 05_beveiliging.sql.
--
-- Wat dit script doet:
--   1. 7 extra uitgavecategorieën
--   2. nieuwe tabel CONTACTBERICHT met RLS (enkel versturen, niet lezen)
-- Kan veilig 2 keer uitgevoerd worden (IF NOT EXISTS / ON CONFLICT).
-- =====================================================================

BEGIN;

-- 1. Extra categorieën (bestaande blijven ongewijzigd)
INSERT INTO categorie (categorie_code, categorienaam, type) VALUES
    ('KLE', 'Kleding',             'uitgave'),
    ('GEZ', 'Gezondheid',          'uitgave'),
    ('VRZ', 'Verzekeringen',       'uitgave'),
    ('TEL', 'Telecom en abonnementen', 'uitgave'),
    ('KIN', 'Kinderen en school',  'uitgave'),
    ('SPA', 'Sparen',              'uitgave'),
    ('OVU', 'Overige uitgaven',    'uitgave')
ON CONFLICT (categorie_code) DO NOTHING;

-- 2. Tabel contactbericht (zelfde definitie als in 01_schema.sql)
CREATE TABLE IF NOT EXISTS contactbericht (
    bericht_id    INTEGER       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gebruiker_id  UUID          NULL
                  REFERENCES gebruiker (gebruiker_id) ON DELETE SET NULL,
    naam          VARCHAR(100)  NOT NULL CHECK (TRIM(naam) <> ''),
    email         VARCHAR(254)  NOT NULL CHECK (email LIKE '%_@_%._%'),
    onderwerp     VARCHAR(10)   NOT NULL
                  CHECK (onderwerp IN ('vraag', 'probleem', 'account', 'suggestie')),
    bericht       VARCHAR(2000) NOT NULL CHECK (LENGTH(TRIM(bericht)) >= 10),
    verstuurd_op  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    status        VARCHAR(10)   NOT NULL DEFAULT 'nieuw'
                  CHECK (status IN ('nieuw', 'beantwoord'))
);

-- Supabase geeft nieuwe tabellen standaard alle rechten: eerst alles weg
REVOKE ALL ON contactbericht FROM anon, authenticated;
GRANT INSERT ON contactbericht TO anon, authenticated;
ALTER TABLE contactbericht ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bericht_bezoeker ON contactbericht;
CREATE POLICY bericht_bezoeker ON contactbericht
    FOR INSERT TO anon
    WITH CHECK (gebruiker_id IS NULL AND status = 'nieuw');

DROP POLICY IF EXISTS bericht_gebruiker ON contactbericht;
CREATE POLICY bericht_gebruiker ON contactbericht
    FOR INSERT TO authenticated
    WITH CHECK ((gebruiker_id IS NULL OR gebruiker_id = (SELECT auth.uid())) AND status = 'nieuw');

COMMIT;

-- Controle (verwacht: 14 categorieën; contactbericht met RLS aan en 2 policies)
SELECT COUNT(*) AS categorieen FROM categorie;
SELECT relname, relrowsecurity FROM pg_class WHERE relname = 'contactbericht';
SELECT policyname, cmd, roles FROM pg_policies WHERE tablename = 'contactbericht';
