# Plan: Pay-per-Lead in Pipedrive (Marco Rutsch, TKV Katze), 01.12.2026

Auftrag Ole 01.12.2026: 280 Katzenleads (Katzenkrankenversicherung) an Allianz Hauptvertretung Marco Rutsch, 8 € je Lead
(Endpreis, steuerfrei nach § 4 Nr. 11 UStG über die bestehende Logik), 20 Leads je Tag, Lieferung über unsere Software in
Marcos Pipedrive (marcorutschversicherungen.pipedrive.com). Katzen über 4 Jahre gehen kostenlos an CL Capital Living,
ohne Altersangabe wird zurückgehalten. Reklamationen aus der Pipedrive-Stufe „Reklamation“ landen zur Prüfung bei uns.

## Ablauf

1. Eingang wie jeder PPL-Lead (`lib/ppl/engine.ts ingestPoolLead`): Dublette, Telefonprüfung, Verteilung.
   Quelle Meta-Formular (Seite „Pfotenschutz“): neues Kennzeichen `LeadSource.pplPool`. Ist es an der Zuordnung des
   Formulars gesetzt, geht der Meta-Lead nicht an einen Kunden, sondern in den PPL-Pool (`lib/lead-intake.ts ingestLead`),
   mit Einwilligungsnachweis aus dem Formular (Wortlaut, Fassung, Kanäle laut Text).
2. Filter je Bezug (`lib/ppl/rules.ts rejectReason`): neu `tierAlterBis` (nur Tiere bis X volle Jahre) und
   `tierAlterUeber` (nur Tiere über X Jahre). Alter aus Geburtsdatum, Geburtsmonat/-jahr oder Altersangabe im Formular
   (`lib/ppl/tieralter.ts`, rein, getestet). Ohne Angabe: Grund „Alter fehlt“, bei nur Geburtsjahr an der Grenze „Alter
   unklar“; keine Annahme. Passt kein Bezug, bleibt der Lead geparkt (bestehende Admin-Ansicht „geparkt“ mit Grund, Push
   „Lead geparkt“). Admin kann nach Klärung von Hand zuweisen.
   - Marco: `tierAlterBis = 4`. CL Capital Living: eigener Bezug Katzenkrankenversicherung, Preis 0, `tierAlterUeber = 4`,
     Lieferung in den Kundenbereich. So zählt ein alter Lead nie gegen Marcos Kontingent und kostet CL nichts.
3. Tagesdeckel je Bezug: neu `tagesLimit` (Leads je Kalendertag Berlin, Ersatzleads eingeschlossen) in `quotaFor`.
   Weitere Leads parken und gehen am Folgetag raus (48-h-Frist bleibt).
4. Kontingent und Bezahlung: bestehende Wochenbestellung (Stripe, im Voraus) mit Nachlieferung (`stornoErsatz`), z. B. eine
   Bestellung über 280: bei 20 je Tag werden Reste in den Folgewochen nachgeliefert. Steuer über `effektiveSteuer`
   (Registernummer per Migration, Prüfung bestätigt Ole im Admin).
5. Neuer Lieferweg `delivery = "pipedrive"` (`lib/ppl/delivery.ts` → `lib/ppl/pipedrive.ts`):
   Person per Telefon, sonst E-Mail suchen (`/v1/persons/search`), sonst anlegen; Deal „TKV Katze - Vorname Nachname -
   Telefon - E-Mail“ in Pipeline „Tierleads – Alli…“ (Name beginnt so), Stufe „Neuer Tierlead“; Tierdaten und
   Einwilligung als Notiz am Deal. IDs der Pipeline und Stufen werden beim Verbinden per API ermittelt und gespeichert.
   Der Titel nutzt einfache Bindestriche (Marcos Schema), der Gedankenstrich-Wächter schlägt darauf nicht an.
6. Idempotenz und Wiederholung: je Lead ein Datensatz `PipedriveLieferung` (eindeutig je Lead) mit Person, Deal, Notiz.
   Schritte werden einzeln gespeichert; vor dem Anlegen eines Deals sucht ein erneuter Versuch den Deal mit gleichem Titel
   an der Person. Sperre gegen parallele Läufe. Fehler: Wiederholung im zentralen Cron mit wachsendem Abstand, ab dem
   3. Fehlversuch einmal Push an Admins, nach 8 Versuchen Schluss (Admin: „erneut senden“).
7. Reklamation: Webhook UND stündlicher Abgleich.
   - Webhook „deal updated“ wird beim Verbinden automatisch in Marcos Pipedrive angelegt, Geheimnis im Pfad
     (`/api/ppl/pipedrive/<schlüssel>`, gespeichert nur als SHA-256). Der Inhalt wird nicht geglaubt: wir lesen den Deal
     per API nach und prüfen die Stufe. Schnell, aber Webhooks können fehlen (Token ohne Rechte, Ausfall, gelöscht).
   - Abgleich im Cron (stündlich): ein Abruf `/v1/deals?stage_id=<Reklamation>` je Verbindung, Abgleich mit unseren Deals.
     Netz für alles, was der Webhook verpasst.
   - Wirkung: Lead geht in die bestehende Storno-Prüfung (`stornoState = review`, Grund „Reklamation in Pipedrive“),
     Admin entscheidet in Pay-per-Lead › Storno prüfen (`decideStorno`). Anerkannt mit Nachlieferung → ein Ersatzlead
     (bestehender Mechanismus, zählt nicht gegen das Kontingent). Nie doppelt: nur Leads ohne Storno-Stand, Zeitstempel
     an der Lieferung.
8. Zugang: Marco gibt den API-Token im Kundenbereich unter **Leads bestellen** ein (Karte „Lieferung in Ihr Pipedrive“,
   nur Inhaber, nicht in der Vorschau). Gespeichert mit `encryptSecret`, angezeigt nur „verbunden“, Test-Knopf, Trennen
   unter „Mehr“. Admin sieht den Stand am Bezug (verbunden, Pipeline/Stufe, Webhook, letzter Abgleich, Fehler, Zahlen) und
   in `/api/ops/diagnose?q=ppl-pipedrive` (ohne Token).
9. WhatsApp: Pipedrive-Leads gehen nicht in den Kundenbereich, also kein Erstanschreiben von uns. Zusätzlich: PPL-Leads mit
   Einwilligungsnachweis, der WhatsApp nicht nennt, bekommen `waConsent = "nein"` (vorher: leer, also erlaubt), damit z. B.
   CL-Leads aus demselben Formular nicht per WhatsApp angeschrieben werden.

## Datenmodell (additiv)

- `LeadSubscription`: `tagesLimit Int?`, `tierAlterBis Int?`, `tierAlterUeber Int?`; `delivery` kennt `pipedrive`.
- `LeadSource`: `pplPool Boolean @default(false)`.
- `PipedriveVerbindung` (je Kunde): Token verschlüsselt, Domain, Pipeline-/Stufen-IDs und Namen, Webhook-ID und
  Schlüssel-Hash, Stand (verbunden/fehler), letzter Test, letzter Abgleich, Fehler.
- `PipedriveLieferung` (je Lead): Person-, Deal-, Notiz-ID, Stand, Versuche, nächster Versuch, Fehler, gemeldet,
  reklamiert.
- Daten: Registernummer D-W-136-28S4-13 und Status „vertreter“ bei Marco (nur wenn leer). Prüfdatum setzt Ole im Admin
  (die Prüfung ist ein Blick ins Vermittlerregister durch einen Menschen).

## Tests

- Unit: Alter aus Formular (Geburtsdatum, Monat/Jahr, nur Jahr, Spannen, „über 4“), Filter in `rejectReason`, Titel und
  Notiz, Pipeline-Suche mit Gedankenstrich im Namen.
- Integration (gemockte Pipedrive-API über `fetch`): Lieferung legt Person, Deal, Notiz an; zweiter Lauf legt nichts
  doppelt an; Fehler → Wiederholung im Cron; Filter > 4 Jahre geht an CL (Preis 0) und zählt nicht bei Marco; ohne Alter
  geparkt; Tagesdeckel; Reklamation per Webhook und per Abgleich legt eine Prüfung an, Anerkennung liefert einen Ersatz,
  kein Doppelzählen.

## Nachträge Ole 01.12.2026 (umgesetzt)

- Menge: 250 bezahlte Leads je 8 € (Wochenbestellung, Vorkasse über Stripe) plus 30 kostenlose als Ausgleich früherer
  Stornos: neues Feld `LeadSubscription.freiLeads`, Lead-Kennzeichen `Lead.freiLead` (kein Umsatz, keine Bestellung).
  Reihenfolge: Ersatzleads, Bezahltes (Reste werden nachgeliefert), dann die kostenlosen. Tagesdeckel 20 gilt für alle.
- Migration passt den bestehenden Bezug `cmwju3sxb0rna5onvu1f2v63k` an (Preis 8, Woche, Nachlieferung, Pipedrive,
  Deckel 20, bis 4 Jahre, 30 frei, Gründe „Kein WhatsApp“, „Falsche Nummer“, „Katze zu alt“), bleibt aus. CL bekommt
  einen eigenen Bezug „Katzen über 4 Jahre (kostenlos)“, ebenfalls aus. Registernummer D-W-136-28S4-13 und Status
  „vertreter“ bei Marco, nur wenn leer; das Prüfdatum bestätigt ein Admin.
- Reklamation aus Pipedrive wird nie automatisch ersetzt, sondern liegt zur Prüfung vor (Admin entscheidet).
- Steuer: nichts Neues, `effektiveSteuer` wie bei jedem Bezug.

## Offene Fragen an Ole

- Marco hat noch keinen Login: einladen, damit er den Token eingeben kann.
- Grenze „über 4 Jahre“: umgesetzt als volle Lebensjahre (4 Jahre und 11 Monate geht an Marco). Passt das?
- Einwilligungstext des Formulars nennt weder Marco noch die Agentur, nur „Katzenversicherungs-Experte“/„Berater“, und
  keinen Kanal. Rechtlich prüfen (docs/recht/), Formular nicht geändert.
- Livegang: Marco einladen, Registerprüfung bestätigen, beide Bezüge einschalten, Formular „Pfotenschutz“ unter
  Liefern › Formulare auf „Pay-per-Lead“ stellen (Produkt der Zuordnung = Katzenkrankenversicherung).
