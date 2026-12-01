-- =====================================================================
-- extra/rls_test_lokaal.sql — de beveiliging (RLS) LOKAAL testen
--
-- Supabase bestaat niet op je eigen pc. Dit script bootst het kleine
-- stukje na dat RLS nodig heeft: een tabel auth.users, de functie
-- auth.uid() en de rollen anon en authenticated. Daarna draait het
-- het echte 05_beveiliging.sql en test het of gebruiker A de gegevens
-- van gebruiker B kan zien, wijzigen of verwijderen.
--
-- Gebruik een APARTE, lege testdatabase (niet je demodatabase):
--   createdb -U postgres budgetplanner_rls
--   psql -U postgres -d budgetplanner_rls -f 01_schema.sql
--   psql -U postgres -d budgetplanner_rls -f extra/rls_test_lokaal.sql
-- (start psql in de map database, zodat \i 05_beveiliging.sql gevonden wordt)
--
-- Elke test print PASS of FAIL.
-- =====================================================================

\set ON_ERROR_STOP on

-- ---------- A. Supabase nabootsen ------------------------------------
CREATE SCHEMA auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT UNIQUE NOT NULL);

-- In Supabase leest auth.uid() het id uit het token van de aanvraag.
-- Hier lezen we het uit een instelling die we zelf zetten.
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('test.gebruiker', true), '')::UUID $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
-- zoals in Supabase: standaard krijgen anon en authenticated alle rechten
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;

-- ---------- B. Het echte beveiligingsscript ------------------------------
\i 05_beveiliging.sql

-- ---------- C. Twee accounts met elk eigen gegevens (als beheerder) ------
INSERT INTO auth.users VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'lotte.test@example.com'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'ruben.test@example.com');
INSERT INTO gebruiker VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Lotte', 'Peeters'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Ruben', 'Claes');
INSERT INTO rekening (gebruiker_id, rekeningnaam) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Rekening Lotte'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Rekening Ruben');
INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
SELECT rekening_id, 'BOO', 'Aankoop van ' || rekeningnaam, 10.00 FROM rekening;
INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000002', 'BOO', '2026-11-01', 100.00);

\set ON_ERROR_STOP off

-- ---------- D. Tests -------------------------------------------------------
BEGIN;

-- Vanaf hier zijn we "Lotte, ingelogd via de app"
SET LOCAL ROLE authenticated;
SELECT set_config('test.gebruiker', 'aaaaaaaa-0000-4000-8000-000000000001', true);

DO $$ DECLARE n INTEGER; BEGIN
    SELECT COUNT(*) INTO n FROM transactie;
    IF n = 1 THEN RAISE NOTICE 'PASS ISO-01 Lotte ziet enkel haar eigen transactie (1)';
    ELSE RAISE NOTICE 'FAIL ISO-01 Lotte ziet % transacties', n; END IF;
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    SELECT COUNT(*) INTO n FROM transactie t JOIN rekening r USING (rekening_id)
    WHERE r.rekeningnaam = 'Rekening Ruben';
    IF n = 0 THEN RAISE NOTICE 'PASS ISO-02 transactie van Ruben opvragen geeft 0 rijen';
    ELSE RAISE NOTICE 'FAIL ISO-02 Lotte ziet % transactie(s) van Ruben', n; END IF;
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    UPDATE transactie SET bedrag = 999.00 WHERE omschrijving = 'Aankoop van Rekening Ruben';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 THEN RAISE NOTICE 'PASS ISO-03 transactie van Ruben wijzigen raakt 0 rijen';
    ELSE RAISE NOTICE 'FAIL ISO-03 Lotte wijzigde % rij(en) van Ruben', n; END IF;
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    DELETE FROM transactie WHERE omschrijving = 'Aankoop van Rekening Ruben';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 THEN RAISE NOTICE 'PASS ISO-04 transactie van Ruben verwijderen raakt 0 rijen';
    ELSE RAISE NOTICE 'FAIL ISO-04 Lotte verwijderde % rij(en) van Ruben', n; END IF;
END $$;

DO $$ BEGIN
    -- rekening_id van Ruben rechtstreeks proberen (Lotte "raadt" het nummer)
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (2, 'BOO', 'Inbraak', 1.00);
    RAISE NOTICE 'FAIL ISO-05 Lotte kon een transactie op de rekening van Ruben zetten';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-05 transactie op rekening van Ruben geweigerd (WITH CHECK)';
END $$;

DO $$ BEGIN
    UPDATE transactie SET rekening_id = 2 WHERE omschrijving = 'Aankoop van Rekening Lotte';
    RAISE NOTICE 'FAIL ISO-06 Lotte kon haar transactie naar de rekening van Ruben verplaatsen';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-06 transactie verplaatsen naar rekening van Ruben geweigerd';
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    SELECT COUNT(*) INTO n FROM budget;
    IF n = 0 THEN RAISE NOTICE 'PASS ISO-07 Lotte ziet het budget van Ruben niet';
    ELSE RAISE NOTICE 'FAIL ISO-07 Lotte ziet % budget(ten)', n; END IF;
END $$;

DO $$ BEGIN
    INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag)
    VALUES ('bbbbbbbb-0000-4000-8000-000000000002', 'VRY', '2026-11-01', 5.00);
    RAISE NOTICE 'FAIL ISO-08 Lotte kon een budget voor Ruben aanmaken';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-08 budget voor Ruben aanmaken geweigerd';
END $$;

DO $$ BEGIN
    INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'SAL', '2026-11-01', 5.00);
    RAISE NOTICE 'FAIL ISO-09 budget op inkomstcategorie aanvaard';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-09 budget op inkomstcategorie geweigerd (bedrijfsregel)';
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    SELECT rekening_id, 'VRY', 'Eigen nieuwe transactie', 7.50 FROM rekening;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 1 THEN RAISE NOTICE 'PASS ISO-10 Lotte kan op haar eigen rekening wel een transactie toevoegen';
    ELSE RAISE NOTICE 'FAIL ISO-10 % rij(en) toegevoegd', n; END IF;
END $$;

DO $$ DECLARE n INTEGER; BEGIN
    SELECT COUNT(*) INTO n FROM gebruiker;
    IF n = 1 THEN RAISE NOTICE 'PASS ISO-11 Lotte ziet enkel haar eigen profiel';
    ELSE RAISE NOTICE 'FAIL ISO-11 Lotte ziet % profielen', n; END IF;
END $$;

DO $$ BEGIN
    INSERT INTO categorie VALUES ('HAK', 'Hack', 'uitgave');
    RAISE NOTICE 'FAIL ISO-12 gewone gebruiker kon een categorie toevoegen';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-12 categorie toevoegen geweigerd (enkel lezen)';
END $$;

ROLLBACK;

-- Niet ingelogd (anon) met enkel de publieke sleutel
BEGIN;
SET LOCAL ROLE anon;
DO $$ BEGIN
    PERFORM COUNT(*) FROM transactie;
    RAISE NOTICE 'FAIL ISO-13 niet-ingelogde bezoeker kan transacties lezen';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-13 niet-ingelogde bezoeker heeft geen toegang tot transacties';
END $$;
ROLLBACK;

-- ---------- Contactbericht: versturen mag, lezen niet ----------------------
BEGIN;
SET LOCAL ROLE anon;
DO $$ BEGIN
    INSERT INTO contactbericht (naam, email, onderwerp, bericht)
    VALUES ('Bezoeker', 'bezoeker@example.com', 'vraag', 'Hoe maak ik een account?');
    RAISE NOTICE 'PASS ISO-14 bezoeker zonder account kan een bericht sturen';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'FAIL ISO-14 bezoeker kan geen bericht sturen: %', SQLERRM;
END $$;
DO $$ BEGIN
    PERFORM COUNT(*) FROM contactbericht;
    RAISE NOTICE 'FAIL ISO-15 bezoeker kan contactberichten lezen';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-15 bezoeker kan geen berichten lezen';
END $$;
DO $$ BEGIN
    INSERT INTO contactbericht (gebruiker_id, naam, email, onderwerp, bericht)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'Nep', 'nep@example.com', 'vraag', 'Bericht in naam van Lotte.');
    RAISE NOTICE 'FAIL ISO-16 bezoeker kon een bericht sturen in naam van Lotte';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-16 bezoeker kan geen bericht sturen in naam van een gebruiker';
END $$;
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('test.gebruiker', 'aaaaaaaa-0000-4000-8000-000000000001', true);
DO $$ BEGIN
    INSERT INTO contactbericht (gebruiker_id, naam, email, onderwerp, bericht)
    VALUES ('bbbbbbbb-0000-4000-8000-000000000002', 'Lotte', 'lotte.test@example.com', 'vraag', 'Bericht in naam van Ruben.');
    RAISE NOTICE 'FAIL ISO-17 Lotte kon een bericht sturen als Ruben';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS ISO-17 Lotte kan geen bericht sturen als Ruben';
END $$;
DO $$ BEGIN
    INSERT INTO contactbericht (gebruiker_id, naam, email, onderwerp, bericht)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'Lotte', 'lotte.test@example.com', 'probleem', 'Mijn eigen vraag als gebruiker.');
    RAISE NOTICE 'PASS ISO-18 Lotte kan een bericht sturen met haar eigen account';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'FAIL ISO-18 Lotte kan geen eigen bericht sturen: %', SQLERRM;
END $$;
ROLLBACK;
