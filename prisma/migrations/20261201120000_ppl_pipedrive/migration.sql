-- Pay-per-Lead in Pipedrive (Ole, 01.12.2026, docs/plaene/2026-12-01-ppl-pipedrive.md). Nur additiv.

-- Bezug: Tieralter-Filter und Tagesdeckel
ALTER TABLE "LeadSubscription" ADD COLUMN IF NOT EXISTS "tierAlterBis" INTEGER;
ALTER TABLE "LeadSubscription" ADD COLUMN IF NOT EXISTS "tierAlterUeber" INTEGER;
ALTER TABLE "LeadSubscription" ADD COLUMN IF NOT EXISTS "tagesLimit" INTEGER;
ALTER TABLE "LeadSubscription" ADD COLUMN IF NOT EXISTS "freiLeads" INTEGER;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "freiLead" BOOLEAN NOT NULL DEFAULT false;

-- Formular-Zuordnung: Leads gehen in den Pay-per-Lead-Pool
ALTER TABLE "LeadSource" ADD COLUMN IF NOT EXISTS "pplPool" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "PipedriveVerbindung" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "tokenEnc" TEXT NOT NULL,
    "domain" TEXT,
    "pipelinePrefix" TEXT NOT NULL DEFAULT 'Tierleads - Alli',
    "pipelineId" INTEGER,
    "pipelineName" TEXT,
    "stageNeuName" TEXT NOT NULL DEFAULT 'Neuer Tierlead',
    "stageNeuId" INTEGER,
    "stageReklamationName" TEXT NOT NULL DEFAULT 'Reklamation',
    "stageReklamationId" INTEGER,
    "webhookId" INTEGER,
    "webhookKeyHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'verbunden',
    "fehler" TEXT,
    "getestetAt" TIMESTAMP(3),
    "abgleichAt" TIMESTAMP(3),
    "verbundenVon" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PipedriveVerbindung_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PipedriveVerbindung_customerId_key" ON "PipedriveVerbindung"("customerId");
CREATE UNIQUE INDEX IF NOT EXISTS "PipedriveVerbindung_webhookKeyHash_key" ON "PipedriveVerbindung"("webhookKeyHash");
DO $$ BEGIN
  ALTER TABLE "PipedriveVerbindung" ADD CONSTRAINT "PipedriveVerbindung_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "PipedriveLieferung" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'offen',
    "personId" INTEGER,
    "dealId" INTEGER,
    "noteId" INTEGER,
    "versuche" INTEGER NOT NULL DEFAULT 0,
    "naechsterVersuch" TIMESTAMP(3),
    "laeuftSeit" TIMESTAMP(3),
    "fehler" TEXT,
    "gemeldetAt" TIMESTAMP(3),
    "reklamiertAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PipedriveLieferung_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PipedriveLieferung_leadId_key" ON "PipedriveLieferung"("leadId");
CREATE INDEX IF NOT EXISTS "PipedriveLieferung_status_naechsterVersuch_idx" ON "PipedriveLieferung"("status", "naechsterVersuch");
CREATE INDEX IF NOT EXISTS "PipedriveLieferung_customerId_dealId_idx" ON "PipedriveLieferung"("customerId", "dealId");
DO $$ BEGIN
  ALTER TABLE "PipedriveLieferung" ADD CONSTRAINT "PipedriveLieferung_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Marco Rutsch (Allianz-Vertreter, § 34d): Registernummer und Status laut Ole 01.12.2026, nur wenn noch leer.
-- Das Prüfdatum (vermittlerGeprueftAt) setzt ein Admin nach dem Blick ins Vermittlerregister (Pay-per-Lead › Bezug ›
-- Registerprüfung); erst dann rechnet effektiveSteuer steuerfrei nach § 4 Nr. 11 UStG.
UPDATE "Customer" SET "vermittlerRegisterNr" = 'D-W-136-28S4-13'
WHERE "id" = 'cmrb8j37nadmp1mobdj0mhuvt' AND ("vermittlerRegisterNr" IS NULL OR "vermittlerRegisterNr" = '');
UPDATE "Customer" SET "vermittlerRegisterStatus" = 'vertreter'
WHERE "id" = 'cmrb8j37nadmp1mobdj0mhuvt' AND ("vermittlerRegisterStatus" IS NULL OR "vermittlerRegisterStatus" = '');

-- Bezug Katzenkrankenversicherung von Marco Rutsch (Ole, 01.12.2026): 250 bezahlte Leads je 8 € (Endpreis, steuerfrei
-- über effektiveSteuer, sobald die Registerprüfung bestätigt ist) per Wochenbestellung im Voraus, dazu 30 kostenlose
-- Leads als Ausgleich früherer Stornos; höchstens 20 je Tag; nur Katzen bis 4 volle Jahre; Lieferung in sein Pipedrive;
-- anerkannte Reklamationen mit Ersatzlead. Bleibt aus (active = false), Admin schaltet beim Livegang ein.
-- Nur einmal (solange der Bezug noch nicht auf Pipedrive steht), damit spätere Änderungen im Admin bleiben.
UPDATE "LeadSubscription" SET
  "label" = 'TKV Katze (Pipedrive)',
  "price" = 8,
  "period" = 'week',
  "goal" = NULL,
  "status" = 'live',
  "freiLeads" = 30,
  "tagesLimit" = 20,
  "tierAlterBis" = 4,
  "stornoErsatz" = true,
  "stornoReasons" = ARRAY['Kein WhatsApp', 'Falsche Nummer', 'Katze zu alt'],
  "delivery" = 'pipedrive',
  "updatedAt" = now()
WHERE "id" = 'cmwju3sxb0rna5onvu1f2v63k' AND "delivery" <> 'pipedrive';

-- CL Capital Living: Katzen über 4 Jahre kostenlos (Ole, 01.12.2026). Preis 0, Ziel hoch (kein echtes Limit), Lieferung in
-- den Kundenbereich. Ebenfalls aus, bis der Admin beim Livegang einschaltet.
INSERT INTO "LeadSubscription" ("id", "customerId", "productKey", "label", "active", "status", "period", "goal", "price", "tierAlterUeber", "delivery", "stornoErsatz", "updatedAt")
SELECT 'ppl_cl_katze_ueber4', c."id", 'Katzenkrankenversicherung', 'Katzen über 4 Jahre (kostenlos)', false, 'live', 'once', 10000, 0, 4, 'app', false, now()
FROM "Customer" c WHERE c."id" = 'cmwug7vka0v085opnko0i1gn3'
ON CONFLICT ("id") DO NOTHING;
