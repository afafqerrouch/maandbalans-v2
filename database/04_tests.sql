-- =====================================================================
-- 04_tests.sql — integriteitstests (PDF §6.5: "test afzonderlijk de
-- database, relaties, integriteitsregels en query's")
-- Uitvoeren na 01_schema.sql en 02_seed.sql:
--   psql -U postgres -d budgetplanner -f 04_tests.sql
--
-- Werkwijze per regel: een GELDIGE invoer moet aanvaard worden en een
-- ONGELDIGE invoer moet geweigerd worden. Elke test print PASS of FAIL.
--
-- Hoe een "moet geweigerd worden"-test werkt:
--   DO $$ BEGIN
--       <foute INSERT>;                       -- als dit lukt ...
--       RAISE NOTICE 'FAIL ...';              -- ... is de regel stuk
--   EXCEPTION WHEN <soort fout> THEN
--       RAISE NOTICE 'PASS ...';              -- de database weigerde: goed
--   END $$;
--
-- Alles staat in BEGIN ... ROLLBACK: na de tests is de database
-- precies zoals voordien. Er blijft niets achter.
-- =====================================================================

BEGIN;

-- ---------- Geldige invoer wordt aanvaard ----------------------------

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, datum, omschrijving, bedrag)
    SELECT rekening_id, 'BOO', '2026-11-25', 'Testaankoop', 12.50
    FROM rekening
    WHERE gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
      AND rekeningnaam = 'Dagelijkse rekening';
    RAISE NOTICE 'PASS T01 geldige transactie aanvaard';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'FAIL T01 geldige transactie geweigerd: %', SQLERRM;
END $$;

DO $$ BEGIN
    INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'VER', '2026-12-01', 60.00);
    RAISE NOTICE 'PASS T02 geldig budget aanvaard';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'FAIL T02 geldig budget geweigerd: %', SQLERRM;
END $$;

-- ---------- NOT NULL: verplichte velden -------------------------------

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving)
    VALUES (1, 'BOO', 'Zonder bedrag');
    RAISE NOTICE 'FAIL T03 transactie zonder bedrag aanvaard';
EXCEPTION WHEN not_null_violation THEN
    RAISE NOTICE 'PASS T03 transactie zonder bedrag geweigerd (NOT NULL)';
END $$;

-- ---------- CHECK: geldige waarden -----------------------------------

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (1, 'BOO', 'Negatief', -5.00);
    RAISE NOTICE 'FAIL T04 negatief bedrag aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T04 negatief bedrag geweigerd (CHECK bedrag > 0)';
END $$;

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (1, 'BOO', '   ', 5.00);
    RAISE NOTICE 'FAIL T05 lege omschrijving aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T05 lege omschrijving geweigerd (CHECK TRIM)';
END $$;

DO $$ BEGIN
    INSERT INTO categorie VALUES ('KOS', 'Kosten', 'kosten');
    RAISE NOTICE 'FAIL T06 categorietype "kosten" aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T06 onbekend categorietype geweigerd (CHECK IN)';
END $$;

DO $$ BEGIN
    INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'VER', '2026-12-15', 60.00);
    RAISE NOTICE 'FAIL T07 budget op de 15e aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T07 budget niet op de 1e van de maand geweigerd (CHECK)';
END $$;

-- ---------- UNIQUE: geen dubbels ---------------------------------------

DO $$ BEGIN
    INSERT INTO budget (gebruiker_id, categorie_code, maand, budgetbedrag)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'BOO', '2026-11-01', 999.00);
    RAISE NOTICE 'FAIL T08 tweede budget voor dezelfde categorie en maand aanvaard';
EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS T08 dubbel budget geweigerd (UNIQUE)';
END $$;

DO $$ BEGIN
    INSERT INTO rekening (gebruiker_id, rekeningnaam)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'Dagelijkse rekening');
    RAISE NOTICE 'FAIL T09 dubbele rekeningnaam bij dezelfde gebruiker aanvaard';
EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS T09 dubbele rekeningnaam geweigerd (UNIQUE)';
END $$;

DO $$ BEGIN
    INSERT INTO categorie VALUES ('BOX', 'Boodschappen', 'uitgave');
    RAISE NOTICE 'FAIL T10 dubbele categorienaam aanvaard';
EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS T10 dubbele categorienaam geweigerd (UNIQUE)';
END $$;

-- ---------- FOREIGN KEY: verwijzing moet bestaan ------------------------

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (999999, 'BOO', 'Onbestaande rekening', 5.00);
    RAISE NOTICE 'FAIL T11 transactie op onbestaande rekening aanvaard';
EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'PASS T11 onbestaande rekening geweigerd (FOREIGN KEY)';
END $$;

DO $$ BEGIN
    INSERT INTO transactie (rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (1, 'ZZZ', 'Onbestaande categorie', 5.00);
    RAISE NOTICE 'FAIL T12 onbestaande categorie aanvaard';
EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'PASS T12 onbestaande categorie geweigerd (FOREIGN KEY)';
END $$;

-- ---------- GENERATED ALWAYS AS IDENTITY ---------------------------------

DO $$ BEGIN
    INSERT INTO transactie (transactie_id, rekening_id, categorie_code, omschrijving, bedrag)
    VALUES (5000, 1, 'BOO', 'Zelf gekozen id', 5.00);
    RAISE NOTICE 'FAIL T13 zelf gekozen transactie_id aanvaard';
EXCEPTION WHEN generated_always THEN
    RAISE NOTICE 'PASS T13 zelf gekozen id geweigerd (GENERATED ALWAYS)';
END $$;

-- ---------- ON DELETE RESTRICT: geen ongemerkt gegevensverlies ---------

DO $$ BEGIN
    DELETE FROM gebruiker WHERE gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001';
    RAISE NOTICE 'FAIL T14 gebruiker met rekeningen verwijderd';
EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'PASS T14 gebruiker met rekeningen niet verwijderd (RESTRICT)';
END $$;

DO $$ BEGIN
    DELETE FROM categorie WHERE categorie_code = 'BOO';
    RAISE NOTICE 'FAIL T15 categorie in gebruik verwijderd';
EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'PASS T15 categorie in gebruik niet verwijderd (RESTRICT)';
END $$;

-- ---------- Bedragen exact (NUMERIC) -----------------------------------

DO $$ BEGIN
    IF 0.10::NUMERIC(10,2) + 0.20::NUMERIC(10,2) = 0.30 THEN
        RAISE NOTICE 'PASS T16 0,10 + 0,20 = exact 0,30 (NUMERIC)';
    ELSE
        RAISE NOTICE 'FAIL T16 afrondingsfout';
    END IF;
END $$;

-- ---------- Controles op de testgegevens ---------------------------------

DO $$
DECLARE
    aantal INTEGER;
BEGIN
    -- Bedrijfsregel: een budget hoort enkel bij een UITGAVE-categorie.
    SELECT COUNT(*) INTO aantal
    FROM budget b
    JOIN categorie c ON c.categorie_code = b.categorie_code
    WHERE c.type <> 'uitgave';
    IF aantal = 0 THEN
        RAISE NOTICE 'PASS T17 geen budgetten op een inkomstcategorie';
    ELSE
        RAISE NOTICE 'FAIL T17 % budget(ten) op een inkomstcategorie', aantal;
    END IF;
END $$;

DO $$
DECLARE
    saldo NUMERIC(10,2);
BEGIN
    -- Saldo van Lotte in november moet 2150.00 - 1014.95 = 1135.05 zijn.
    SELECT SUM(CASE WHEN c.type = 'inkomst' THEN t.bedrag ELSE -t.bedrag END) INTO saldo
    FROM transactie t
    JOIN rekening  r ON r.rekening_id    = t.rekening_id
    JOIN categorie c ON c.categorie_code = t.categorie_code
    WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
      AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01'
      AND t.omschrijving <> 'Testaankoop';   -- T01 voegde die tijdelijk toe
    IF saldo = 1135.05 THEN
        RAISE NOTICE 'PASS T18 saldo Lotte november = 1135.05';
    ELSE
        RAISE NOTICE 'FAIL T18 saldo Lotte november = % (verwacht 1135.05)', saldo;
    END IF;
END $$;

-- ---------- Contactbericht ----------------------------------------------

DO $$ BEGIN
    INSERT INTO contactbericht (naam, email, onderwerp, bericht)
    VALUES ('Test', 'test@example.com', 'vraag', 'Dit is een geldige vraag.');
    RAISE NOTICE 'PASS T19 geldig contactbericht van een bezoeker aanvaard';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'FAIL T19 geldig contactbericht geweigerd: %', SQLERRM;
END $$;

DO $$ BEGIN
    INSERT INTO contactbericht (naam, email, onderwerp, bericht)
    VALUES ('Test', 'test@example.com', 'klacht', 'Onbekend onderwerp hier.');
    RAISE NOTICE 'FAIL T20 onbekend onderwerp aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T20 onbekend onderwerp geweigerd (CHECK IN)';
END $$;

DO $$ BEGIN
    INSERT INTO contactbericht (naam, email, onderwerp, bericht)
    VALUES ('Test', 'test@example.com', 'vraag', 'Te kort');
    RAISE NOTICE 'FAIL T21 te kort bericht aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T21 bericht korter dan 10 tekens geweigerd (CHECK)';
END $$;

DO $$ BEGIN
    INSERT INTO contactbericht (naam, email, onderwerp, bericht)
    VALUES ('Test', 'geen-email', 'vraag', 'Een vraag zonder geldig adres.');
    RAISE NOTICE 'FAIL T22 ongeldig e-mailadres aanvaard';
EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS T22 ongeldig e-mailadres geweigerd (CHECK LIKE)';
END $$;

DO $$
DECLARE
    nieuw_id UUID := 'cccccccc-0000-4000-8000-000000000003';
    koppeling UUID;
BEGIN
    -- Gebruiker zonder rekeningen stuurt een bericht en wordt daarna gewist:
    -- het bericht blijft bestaan, gebruiker_id wordt NULL (ON DELETE SET NULL).
    INSERT INTO gebruiker VALUES (nieuw_id, 'Tijdelijk', 'Test');
    INSERT INTO contactbericht (gebruiker_id, naam, email, onderwerp, bericht)
    VALUES (nieuw_id, 'Tijdelijk Test', 'tijdelijk@example.com', 'account', 'Wis mijn account alstublieft.');
    DELETE FROM gebruiker WHERE gebruiker_id = nieuw_id;
    SELECT gebruiker_id INTO koppeling FROM contactbericht WHERE email = 'tijdelijk@example.com';
    IF FOUND AND koppeling IS NULL THEN
        RAISE NOTICE 'PASS T23 bericht blijft bewaard na wissen gebruiker (SET NULL)';
    ELSE
        RAISE NOTICE 'FAIL T23 bericht verdwenen of nog gekoppeld';
    END IF;
END $$;

-- T24 Overdracht (BR-04): overschot van oktober naar november zetten.
--     2 transacties in 1 INSERT: oktober wordt 0, november krijgt het bedrag,
--     het saldo van de rekening blijft gelijk.
DO $$
DECLARE
    rek INTEGER; oktober NUMERIC; nov_voor NUMERIC; nov_na NUMERIC; rek_voor NUMERIC; rek_na NUMERIC;
BEGIN
    SELECT r.rekening_id INTO rek FROM rekening r JOIN gebruiker g USING (gebruiker_id)
    WHERE g.voornaam = 'Lotte' AND r.rekeningnaam = 'Dagelijkse rekening';
    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO oktober
    FROM transactie t JOIN categorie c USING (categorie_code)
    WHERE t.rekening_id = rek AND t.datum >= '2026-10-01' AND t.datum < '2026-11-01';
    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO nov_voor
    FROM transactie t JOIN categorie c USING (categorie_code)
    WHERE t.rekening_id = rek AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01';
    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO rek_voor
    FROM transactie t JOIN categorie c USING (categorie_code) WHERE t.rekening_id = rek;

    INSERT INTO transactie (rekening_id, categorie_code, datum, omschrijving, bedrag) VALUES
        (rek, 'OVN', '2026-10-31', 'Overdracht naar november 2026', oktober),
        (rek, 'OVV', '2026-11-01', 'Overdracht van oktober 2026',   oktober);

    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO oktober
    FROM transactie t JOIN categorie c USING (categorie_code)
    WHERE t.rekening_id = rek AND t.datum >= '2026-10-01' AND t.datum < '2026-11-01';
    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO nov_na
    FROM transactie t JOIN categorie c USING (categorie_code)
    WHERE t.rekening_id = rek AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01';
    SELECT COALESCE(SUM(CASE c.type WHEN 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0) INTO rek_na
    FROM transactie t JOIN categorie c USING (categorie_code) WHERE t.rekening_id = rek;

    IF oktober = 0 AND nov_na > nov_voor AND rek_na = rek_voor THEN
        RAISE NOTICE 'PASS T24 overdracht: oktober 0, november +%, rekening blijft %', nov_na - nov_voor, rek_na;
    ELSE
        RAISE NOTICE 'FAIL T24 overdracht: oktober %, november % -> %, rekening % -> %', oktober, nov_voor, nov_na, rek_voor, rek_na;
    END IF;
END $$;

ROLLBACK;
