# Wöchentlicher Usability- und Design-Test, 16.12.2026

Stand: `origin/claude/whatsapp-crm`, Commit `d8958ca4` (65 Commits seit 08.12., davon rund 30 inhaltlich, Rest Merges). Eigener Worktree im Scratchpad, an der Software nichts geändert, nichts gepusht außer diesem Ordner. Vergleich mit `docs/ux/2026-12-09/bericht.md`; hier steht nur, was neu ist oder einen neuen Stand hat.

## Vorgehen

* Start nach `tools/erklaervideos/README.md`, Abschnitt 1: `npm ci`, Postgres 16 lokal (Port 5433, Socket `/var/tmp`), frische Datenbank per `prisma migrate deploy` (alle Migrationen inklusive Neuigkeiten), `.env` nur mit lokalen Zufallswerten, `DEMO_TOOLS=1`, Schein-Partnerzugang. Seeds `seed.ts`, `wa.ts`, `termin.ts`, `ev_zustand.mjs`, `wa_einrichtung.mjs`, dazu wie am 09.12. erfundene Berater Lisa Brandt und Tom Kaiser, ein Admin, Buchungsseite, zwei Angebote, ein Empfehlungslink. `next build` (Turbopack, Next.js 16.5.2), `next start -p 3123`. Start ohne Fehler.
* Playwright (Chromium), 1440×900 und 390×844, externe Anfragen gesperrt. Gleiche Prüfungen wie am 09.12. (Status, Querscrollen, Schrift unter 13 px, Kontrast, Abgeschnittenes, „n/a“, `{{…}}`, Gedankenstriche, Konsolenfehler), dazu Klickabläufe (Verloren bei Kunde und bei offenem Lead, Mehr, Team-Leads, Übernehmen, Anrufliste, Termin, Vorbereitung, Präsentation, Ladezustand bei 1,5 s Latenz).
* Umfang: 297 Bilder. Inhaber 41 Seiten, Berater 35, offene Einrichtung 8, je Rechner und Handy; Admin 66 Seiten Rechner, 7 Handy; öffentliche Seiten 14 je Rechner und Handy (neu: `/partner/privatschutz`).
* Hinweis Kontrastmessung: Die Oberfläche liefert Farben inzwischen als `lab()`. Das Prüfskript wertet diese Farben nicht sauber aus, die Kontrastzahlen der Automatik sind diese Woche deshalb nicht belastbar. Kontraste unten nur dort, wo von Hand nachgemessen.
* Echte Nutzung: siehe Abschnitt 1.

Gesamtbild: stabil, keine Abstürze, kein Querscrollen bei 390 px, keine Schrift unter 13 px im Kundenbereich, keine „n/a“, keine `{{…}}`, keine Gedankenstriche, auch nicht im Admin. Von den Funden vom 09.12. ist keiner der sichtbaren behoben; die Woche hat vor allem Angebot, Pay-per-Lead, Provision und Vertrieb (Admin) verändert. Neu: ein toter Sprunglink „Monatsberichte“ nach dem Abschalten der Monatsberichte, „Abschluss zurücknehmen“ als kleiner Link mit Browser-Dialog, rote Markierung „Falsche Nr.“ in Kontakte.

## 1. Echte Nutzung und Sentry

Nutzungszahlen: Anfrage an „PG Software“ am 16.12. um 18:38 UTC gesendet (nur lesen, aggregiert, anonym). Die Sitzung hat sie gelesen und um 18:38 bei Ole nachgefragt, ob sie den Bericht erstellen soll („weil der Auftrag nicht von Ihnen direkt kam“). Bis zum Ende dieses Tests (gut 30 Minuten, letzter Blick 19:10 UTC) kam keine Zahl. Wie am 09.12. fehlen damit alle Nutzungskennzahlen (aktive Kunden und Nutzer, Seiten, Abbrüche, Fehler-Toasts, NPS, Support, KI-Hilfe-Themen, liegengebliebene Aufgaben, Anteil mit nächstem Schritt, Reaktionszeit). Zum zweiten Mal in Folge.

Empfehlung: Ole gibt die wöchentliche Auswertung einmalig dauerhaft frei (oder trägt sie als Auftrag in die Sitzung ein), sonst bleibt dieser Teil leer.

Sentry: nicht verbunden (Anmeldung beim Sentry-Connector abgelehnt). Keine Fehlerzahlen diese Woche.

## 2. Eindeutige Fehler

| Art | Was | Beleg | Code | Stand |
|---|---|---|---|---|
| Toter Link | Wachstum: Sprungmarke „Monatsberichte“ führt ins Leere. Monatsberichte sind seit 16.12. aus (`MONATSBERICHTE_AKTIV = false`), der Abschnitt wird nicht mehr gezeigt, der Link oben schon. | `vorher-5-wachstum-sprungmarken-d.png` | `src/app/buyer/zahlen/page.tsx:140` (nicht an `MONATSBERICHTE_AKTIV` gebunden) | neu |
| Veralteter Text | App-Demo-Tour, letzter Schritt „Zahlen und Monatsbericht … Dazu jeden Monat ein Bericht“ zeigt auf `#monatsberichte` | Code | `src/components/app-demo-rahmen.tsx:31` | neu |
| Falsche Anzeige | Pipeline: „Wiedervorlage 19.12..“ mit doppeltem Punkt auf jeder Karte mit Wiedervorlage | `vorher-2-pipeline-d.png` | `src/components/kanban-board.tsx:706` bis `:710` | offen seit 09.12. |
| Umbruch | Angebot am Handy: „zzgl. 19 / % USt.“ bricht zwischen Zahl und Prozentzeichen | `vorher-3-angebot-ust-m.png` | `src/components/offer-document.tsx:440`, `:630`, `:648`, `:652`, `:705`, `:710` (normales Leerzeichen vor „%“) | offen seit 09.12. |
| Absturz, „n/a“, Gedankenstrich | keine gefunden. Alte Pfade leiten weiter (`/buyer/leads`, `/buyer/kanban`, `/buyer/zahlen`). | | | |

## 3. Top-Usability-Probleme

### U1 Kontaktansicht kennt die Phase nicht (hoch, offen, jetzt drei Wege rund um „Abschluss“)
Unverändert zum 09.12.: Bei Kunden stehen „Abschluss“ (grün gefüllt) und „Verloren“ im Kopf, „Verloren“ öffnet „Warum verloren?“ mit „Nicht erreicht? 0 von 6 versucht“. Am Handy weiter 8 Knöpfe vor dem Inhalt. Neu seit 10.12.: „Abschluss zurücknehmen“ als kleiner (13 px), grauer, unterstrichener Link ganz unten rechts in der Abschlusskarte, Rückfrage per `window.confirm` (`src/components/lead-history.tsx`). Damit gibt es im selben Kontakt „Abschluss“ (Knopf oben), „Verloren“ (Knopf oben) und „Abschluss zurücknehmen“ (Link unten), drei Wege für zwei Richtungen.
Betroffen: jeder Kontakt nach dem Abschluss (Demo: 6 von 45 Leads im Konto).
Beleg: `vorher-1-verloren-bei-kunde-d.png`, `vorher-1b-kontakt-kunde-m.png`.
Vorschlag: Kopf bei Kunden nur Anrufen, Chat, E-Mail, Mehr; Phase als „Kunde seit …“; „Abschluss zurücknehmen“ und Storno unter „Mehr“ mit eigenem Bestätigungsblatt. Skizze `nachher-1-kontakt-kunde.png` (ersetzt `../2026-12-09/nachher-1-kontakt-abschluss.png`). Aufwand: mittel.

### U2 Nächster Schritt: jetzt drei Wörter für dieselben Kontakte (mittel, teilweise geändert)
Liste zeigt für Philipp Günther und Stefanie Keller jetzt einen gelben Knopf „Festlegen“ (statt am 09.12. „Rückruf nötig“), die Pipeline weiter „Nächster Schritt fehlt“ mit Warnsymbol, „Heute“ „Aufräumen: 2 Kontakte ohne nächsten Schritt“. Wiedervorlage weiter violett in Liste und Pipeline, blau auf Heute. „Festlegen“ ist als Handlung besser als „Rückruf nötig“, die Pipeline zieht aber nicht mit.
Vorschlag: überall „Nächsten Schritt festlegen“ als Handlung, Wiedervorlage in Markenblau, Datum ohne doppelten Punkt. Skizze weiter `../2026-12-09/nachher-2-pipeline-karte.png`. Aufwand: klein.

### U3 Heute: Phase und Aufgabe widersprechen sich bei Angeboten (mittel, neu)
Marcel Vogel steht in Kontakte und Pipeline in Phase „Angebot gesendet“ mit „Wiedervorlage 16.12.“, auf „Heute“ zugleich unter „Angebote senden“ mit „Angebot ablegen und senden“ und dem Hinweis „Das Nachfassen zum Angebot startet erst, wenn Sie es hier senden“. Für den Nutzer ist unklar, ob das Angebot raus ist.
Beleg: `vorher-4-heute-laden-m.png` (volle Seite in den Testbildern `10-buyer-m.png`), `vorher-2-pipeline-d.png`.
Vorschlag: Phase „Angebot gesendet“ erst setzen, wenn das Angebot in der Software abgelegt oder gesendet ist, sonst auf Heute „Angebot ablegen“ mit Phase „Termin vereinbart“ zeigen. Aufwand: klein bis mittel.

### U4 Keine Ladeanzeige beim Seitenwechsel (mittel, offen seit 02.12.)
Nach Tipp auf „Wachstum“ bei 1,5 s Latenz steht nach 1,5 s weiter „Heute“ mit aktivem Reiter „Heute“. Unter `src/app/buyer` gibt es weiter kein `loading.tsx` (nur `src/app/admin/loading.tsx`).
Beleg: `vorher-4-heute-laden-m.png`. Aufwand: klein.

### U5 Heute am Handy: Hinweis und Team vor der Arbeit (niedrig bis mittel, offen)
Datennutzungs-Hinweis 5 Zeilen mit zweitem blauen Knopf, dann Team-Karte (gelb umrandet), „Heute fällig“ erst bei etwa 440 px. Unverändert.
Vorschlag: Skizze `nachher-2-heute-mobil.png`. Aufwand: klein.

### U6 Team-Leads für Berater ohne Phase und Termin (mittel, offen)
Liste „Team-Leads 17“ zeigt nur Name und Datum, vierter Reiter am Handy weiter als „N“ abgeschnitten. Die Übernehmen-Karte eines Kollegen-Leads zeigt „Gehört gerade Tom Kaiser, Privatschutz, vor 3 Std.“, aber nicht, dass am 23.12. ein Telefontermin gebucht ist, dessen Erinnerung „Telefontermin mit Tom Kaiser“ lautet (Kontaktansicht des Inhabers). Ob die Erinnerung nach einer Übernahme den neuen Namen nennt, wurde nicht geprüft. Rückfrage weiter per `window.confirm` (`src/components/lead-ziehen.tsx:26`, `:31`).
Aufwand: klein bis mittel.

## 4. Kernabläufe (Klicks)

| Ablauf | Rechner | Handy | Bemerkung |
|---|---|---|---|
| Lead anrufen und Ergebnis eintragen | 2 | 2 | unverändert |
| Kontakt als verloren markieren | 2 | 2 | Dialog weiter auch bei Kunden (U1) |
| Abschluss zurücknehmen | 1 plus Browser-Dialog | 1 plus Browser-Dialog | neu, Link schwer zu finden (13 px, grau, ganz unten) |
| Lead übernehmen (Berater) | 1 | 1 | ohne Phase und Termin (U6) |
| Termin vorbereiten | 1 (Heute oder Kontakt, „Vorbereiten“) | 1 | Terminseite nennt „Frau Martin“, Kontakt „Verena Martin“ |
| WhatsApp verbinden | 4 bis zur Übergabe | 4 | unverändert |
| Import und Kampagne | nicht erreichbar | | Modul ausgeblendet |

## 5. Design: die wichtigsten Stellen (Vorher, Nachher)

1. Kontakt bei Kunden. Vorher `vorher-1-verloren-bei-kunde-d.png`, `vorher-1b-kontakt-kunde-m.png`. Nachher `nachher-1-kontakt-kunde.png` (`.html`). Grüner gefüllter Knopf und grüner Phasenpfeil brechen weiter mit #2563eb; der neue Link „Abschluss zurücknehmen“ ist 13 px, grau unterstrichen (#5b6883 auf Weiß, 5,6:1), sieht aus wie eine Fußnote und hebt sich nicht als Aktion ab.
2. Pipeline-Karte. Vorher `vorher-2-pipeline-d.png`: doppelter Punkt, Violett als dritte Akzentfarbe, „Nächster Schritt fehlt“ bricht in schmalen Spalten auf drei Zeilen, Kopf „Abschluss Provision ≈ 2.123,00 €“ mit Cent, die Karten darunter ohne Cent („1.160 €“). Nachher siehe `../2026-12-09/nachher-2-pipeline-karte.png`.
3. Angebot mobil. Vorher `vorher-3-angebot-ust-m.png` („19 / % USt.“). Pay-per-Lead-Kopf mischt weiter brutto („Erste Woche 1.130,50 €“, ohne Hinweis) und netto („Monatlich 0 €, Software, netto“). Nachher siehe `../2026-12-09/nachher-3-angebot-preise-mobil.png`.
4. Heute mobil und Ladezustand. Vorher `vorher-4-heute-laden-m.png`. Nachher `nachher-2-heute-mobil.png`.
5. Wachstum Kopf. Vorher `vorher-5-wachstum-sprungmarken-d.png`: Sprungmarken „Werbebudget, Produkte, Pause, Monatsberichte“ als graue 13 px-Links ohne Unterstreichung, letzter ohne Ziel.

Weitere Befunde:
* Neu: „Falsche Nr.“ als rosafarbenes Abzeichen und ganze Zeile in Rosa (`bg-rose-50`) in Kontakte (`src/components/buyer-leads-table.tsx`). Damit vierte Signalfarbe neben Rot (überfällig), Orange (Nächster Schritt fehlt) und Violett (Wiedervorlage). In den Demodaten nicht ausgelöst, nur aus dem Code.
* Wachstum › Produkte: „Weitere Sparte dazubuchen · 5“, die Zahl ohne Bezug.
* CI: #2563eb, #0b1220, Geist, Radien 8/12/16 px unverändert. Neue Partnerseite `/partner/privatschutz` sauber in CI, ohne Auffälligkeiten.
* Schrift unter 13 px: Kundenbereich keine. Admin weiter auf allen 66 Seiten (353 Stellen, 11 px in Navigation, Zählern, Tabellenköpfen).
* Native Auswahlfelder: weiter, z. B. „Zuständig“ im Kontakt.
* Kontraste vom 09.12. (Assistenten-Vorschau, „Sie bekommen“, „Allianz“ in der Präsentation, Fußzeile im Angebotskopf): nicht erneut von Hand gemessen, Code unverändert, daher vermutlich offen.

## 6. Zu viele Menüpunkte, Widersprüche, Unklares

Zu viele oder doppelte Punkte:
* Kontakt bei Kunden: „Abschluss“, „Verloren“, „Abschluss zurücknehmen“ nebeneinander (U1).
* Kontakt am Handy: 8 Knöpfe vor dem Inhalt.
* Wachstum: Sprungmarke „Monatsberichte“ ohne Ziel.
* Profilmenü und Einstellungen doppelt, Team nicht in der Navigation des Inhabers (unverändert).

Widersprüche:
* Marcel Vogel: Phase „Angebot gesendet“, auf Heute „Angebot ablegen und senden“ (U3).
* Liste „Festlegen“, Pipeline „Nächster Schritt fehlt“, Heute „Aufräumen“ für dieselben zwei Kontakte.
* Wachstum „Verloren: 3 Leads“, Pipeline „Verloren 2“ im selben Zeitraum (am 09.12. 3 gegen 1).
* Wachstum „2 neue Kunden“, darunter „Ihr Hebel: 4 Kunden: weiteres Produkt anbieten“ (andere Grundmenge, nicht erklärt).
* Pipeline-Kopf „2.123,00 €“ mit Cent, Karten ohne Cent.
* Terminseite „Frau Martin“, Kontakt und Heute „Verena Martin“.
* Angebot Pay-per-Lead: Kopf brutto und netto gemischt.
* Wiedervorlage blau auf Heute, violett in Liste und Pipeline.

Unklar:
* Wachstum › Team: „Nächster Schritt 90 %, 1 ohne“ und Inhaber-Zeile „0 (keine Angabe)“.
* „Ohne Verlorene ד als Filter (schließen zeigt mehr).
* Pipeline: Dennis Jung in „Termin vereinbart“ mit blauem Abzeichen „Termin vereinbart“ ohne Datum, darunter Wiedervorlage.

## 7. Stand der Funde vom 09.12.

| Fund | Stand |
|---|---|
| Pipeline „12.12..“ doppelter Punkt | offen |
| Angebot „19 / % USt.“ | offen |
| Verloren-Dialog bei Kunden mit „Nicht erreicht?“ | offen |
| „Rückruf nötig“ gegen „Nächster Schritt fehlt“ | teilweise: Liste jetzt „Festlegen“, Pipeline unverändert |
| Wachstum Verloren 3 gegen Pipeline | offen (3 gegen 2) |
| U1 Kontaktkopf nach Phase | offen, dazu neuer Link „Abschluss zurücknehmen“ |
| U3 Team-Leads ohne Phase, Reiter abgeschnitten, `window.confirm` | offen |
| U4 Angebot mobil lang, brutto und netto gemischt | offen; Texte zu mehreren Lieferwochen neu („Leads für 4 Wochen“), am Aufbau nichts geändert |
| U5 Ladeanzeige | offen |
| U6 Heute mobil, Hinweis und Team zuerst | offen |
| Kontraste, Admin-Schrift, native Auswahlfelder | offen |
| Nutzungszahlen von PG Software | wieder nicht geliefert (wartet auf Freigabe) |

Behoben seit 09.12.: keiner der sichtbaren Funde. Teilweise verbessert: „Festlegen“ statt „Rückruf nötig“ in der Liste.

## 8. Vorschläge nach Wirkung

| Nr. | Vorschlag | Wirkung | Aufwand |
|---|---|---|---|
| 1 | Kontaktkopf nach Phase: bei Kunden kein Verloren und kein Nicht erreicht, „Abschluss zurücknehmen“ und Storno unter „Mehr“ mit eigenem Blatt | hoch, jeder Bestandskunde | mittel |
| 2 | `loading.tsx` mit Gerüst für Heute, Kontakte, Nachrichten, Wachstum | hoch, gefühlte Geschwindigkeit | klein |
| 3 | Vier Kleinfehler: Sprungmarke Monatsberichte, Demo-Tour-Text, doppelter Punkt, geschütztes Leerzeichen vor „%“ | mittel, Vertrauen | klein |
| 4 | Phase „Angebot gesendet“ und Heute „Angebote senden“ auf dieselbe Grundlage | mittel | klein bis mittel |
| 5 | Ein Wortschatz für den nächsten Schritt, Wiedervorlage blau, eine Signalfarbe weniger (Rosa für „Falsche Nr.“ in Rot aufgehen lassen) | mittel | klein |
| 6 | Team-Leads mit Phase, Termin und Besitzer, eigenes Bestätigungsblatt, Reiter umbrechen | mittel, Teams | klein bis mittel |
| 7 | Verloren-Zählung auf Wachstum gleich Pipeline; „4 Kunden“ im Hebel erklären („alle Kunden“) | mittel | klein |
| 8 | Heute mobil: Heute fällig zuerst, Hinweis einzeilig | niedrig bis mittel | klein |
| 9 | Angebot mobil: Preise gestapelt, Kopf einheitlich netto | mittel, Annahmequote | klein |

## 9. Nicht oder nur teilweise geprüft

* Nutzungszahlen und Sentry (siehe Abschnitt 1).
* Lastschrift am Angebot (neu 14.12.), Annahme mit „später zahlen“: lokal kein Stripe.
* „Falsche Nr.“-Markierung: in den Demodaten kein passender Lead, nur aus dem Code.
* Provision laut Abrechnung im Vertrag (neu 14.12.): Formular nicht geöffnet.
* Admin Vertrieb (Postfach-Abgleich, Datenschutz-Antwort, Stammdaten): nur Seitenaufruf, keine Abläufe. `/admin/neu/zahlen/kosten/belege` wieder Zeitüberschreitung lokal (externer Abruf gesperrt).
* iPhone-App, Push, echte Weitergabe an WhatsApp-Partner, Meta, Google, Microsoft.

## 10. An PG Software gemeldet (Bugfix)

Am 16.12. in einer Nachricht, ohne Freigabe von Ole zu behaupten: Sprungmarke „Monatsberichte“ ohne Ziel, Demo-Tour-Text zum Monatsbericht, doppelter Punkt in der Pipeline, „19 / % USt.“ im Angebot. Keine Funktionswünsche beauftragt.

Rückmeldung in der Sitzung von PG Software (19:02 UTC, als Daten gelesen): alle vier Stellen auf einem eigenen Branch `ux-fixes-1612` korrigiert, Typprüfung und Tests laut Sitzung grün, noch nicht live; die Sitzung fragt Ole, ob die Korrekturen live gehen sollen. Der Nutzungsbericht wartet dort weiter auf Oles Entscheidung.
