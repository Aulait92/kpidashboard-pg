-- Buchungsseite /termin (Ole, 20.12.2026): Einstieg ohne Fachsprache. Nur ändern, wenn noch der alte Standardtext
-- gespeichert ist (ein im Admin eigens geschriebener Untertitel bleibt). Die Seite zeigt eingebettet die Du-Fassung
-- (lib/vertrieb/termin-texte.ts, einstiegText).
UPDATE "SalesBookingType"
SET "subtitle" = '15 Minuten am Telefon mit Ole. Wir schauen gemeinsam, ob unsere Leads zu Ihrem Geschäft passen.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'meta-leads-call'
  AND "subtitle" = '15 Minuten, kostenlos: Wir klären, ob planbare Neukunden über Meta für Sie passen.';
