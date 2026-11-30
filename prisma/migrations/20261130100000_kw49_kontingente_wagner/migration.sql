-- Ole, 30.11.2026 (KW 49, Mo 30.11. bis So 06.12.2026):
-- 1) Leadkontingent manuell bezahlt (keine Stripe-Abbuchung): Florian Bausch 15 Leads, Edris 20 Leads, je Bezug
--    PKV-Tarifoptimierung. Edris von Monat auf Woche umgestellt (Wochenbestellungen steuern die Lieferung).
--    Bestellung status 'paid', autoRenew false (Folgewochen bestellt Ole wieder von Hand). Umsatzsteuer wie
--    effektiveSteuer: steuerfrei nur mit geprüftem Vermittlerstatus.
-- 2) WhatsApp-Erinnerung 1 Std. vorher an Dirk Wagner (Vertriebstermin cmx0ms5k61kzj5os2snuk6mov, 30.11. 14:00)
--    unterdrücken; Termin bleibt. Idempotent.

UPDATE "LeadSubscription" SET "period" = 'week', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'cmwju3sv40rn35onvsx177pwp' AND "customerId" = 'cmrxryvxqqrlv1mp3lpp0t00f' AND "period" <> 'week';

INSERT INTO "LeadOrder" ("id", "subscriptionId", "periodStart", "periodEnd", "quantity", "amount", "status", "autoRenew", "steuer", "createdAt", "updatedAt")
SELECT v.id, s."id", TIMESTAMP '2026-11-29 23:00:00', TIMESTAMP '2026-12-06 23:00:00', v.qty, v.qty * s."price", 'paid', false,
       CASE WHEN c."vermittlerGeprueftAt" IS NOT NULL AND c."vermittlerRegisterStatus" IN ('vertreter', 'makler') AND COALESCE(TRIM(c."vermittlerRegisterNr"), '') <> '' AND COALESCE(s."steuer", '') <> 'steuerpflichtig'
            THEN 'steuerfrei_4_11' ELSE 'steuerpflichtig' END,
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES ('kw49_bausch', 'cmwju3sub0rn15onvqxhhm2qq', 'cmrorjboje89b1mp3n8s9pcww', 15),
             ('kw49_edris',  'cmwju3sv40rn35onvsx177pwp', 'cmrxryvxqqrlv1mp3lpp0t00f', 20)) AS v(id, sub, kunde, qty)
JOIN "LeadSubscription" s ON s."id" = v.sub AND s."customerId" = v.kunde
JOIN "Customer" c ON c."id" = s."customerId"
ON CONFLICT ("subscriptionId", "periodStart") DO UPDATE
  SET "quantity" = EXCLUDED."quantity", "amount" = EXCLUDED."amount", "status" = 'paid', "stripeInvoiceId" = NULL, "updatedAt" = CURRENT_TIMESTAMP
  WHERE "LeadOrder"."status" NOT IN ('paid', 'processing');

UPDATE "SalesMeeting" SET "waSoonAt" = CURRENT_TIMESTAMP, "waSoonStatus" = 'unterdrueckt'
WHERE "id" = 'cmx0ms5k61kzj5os2snuk6mov' AND "waSoonAt" IS NULL;
