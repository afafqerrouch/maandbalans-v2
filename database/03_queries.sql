-- =====================================================================
-- 03_queries.sql — demonstratiequery's (PDF §5: "werkende query's die
-- relevant zijn voor de applicatie")
-- Uitvoeren na 01_schema.sql en 02_seed.sql:
--   psql -U postgres -d budgetplanner -f 03_queries.sql
--
-- Elke query beantwoordt een vraag die de app ook stelt.
-- Lotte = 'aaaaaaaa-0000-4000-8000-000000000001'
-- Ruben = 'bbbbbbbb-0000-4000-8000-000000000002'
-- =====================================================================


-- Q1. Welke transacties had Lotte in november 2026? (Transactielijst)
-- Tabellen: transactie -> rekening (eigenaar) en transactie -> categorie (naam, type)
-- JOIN: elke transactie heeft precies 1 rekening en 1 categorie.
SELECT t.datum, t.omschrijving, c.categorienaam, c.type, t.bedrag
FROM transactie t
JOIN rekening  r ON r.rekening_id    = t.rekening_id
JOIN categorie c ON c.categorie_code = t.categorie_code
WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01'
ORDER BY t.datum;
-- Verwacht: 6 rijen, van Loon november (01/11) tot Supermarkt (22/11).


-- Q2. Hoeveel inkomsten en uitgaven had Lotte in november? (Dashboardkaarten)
-- GROUP BY c.type maakt 1 groep voor 'inkomst' en 1 voor 'uitgave';
-- SUM telt de bedragen per groep op.
SELECT c.type, SUM(t.bedrag) AS totaal
FROM transactie t
JOIN rekening  r ON r.rekening_id    = t.rekening_id
JOIN categorie c ON c.categorie_code = t.categorie_code
WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01'
GROUP BY c.type
ORDER BY c.type;
-- Verwacht: inkomst 2150.00 | uitgave 1014.95


-- Q3. Wat is het saldo per gebruiker per maand? (BR-02 saldo)
-- CASE geeft een inkomst een plus-teken en een uitgave een min-teken;
-- daarna telt SUM alles op. DATE_TRUNC('month', ...) zet elke datum op de 1e van de maand.
SELECT g.voornaam,
       DATE_TRUNC('month', t.datum)::date AS maand,
       SUM(CASE WHEN c.type = 'inkomst' THEN t.bedrag ELSE -t.bedrag END) AS saldo
FROM transactie t
JOIN rekening  r ON r.rekening_id    = t.rekening_id
JOIN gebruiker g ON g.gebruiker_id   = r.gebruiker_id
JOIN categorie c ON c.categorie_code = t.categorie_code
GROUP BY g.voornaam, DATE_TRUNC('month', t.datum)
ORDER BY g.voornaam, maand;
-- Verwacht: Lotte okt 1188.80 | Lotte nov 1135.05 | Ruben okt 1136.25 | Ruben nov 1250.60


-- Q4. Waaraan gaf Lotte in november het meest uit? (Uitgaven per categorie)
SELECT c.categorienaam, SUM(t.bedrag) AS uitgegeven
FROM transactie t
JOIN rekening  r ON r.rekening_id    = t.rekening_id
JOIN categorie c ON c.categorie_code = t.categorie_code
WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  AND c.type = 'uitgave'
  AND t.datum >= '2026-11-01' AND t.datum < '2026-12-01'
GROUP BY c.categorienaam
ORDER BY uitgegeven DESC;
-- Verwacht: Huur 750.00 | Boodschappen 146.45 | Energie en water 95.00 | Vrije tijd 23.50


-- Q5. Hoeveel van elk budget is verbruikt? (BR-01 Budgetbewaking)
-- LEFT JOIN: ook een budget ZONDER uitgaven moet in het resultaat (Rubens Vrije tijd).
-- COALESCE(..., 0) maakt van "geen uitgaven" (NULL) het getal 0.
-- Status: < 80 % OK, 80 % tot < 100 % waarschuwing, >= 100 % overschreden.
SELECT g.voornaam,
       c.categorienaam,
       b.maand,
       b.budgetbedrag,
       COALESCE(SUM(t.bedrag), 0.00) AS verbruikt,
       ROUND(COALESCE(SUM(t.bedrag), 0) / b.budgetbedrag * 100, 1) AS procent,
       CASE
           WHEN COALESCE(SUM(t.bedrag), 0) >= b.budgetbedrag       THEN 'overschreden'
           WHEN COALESCE(SUM(t.bedrag), 0) >= b.budgetbedrag * 0.8 THEN 'waarschuwing'
           ELSE 'OK'
       END AS status
FROM budget b
JOIN gebruiker g ON g.gebruiker_id   = b.gebruiker_id
JOIN categorie c ON c.categorie_code = b.categorie_code
LEFT JOIN rekening r   ON r.gebruiker_id = b.gebruiker_id
LEFT JOIN transactie t ON t.rekening_id    = r.rekening_id
                      AND t.categorie_code = b.categorie_code
                      AND t.datum >= b.maand
                      AND t.datum <  b.maand + INTERVAL '1 month'
GROUP BY b.budget_id, g.voornaam, c.categorienaam, b.maand, b.budgetbedrag
ORDER BY g.voornaam, b.maand, c.categorienaam;
-- Verwacht: Lotte BOO okt 98.20 (65.5 %, OK), Lotte BOO nov 146.45 (97.6 %, waarschuwing),
--           Lotte VRY nov 23.50 (117.5 %, overschreden), Ruben BOO nov 120.40 (80.3 %, waarschuwing),
--           Ruben VRY nov 0.00 (0.0 %, OK)


-- Q6. Welke budgetten zijn overschreden? (HAVING filtert op het resultaat van SUM)
-- WHERE kan geen SUM gebruiken: WHERE werkt per rij, HAVING per groep.
SELECT g.voornaam, c.categorienaam, b.maand, b.budgetbedrag, SUM(t.bedrag) AS verbruikt
FROM budget b
JOIN gebruiker g  ON g.gebruiker_id   = b.gebruiker_id
JOIN categorie c  ON c.categorie_code = b.categorie_code
JOIN rekening r   ON r.gebruiker_id   = b.gebruiker_id
JOIN transactie t ON t.rekening_id    = r.rekening_id
                 AND t.categorie_code = b.categorie_code
                 AND t.datum >= b.maand
                 AND t.datum <  b.maand + INTERVAL '1 month'
GROUP BY b.budget_id, g.voornaam, c.categorienaam, b.maand, b.budgetbedrag
HAVING SUM(t.bedrag) >= b.budgetbedrag;
-- Verwacht: 1 rij — Lotte, Vrije tijd, 2026-11-01, 20.00, 23.50


-- Q7. Statistieken van de uitgaven per gebruiker (COUNT, AVG, MIN, MAX)
SELECT g.voornaam,
       COUNT(*)               AS aantal_uitgaven,
       ROUND(AVG(t.bedrag), 2) AS gemiddeld,
       MIN(t.bedrag)          AS kleinste,
       MAX(t.bedrag)          AS grootste
FROM transactie t
JOIN rekening  r ON r.rekening_id    = t.rekening_id
JOIN gebruiker g ON g.gebruiker_id   = r.gebruiker_id
JOIN categorie c ON c.categorie_code = t.categorie_code
WHERE c.type = 'uitgave'
GROUP BY g.voornaam
ORDER BY g.voornaam;
-- Verwacht: Lotte 10 uitgaven, gemiddeld 197.62, min 18.00, max 750.00
--           Ruben  5 uitgaven, gemiddeld 308.63, min 49.00, max 620.00


-- Q8. Hoeveel transacties heeft elke rekening? (LEFT JOIN toont ook rekeningen zonder transacties)
-- COUNT(t.transactie_id) telt enkel echte transacties; COUNT(*) zou 1 geven voor een lege rekening.
SELECT g.voornaam, r.rekeningnaam, r.rekeningtype, COUNT(t.transactie_id) AS aantal_transacties
FROM rekening r
JOIN gebruiker g       ON g.gebruiker_id = r.gebruiker_id
LEFT JOIN transactie t ON t.rekening_id  = r.rekening_id
GROUP BY g.voornaam, r.rekening_id, r.rekeningnaam, r.rekeningtype
ORDER BY g.voornaam, r.rekeningnaam;
-- Verwacht: Lotte Dagelijkse rekening 12 | Lotte Spaarrekening 0 | Ruben Dagelijkse rekening 8


-- Q9. Zoeken: transacties van Lotte met "super" in de omschrijving (zoekfunctie)
-- ILIKE = zoals LIKE, maar hoofdletters maken niet uit; % = eender welke tekst.
SELECT t.datum, t.omschrijving, t.bedrag
FROM transactie t
JOIN rekening r ON r.rekening_id = t.rekening_id
WHERE r.gebruiker_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  AND t.omschrijving ILIKE '%super%'
ORDER BY t.datum DESC;
-- Verwacht: 4 rijen (22/11, 08/11, 24/10, 09/10)


-- Q10. Saldo per rekening over alle maanden (pagina Rekeningen)
-- LEFT JOIN: ook een rekening zonder transacties krijgt een rij (saldo 0.00).
SELECT g.voornaam, r.rekeningnaam, r.rekeningtype,
       COALESCE(SUM(CASE WHEN c.type = 'inkomst' THEN t.bedrag ELSE -t.bedrag END), 0.00) AS saldo
FROM rekening r
JOIN gebruiker g       ON g.gebruiker_id   = r.gebruiker_id
LEFT JOIN transactie t ON t.rekening_id    = r.rekening_id
LEFT JOIN categorie c  ON c.categorie_code = t.categorie_code
GROUP BY g.voornaam, r.rekening_id, r.rekeningnaam, r.rekeningtype
ORDER BY g.voornaam, r.rekeningnaam;
-- Verwacht: Lotte Dagelijkse rekening 2323.85 | Lotte Spaarrekening 0.00 | Ruben Dagelijkse rekening 2386.85


-- Q11. Contactberichten die nog een antwoord nodig hebben (voor de beheerder)
-- LEFT JOIN: ook berichten van bezoekers zonder account (gebruiker_id is NULL).
SELECT b.verstuurd_op, b.onderwerp, b.naam, b.email,
       CASE WHEN g.gebruiker_id IS NULL THEN 'bezoeker' ELSE 'gebruiker' END AS afzender
FROM contactbericht b
LEFT JOIN gebruiker g ON g.gebruiker_id = b.gebruiker_id
WHERE b.status = 'nieuw'
ORDER BY b.verstuurd_op;
-- Verwacht: 1 rij — 28/11/2026, probleem, Lotte Peeters, gebruiker
