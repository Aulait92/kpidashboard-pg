-- Ole, 30.11.2026: Lisa Leinweber (Beraterin, CL Capital Living) darf den Agentur-Kalender verbinden bzw. wechseln
-- (er wurde für sie getrennt, Wechsel Google → Outlook). Idempotent.
UPDATE "GoogleCalendarConnection" SET "connectedByUserId" = 'cmwxjpn0300tr5osbsgabfckp'
WHERE "customerId" = 'cmwug7vka0v085opnko0i1gn3' AND "connectedByUserId" IS NULL
  AND EXISTS (SELECT 1 FROM "User" u WHERE u."id" = 'cmwxjpn0300tr5osbsgabfckp' AND u."customerId" = 'cmwug7vka0v085opnko0i1gn3');
