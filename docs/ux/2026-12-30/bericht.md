# UX- und Design-Prüfung Kundenbereich, Admin, öffentliche Seiten, 30.12.2026

## Stand

* Geprüft: `35508667` (origin/claude/whatsapp-crm, Staging, 30.12.2026). Vergleich: `c952d6ee` (Bericht 23.12.). Seitdem 26 Commits, 62 Dateien unter `src`, 2 neue Migrationen (`rutsch_pipedrive_mail`, `wa_konto_retry`), keine neue Neuigkeit.
* Nur lokal mit Demo-Daten: Postgres 16 auf 5433, `prisma migrate deploy`, Seeds `seed.ts`, `wa.ts`, `termin.ts`, `qa.ts`, `ev_zustand.mjs`, `wa_einrichtung.mjs` neu eingespielt, `next build`, `next start`. Externe Anfragen im Browser gesperrt, kein Login gegen die Produktion. Platzhalter-IDs für das Meta-Fenster, Demo-Kunde Max Mustermann mit `waConnectFlow = meta_fenster`.
* Playwright (Chromium), 1440×900 und 390×844, Skala 1 für die Prüfung, Skala 2 für die Bilder hier. Inhaber 48 Seiten, Beraterin 22, offene Einrichtung (Max Mustermann) 16, öffentlich 14, Admin 68 am Rechner plus 7 am Handy. Je Seite: Status, Weiterleitung, Querscrollen, Schrift unter 13 px, Abgeschnittenes, Kontrast (Farben über Canvas umgerechnet), „n/a“, `{{`, Gedankenstriche, „undefined/NaN“, Konsolenfehler.

## Neu seit 23.12. (sichtbar)

| Änderung | Commit | Geprüft |
|---|---|---|
| Partnerlisten `/partner/katze` und `/partner/kindersparplan` | `937506c9`, `50dc4758` | ja, beide Größen |
| Fehler aus dem Bericht 23.12. behoben (Hilfe-Link, 15 Minuten, 7 Tage, Belege 0 von 0, Phasenleiste) | `f73cbb26` | ja, siehe unten |
| Kindersparplan: eigenes WhatsApp-Erstanschreiben, Quiz-Antworten unter dem Lead, „Wer entscheidet mit?“, „ein Kindersparplan-Experte“ statt Beratername | `16dfb434`, `3727d79a`, `936e9097` | nur Code (Demo hat keinen Kindersparplan-Bezug) |
| Admin Pay-per-Lead: Pipedrive plus zusätzliche Lead-Mail | `e7705f7d` | nur Code |
| Nachrichtenplan: neuer Versuch nach Kontofehler (Meta 131031) | `c94763dd` | nur Code |

## Gesamtbild

Kein Absturz, keine 500, kein Querscrollen, keine Schrift unter 13 px im Kundenbereich, kein „n/a“, kein `{{`, keine Gedankenstriche, kein „undefined/NaN“ auf 100 Kunden- und öffentlichen Seiten. Fünf der sechs Fehler vom 23.12. sind behoben. Im Alltag (Heute, Kontakt, Ergebnisfenster) hat sich seit 23.12. nichts geändert; die Vorschläge dazu sind weiter offen.

## Stand der sechs Fehler vom 23.12.

| # | Fehler | Stand 30.12. | Beleg |
|---|---|---|---|
| 1 | Hilfetermin-Link `?schritt=metaAccess#hilfetermin` | behoben: `/buyer/einrichtung#hilfetermin` in `einrichtung/page.tsx:1159` und `hilfe/whatsapp/page.tsx:146`; Klick landet auf der Übersicht beim Terminblock | `beleg-hilfelink-landet-auf-uebersicht-m.png` |
| 2 | 15 statt 60 Minuten | behoben: Knopf heißt „Lieber gemeinsam? Einrichtungstermin buchen“ (`whatsapp-guide.tsx:114`). Rest: die Hilfebox für Pay-per-Lead ohne Kampagne nennt weiter „15 Minuten“ (`einrichtung/page.tsx:269`, `:281`), dort ist es ein anderer Termin | Code |
| 3 | Widerspruch `connect-guide.ts` | teilweise: „einige Tage“ jetzt „mindestens etwa 7 Tage“ (`:29`), Handy „nur zum Scannen eines QR-Codes“ (`:244`). Die 7-Tage-Bedingung steht jetzt doppelt (Auswahlkarte und „Halten Sie bereit“) | `vorher-3-whatsapp-schritt-m.png` |
| 4 | Heute „Angebote senden“ für Leads mit „Angebot gesendet“ (`today-inbox.tsx:807`) | offen: Carina Frank steht in Phase „Angebot gesendet“ mit Wiedervorlage „Angebot nachfassen“, auf Heute unter „Angebote senden: Angebot ablegen und senden“ | `vorher-1b-angebote-senden-m.png`, `vorher-1c-kontakt-angebot-gesendet-m.png` |
| 5 | „Angebot gesen…“ abgeschnitten (`lead-actions.tsx:263`) | behoben: `px-4` auf `px-3`, bei 1440, 1366, 1280 und 1100 px kein abgeschnittener Knopf mehr | `vorher-2-kontakt-kopf-d.png` |
| 6 | Admin Belege „100 % · 0 von 0“ | behoben (`belege/page.tsx:105`), aber neuer Widerspruch darunter, siehe Fehler 1 | `beleg-belege-0-ausgaben-d.png` |

## Stand der Vorschläge vom 23.12.

| # | Vorschlag | Stand |
|---|---|---|
| 1 | Ein Wortsatz für Ergebnis und Phase | offen. `call-outcome.tsx`, `next-step.tsx`, `kanban-board.tsx` unverändert; Phase am Handy „Kein Interesse, Disqualifiziert“, am Rechner „Verloren“ (`vorher-4-phase-auswahl-m.png`, `vorher-2-kontakt-kopf-d.png`) |
| 2 | Hilfe-Link auf `#hilfetermin`, „Einrichtungstermin buchen“ | umgesetzt |
| 3 | WhatsApp-Schritt kürzen, Ausstiege 44 px | teilweise: Widersprüche entschärft; Seite nach Auswahl weiter 2.252 px hoch, „Später“, „Mein Versicherer erlaubt das nicht“, „Ohne WhatsApp arbeiten“ weiter 20 px hoch, Nein/Ja/Weiß nicht 34 px |
| 4 | „Angebote senden“ nur ohne gesendetes Angebot | offen |
| 5 | Kontakt-Kopf am Rechner als Chip, Wiedervorlage blau | teilweise: kein Abschneiden mehr; weiter grüne Pfeilleiste, „Verloren“, violette Wiedervorlage (`lead-actions.tsx:397`) |
| 6 | Heute am Handy: Arbeit zuerst | offen: Datennutzungs-Hinweis und Team-Karte weiter vor der Arbeit (`vorher-1a-heute-oben-m.png`) |
| 7 | Tippziele 40 px | offen: Phasen-Chip im Kontakt 28 px, Ja/Nein 34 px, Ausstiegslinks 20 px (gemessen) |
| 8 bis 10 | Abschluss-Fenster, Kontraste, Admin 11 px | offen (Code unverändert; Kontraste mit gleichen Werten gemessen; Admin 366 Textstellen unter 13 px auf 68 Seiten) |

## Eindeutige Fehler

1. **Widerspruch (Admin)** `/admin/neu/zahlen/kosten/belege`: „Noch keine Ausgaben im Zeitraum …“ und direkt darunter „Alle Ausgaben haben einen Beleg.“ `src/app/admin/neu/zahlen/kosten/belege/page.tsx:114` gegen `:159` (zweite Karte erscheint auch bei 0 Ausgaben). Beleg `beleg-belege-0-ausgaben-d.png`.
2. **Falscher Arbeitsauftrag (seit 16.12. offen)** Heute „Angebote senden“ bei Phase „Angebot gesendet“. `src/components/today-inbox.tsx:807`, Text aus `src/lib/angebot-senden.ts:25`. Beleg `vorher-1b-angebote-senden-m.png` gegen `vorher-1c-kontakt-angebot-gesendet-m.png`.
3. **Gedankenstrich im UI-Text (Code)** Meldung nach „Jetzt senden“ im Nachrichtenplan, wenn WhatsApp nicht geht: „WhatsApp nicht möglich (…)“, dann Gedankenstrich (U+2013), dann „Anruf-Aufgabe angelegt“, `src/lib/lead-sequences.ts:1259` (über `src/lib/nachrichtenplan-aktionen.ts:127`). Lokal nicht ausgelöst, kein Bild. Weitere Gedankenstriche in Admin-Meldungen: `src/lib/offers.ts:233`, `src/app/admin/vertrieb/offer-actions.ts:332`, `onboarding-actions.ts:117`, `monatsberichte/actions.ts:45`, `:70`, `:72`, `media-buyer-admin.tsx:713`, `:714`, `kontakt-ansicht.tsx:440` („bitte wählen“ zwischen zwei Gedankenstrichen). Auf den 175 aufgerufenen Seiten selbst kein Gedankenstrich sichtbar.
4. **Sprachfehler** Partnerlisten: „wenn Sie eine Anfrage zu Kindersparplan stellen“ bzw. „zu Katzenversicherung“, „zu Privatschutz (…)“, Artikel fehlt. `src/app/partner/[produkt]/page.tsx:34`.
5. **Kontrast unter AA** aktive Phase in der Pfeilleiste am Rechner: Weiß auf `emerald-600`, 3,65:1 bei 12 bis 13 px. `src/components/lead-actions.tsx:266`. Beleg `vorher-2-kontakt-kopf-d.png`.
6. Keine Abstürze, keine 500, kein „n/a“, kein abgeschnittener Knopf, kein „undefined/NaN“. 404 auf `/buyer/gibtsnicht`, `/partner/gibtsnicht` gewollt.

## Usability: größte Probleme

| # | Was | Beleg | Betroffen |
|---|---|---|---|
| U1 | Ergebnis- und Phasenwörter weiter uneinheitlich: „Kein Interesse“ und „Disqualifiziert“ am Handy, „Verloren“ am Rechner; Angebot folgt, gesendet, senden | `vorher-4-phase-auswahl-m.png`, `vorher-2-kontakt-kopf-d.png` | alle, täglich |
| U2 | Heute sagt „Angebot ablegen und senden“, der Kontakt sagt „Angebot gesendet“ und „Angebot nachfassen“. Der Code will das so (Nachfassen startet erst mit Ablegen), der Nutzer sieht einen Widerspruch | `vorher-1b-…`, `vorher-1c-…` | alle mit Angeboten |
| U3 | Heute am Handy: zuerst Datennutzungs-Hinweis (5 Zeilen), dann Team-Karte, erste Aufgabe erst ab etwa 490 px | `vorher-1a-heute-oben-m.png` | Inhaber mit Team |
| U4 | WhatsApp-Schritt: lange Seite (2.252 px), drei Ausstiege als 20 px-Textlinks, Bedingung doppelt, „Etwa 5 Minuten“ oben, „Dauer etwa 5 Minuten“ unten nach vier Schritten | `vorher-3-whatsapp-schritt-m.png` | jeder neue Kunde |
| U5 | Tippziele: Phasen-Chip 28 px, Ja/Nein 34 px | gemessen | Handy |
| U6 | Berater: `/buyer/konto`, `/buyer/team`, `/buyer/wachstum`, `/buyer/empfehlen` leiten ohne Hinweis um; wo ein Berater sein Passwort ändert, ist weiter nicht erkennbar | Prüflauf Berater | Berater |

## Kernabläufe (Handy, Klicks)

Die beteiligten Komponenten (`call-outcome.tsx`, `next-step.tsx`, `lead-mail.tsx`, Abschluss-Fenster, Terminkarte) sind seit 23.12. unverändert; die Zahlen gelten weiter. Nachgeklickt: Anrufen öffnet sofort „Erreicht / Nicht erreicht / Falsche Nummer“ (40 px), Phasenwechsel über das Blatt „Phase ändern“, Hilfe-Link im WhatsApp-Schritt.

| Ablauf | Klicks |
|---|---|
| Lead anrufen und Ergebnis | 3 (Anrufen, Erreicht, Ergebnis) |
| Termin verschieben | 1 + Datum + Uhrzeit + 1 |
| E-Mail mit Vorlage | 4 (Mehr, E-Mail schreiben, Vorlage, Mailprogramm) |
| Abschluss eintragen | 2 + Fertig |
| WhatsApp verbinden | 4 bis zur Übergabe (Schritt, Nummer, Anbieterfrage, Knopf) |
| Import und Kampagne | nicht erreichbar (Modul beim Demo-Kunden aus, `/buyer/bestand` leitet auf Heute) |
| Zahlart hinterlegen | nicht geprüft (`/buyer/bestellen` leitet auf Heute, Zahlart nur im Angebot über Stripe) |

## Design: die größten Stellen

1. **Heute am Handy: Arbeit zuerst, Angebot ehrlich benennen** (Wirkung hoch, Aufwand klein).
   Vorher `vorher-1a-heute-oben-m.png`, `vorher-1b-angebote-senden-m.png`. Nachher `nachher-1-heute-mobil.png` (`skizzen/nachher-1-heute-mobil.html`). Wartet, Wie lief es, Angebot, Anrufen oben; Team als eine Zeile; Datennutzung als einzeiliger Hinweis am Ende; bei Phase „Angebot gesendet“ Knopf „Ablegen“ und Stand in der Zeile.
2. **Kontakt-Kopf am Rechner** (Wirkung hoch, Aufwand klein).
   Vorher `vorher-2-kontakt-kopf-d.png`: grüne Pfeilleiste mit 3,65:1, „Verloren“, violette Wiedervorlage, am Handy dieselbe Phase als violetter Chip. Nachher weiter gültig: `../2026-12-23/nachher-2-kontakt-kopf.png` (Chip in Statusfarbe mit „Phase 4 von 6“, „Kein Interesse“, Wiedervorlage in Markenblau).
3. **WhatsApp-Schritt kürzen** (Wirkung hoch, Aufwand klein bis mittel).
   Vorher `vorher-3-whatsapp-schritt-m.png`. Nachher weiter gültig: `../2026-12-23/nachher-1-whatsapp-verbinden.png`; dazu die doppelte 7-Tage-Zeile streichen, Ausstiege als 44 px-Zeilen, Anbieterfrage als 44 px-Segmente.
4. **Ein Wortsatz für Phase und Ergebnis** (Wirkung hoch, Aufwand klein).
   Vorher `vorher-4-phase-auswahl-m.png`. Nachher weiter gültig: `../2026-12-23/nachher-3-ergebnis-ein-wortschatz.png`.

Weitere Design-Befunde:
* CI eingehalten: #2563eb, #0b1220, Geist, Radien 8/12/16 px, Schatten; neue Partnerlisten nutzen die Bausteine.
* Kontrast Kundenbereich (unverändert seit 23.12.): „Passt es doch nicht?“ 4,33:1, Uhrzeiten in der WhatsApp-Vorschau 4,30:1, „KI-Assistent“ 3,71:1, „Sie bekommen“ 4,40:1, „Allianz“ 3,98:1; neu gemessen „Vorbereiten: Angebot rechnen“ (`amber-700`) auf markierter Zeile 4,29:1 (`today-inbox.tsx:777`). Öffentlich: Fußzeile Angebotskopf 4,23:1. Admin: Rollen-Untertitel 3,65:1, aktiv 3,59:1, „In Ordnung“ 3,47:1.
* Schrift unter 13 px: Kundenbereich keine; Admin 366 Stellen am Rechner, 50 am Handy.
* Ladezustände unverändert (Skeleton beim Seitenwechsel).

## Vorschläge nach Wirkung

| # | Vorschlag | Wirkung | Aufwand |
|---|---|---|---|
| 1 | Ein Wortsatz für Phase und Ergebnis („Kein Interesse“ überall, „Disqualifiziert“ und „Verloren“ raus) | hoch | klein |
| 2 | Heute: Angebot bei Phase „Angebot gesendet“ als „Ablegen“ mit Stand statt „Angebot ablegen und senden“ | hoch | klein |
| 3 | Heute am Handy: Arbeit zuerst, Team und Datennutzung einzeilig darunter | mittel | klein |
| 4 | Kontakt-Kopf am Rechner als Chip, Kontrast und Wiedervorlage blau | mittel | klein |
| 5 | WhatsApp-Schritt: doppelte Bedingung raus, Ausstiege und Anbieterfrage 44 px, Schritte aufklappbar | mittel | klein bis mittel |
| 6 | Admin Belege: „Alle Ausgaben haben einen Beleg“ nur bei mindestens einer Ausgabe | niedrig | klein |
| 7 | Gedankenstrich in `lead-sequences.ts:1259` und Admin-Meldungen durch Komma ersetzen | niedrig | klein |
| 8 | Partnerliste: „zum Kindersparplan“ bzw. Artikel je Produkt | niedrig | klein |
| 9 | Berater: Hinweis statt stiller Umleitung, Passwort ändern erreichbar machen | mittel | klein |
| 10 | Admin 11 px auf 12 bis 13 px, Rollen-Untertitel dunkler | niedrig | klein |

## Zu viele Menüpunkte, Widersprüche, Unklares

**Menü**
* Kundenbereich unverändert: 4 Reiter, Hilfe, Profil; Einrichtung am Rechner als fünfter Punkt, solange offen.
* Alte Adressen leiten sauber: `/buyer/leads` → Kontakte, `/buyer/kanban` → `?modus=pipeline`, `/buyer/zahlen` → Wachstum, `/buyer/whatsapp-verbinden` und `/buyer/hilfe/whatsapp` → Einrichtungsschritt (offene Einrichtung).
* Berater: vier Adressen leiten still auf Heute bzw. Kontakte (U6).
* Admin: `/admin/neu/werkzeuge` → Einstellungen#technik, `/admin/ppl` → `/admin/neu/leads/ppl`, Kundenakte „Optimierung“ → Leads (Menüpunkte ohne eigene Seite).

**Widersprüche**
* Phase „Angebot gesendet“ gegen Heute „Angebot ablegen und senden“.
* „Kein Interesse, Disqualifiziert“ (Handy) gegen „Verloren“ (Rechner, Pipeline).
* Phase am Rechner grün, am Handy violett.
* Admin Belege „Noch keine Ausgaben“ gegen „Alle Ausgaben haben einen Beleg“.
* Hilfetermin: 60 Minuten (Einrichtungstermin) und 15 Minuten (Hilfebox Pay-per-Lead) nebeneinander im Code; je nach Paket richtig, für Support aber zwei Begriffe für „Hilfe“.

**Unklares**
* „Meta-Unternehmensportfolio (Business Manager)“ im WhatsApp-Schritt ohne Erklärung.
* „Gemeinsamer Schritt“ oben rechts ohne Bezug.
* Partnerliste Kindersparplan nennt „Versicherungsvermittler“ und § 34d GewO; ob das für einen Sparplan stimmt, fachlich klären.
* Datennutzungs-Hinweis auf Heute ohne direkten Weg zum Widerspruch im Text.

## Nicht geprüft

* Kindersparplan-Lead im Kundenbereich (Quiz-Antworten, „Wer entscheidet mit?“), Vorlage `outreach_kindersparplan` unter Vorlagen: Demo hat keinen Kindersparplan-Bezug.
* Echter Klick auf „Mit Facebook verbinden“, `/termin` mit freien Zeiten, Bestand und Kampagne, Zahlart, echtes iPhone, Screenreader.

## Dateien

* Vorher: `vorher-1a-heute-oben-m.png`, `vorher-1b-angebote-senden-m.png`, `vorher-1c-kontakt-angebot-gesendet-m.png`, `vorher-2-kontakt-kopf-d.png`, `vorher-3-whatsapp-schritt-m.png`, `vorher-4-phase-auswahl-m.png`.
* Nachher: `nachher-1-heute-mobil.png` (Quelle `skizzen/`), weiter gültig aus `../2026-12-23/`: `nachher-1-whatsapp-verbinden.png`, `nachher-2-kontakt-kopf.png`, `nachher-3-ergebnis-ein-wortschatz.png`.
* Belege: `beleg-belege-0-ausgaben-d.png`, `beleg-hilfelink-landet-auf-uebersicht-m.png`.
* Alle Aufnahmen und Prüfdaten lokal im Scratchpad unter `ux-1230/` (`shots/`, `audit-*.json`, `v/`).
