# Wöchentlicher Usability- und Design-Test, 02.12.2026

Stand: `origin/claude/whatsapp-crm`, Commit `34414600` (Live-Branch `claude/facebook-ad-media-buyer-GdTgt` plus ein Sicherheits-Update). Eigener Worktree unter `scratchpad/wt`, nichts committet, nichts gepusht.

## Vorgehen

* Start genau nach `tools/erklaervideos/README.md`, Abschnitt 1: `npm ci`, Postgres 16 lokal (Port 5433, Socket `/var/tmp`), `.env` nur mit lokalen Zufallswerten und `DEMO_TOOLS=1`, Schema per `prisma migrate diff` und `psql`, `prisma generate`, Seeds `seed.ts`, `wa.ts`, `termin.ts`, dazu `ev_zustand.mjs`, `wa_einrichtung.mjs` und alle Neuigkeiten-Migrationen. Statt `next dev` nach dem Hinweis vom 19.11. `next build` (Turbopack) und `next start -p 3123`, mit `DIALOG360_PARTNER_ID=demo`. Start hat ohne Fehler geklappt.
* Für diesen Test zusätzlich angelegt (nur lokal, erfunden): zwei Berater im Demo-Team (`berater@pg.local` Lisa Brandt, `berater2@pg.local` Tom Kaiser), Leads je zu einem Drittel auf Lisa, Tom und frei verteilt, ein lokaler Admin, eine Buchungsseite `qa-demo-berger`, zwei Angebote, ein Empfehlungslink.
* Logins: Inhaber `demo@pg.local`, Berater `berater@pg.local`, offene Einrichtung `max.mustermann@gmail.com`, Admin.
* Playwright (Chromium), deviceScaleFactor 1, Desktop 1440×900 (`-d`), Mobil 390×844 (`-m`), externe Anfragen im Browser gesperrt. Je Seite gemessen: HTTP-Status, Querscrollen, Schrift unter 13 px, Kontrast nach WCAG AA, abgeschnittene Texte, „n/a“, `{{…}}`, Gedankenstriche, Konsolenfehler, Links. Dazu Klickzählung der Kernabläufe, Dialoge, leere Zustände, Ladezustand bei langsamem Netz.
* Dateinamen: `10-…` Inhaber, `11-…` Berater, `12-…` offene Einrichtung, `20-…` bis `29-…` Abläufe und Dialoge, `31-…` bis `34-…` Einrichtung und Konto, `40-…` Admin, `50-…` öffentliche Seiten. Ganzseiten-Bilder zeigen die feste untere Navigation mitten im Bild und die Seitenleiste nur bis 900 px, das ist ein Effekt der Aufnahme.
* Umfang: 304 Bilder. 43 Kundenseiten Inhaber, 27 Berater, 8 offene Einrichtung, 49 Admin, 10 öffentliche Seiten, je Desktop und Mobil (Admin mobil 7 Stichproben).

Gesamtbild: stabil. Alle Kunden- und Adminseiten liefern 200 (404 nur gewollt), keine Konsolenfehler, kein Querscrollen auf 390 px, keine „n/a“, keine `{{…}}`, keine Gedankenstriche im Kundenbereich und auf öffentlichen Seiten (Test `gedankenstriche.test.ts` grün), Schrift überall Geist, im Kundenbereich keine Schrift unter 13 px mehr. Von den Funden vom 25.11. sind U1, U3, U4, U5 (teilweise), U6, U8 und Design 2, 3, 4, 5 behoben. Neu: eine falsche Startanzeige auf „Heute“, widersprüchliche Zahlen auf Wachstum und Kontakte, ein abgeschnittener Knopf in der Kontaktansicht am Handy und fehlende Ladeanzeigen.

## 1. Eindeutige Fehler

| Art | Was | Beleg (Datei, URL) | Code |
|---|---|---|---|
| Falsches Datum | Startkarte auf „Heute“ sagt „Ihr Start am Freitag, 20. November. Heute geht es los.“ am 02.12. Vergangene Daten werden auf 0 Tage gekappt. | `12-buyer-m.png`, `/buyer` (Login max.mustermann) | `src/components/first-day.tsx:154` (`Math.max(0, …)`), `:163` |
| Falsches Datum | Einrichtung: „Unser Teil: … Go-live am 20. November“ in der Vergangenheit (Rest von U9) | `12-buyer_einrichtung-d.png`, `/buyer/einrichtung` | `src/app/buyer/einrichtung/page.tsx:964` |
| Falsche Zahl | Wachstum: „Neue Kunden 1 mit 1 Vertrag“, im Trichter direkt darunter „2 Kunden“, im Team-Block zusammen 1 Abschluss. Im Zeitraum 03.11. bis 02.12. wurden laut Daten 3 Leads abgeschlossen. Drei Zahlen für dieselbe Frage. | `10-buyer_wachstum-d.png`, `/buyer/wachstum` | Kachel und Trichter in `src/app/buyer/wachstum` (unterschiedliche Basis: Abschlussdatum gegen Eingangskohorte) |
| Falsche Zahl | Kontakte mit Zeitraum „Letzte 30 Tage“ zeigen unter „Zu erledigen“ und „Team-Leads“ Kontakte vom 05.10., 07.10., 09.10. Beim Berater: „Alle 9“ und „Team-Leads 24“, beim Inhaber „Alle 28“ (9 + 24 ≠ 28). | `10-buyer_kontakte-d.png`, `11-buyer_kontakte-d.png`, `11-team-leads-d.png`, `/buyer/kontakte` | Reiterzähler in `src/components/buyer-leads-body.tsx` |
| Widerspruch | Dialog „Warum verloren?“: oben „Nicht erreicht? Versuch 1 von 6“, unten „Nach 6 Versuchen nicht erreichbar: bisher 0“. Kontakt steht zudem auf „Im Gespräch“ (hat im Chat geantwortet). | `26-verloren-d.png`, `/buyer/kontakte/<Franziska Albrecht>` | Verloren-Blatt (Gründe) |
| Abgeschnitten | Kontakt am Handy: Knopf „Falsche Nummer“ läuft über (Inhalt 116 px in 113 px), Symbole in „Nicht erreicht“ und „Falsche Nummer“ fallen weg, Text klebt am Rand. | `24-kontakt-oben-m.png`, `10-buyer_kontakte_cmx6lxj7g00elrv7dngha7ozf-m.png`, `/buyer/kontakte/<id>` | Zeile „Angerufen?“ in `src/components/lead-detail-body.tsx` |
| Abgeschnitten | E-Mail-Adresse bricht mitten im Wort („alexander.kraus@example.c / om“), Betrag „330 / €“ umgebrochen im Abschluss-Blatt | `10-buyer_kontakte_cmx6lxj7g00elrv7dngha7ozf-m.png`, `23-abschluss-5-betrag-d.png` | `overflow-wrap: break-word` auf Angaben; fehlendes geschütztes Leerzeichen vor „€“ |
| Widerspruch | Nach „Abschluss“ bleiben Termin (Mo., 7.12.), Wiedervorlage und Erinnerungen stehen, im Chat weiter „Assistent aktiv · Termin Mo., 07.12.“. Der Kunde bekommt also weiter Terminerinnerungen. | `23-abschluss-5-betrag-d.png`, `27-chat-offen-m.png`, `/buyer/chats?c=…` | Abschluss-Aktion räumt offene Termine und Wiedervorlagen nicht ab (prüfen, ob gewollt) |
| Text | Einrichtung WhatsApp: „Sie haben das Verbinden bei 360dialog schon abgeschlossen …“, interner Anbietername (Rest von U7) | `31-whatsapp-schritt-d.png`, `/buyer/einrichtung` | `src/components/whatsapp-guide.tsx` |
| Absturz | keiner gefunden | | |
| Kaputter Link | keiner gefunden. Alte Pfade leiten sauber weiter: `/buyer/leads?filter=cross-selling` → `/buyer/kontakte?filter=cross-selling` (Link „Kunden ansehen“ auf Wachstum), `/buyer/kanban` → Kontakte, `/termin/erstgespraech` → `/termin`. | `25-link-cross-selling-d.png` | |
| Gedankenstrich, „n/a“, `{{…}}` | Kundenbereich und öffentliche Seiten: keine. Nur Admin: Halbgeviertstrich (U+2013) als Platzhalter für leere Quoten in A/B-Tests (Projektstandard ist „·“). | `40-admin_neu_leads_ab_tests-d.png` | `src/app/admin/neu/leads/ab-tests/funnel-card.tsx:6`, `weiche-card.tsx:5` |

## 2. Top-Usability-Probleme

### U1 Neu-Kunde sieht falschen Start (hoch)
„Ihr Start am Freitag, 20. November. Heute geht es los.“ zwölf Tage nach dem Termin, darunter „2 von 11 erledigt“. Der Kunde kann nicht erkennen, dass er selbst der Engpass ist.
Beleg: `12-buyer-m.png`, `12-buyer-d.png`, `/buyer`. Code: `src/components/first-day.tsx:154` und `:163`.
Vorschlag: Bei vergangenem Datum „Geplanter Start war am 20. November“ plus „Noch 9 Schritte bis zu Ihren ersten Leads“, Schritte, die Leads freischalten, zuerst. Skizze: `nachher-5-heute-start.png`. Aufwand: klein.

### U2 Zahlen auf Wachstum und Kontakte passen nicht zusammen (hoch)
Siehe Fehlertabelle: 1, 2 und 3 Kunden auf einer Seite; Zeitraum „Letzte 30 Tage“ greift in Kontakte nur in manchen Reitern. Vermittler vergleichen genau diese Zahlen mit ihrer eigenen Liste.
Beleg: `10-buyer_wachstum-d.png`, `10-buyer_kontakte-d.png`, `11-team-leads-d.png`.
Vorschlag: Eine Zählbasis je Seite (Abschlussdatum im Zeitraum) und im Trichter klar benennen („von 28 Leads aus dem Zeitraum wurden 2 Kunden“). Reiter, die den Zeitraum ignorieren, mit „alle offenen“ kennzeichnen oder Zeitraumwahl dort ausblenden. Aufwand: mittel.

### U3 Kontaktansicht: zu viele Knöpfe, doppelte Begriffe (hoch)
Am Handy vor dem ersten Inhalt 11 Knöpfe (Anrufen, Chat, E-Mail, Wiedervorlage, Mehr, Erreicht, Nicht erreicht, Falsche Nummer, Abschluss, Verloren, Phase). Am Rechner steht „Nicht erreicht“ zweimal mit zwei Bedeutungen (Phase im grünen Phasenpfeil und Ergebnis „Angerufen?“), „E-Mail“ und „Mehr“ je zweimal. Phase ist auf „Heute“ ein blauer Chip, in der Kontaktseite ein grüner Pfeil. Bei manchen Kontakten heißt der Anrufknopf „+49 151 …“ statt „Anrufen“ und es gibt zusätzlich „Termin“.
Beleg: `10-buyer_kontakte_cmx6lxj7g00elrv7dngha7ozf-d.png`, `…-m.png`, `24-kontakt-oben-m.png`, `26-phase-d.png`.
Vorschlag: drei Hauptwege (Anrufen, Chat, E-Mail), eine Karte „Ergebnis eintragen“ mit Erreicht, Nicht erreicht, Falsche Nr., Abschluss, Verloren. Phase überall als Chip. Skizze: `nachher-1-kontakt-kopf.png`. Aufwand: mittel.

### U4 Blätter nach dem Speichern mit zwei Schließen-Knöpfen (mittel)
Nach „Nicht erreicht“: „Versuch 1 von 6 eingetragen“ mit „Fertig“ und „Abbrechen“ (gleich aussehende Textknöpfe). Abschluss-Blatt: „Abschluss gespeichert“ mit „Fertig“ und „Schließen“. U5 vom 25.11. ist damit nur halb gelöst: „Abbrechen“ nach dem Speichern ist zurück, nur an anderer Stelle.
Beleg: `20-anruf-3-ergebnis-m.png`, `20-anruf-3-ergebnis-d.png`, `23-abschluss-5-betrag-d.png`.
Vorschlag: nur „Fertig“, daneben „Rückgängig“ als Textknopf. Aufwand: klein.

### U5 Leads übernehmen: Rückfrage als Browser-Dialog, Liste ohne Phase (mittel)
Neu diese Woche. „Übernehmen“ und der Kostenhinweis laufen über `window.confirm` (grauer Systemdialog, in der iPhone-App fremd). „Team-Leads“ zeigt 24 Kontakte nur mit Name und Datum, ohne Phase; der Berater kann einen Inhaber-Kontakt mit gesendetem Angebot (Sabine Hoffmann) mit einem Tipp ohne Rückfrage an sich ziehen. Die Liste hat ein anderes Layout als die übrigen Reiter.
Beleg: `11-team-leads-d.png`, `11-buyer_kontakte_cmx6lxj7x00fdrv7dzdm3zl9h-d.png` (Seite „Gehört gerade Tom Kaiser“), `11-frei-nachher-d.png`, `/buyer/kontakte`.
Code: `src/components/lead-ziehen.tsx:26` und `:31`.
Vorschlag: eigenes Bestätigungsblatt (wie „Wiedervorlage“), Phase und nächster Schritt in der Team-Leads-Liste, bei Inhaber-Kontakten ab Phase „Angebot gesendet“ ebenfalls nachfragen. Aufwand: klein bis mittel.

### U6 Team-Seite: Schalter „bekommt Leads“ an, aber bekommt keine (mittel)
Bei Lisa und Tom steht der Schalter auf an, darunter orange „bekommt Leads nach: Kalender verbinden, App aufs Handy mit Mitteilungen“. Der Inhaber weiß nicht, ob verteilt wird.
Beleg: `10-buyer_team-d.png`, `/buyer/team`.
Vorschlag: Status statt Schalter, solange Voraussetzungen fehlen („Wartet auf Kalender und App“), Schalter erst danach. Aufwand: klein.

### U7 Keine Ladeanzeige beim Seitenwechsel (mittel)
Bei langsamem Netz (1,5 s Latenz) bleibt nach Tipp auf „Wachstum“ 3,8 s lang die alte Seite stehen, der Reiter bleibt auf „Heute“, kein Balken, kein Gerüst. Unterwegs tippen Vermittler dann doppelt. Im Kundenbereich gibt es kein `loading.tsx` (nur `src/app/admin/loading.tsx`).
Beleg: `29-laden-wachstum-0,7s-m.png`, `29-laden-wachstum-2s-m.png`, `29-laden-wachstum-2s-d.png`.
Vorschlag: `loading.tsx` je Bereich mit Gerüst, Reiter sofort aktiv. Skizze: `nachher-3-ladezustand.png`. Aufwand: klein.

### U8 Doppelte Einträge auf „Heute“ (niedrig)
Franziska Albrecht steht unter „Wartet auf Sie“ (Antworten) und unter „Anrufen“ („Hat im Chat geantwortet …“). „Anrufliste starten“ sitzt in der Karte „Heute fällig 11“, die Liste zählt dann „1 von 18“ (inklusive „Anrufen“).
Beleg: `10-buyer-d.png`, `10-buyer-m.png`, `26-anrufliste-d.png`.
Vorschlag: Wer unter „Wartet auf Sie“ steht, nicht zusätzlich unter „Anrufen“; Knopf mit Zahl („Anrufliste starten, 18“) oder über beide Karten stellen. Aufwand: klein.

### U9 Einrichtung am Handy sehr lang (niedrig)
Öffnet man Schritt 10, bleibt Schritt 2 offen (kein Akkordeon). Mobil 4.488 px. Die Karte „Beratungsdokumentation vorbereiten?“ steht weiter ohne Nummer zwischen 8 und 9 und doppelt sich mit dem Schalter in den Einstellungen.
Beleg: `31-whatsapp-schritt-d.png`, `32-whatsapp-gewaehlt-m.png`, `/buyer/einrichtung`.
Vorschlag: nur ein Schritt offen; Beratungsdoku als Frage im Schritt „Ihre Angaben“ oder nur in den Einstellungen. Aufwand: klein.

## 3. Klickzahl der Kernabläufe

| Ablauf | Rechner | Handy | Bemerkung, Beleg |
|---|---|---|---|
| Lead anrufen und Ergebnis eintragen | 2 (Anrufen, Nicht erreicht) | 2 | „Wie lief es mit …?“ kommt nach Rückkehr von selbst. Danach 2 Schließen-Knöpfe (U4). `20-anruf-1-klick-*`, `20-anruf-2-wie-lief-es-*`, `20-anruf-3-ergebnis-*` |
| Termin verschieben | 3 Klicks plus Datum und Uhrzeit (Termin-Zeile, Verschieben, Bestätigen) | 2 plus Eingaben (aus dem Kontakt) | Toast „Termin verschoben auf Do., 10.12., 14:30 Uhr“, Lead wird per WhatsApp und E-Mail informiert. Keine Zeitvorschläge aus dem Kalender, nur freie Eingabe. `21-verschieben-*` |
| E-Mail mit Vorlage | 3 (E-Mail, Vorlage, „Im eigenen Mailprogramm öffnen“) plus Senden im Mailprogramm | 3 | Ohne Postfach nur Übergabe ans Mailprogramm; Signatur mit Erstinformations-Link wird jetzt immer angehängt. Empfänger stimmt nach Kontaktwechsel (U1 vom 25.11. behoben). `22-email-*`, `22-email-kontaktwechsel-d.png` |
| Abschluss eintragen | 1 bis 3 (Abschluss speichert sofort; Betrag; Fertig) | 1 bis 3 | Über „Wie lief es?“ → „Ergebnis“ → „Abschluss“ (U6 vom 25.11. behoben). Konfetti und Leo-Toast. Termin und Erinnerungen bleiben stehen (Fehlertabelle). `23-abschluss-*` |
| Bestand importieren und Kampagne | nicht erreichbar | nicht erreichbar | Modul ausgeblendet (`BESTAND_MODULE_AVAILABLE = false`), `/buyer/bestand`, `/import`, `/kampagne` leiten auf `/buyer`. Keine Links mehr dorthin. `10-buyer_bestand_import-d.png` |
| WhatsApp verbinden | 4 bis zur Übergabe an 360dialog (Einrichtung fortsetzen, Schritt 10, Nummer wählen, Jetzt WhatsApp verbinden) | 4 | „Vorher kurz prüfen“ entfällt (gut), Checkliste erst nach Nummernwahl. „360dialog“ noch im Text. `31-whatsapp-schritt-*`, `32-whatsapp-gewaehlt-*` |
| Zahlart hinterlegen | nicht prüfbar | nicht prüfbar | Knopf nur mit Stripe-Kunde und Billing-Schlüssel; Konto zeigt sonst „per Rechnung, Überweisung“ (`34-konto-d.png`). Weg laut Code: Profil → Einstellungen → Konto & Rechnungen → Zahlart wählen → „Zahlungsart hinterlegen“ (jetzt mit `buttonClass("primary")`, Design 5 vom 25.11. behoben). |
| Neu: Lead selbst übernehmen (Berater) | 1 („Mir zuteilen“) bzw. 2 mit Rückfrage („Übernehmen“) | 1 bzw. 2 | Rückfrage per Browser-Dialog (U5). `11-team-leads-d.png`, `11-frei-nachher-d.png` |

## 4. Design: die 5 größten Baustellen (Vorher, Nachher)

1. **Kontakt-Kopf mobil** (U3). Vorher: `24-kontakt-oben-m.png`, `10-buyer_kontakte_cmx6lxj7g00elrv7dngha7ozf-d.png`. Nachher: `nachher-1-kontakt-kopf.png` (`.html`). 3 Hauptwege, eine Ergebnis-Karte mit 44-px-Knöpfen, Phase als Chip, je Block ein blauer Knopf. Dazu: grüner Phasenpfeil und grüner gefüllter „Abschluss“-Knopf sind Stilbrüche zur Markenfarbe #2563eb.
2. **Angebot am Handy** (öffentliche Seite). Vorher: `50-angebot_qa_offen_angebot_000000001-m.png` (5.516 px, Zweispalten-Tabellen mit ca. 18 Zeichen je Zeile). Nachher: `nachher-2-angebot-mobil.png`. Bezeichnung über Text, Kennzahlen 2×2 im Kopf, Summe als eigene Karte, Brutto aufklappbar. Dazu Kontrast im Kopf: #6b7894 auf #0b1220 nur 4,2:1 (Fußzeile und Angebotsnummer).
3. **Ladezustand** (U7). Vorher: `29-laden-wachstum-2s-m.png`. Nachher: `nachher-3-ladezustand.png`. Reiter sofort aktiv, Fortschrittsbalken, Gerüst der Zielseite.
4. **Einstellungen: Farben und Menge**. Vorher: `10-buyer_einstellungen-d.png` (15 Punkte, 6 Gruppen, 12 verschiedene Kachelfarben). Nachher: `nachher-4-einstellungen.png`. Eine Kachelfarbe (#e5edff, Symbol #2563eb), 10 Punkte in 4 Gruppen.
5. **Heute für neue Kunden: Banner und Startkarte** (U1). Vorher: `12-buyer-m.png`, `10-buyer-m.png` (Datennutzungs-Hinweis weiter 5 Zeilen am Handy mit zweitem blauen Knopf, dann Team-Karte vor „Heute fällig“). Nachher: `nachher-5-heute-start.png`.

Weitere Design-Befunde:
* CI: #2563eb und #0b1220 als Tokens (`src/app/globals.css`), Schrift Geist auf allen Seiten (4.831 von 4.832 gemessenen Elementen, eines Geist Mono). Radien: Tokens 8, 12, 16 px, gemessen zusätzlich 3, 4, 6, 10 und 20 px. Knopfhöhen auf 10 Kundenseiten: 14 verschiedene Werte zwischen 26 und 64 px (häufig 32, 40, 44). Schatten: Tokens `--shadow-md` definiert, Karten im Kundenbereich messen aber ohne sichtbaren Schatten (nur Rand), uneinheitlich zur Skizze im pg-design-Skill.
* Native Auswahlfelder als Stilbruch: „Zuständig: Niemand (nur Inhaber)“ in der Kontaktansicht, „Leads anderer Berater“ auf Team (`10-buyer_kontakte_cmx6lxj7g00elrv7dngha7ozf-d.png`, `10-buyer_team-d.png`). 44 `.tsx`-Dateien unter `buyer` und `components` nutzen `<select>`.
* Datumsformat gemischt: „Wiedervorlage 02.12.“ und „Sa., 5.12.“, „Termin Mo., 07.12. 15:00“ im Chat und „Mo., 7.12.“ im Kontakt (`10-buyer_kontakte-d.png`, `27-chat-offen-m.png`).
* Kontrast unter AA: #6b7a96 auf Weiß 4,3:1 in der Assistenten-Vorschau (`10-buyer_einstellungen_assistent-d.png`), #2563eb auf #e5edff 4,4:1 („Sie“-Chip, `10-buyer_einstellungen_assistent_ablauf-d.png`; „Sie bekommen“, `10-buyer_empfehlen-d.png`), #66758f auf #e6eef7 4,0:1 („Allianz“ in der Präsentation, `10-buyer_termine_cmx6lxj7n00eyrv7d290qnnrr_praesentat-d.png`), #6b7894 auf #0b1220 4,2:1 (Angebotskopf). Admin Leads & Werbung: Grün #10b981 2,5:1 und Orange #f59e0b 2,2:1 als Text auf Weiß (`40-admin_neu_zahlen_leads-d.png`). Zähler-Badges als Messfehler aussortiert.
* Schrift unter 13 px: Kundenbereich keine. Admin auf jeder Seite (11 px: Navigation mobil, Zähler, Tabellenköpfe, „Strg K“, 10 px Uhrzeit im Admin-Chat; 74 Stellen auf `/admin/neu/zahlen/leads`).
* Profilmenü (Berater): Zeile „Benachrichtigungen im Browser gesperrt“ bricht in drei Spalten um, Symbole stehen versetzt (`26-profilmenue-berater-d.png`). Rechtes Kontaktpanel am Rechner: „Wiedervorlage“ füllt den Knopf bis zum Rand (`26-profilmenue-berater-d.png`).
* Mobil gut: Kontakte als Karten statt Tabelle, Team-Tabelle auf Wachstum als Liste, Dialoge als Blätter von unten, Navigation unten mit 4 Punkten (Berater 3).

## 5. Neue Funktionen seit 24.11. (Stichprobe)

* **Leads selbst übernehmen („Mir zuteilen“)**: funktioniert, Kontakt öffnet danach sofort voll (`11-frei-vorher-d.png`, `11-frei-nachher-d.png`). Fremde Leads zeigen eine Kurzseite „Gehört gerade Tom Kaiser“ mit „Übernehmen“ (`11-buyer_kontakte_cmx6lxj7x00fdrv7dzdm3zl9h-d.png`). Siehe U5.
* **Zuteilung nach Uhrzeit** und Schalter „Leads selbst übernehmen“ auf Team: klarer Leerzustand („Ohne Regel gehen neue Leads reihum.“ plus „Regel hinzufügen“) (`10-buyer_team-d.png`). Siehe U6.
* **Filter „Zuständig“** in Kontakte: da für Inhaber (`10-buyer_kontakte-d.png`), die Liste selbst zeigt aber keine Spalte „Zuständig“.
* **Team-Karte auf Heute** für Inhaber: Zahlen passen zur Team-Seite (Lisa 3 + 3 = 6 Aufgaben, Tom 1 + 4 = 5). Am Handy steht sie vor „Heute fällig“ (`10-buyer-m.png`).
* **Anrufe im Team, Ergebnis mit einem Tipp**: gut, 2 Klicks (Abschnitt 3).
* **Leo und Konfetti**: Leo in Hilfe („Leo, Ihre Hilfe“, `26-hilfe-d.png`, `26-hilfe-m.png`) und als Toast nach dem Abschluss (`23-abschluss-5-betrag-d.png`). Am Handy heißt der Knopf nur „Mensch“, am Rechner „Mit Mensch sprechen“.
* **Kalender der Beraterin**: Berater sieht unter „Mein Kalender“ als „Ihre Buchungsseite“ den Link der Agentur mit dem Namen des Inhabers (`/book/qa-demo-berger`, `11-buyer_kalender-m.png`). Unklar, ob das die eigene oder die Agentur-Seite ist.
* **Signatur ohne Postfach**: E-Mail-Text endet immer mit „Viele Grüße, Max Berger, Erstinformation: <Link>“ (`22-email-2-vorlage-d.png`). In Ordnung.
* **Buchungsseite**: zeigt jetzt „Max Berger“ statt internem Kundennamen (U4 vom 25.11. behoben), leerer Zustand mit „Rückruf per E-Mail anfragen“ (`50-book_qa_demo_berger-m.png`). Der Splittest „Weiter auf WhatsApp“ braucht eine echte Buchung, nicht geprüft.
* **Konto und Einrichtung „Nur Leads“**, Pay-per-Lead-Bestellung, Admin „Anzeige hinzufügen“: Adminseite lädt (`40-admin_neu_kunden_cmx6lxghn0000qj7di0wrg377_anzeige-d.png`), Kundenseiten für „Nur Leads“ mangels Demo-Konto nicht geprüft.
* **Face ID, iPhone-App**: nur die Hinweiskarte auf Heute geprüft (QR am Rechner, „App laden“ am Handy).

## 6. Zu viele Menüpunkte, Widersprüche, Unklares

Zu viele oder doppelte Punkte:
* Profilmenü Inhaber 11 Einträge plus Einstellungen 15 Punkte in 6 Gruppen. Doppelt: „Kollegen empfehlen“ (Profilmenü und Einstellungen › Mehr), Impressum, Datenschutz, Sicherheit (Profilmenü und Fuß der Einstellungen) (`26-profilmenue-d.png`, `10-buyer_einstellungen-d.png`).
* Drei Wege zu Hilfe: „Hilfe“ (Leo), „Etwas unklar? Feedback“, „Einführung ansehen“.
* Beratungsdokumentation an zwei Orten (Einrichtung, Einstellungen).
* Team nur über die Heute-Karte oder Einstellungen erreichbar, nicht in der Navigation (für Inhaber mit Team die wichtigste neue Seite).
* Kontaktansicht: „E-Mail“ und „Mehr“ je zweimal, „Nicht erreicht“ zweimal (U3).
* Berater sieht in Einstellungen „Rückmeldung an Meta“ und „Support-Zugriffe“, beides Sache des Inhabers.

Widersprüche:
* Wachstum: Neue Kunden 1, Trichter 2 Kunden, Team 1 Abschluss (U2).
* Kontakte: Zeitraum „Letzte 30 Tage“, Liste zeigt Oktober-Kontakte; Berater 9 + 24 ≠ Inhaber 28.
* Startkarte „Heute geht es los“ am 02.12. für Start am 20.11. (U1).
* Team: Schalter „bekommt Leads“ an, Text „bekommt Leads nach: …“ (U6).
* Verloren-Dialog: „Versuch 1 von 6“ und „bisher 0“.
* Nach Abschluss: Termin und Erinnerungen laufen weiter.
* „Fertig“ und „Abbrechen“ bzw. „Schließen“ nach „gespeichert“ (U4).
* Begriffe: „Wiedervorlage“, „Später melden“, „Später nochmal“ für ähnliche Handlungen; „Nachrichten“ (Navigation) und „Chat“ (Knopf); „Videocall“, „Video“, „Videotermin“.
* Du/Sie: in den Demo-Chats keine Du-Form mehr gefunden (KLEIN 8 vom 19.11. behoben).

Unklar:
* „Zuständig: Niemand (nur Inhaber)“: ist der Lead frei oder beim Inhaber?
* „Gehört gerade Tom Kaiser“ ohne Hinweis, was „Übernehmen“ für Tom bedeutet (steht nur im Browser-Dialog).
* Wachstum › Team im Zeitraum: Spalte „Nächster Schritt“ zeigt Prozentwerte („100 %“, „91 % 1 ohne“), Inhaber Max Berger „keine Angabe“.
* „Ihre Buchungsseite“ beim Berater zeigt den Agentur-Link.
* „Rückmeldung an Meta“ (Fachbegriff, Einstellungen).
* Admin Heute „Bruttogewinn bis heute 68 € · Monat ≈ 1.049 €“ (Admin).

## 7. Stand der Funde vom 25.11.

| Fund | Stand | Beleg |
|---|---|---|
| U1 E-Mail an falschen Kontakt | behoben | `22-email-kontaktwechsel-d.png` |
| U2 Datennutzungs-Banner | teilweise: nur noch auf Heute und in der Seitenspalte, am Handy weiter 5 Zeilen mit zweitem blauen Knopf | `10-buyer-m.png`, `12-buyer-m.png` |
| U3 Kontakt doppelt „Angebot senden“ und „nachfassen“ | behoben; neu doppelt: „Wartet auf Sie“ und „Anrufen“ (U8) | `10-buyer-d.png` |
| U4 Interner Kundenname | behoben auf /book | `50-book_qa_demo_berger-m.png` |
| U5 Abschluss-Blatt | teilweise: „Schließen“ statt „Abbrechen“, aber zwei Schließen-Knöpfe; Nicht-erreicht-Blatt mit „Abbrechen“ | `23-abschluss-5-betrag-d.png`, `20-anruf-3-ergebnis-m.png` |
| U6 „Ergebnis“ öffnet nur Kontakt | behoben, öffnet „Wie lief der Termin mit …?“ | `23-abschluss-1-ergebnis-d.png` |
| U7 WhatsApp-Schritt | teilweise: „Vorher kurz prüfen“ weg, „360dialog“ noch im Text | `31-whatsapp-schritt-d.png` |
| U8 Kalender: zwei Wege | behoben: ein Aufklapper „Kein Google- oder Outlook-Kalender?“ | `12-buyer_einrichtung-d.png` |
| U9 Start in der Vergangenheit | teilweise: Einrichtung ohne „Start am“, aber „Go-live am 20. November“; Heute-Karte zeigt weiter falsches Datum (neuer Fehler U1) | `12-buyer-m.png` |
| Design 1 Banner | teilweise (siehe U2) | |
| Design 2 Schrift unter 13 px (Kunden) | behoben | Messung aller Kundenseiten |
| Design 3 Ein blauer Knopf | behoben auf Heute („Anrufliste starten“ sekundär); Einrichtung noch zwei blaue Knöpfe je Bildschirm (Kalender, Beratungsdoku) | `12-buyer_einrichtung-d.png` |
| Design 4 Admin-BWA | laut Commit behoben (nicht erneut geprüft) | |
| Design 5 Konto-Knopf | behoben (`buttonClass("primary")`), „Vertrag hier kündigen“ jetzt Textlink | `34-konto-d.png` |
| Kontrast Weiß auf WhatsApp-Grün | behoben (5,4:1) | |

## 8. Vorschläge nach Wirkung

| Nr. | Vorschlag | Wirkung | Aufwand |
|---|---|---|---|
| 1 | Startkarte: vergangenes Datum ehrlich anzeigen, Leads-Schritte zuerst (`first-day.tsx:154`, `einrichtung/page.tsx:964`) | hoch, neue Kunden | klein |
| 2 | Eine Zählbasis für Kunden auf Wachstum, Zeitraum in Kontakte überall anwenden oder Reiter kennzeichnen | hoch, Vertrauen in Zahlen | mittel |
| 3 | Kontakt-Kopf neu ordnen, „Falsche Nummer“ nicht mehr abgeschnitten, Phase einheitlich als Chip | hoch, Kernablauf am Handy | mittel |
| 4 | `loading.tsx` mit Gerüst für Heute, Kontakte, Nachrichten, Wachstum | hoch, gefühlte Geschwindigkeit | klein |
| 5 | Nach Abschluss offene Termine, Erinnerungen und Wiedervorlagen abräumen oder nachfragen | hoch, falsche Nachrichten an Kunden | klein bis mittel |
| 6 | Blätter nach dem Speichern: nur „Fertig“ plus „Rückgängig“ | mittel | klein |
| 7 | Leads übernehmen: eigenes Bestätigungsblatt, Phase in Team-Leads, Rückfrage bei Inhaber-Kontakten mit Angebot | mittel, neue Funktion | klein bis mittel |
| 8 | Team: Status statt Schalter, solange Voraussetzungen fehlen; Team in die Navigation für Inhaber mit Team | mittel | klein |
| 9 | Verloren-Dialog: „Nicht erreicht?“ nur bei Phase „Nicht erreicht“, Zähler einheitlich | mittel | klein |
| 10 | Angebot am Handy: Tabellen untereinander, geschützte Leerzeichen vor „€“ | mittel, Abschlussquote Angebote | klein |
| 11 | Einstellungen: eine Kachelfarbe, 10 Punkte in 4 Gruppen, Doppelte aus Profilmenü entfernen | mittel | klein |
| 12 | Datennutzungs-Hinweis am Handy einzeilig | mittel | klein |
| 13 | „Wartet auf Sie“ nicht zusätzlich unter „Anrufen“ | niedrig | klein |
| 14 | Einrichtung als Akkordeon (ein Schritt offen), „360dialog“ ersetzen, Beratungsdoku an einen Ort | niedrig | klein |
| 15 | Einheitliches Datumsformat (ohne führende Null), E-Mail-Adressen nicht mitten im Wort trennen | niedrig | klein |
| 16 | Native `<select>` durch bestehenden Auswahlbaustein ersetzen (Zuständig, Team) | niedrig | mittel |
| 17 | Admin: Mindestschrift 13 px, Diagrammfarben mit AA-Kontrast, Halbgeviertstrich als Platzhalter durch „·“ ersetzen | niedrig (intern) | mittel |

## 9. Nicht oder nur teilweise geprüft

* Zahlart hinterlegen (Stripe), echte Weitergabe an Google, Microsoft, 360dialog und Meta: lokal keine Zugänge.
* Bestand importieren und Kampagne: Modul ausgeblendet, Seiten leiten auf Heute.
* Empfehlungsseite: Modul ausgeblendet, `/empfehlung/qaempfehlung123` zeigt „Dieser Link ist nicht mehr aktiv“ (`50-empfehlung_qaempfehlung123-d.png`).
* Konten „Nur Leads“ und Pay-per-Lead-Bestellung (`/buyer/bestellen` leitet beim Demo-Kunden auf Heute).
* Buchungsseite mit freien Zeiten und Splittest „Weiter auf WhatsApp“: kein verbundener Kalender.
* Neuigkeiten-Anzahl je Woche: lokale Migrationen setzen `publishedAt` auf den Zeitpunkt des Einspielens, Zählung daher nicht aussagekräftig.
* iPhone-App, Face ID, Push, Android.
* Kontrast über Bildern und Verläufen misst das Skript nicht.
* Angebot `qa-offen-angebot-000000002` hat bewusst widersprüchliche Testdaten (0 € monatlich, 349 € Software), daher dort keine Befunde gewertet.
