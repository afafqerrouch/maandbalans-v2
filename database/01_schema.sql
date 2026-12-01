-- =====================================================================
-- Persoonlijke Budgetplanner — Duo 3 (Jens & Afaf), Syntra West
-- 01_schema.sql — databasestructuur (6 tabellen, 3NV)
--
-- Uitvoeren op een LEGE database, bijvoorbeeld:
--   createdb -U postgres budgetplanner
--   psql -U postgres -d budgetplanner -f 01_schema.sql
--
-- Werkt lokaal (PDF §6.3) én in Supabase.
-- De koppeling met Supabase Auth (auth.users) en de beveiliging (RLS)
-- staan bewust NIET hier, maar in 05_beveiliging.sql (enkel Supabase).
--
-- Alles staat in één transactie: lukt één opdracht niet,
-- dan wordt niets aangemaakt (geen half schema).
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. GEBRUIKER — het profiel van een gebruiker.
--    E-mail en wachtwoord staan NIET hier, maar in Supabase Auth
--    (auth.users). Zo staat de e-mail maar op één plaats (3NV).
--    gebruiker_id = hetzelfde UUID als het account in Supabase Auth,
--    daarom geen automatische waarde.
-- ---------------------------------------------------------------------
CREATE TABLE gebruiker (
    gebruiker_id  UUID         PRIMARY KEY,
    voornaam      VARCHAR(50)  NOT NULL CHECK (TRIM(voornaam) <> ''),
    achternaam    VARCHAR(50)  NOT NULL CHECK (TRIM(achternaam) <> '')
);

-- ---------------------------------------------------------------------
-- 2. CATEGORIE — gedeelde lijst voor alle gebruikers.
--    Het type bepaalt of een bedrag een inkomst of een uitgave is.
-- ---------------------------------------------------------------------
CREATE TABLE categorie (
    categorie_code  VARCHAR(3)   PRIMARY KEY
                    CHECK (LENGTH(categorie_code) = 3
                           AND categorie_code = UPPER(categorie_code)),
    categorienaam   VARCHAR(50)  NOT NULL UNIQUE
                    CHECK (TRIM(categorienaam) <> ''),
    type            VARCHAR(10)  NOT NULL
                    CHECK (type IN ('inkomst', 'uitgave'))
);

-- ---------------------------------------------------------------------
-- 3. REKENING — een gebruiker heeft 0 of meer rekeningen.
--    Een gebruiker kan geen twee rekeningen met dezelfde naam hebben.
-- ---------------------------------------------------------------------
CREATE TABLE rekening (
    rekening_id   INTEGER      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gebruiker_id  UUID         NOT NULL
                  REFERENCES gebruiker (gebruiker_id) ON DELETE RESTRICT,
    rekeningnaam  VARCHAR(50)  NOT NULL CHECK (TRIM(rekeningnaam) <> ''),
    rekeningtype  VARCHAR(10)  NOT NULL DEFAULT 'zicht'
                  CHECK (rekeningtype IN ('zicht', 'spaar')),
    UNIQUE (gebruiker_id, rekeningnaam)
);

-- ---------------------------------------------------------------------
-- 4. TRANSACTIE — hoort bij precies 1 rekening en 1 categorie.
--    De eigenaar volgt uit de rekening (geen gebruiker_id hier: 3NV).
--    Bedrag is altijd positief; plus of min volgt uit categorie.type.
--    NUMERIC(10,2) = exact tot op de cent (geen afrondingsfouten).
-- ---------------------------------------------------------------------
CREATE TABLE transactie (
    transactie_id   INTEGER        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rekening_id     INTEGER        NOT NULL
                    REFERENCES rekening (rekening_id) ON DELETE RESTRICT,
    categorie_code  VARCHAR(3)     NOT NULL
                    REFERENCES categorie (categorie_code) ON DELETE RESTRICT,
    datum           DATE           NOT NULL DEFAULT CURRENT_DATE,
    omschrijving    VARCHAR(100)   NOT NULL CHECK (TRIM(omschrijving) <> ''),
    bedrag          NUMERIC(10, 2) NOT NULL CHECK (bedrag > 0)
);

-- ---------------------------------------------------------------------
-- 5. BUDGET — 1 budget per gebruiker, per categorie, per maand.
--    maand = altijd de eerste dag van de maand (bv. 2026-11-01).
--    "Budget enkel voor een uitgave-categorie" gaat over 2 tabellen:
--    dat wordt in Supabase afgedwongen in 05_beveiliging.sql (RLS)
--    en lokaal gecontroleerd met een testquery in 04_tests.sql.
-- ---------------------------------------------------------------------
CREATE TABLE budget (
    budget_id       INTEGER        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gebruiker_id    UUID           NOT NULL
                    REFERENCES gebruiker (gebruiker_id) ON DELETE RESTRICT,
    categorie_code  VARCHAR(3)     NOT NULL
                    REFERENCES categorie (categorie_code) ON DELETE RESTRICT,
    maand           DATE           NOT NULL
                    CHECK (EXTRACT(DAY FROM maand) = 1),
    budgetbedrag    NUMERIC(10, 2) NOT NULL CHECK (budgetbedrag > 0),
    UNIQUE (gebruiker_id, categorie_code, maand)
);

-- ---------------------------------------------------------------------
-- 6. CONTACTBERICHT — berichten via de contactpagina.
--    Ook bezoekers zonder account mogen een bericht sturen: dan is
--    gebruiker_id leeg (NULL). Daarom hier wél ON DELETE SET NULL:
--    wordt een gebruiker ooit gewist, dan blijft zijn bericht bewaard
--    zonder koppeling. (Bij de andere tabellen kan dat niet: daar is
--    gebruiker_id NOT NULL, dus RESTRICT.)
--    email = het adres waarop de afzender een antwoord wil; dat is een
--    gegeven van het bericht zelf (een bezoeker heeft geen account).
-- ---------------------------------------------------------------------
CREATE TABLE contactbericht (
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

COMMIT;
