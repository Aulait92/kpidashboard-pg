# Wöchentlicher Usability- und Design-Test, 09.12.2026

Stand: `origin/claude/whatsapp-crm`, Commit `eed8b4ac` (35 Commits seit 01.12., darunter die Korrekturen aus dem Test vom 02.12. in `f3cdea04`). Eigener Worktree im Scratchpad, an der Software nichts geändert, nichts gepusht außer diesem Ordner.

## Vorgehen

* Start nach `tools/erklaervideos/README.md`, Abschnitt 1: `npm ci`, Postgres 16 lokal (Port 5433, Socket `/var/tmp`), `.env` nur mit lokalen Zufallswerten, `DEMO_TOOLS=1`, `DIALOG360_PARTNER_ID=demo`. Schema per `prisma migrate diff` und `psql`, `prisma generate`, Seeds `seed.ts`, `wa.ts`, `termin.ts`, `ev_zustand.mjs`, `wa_einrichtung.mjs`, alle Neuigkeiten-Migrationen. `next build` (Turbopack), `next start -p 3123`. Start ohne Fehler.
* Zusätzlich lokal angelegt (erfunden): Berater Lisa Brandt und Tom Kaiser, Leads je zu einem Drittel auf Lisa, Tom und frei, ein Admin, Buchungsseite `qa-demo-berger`, zwei Angebote (Leadgenerierung mit „später zahlen“, Pay-per-Lead mit zwei Lead-Produkten), ein Empfehlungslink.
* Playwright (Chromium), Desktop 1440×900 und Mobil 390×844, externe Anfragen gesperrt. Je Seite: Status, Querscrollen, Schrift unter 13 px, Kontrast (WCAG AA), abgeschnittene Texte, „n/a“, `{{…}}`, Gedankenstriche, Konsolenfehler. Dazu Klickabläufe (Verloren, Nicht erreicht, Mehr, Team-Leads übernehmen, Anrufliste, Ladezustand bei 1,5 s Latenz).
* Umfang: 284 Bilder. Inhaber 41 Seiten, Berater 35, offene Einrichtung 8, je Desktop und Mobil; Admin 66 Seiten Desktop und 7 mobil; öffentliche Seiten 13 je Desktop und Mobil.
* Echte Nutzung: Anfrage an „PG Software“ am 09.12. gegen 18:38 gesendet. Die Sitzung hat die Anfrage angenommen, will die Auswertung aber erst nach Freigabe durch Ole erstellen; bis zum Ende dieses Tests (gut 30 Minuten) kam keine Zahl zurück. Nutzungszahlen fehlen daher in diesem Bericht, nur Sentry ist ausgewertet.

Gesamtbild: stabil. Alle Kundenseiten liefern 200 (404 nur gewollt), keine Konsolenfehler, kein Querscrollen bei 390 px, keine Schrift unter 13 px im Kundenbereich, keine „n/a“, keine `{{…}}`, keine Gedankenstriche, auch im Admin nicht mehr. Die großen Funde vom 02.12. sind behoben (Startkarte, Wachstum-Zählung, Kontakte-Zeitraum, Verloren-Zähler, „Falsche Nummer“ am Handy, Partnername). Neu: ein Datumsfehler in der Pipeline, Begriffe zwischen Liste und Pipeline, ein Verloren-Dialog bei Kunden, der „Nicht erreicht?“ anbietet.

## 1. Sentry (letzte 7 Tage, kpidashboard-pg)

| Issue | Was | Anzahl | Bereich |
|---|---|---|---|
| KPIDASHBOARD-PG-14 | 360dialog 401 „Invalid api token“ im WhatsApp-Cron | 28, seit 02.12. laufend | Hintergrund (ein Kundenkonto mit ungültigem Schlüssel) |
| KPIDASHBOARD-PG-18, -19 | 360dialog 403 „number is blocked due to lack of payment“ | je 6, nur 07.12. | Hintergrund, ein Kunde |
| KPIDASHBOARD-PG-17, -H | „Assistent hat nichts geschrieben“ bzw. „nicht geantwortet“ | 5 und 3 (H wieder aufgetreten) | Webhook und Cron |
| KPIDASHBOARD-PG-11, -10, -1D | N+1-Abfragen auf `/buyer/chats` (8), `/buyer/kontakte` (5), Speichern im Kontakt (2, neu seit 08.12.) | 15 | Kundenbereich, Ladezeit |
| KPIDASHBOARD-PG-1A, -1B | Meta „Permissions error“ und „Application does not have the capability“ beim Speichern der Einrichtung | je 1, 07.12. | Kundenbereich Einrichtung |
| KPIDASHBOARD-PG-1C | GetMyInvoices 403 „Account is cancelled“ | 2, neu seit 08.12. | Hintergrund (Belege) |

Im Kundenbereich keine Abstürze. Für Kunden spürbar: N+1 auf Nachrichten und Kontakte (passt zu fehlender Ladeanzeige, U5) und ein abgebrochenes Speichern in der Einrichtung (Meta-Berechtigung). Ein Kunde ist laut 360dialog wegen offener Zahlung gesperrt, zeitgleich „Assistent hat nicht geantwortet“: Der Kunde erfährt davon vermutlich nichts in der Oberfläche (nicht geprüft, nur im Log sichtbar).

## 2. Eindeutige Fehler

| Art | Was | Beleg | Code |
|---|---|---|---|
| Falsche Anzeige | Pipeline: „Wiedervorlage 12.12..“ mit doppeltem Punkt auf jeder Karte mit Wiedervorlage | `vorher-2-pipeline-d.png`, `/buyer/kontakte?modus=pipeline` | `src/components/kanban-board.tsx:706` bis `:710` (Datum `2-digit` endet schon mit Punkt, danach wird noch „.“ angehängt) |
| Umbruch | Angebot am Handy: „zzgl. 19 / % USt.“ bricht zwischen Zahl und Prozentzeichen (17 Stellen ohne geschütztes Leerzeichen) | `vorher-3-angebot-preise-m.png`, `/angebot/<token>` | `src/components/offer-document.tsx` (z. B. `:435`, `:625`, `:643`, `:647`) |
| Widerspruch | Verloren-Dialog bei einem Kontakt in Phase „Abschluss“ (Kunde mit Vertrag) bietet „Nicht erreicht? 0 von 6 versucht“ an. Im Kopf stehen weiter „Abschluss“ und „Verloren“. | `vorher-1-verloren-bei-kunde-d.png`, `vorher-1b-kontakt-kunde-m.png` | Verloren-Blatt, Kopf in `src/components/lead-detail-body.tsx` |
| Widerspruch | Dieselben Kontakte heißen in der Liste „Rückruf nötig“, in der Pipeline „Nächster Schritt fehlt“ (Philipp Günther, Stefanie Keller) | `10-buyer_kontakte-d.png` gegen `vorher-2-pipeline-d.png` | `buyer-leads-table.tsx:96` gegen `kanban-board.tsx:652` |
| Widerspruch | Wachstum „Verloren: 3 Leads“ im Zeitraum 10.11. bis 09.12., Pipeline im selben Zeitraum zeigt 1 Verlorenen. Zwei der drei sind laut Daten im Oktober und am 04.11. eingegangen. Vorbehalt: In den Demodaten fehlt `lostAt`. | `10-buyer_wachstum-d.png`, `vorher-2-pipeline-d.png` | Verlustzählung auf Wachstum |
| Absturz, kaputter Link, „n/a“, Gedankenstrich | keine gefunden. Alte Pfade leiten weiter (`/buyer/leads`, `/buyer/kanban`, `/buyer/zahlen`). | | |

## 3. Top-Usability-Probleme

### U1 Kontaktansicht kennt die Phase nicht (hoch)
Bei Kunden (Phase Abschluss) stehen „Abschluss“ (grün gefüllt) und „Verloren“ weiter im Kopf, „Verloren“ öffnet den Dialog mit „Nicht erreicht? 0 von 6 versucht“. Am Rechner zusätzlich der grüne Phasenpfeil, zweimal „Mehr“ (Kopf und Termin), dazu „Angerufen? Erreicht, Nicht erreicht, Falsche Nummer“ auch bei Kunden mit Termin. Am Handy 8 Knöpfe vor dem ersten Inhalt. U3 vom 02.12. damit nur teilweise gelöst („Falsche Nummer“ passt jetzt).
Betroffen: jeder Kontakt nach dem Abschluss, also alle Bestandskunden der Vermittler.
Vorschlag: Kopf nach Phase: Neu und offen wie heute; bei Kunden nur Anrufen, Chat, E-Mail und eine Kundenkarte („Weiteren Vertrag“, Wiedervorlage, Storno unter „Mehr“). Skizze `nachher-1-kontakt-abschluss.png`. Aufwand: mittel.

### U2 Liste, Pipeline und Heute sprechen unterschiedlich (mittel)
„Rückruf nötig“ (Liste), „Nächster Schritt fehlt“ (Pipeline), „Aufräumen: 2 Kontakte ohne nächsten Schritt“ (Heute) für dieselben zwei Kontakte. Wiedervorlage ist in Liste und Pipeline violett, auf Heute blau. Datum mal „12.12.“, mal „Sa., 12.12.“, in der Pipeline „12.12..“.
Vorschlag: ein Wortschatz für den nächsten Schritt, Wiedervorlage in Markenblau, ein Datumsformat. Skizze `nachher-2-pipeline-karte.png`. Aufwand: klein.

### U3 Team-Leads für Berater: ohne Phase, Reiter abgeschnitten, Rückfrage im Browser-Dialog (mittel)
Liste „Team-Leads 16“ zeigt nur Name und Datum. „Mir zuteilen“ übernimmt ohne Rückfrage, „Übernehmen“ (von Kollegen) fragt weiter per `window.confirm` (`src/components/lead-ziehen.tsx:26`, `:31`). Am Handy ist der vierte Reiter „Ne…“ abgeschnitten; „Zu erledigen“ hat beim Berater ein rotes Zahlenabzeichen, beim Inhaber eine graue Zahl. Unverändert seit 02.12. (dort U5).
Vorschlag: Phase und „frei oder bei …“ je Zeile, eigenes Bestätigungsblatt, Reiter umbrechen. Skizze `nachher-4-team-leads.png`. Aufwand: klein bis mittel.

### U4 Angebot am Handy weiter sehr lang und kleinteilig (mittel)
5.721 px, Preistabelle in zwei schmalen Spalten, „Bei Annahme fällig: 990 € netto (Setup) zzgl. 19 % USt. 188,10 € = 1.178,10 € brutto“ in einer Zelle. Neu seit 09.12.: „Auf Wunsch wählen Sie bei der Annahme einen späteren Zahlungstag“ steht erst unter 2.1, direkt darüber heißt es „Bei Annahme fällig“. Beim Pay-per-Lead-Angebot steht im Kopf „Erste Woche 1.130,50 €“ (brutto) neben „Monatlich 0 €“ (netto).
Vorschlag: Bezeichnung über Wert, ein Block „Bei Annahme“ mit Betrag und „später zahlen“, im Kopf überall netto oder überall brutto. Skizze `nachher-3-angebot-preise-mobil.png` (ergänzt `../2026-12-02/nachher-2-angebot-mobil.png`). Aufwand: klein.

### U5 Keine Ladeanzeige beim Seitenwechsel (mittel, unverändert)
Nach Tipp auf „Wachstum“ bei 1,5 s Latenz steht nach 1,5 s weiter „Heute“ mit aktivem Reiter „Heute“. Unter `src/app/buyer` gibt es weiter kein `loading.tsx`. Sentry meldet zugleich N+1-Abfragen auf Nachrichten und Kontakte.
Beleg: `vorher-5-laden-wachstum-m.png`. Skizze: `../2026-12-02/nachher-3-ladezustand.png`. Aufwand: klein.

### U6 Heute am Handy: Hinweis und Team vor der Arbeit (niedrig, unverändert)
Datennutzungs-Hinweis 5 Zeilen mit zweitem blauen Knopf, dann Team-Karte, erst danach „Heute fällig“. Beleg: `vorher-5-laden-wachstum-m.png`. Aufwand: klein.

## 4. Kernabläufe (Klicks)

| Ablauf | Rechner | Handy | Bemerkung |
|---|---|---|---|
| Lead anrufen und Ergebnis eintragen | 2 | 2 | unverändert |
| Kontakt als verloren markieren | 2 | 2 | Dialog erscheint auch bei Kunden (U1) |
| Lead übernehmen (Berater) | 1 („Mir zuteilen“) | 1 | Toast „Der Lead gehört jetzt Ihnen“, Kontakt öffnet voll. Gut. |
| Verlorene einblenden | 1 (× am Chip „Ohne Verlorene“) | 1 | Chip ist ein negativer Filter; verständlich, aber „Verlorene zeigen“ wäre direkter |
| WhatsApp verbinden | 4 bis zur Übergabe | 4 | unverändert, Partnername ersetzt |
| Import und Kampagne | nicht erreichbar | | Modul ausgeblendet, leitet auf Heute |
| Zahlart hinterlegen | nicht prüfbar | | lokal ohne Stripe; Konto zeigt „per Rechnung, Überweisung“ |

## 5. Design: die wichtigsten Stellen (Vorher, Nachher)

1. Kontakt bei Kunden. Vorher `vorher-1-verloren-bei-kunde-d.png`, `vorher-1b-kontakt-kunde-m.png`. Nachher `nachher-1-kontakt-abschluss.png` (`.html`). Grüner gefüllter „Abschluss“-Knopf und grüner Phasenpfeil brechen weiter mit #2563eb.
2. Pipeline-Karte. Vorher `vorher-2-pipeline-d.png` (doppelter Punkt, Violett #6d28d9 auf #f5f3ff als zusätzliche Akzentfarbe, „Nächster Schritt fehlt“ mit Warnsymbol). Nachher `nachher-2-pipeline-karte.png`.
3. Angebot mobil, Preise. Vorher `vorher-3-angebot-preise-m.png`. Nachher `nachher-3-angebot-preise-mobil.png`.
4. Team-Leads mobil. Vorher `vorher-4-team-leads-m.png`. Nachher `nachher-4-team-leads.png`.
5. Ladezustand. Vorher `vorher-5-laden-wachstum-m.png`, Nachher siehe 02.12.

Weitere Befunde:
* CI: Tokens #2563eb, #0b1220, Geist, Radien 8/12/16 px unverändert, Schrift überall Geist.
* Kontrast unter AA, alle seit 02.12. unverändert: #6b7a96 auf Weiß 4,3:1 (Assistenten-Vorschau), #2563eb auf #e5edff 4,4:1 („Sie bekommen“ auf Empfehlen), #66758f auf #e6eef7 4,0:1 („Allianz“ in der Präsentation), #6b7894 auf #0b1220 4,2:1 (Fußzeile im Angebotskopf).
* Schrift unter 13 px: Kundenbereich keine. Admin auf allen 66 Seiten (355 Stellen, 11 px in Navigation, Zählern, Tabellenköpfen; mobil „Mein Tag“, „Verkaufen“, „Betreuen“).
* Native Auswahlfelder: weiter in 44 Dateien unter `buyer` und `components`.
* Kontakte: Spalte „Zuständig“ fehlt weiter, obwohl es den Filter gibt.
* Produktfilter in Nachrichten (neu 08.12.) erscheint erst ab zwei Produkten; Demo hat eines, daher nicht gesehen.

## 6. Zu viele Menüpunkte, Widersprüche, Unklares

Zu viele oder doppelte Punkte:
* Kontakt am Rechner: „Mehr“ zweimal (Kopf, Termin), bei Kunden „Abschluss“ und „Verloren“ ohne Sinn.
* Kontakt am Handy: 8 Knöpfe vor dem Inhalt.
* Profilmenü und Einstellungen doppelt (Kollegen empfehlen, Impressum, Datenschutz, Sicherheit), unverändert.
* Team weiter nicht in der Navigation des Inhabers.

Widersprüche:
* „Rückruf nötig“ gegen „Nächster Schritt fehlt“ für dieselben Kontakte.
* Verloren-Dialog mit „Nicht erreicht?“ bei Kunden.
* Wachstum „Verloren: 3“ gegen Pipeline „Verloren 1“ im selben Zeitraum.
* Angebot: „Bei Annahme fällig 990 €“ und zwei Absätze später „Auf Wunsch wählen Sie einen späteren Zahlungstag“.
* Angebot Pay-per-Lead: Kopf mischt brutto (Erste Woche) und netto (Monatlich).
* Zähler „Zu erledigen“: Berater rotes Abzeichen, Inhaber graue Zahl.
* Wiedervorlage blau auf Heute, violett in Liste und Pipeline.

Unklar:
* Wachstum › Team: Spalte „Nächster Schritt“ mit „100 %“ und „89 % 1 ohne“, Inhaber-Zeile „0 (keine Angabe)“.
* „Ohne Verlorene ד als aktiver Filter: wer ihn schließt, sieht mehr, nicht weniger.
* Dennis Jung: in Kontakte „Wiedervorlage 08.12. überfällig“, auf Heute nur unter „Wie lief es?“, nicht unter „Heute fällig“.

## 7. Stand der Funde vom 02.12.

| Fund | Stand |
|---|---|
| Startkarte „Heute geht es los“ in der Vergangenheit | behoben (`first-day.tsx`) |
| Wachstum: 1, 2 und 3 Kunden | behoben, Kachel, Trichter und Team zeigen 3 |
| Kontakte: Zeitraum nur in manchen Reitern | behoben, Hinweis „Dazu warten 6 ältere Kontakte“ |
| Verloren-Dialog „Versuch 1 von 6“ gegen „bisher 0“ | behoben („0 von 6 versucht“), neu: Dialog auch bei Kunden |
| „Falsche Nummer“ abgeschnitten am Handy | behoben |
| E-Mail-Umbruch, „330 / €“ | behoben; neu „19 / % USt.“ im Angebot |
| „360dialog“ im Kundentext | behoben („unser WhatsApp-Partner“) |
| Admin Halbgeviertstrich in A/B-Tests | behoben |
| U3 Kontaktkopf | teilweise |
| U4 zwei Schließen-Knöpfe | nicht erneut geprüft |
| U5 Leads übernehmen, `window.confirm`, Liste ohne Phase | offen |
| U6 Team-Schalter | nicht erneut geprüft |
| U7 Ladeanzeige | offen |
| U8 Doppelte Einträge auf Heute | behoben (Franziska nur unter „Wartet auf Sie“) |
| Nach Abschluss laufen Termin und Erinnerungen weiter | nicht erneut geprüft |
| Kontraste, Admin-Schrift, native Auswahlfelder | offen |

## 8. Vorschläge nach Wirkung

| Nr. | Vorschlag | Wirkung | Aufwand |
|---|---|---|---|
| 1 | Kontaktkopf und Verloren-Dialog nach Phase (keine Verloren- und Nicht-erreicht-Wege bei Kunden) | hoch, jeder Bestandskunde | mittel |
| 2 | `loading.tsx` mit Gerüst für Heute, Kontakte, Nachrichten, Wachstum; N+1 auf Nachrichten und Kontakte beheben | hoch, gefühlte Geschwindigkeit | klein bis mittel |
| 3 | Ein Wortschatz für den nächsten Schritt in Liste, Pipeline, Heute; Wiedervorlage blau; ein Datumsformat | mittel | klein |
| 4 | Angebot mobil: Preise gestapelt, ein Block „Bei Annahme“ mit „später zahlen“, Kopf einheitlich netto | mittel, Annahmequote | klein |
| 5 | Team-Leads mit Phase und Besitzer, eigenes Bestätigungsblatt, Reiter umbrechen | mittel, Teams | klein bis mittel |
| 6 | Verlustzählung auf Wachstum auf dieselbe Basis wie Trichter und Pipeline | mittel, Vertrauen in Zahlen | klein |
| 7 | Heute mobil: Hinweis einzeilig, Team-Karte nach „Heute fällig“ | niedrig | klein |
| 8 | Kontraste der vier Stellen auf AA, Admin-Mindestschrift 13 px | niedrig | klein |

## 9. Nicht oder nur teilweise geprüft

* Nutzungszahlen (UsageEvent, Hilfe-Fragen): keine Antwort von PG Software innerhalb des Tests.
* Zahlart „Karte zuerst“ und „nur Karte“ (07.12. und 09.12.): lokal kein Stripe, Konto zeigt „per Rechnung“.
* Online-Annahme der Angebote: lokal ohne AGB-Link, Annahmeblock zeigt den Ersatztext; Befunde nur zum Angebotstext.
* Produktfilter in Nachrichten: Demo mit nur einem Produkt.
* Maklervollmacht per WhatsApp, Vorlagen mit Beraternamen: nur indirekt (Erinnerung nennt jetzt „Videotermin mit Lisa Brandt“).
* Admin `/admin/neu/zahlen/kosten/belege`: Zeitüberschreitung lokal (vermutlich externer Abruf gesperrt), nicht gewertet.
* iPhone-App, Push, echte Weitergabe an Google, Microsoft, WhatsApp-Partner und Meta.
