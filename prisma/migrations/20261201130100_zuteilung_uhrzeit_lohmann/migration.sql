-- Kunde Lohmann (Ole, 01.12.2026): neue Leads nach Eingangszeit (Berliner Zeit) zuteilen.
--   Mo bis Fr 00:00 bis 13:59 → Merle Jessen, Mo bis Fr 14:00 bis 23:59 → Frank Porthun, Sa und So ganztags → Frank Porthun.
-- Logins werden per Name im Team aufgelöst, nicht geraten: nur bei genau einem Treffer entsteht eine Regel.
-- Idempotent über feste IDs; bestehende Leads bleiben unverändert. Wochentage: 0 = So … 6 = Sa.
INSERT INTO "LeadZuteilungsRegel" ("id", "customerId", "userId", "vonMin", "bisMin", "wochentage")
SELECT r.id, u."customerId", MIN(u."id"), r.von, r.bis, r.tage
FROM (VALUES
  ('zuteilung_lohmann_merle_wt', 'Merle Jessen', 0, 839, ARRAY[1,2,3,4,5]),
  ('zuteilung_lohmann_frank_wt', 'Frank Porthun', 840, 1439, ARRAY[1,2,3,4,5]),
  ('zuteilung_lohmann_frank_we', 'Frank Porthun', 0, 1439, ARRAY[0,6])
) AS r(id, name, von, bis, tage)
JOIN "User" u
  ON u."customerId" = 'cmwoujq8i018t5opluwmkp7wk'
 AND u."role" = 'BUYER'
 AND regexp_replace(trim(coalesce(u."displayName", '')), '\s+', ' ', 'g') ILIKE r.name
GROUP BY r.id, u."customerId", r.von, r.bis, r.tage
HAVING COUNT(*) = 1
ON CONFLICT ("id") DO NOTHING;
