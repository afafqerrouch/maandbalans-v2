-- =====================================================================
-- 07_overdracht.sql — overschot van een maand overzetten naar de volgende
--
-- Voor een BESTAAND project (Supabase of lokaal) dat al 01 t.e.m. 06 heeft.
-- Mag je meerdere keren uitvoeren: ON CONFLICT DO NOTHING slaat bestaande
-- categorieën over. Er wordt niets gewist of gewijzigd.
--
-- Hoe werkt een overdracht? (BR-04, enkel als de gebruiker op de knop klikt)
--   Overschot van november = € 30. De app maakt 2 transacties op dezelfde
--   rekening, in één opdracht (lukt samen of niet):
--     30/11  OVN  Overdracht naar volgende maand   € 30   (uitgave)
--     01/12  OVV  Overdracht van vorige maand      € 30   (inkomst)
--   Saldo november wordt € 0, december krijgt € 30 erbij.
--   Het saldo van de rekening verandert niet (- 30 + 30 = 0).
-- =====================================================================

BEGIN;

INSERT INTO categorie (categorie_code, categorienaam, type) VALUES
    ('OVV', 'Overdracht van vorige maand',     'inkomst'),
    ('OVN', 'Overdracht naar volgende maand',  'uitgave')
ON CONFLICT (categorie_code) DO NOTHING;

COMMIT;

-- Controle (verwacht: 16 categorieën, waarvan OVV en OVN)
SELECT categorie_code, categorienaam, type
FROM categorie
WHERE categorie_code IN ('OVV', 'OVN')
ORDER BY categorie_code;
