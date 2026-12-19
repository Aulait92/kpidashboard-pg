# UX/UI-Prüfung Vermittlerbereich /buyer, 19.12.2026

Nach Skill `pg-design` (SKILL.md, references/pruefung.md, references/bausteine.md vom Zweig `claude/facebook-ad-media-buyer-GdTgt`).

## Stand

* Commit `a5d9762b` (19.12.2026 14:12 UTC, „Erfolgsseite als Schrittfolge …“). Seit dem Test vom 16.12. (`d8958ca4`) 22 Commits, darunter `b9b4b9b4` (Korrekturen aus dem Test vom 16.12.) und `96e413bd`/`67f47d72` (UX-Entwurf 19.12.: eine Hauptaktion je Zeile, Ergebnis-Frage im Kontakt, Filter in Kontakte). Beide UX-Entwurf-Commits sind auch in `origin/claude/whatsapp-crm` enthalten.
* Nur gelesen, nichts geändert, nichts gepusht, keine Produktion berührt.

## Vorgehen

* Worktree `S/app` auf `a5d9762b`, `npm ci` (Lockfile hatte sich geändert), Postgres 16 lokal (Port 5433), Datenbank `kpi` neu angelegt, `prisma migrate deploy`, Seeds wie am 16.12. (`seed.ts`, `wa.ts`, `termin.ts`, `ev_zustand.mjs`, `wa_einrichtung.mjs`, `qa.ts`), `next build`, `next start -p 3123`. Alles ohne Fehler.
* Playwright (Chromium), 1440×900 und 390×844, externe Anfragen gesperrt. Inhaber 46 Seiten, Beraterin Lisa Brandt 22 Seiten, offene Einrichtung (Max Mustermann) 10 Seiten, je Rechner und Handy, dazu je Handyseite ein Erstblick-Bild (nur Bildschirm, ohne Scrollen). 234 Bilder in `S/ux1912/shots/`, Kontaktbögen der Handy-Erstblicke in `S/ux1912/sheets/`.
* Klickabläufe (`flow3.js`, `flow4.js`): Pipeline, Filter in Kontakte, Kontakt aus der Liste öffnen, Anrufen → Ergebnisfrage, Phase ändern, Mehr, Termin eintragen, Wiedervorlage, Kunde: Phase und Mehr, „Abschluss zurücknehmen“, Anrufliste, „Ergebnis“ auf Heute, Mehr-Menü auf Heute, Suche, Hilfe, Beraterin: Team-Leads und „Mir zuteilen“, Berater Tom Kaiser: Heute, Ladezustand bei 1,5 s Latenz.
* Automatik je Seite: Status, Querscrollen, Schrift unter 13 px, Abgeschnittenes, „n/a“, `{{`, Gedankenstriche, „undefined/NaN“, Emojis, Du-Form, Konsolenfehler, dazu neu: Tippziele unter 40 px (Handy), Eingaben unter 16 px (Handy), Zahl blauer Knöpfe (Hintergrund `--brand`) je Seite und im ersten Bildschirm. Ergebnisse: `S/ux1912/audit-o.json`, `audit-b.json`, `audit-e.json`. Kontrastwerte nicht ausgewertet (lab()-Farben, siehe Hinweis vom 16.12.).
* Angesehen (Read): alle Handy-Erstblicke (57 Seiten) und die Rechner-Hauptseiten Heute, Kontakte, Pipeline, Kontakt (offen, Kunde, aus Liste), Nachrichten, Wachstum, Team, Einrichtung, Terminvorbereitung, dazu alle Klickablauf-Bilder am Handy.
* Hinweis Datenstand: Der Klick „Mir zuteilen“ der Beraterin am Rechner hat Verena Martin in der lokalen Datenbank Lisa Brandt zugeteilt; Bilder danach zeigen das.

## Gesamtbild

Stabil: keine Abstürze, keine Konsolenfehler außer erwarteten 404, kein Querscrollen bei 390 px, keine Schrift unter 13 px, keine „n/a“, keine `{{…}}`, keine Gedankenstriche, Sie-Form durchgehend („Du (persönlich)“ ist nur eine Auswahl), keine Emojis in der Oberfläche (✅ und 👍 nur in Chatnachrichten der Demodaten). Leerzustände bei neuen Kunden (Kontakte, Nachrichten, Wachstum) sind gut: Titel, ein Satz, ein blauer Knopf.

Der UX-Entwurf vom 19.12. hat viel gebracht: Kontaktkopf am Handy mit vier Kacheln statt acht Knöpfen, Anrufen fragt zuerst „Erreicht / Nicht erreicht / Falsche Nummer“, Termin-Ergebnis als Karte im Kontakt, Filter in Kontakte hinter einem Knopf, Heute fällig mit nur „Anrufen“ je Zeile, „Verstanden“ nicht mehr blau. Die vier Kleinfehler vom 16.12. sind behoben.

Was bleibt, ist vor allem **Uneinheitlichkeit**: dieselbe Sache heißt an vier Stellen anders (Termin-Ergebnis, nächster Schritt, Verloren/Kein Interesse), der Kontakt hat am Rechner und am Handy zwei verschiedene Phasen-Bedienungen, und die Regel „genau ein blauer Knopf“ hält an Kontakt (Kunde, Termin-Ergebnis), Heute (Rechner) und Einrichtung nicht. Dazu die alten Punkte Ladeanzeige (U4), Team-Leads (U6) und Angebot-Widerspruch (U3).

## Eindeutige Fehler

| Art | Was | Beleg | Code |
|---|---|---|---|
| Abgeschnitten | Phasenleiste im Kontakt (Rechner, offene Leads): „Termin vereinb…“, „Angebot gesen…“ bei 1440 px | `vorher-6-phasen-abgeschnitten-d.png` | `src/components/lead-actions.tsx:261` und `:270` (`truncate` in fester Pfeilbreite) |
| Zwei Hauptaktionen | Kunde (Rechner und Handy): Telefon/„Anrufen“ blau und „Police erledigt“ blau | `vorher-1b-kontakt-kunde-d.png`, `vorher-1-kontakt-kunde-m.png` | `src/components/lead-actions.tsx:586` (Anrufen-Kachel immer `primary`), `src/components/lead-history.tsx:275` |
| Browser-Dialog | „Abschluss zurücknehmen“: kleiner grauer Link, Rückfrage per `window.confirm` (im Test ausgelöst) | `vorher-1c-abschluss-zuruecknehmen-m.png` | `src/components/lead-history.tsx:215`, `:284` |
| Browser-Dialog | „Mir zuteilen“/Übernehmen, Zuständig ändern, Vertrag löschen, Datei löschen, Vorlage löschen | Code | `src/components/lead-ziehen.tsx:26`, `:31`; `lead-assignee.tsx:35`; `lead-contracts.tsx:106`, `:107`; `lead-files.tsx:102`, `:126`; `src/app/buyer/postfach/forms.tsx:167`; `src/app/buyer/einrichtung/wa-check.tsx:34` |
| `alert()` | Pipeline: Fehler beim Phasenwechsel als Browser-Meldung; Angebot | Code | `src/components/kanban-board.tsx:203`; `src/components/deal-offers-card.tsx:173`, `:452` |
| Technik sichtbar | E-Mail-Vorlagen zeigen den rohen Betreff „{betreff_name}kurz zu {ihr_produkt}“ | `vorher-7-postfach-platzhalter-m.png` | `src/app/buyer/postfach/forms.tsx:157` |
| iOS-Zoom | Pause planen: Datumsfeld 15 px am Handy (Eingaben sollen `text-base` sein) | `shots/o-buyer_wachstum-m.png` | `src/app/buyer/konto/budget-card.tsx:242` (Label `text-[15px]`), `:245` (Input ohne `text-base`) |
| Tippziel < 40 px | Schalter „Bekommt neue Leads“, „Leads selbst übernehmen“, Erinnerungen, Meta: 48×28 px | `vorher-8-team-m.png` | `src/app/buyer/team/member-row.tsx:158` (`h-7 w-12`); gleiche Bauart in `next-step-reminder-toggle.tsx`, `nutzungsanalyse.tsx` |
| Tippziel < 40 px | Phasen-Chip im Kontakt 28 px hoch, „Abschluss zurücknehmen“ 20 px, „Anzeigen“ (ältere Kontakte) 18 px | `shots/o-buyer_kontakte_cmxujudic0051vj7dgzdxbu81-m.png` | Audit `audit-o.json` |
| Abgeschnitten | Reiter in Kontakte am Handy (Beraterin): vierter Reiter nur „N“ bzw. „Neu“ ohne Zahl | `vorher-4-team-leads-berater-m.png` | Reiterleiste in `src/components/buyer-leads-body.tsx` |
| Irreführend | 404 für Berater ohne Zugriff (Terminvorbereitung eines fremden Leads): „Der Link ist abgelaufen oder unvollständig“, ohne Navigation | `shots/b-buyer_termine_cmxujudp300ftvj7dswvkbpeu_vorbereitung-m.png` | `src/app/not-found.tsx:12` |
| Zählung | Pipeline Spalte „Verloren 0“, Wachstum im selben Zeitraum „Verloren: 2 Leads“ | `vorher-9-pipeline-d.png`, `shots/o-buyer_wachstum-d.png` | Pipeline blendet Verlorene per Filter aus, zeigt die Spalte aber mit 0 (`src/components/kanban-board.tsx:90`) |
| Kein Fehler mehr | „n/a“, `{{`, Gedankenstriche, Querscrollen, Abstürze: keine gefunden | | |

## Top-Verbesserungen (nach Wirkung × Aufwand)

### 1. Ein Wortschatz für Ergebnis und nächsten Schritt (Wirkung hoch, Aufwand klein)
Problem: Termin-Ergebnis auf Heute „Angebot senden / Abschluss / Nicht erschienen / Verloren“, im Kontakt „Abschluss / Angebot folgt / Kein Interesse / Etwas anderes“, Phase „Kein Interesse“ und „Disqualifiziert“, Pipeline-Spalte „Verloren“. Nächster Schritt: Liste „Rückruf nötig“ und „Festlegen“, Pipeline „Nächster Schritt fehlt“ und „Ergebnis fehlt“, Liste „Ergebnis eintragen“, Heute „Aufräumen: 3 Kontakte ohne nächsten Schritt“. Wiedervorlage violett in Liste, Pipeline und Kontakt, blau auf Heute. Verstößt gegen „gleiche Begriffe überall“.
Betroffen: alle Vermittler, täglich.
Beleg: `vorher-3a-ergebnis-heute-m.png`, `vorher-3b-ergebnis-kontakt-m.png`, `vorher-9-pipeline-d.png`, `vorher-9b-kontakte-liste-d.png`.
Code: `src/components/today-inbox.tsx:394`, `:603`, `:630`, `:631`; `src/components/termin-ergebnis-karte.tsx:69`, `:80`; `src/components/kanban-board.tsx:90`, `:652`; `src/components/buyer-leads-table.tsx:100`, `:297`.
Vorschlag: ein Baustein für das Termin-Ergebnis (Abschluss, Angebot folgt, Nicht erschienen, Kein Interesse, Etwas anderes) auf Heute und im Kontakt; „Ergebnis eintragen“ und „Nächsten Schritt festlegen“ als einzige Handlungswörter in Liste, Pipeline und Heute; Spalte „Kein Interesse“; Wiedervorlage überall gleiche Farbe.
Skizze: `nachher-3-ergebnis-einheitlich.png`.

### 2. Kontakt: genau eine blaue Aktion je Zustand, eine Phasen-Bedienung (Wirkung hoch, Aufwand mittel)
Problem: Die Anrufen-Kachel ist immer blau. Bei Kunden steht daneben „Police erledigt“ blau, bei „Wie lief der Termin?“ sind die Ergebnisse weiß und Anrufen blau, bei „Wartet auf Sie“ ist „Antworten“ ein roter Textlink und Anrufen blau. Rechner: offene Leads mit Phasenleiste (abgeschnitten, grün statt `statusToneClass`), Kunden mit Phasen-Chip; Handy: immer Chip. Bei Kunden bietet das Phasenblatt „Neuer Lead“, „Nicht erreicht“, „Kein Interesse“ an, zusätzlich „Abschluss zurücknehmen“ als grauer Link mit Browser-Dialog und „Vertrag gekündigt bzw. storniert“. U1 damit teilweise gelöst (Kopf ohne Abschluss/Verloren), Kern bleibt.
Betroffen: jeder Kontakt; besonders Bestandskunden und Leads mit offenem Termin-Ergebnis.
Beleg: `vorher-1-kontakt-kunde-m.png`, `vorher-1b-kontakt-kunde-d.png`, `vorher-1c-abschluss-zuruecknehmen-m.png`, `vorher-3b-ergebnis-kontakt-m.png`, `vorher-6-phasen-abgeschnitten-d.png`.
Vorschlag: Blau wandert zur dringendsten Aufgabe (Antworten, Ergebnis, Police erledigt, sonst Anrufen); Kunde mit Chip „Kunde seit …“, ohne Lead-Phasen; „Abschluss zurücknehmen“ und Storno unter „Mehr“ mit eigenem Blatt und Toast „Rückgängig“; am Rechner dieselbe Chip-Bedienung wie am Handy oder Leiste ohne Abschneiden.
Skizze: `nachher-1-kontakt-kunde.png`.

### 3. Ladeanzeige beim Seitenwechsel (U4) (Wirkung hoch, Aufwand klein)
Problem: Unter `src/app/buyer` gibt es weiter kein `loading.tsx`. Bei 1,5 s Latenz steht nach Tipp auf „Kontakte“ nach 2 s noch „Heute“ mit aktivem Reiter „Heute“, kein Zeichen, dass etwas passiert. Nutzer tippen doppelt.
Betroffen: alle, unterwegs mit schlechtem Netz.
Beleg: `vorher-5-laden-2s-m.png`.
Vorschlag: `loading.tsx` mit `PageSkeleton` für Heute, Kontakte, Nachrichten, Wachstum, Kontakt; Reiter sofort aktiv (`useLinkStatus`).
Skizze: `nachher-5-laden.png`.

### 4. Heute am Handy: Arbeit zuerst (U5) (Wirkung mittel, Aufwand klein)
Problem: Inhaber sieht im ersten Bildschirm den Datennutzungs-Hinweis (5 Zeilen) und die gelb umrandete Team-Karte; „Wartet auf Sie“ beginnt bei etwa 530 px, „Heute fällig“ erst nach dem Scrollen. „Verstanden“ ist inzwischen grau (besser). Zwei Karten mit Anrufen-Knöpfen („Heute fällig 8“ und „Anrufen 8“) untereinander. Rechner: zwei blaue Knöpfe gleichzeitig („Antworten“ links, „Vorbereiten“ im Kontakt rechts).
Betroffen: Inhaber mit Team, jeden Morgen.
Beleg: `vorher-2-heute-mobil-m.png`, `shots/o-buyer-d.png`.
Vorschlag: Reihenfolge Wartet auf Sie, Wie lief es?, Heute fällig, Termine, Anrufen; Team als eine Zeile danach; Hinweis einzeilig unten bis „Verstanden“ (rechtlich prüfen, ob die Widerspruchsfrist sichtbar oben stehen muss); im rechten Kontakt am Rechner kein zweites Blau.
Skizze: `nachher-2-heute-mobil.png`.

### 5. Team-Leads und Team-Seite verständlich machen (U6) (Wirkung mittel, Aufwand klein bis mittel)
Problem Berater: „Team-Leads 17“ zeigt nur Name und Datum, keine Phase, keinen Termin, keinen Besitzer; vierter Reiter abgeschnitten; Rückfrage per `window.confirm`. Problem Inhaber: Schalter „bekommt Leads“ steht auf an, darunter in Orange „bekommt Leads nach: Kalender verbinden, App aufs Handy mit Mitteilungen“, also tatsächlich nicht. Viel Orange („7 Aufgaben offen“), Heute nennt dieselben Personen mit „4 Leads warten auf Anruf, 3 weitere offen“. Schalter 28 px hoch, natives Auswahlfeld.
Betroffen: Teams (Inhaber und Berater).
Beleg: `vorher-4-team-leads-berater-m.png`, `vorher-8-team-m.png`, `shots/o-buyer_team-d.png`.
Vorschlag: Team-Leads mit Phase, Termin und „bei Tom Kaiser“; Reiter umbrechen; Übernehmen mit eigenem Blatt (ob die Terminerinnerung nach Übernahme den neuen Namen nennt, ist nicht geprüft). Team: Schalter-Zustand ehrlich („Wartet auf Kalender“ statt an), Tippfläche 44 px, eine Zählweise wie auf Heute.
Skizze: `nachher-4-team-leads.png`.

### 6. Angebot-Widerspruch auf Heute (U3) (Wirkung mittel, Aufwand klein bis mittel)
Carina Frank steht in Kontakte und Pipeline auf „Angebot gesendet“ mit Wiedervorlage 19.12., auf Heute unter „Angebote senden“ mit „Angebot ablegen und senden“ (Inhaber und Beraterin). Unverändert. Beleg: `shots/o-buyer-d.png` (unterer Teil), `shots/b-buyer-m-oben.png`.

### 7. Einrichtung: eine Hauptaktion je Bildschirm (Wirkung mittel, Aufwand klein)
Zwischen Schritt 8 und 9 steht eine unnummerierte Karte „Beratungsdokumentation vorbereiten?“ mit blauem „Ja, vorbereiten“ (Code `src/components/beratungsdoku-frage.tsx:48`), zugleich ist im offenen Schritt 2 „Google-Kalender verbinden“ blau. Wochentage Mo bis Fr als volle blaue Kreise. „Go-live“ im Kopf („Unser Teil“). Beleg: `shots/e-buyer_einrichtung-d.png`. Vorschlag: Frage als nummerierter Schritt oder nach „Start“, Tage als ruhige Auswahl, „Start der Anzeigen“ statt „Go-live“.

### 8. Kleine Textstellen (Wirkung niedrig bis mittel, Aufwand klein)
Postfach-Vorlagen mit rohen Platzhaltern (siehe Fehler); Terminseite „Frau Martin“ gegen Vorbereitung „Termin mit Verena Martin“ (`shots/o-buyer_termine_…-m.png`); Filter „Eingegangen: Maximum“ statt „Alle“ (`shots/f-kontakte-filter-m.png`); Hauptmenü „Nachrichten“, Skill-Wortliste nennt „Chats“ (Skill oder Menü angleichen); Ansprache-Auswahl „Sie/Du“ an drei Stellen (Postfach, WhatsApp-Vorlagen, Einrichtung).

## SUS je Bereich (Schätzung, Vermittler ohne Einweisung)

Antworten Q1 bis Q10, Rechnung nach pruefung.md. Nachher = mit den Vorschlägen oben.

| Bereich | Vorher | Nachher | Begründung vorher (Kurzform) |
|---|---|---|---|
| Heute | 67,5 | 87,5 | Arbeit gut gebündelt, aber Hinweis und Team zuerst, zwei Anrufen-Karten, Angebot-Widerspruch, am Rechner zwei Blau (Q2 3, Q6 3, Q9 3) |
| Kontakte (Liste, Pipeline) | 62,5 | 82,5 | Filter jetzt aufgeräumt, aber drei Wörter für den nächsten Schritt, „Verloren 0“ gegen Wachstum, Pipeline ohne Suche (Q6 4, Q9 3) |
| Kontaktdetail | 65 | 90 | Kopf am Handy klar, Anrufen fragt Ergebnis; aber Blau oft auf der falschen Aktion, zwei Phasen-Bedienungen, Kunde mit Lead-Phasen, Link mit Browser-Dialog (Q6 4, Q9 3) |
| Nachrichten | 77,5 | 87,5 | Einfach; Rechner zeigt leere rechte Seite statt den wartenden Chat, Liste schmal |
| Kalender | 70 | 75 | Verständlich, aber lang (Verbinden, Webex-Link, Buchungsseite, Zeiten) und zwei blaue Knöpfe; nicht weiter vertieft |
| Wachstum | 67,5 | 80 | Kernaussage stark („Ja: + 2.145 € Gewinn“); Team-Tabelle mit 10 Spalten, „Bedenkzeiten“, Verloren-Zahl passt nicht zur Pipeline |
| Team (Inhaber) | 50 | 75 | Schalter sagt an, Text sagt nicht; viel Orange; kleine Schalter (Q9 2) |
| Team-Leads (Berater) | 45 | 75 | Ohne Phase und Termin keine Entscheidung möglich, Browser-Dialog, abgeschnittener Reiter |
| Einstellungen | 70 | 80 | Übersicht gut gegliedert; Unterseiten mit Anrede-Wahl doppelt, rohe Platzhalter |
| Einrichtung (offen) | 67,5 | 82,5 | Fortschritt klar, „Als Nächstes“ gut; zweite Hauptaktion dazwischen, sehr lang |
| Termin, Vorbereitung, Präsentation | 70 | 80 | Vorbereitung klar mit „Beitrag fehlt“; „Präsentation öffnen“ zweimal, Namensform wechselt |
| Konto, Provisionen | 72,5 | 82,5 | Übersichtlich; Berater sehen gesperrte Auswahl ohne klaren Grund im Feld |

Kein Bereich erreicht heute 90. Am nächsten nach Umsetzung: Kontaktdetail und Heute.

## Abgleich mit dem Bericht vom 16.12.

| Punkt | Stand 19.12. |
|---|---|
| Sprungmarke „Monatsberichte“ | behoben (`src/app/buyer/zahlen/page.tsx:140` an `MONATSBERICHTE_AKTIV` gebunden) |
| Demo-Tour-Text Monatsbericht | behoben (Commit `b9b4b9b4`; nicht im Bild geprüft) |
| Pipeline „19.12..“ doppelter Punkt | behoben (Pipeline zeigt „22.12.“) |
| Angebot „19 / % USt.“ | im Code behoben (geschütztes Leerzeichen in `offer-document.tsx:630` u. a.); Angebotsseite nicht neu aufgenommen |
| U1 Kontakt kennt die Phase nicht | teilweise: Kopf jetzt Anrufen, Chat, Wiedervorlage, Mehr; Kunde aber weiter mit allen Lead-Phasen, „Abschluss zurücknehmen“ weiter grauer Link mit `window.confirm`. Ob „Kein Interesse“ bei Kunden noch „Nicht erreicht? 0 von 6“ fragt, nicht geprüft |
| U2 Drei Wörter für den nächsten Schritt | offen („Rückruf nötig“, „Festlegen“, „Nächster Schritt fehlt“, „ohne nächsten Schritt“); dazu neu: vier Wortsätze für das Termin-Ergebnis |
| U3 Angebot-Widerspruch auf Heute | offen |
| U4 Ladeanzeige | offen (kein `loading.tsx` unter `src/app/buyer`) |
| U5 Heute am Handy | teilweise („Verstanden“ grau; Hinweis und Team weiter zuerst) |
| U6 Team-Leads ohne Phase/Termin | offen (inkl. `window.confirm` in `lead-ziehen.tsx:26`, `:31` und abgeschnittenem Reiter) |
| Wachstum Verloren gegen Pipeline | offen (jetzt 2 gegen 0) |
| „Falsche Nr.“ rosa | in den Demodaten nicht ausgelöst, nicht geprüft |

## Quick Wins (je unter einer Stunde)

1. `loading.tsx` mit `PageSkeleton` für Heute, Kontakte, Nachrichten, Wachstum.
2. Phasenleiste: kein `truncate` bei 1440 px (kürzere Bezeichnung oder Umbruch), Farben über `statusToneClass`.
3. Anrufen-Kachel nur blau, wenn keine andere offene Aufgabe im Kontakt ist.
4. „Rückruf nötig“, „Festlegen“, „Nächster Schritt fehlt“ → „Nächsten Schritt festlegen“; „Ergebnis fehlt“ → „Ergebnis eintragen“; Spalte „Verloren“ → „Kein Interesse“.
5. Datumsfeld Pause mit `text-base sm:text-sm` (`budget-card.tsx:245`).
6. Schalter mit 44 px Tippfläche (Wrapper um `h-7 w-12`).
7. Postfach-Vorlagen: Vorschau mit eingesetzten Beispielwerten statt Platzhaltern.
8. `alert()` in `kanban-board.tsx:203` durch Toast ersetzen.
9. Reiter in Kontakte umbrechen statt abschneiden.
10. 404-Text für fehlenden Zugriff: „Dieser Kontakt ist einer anderen Person zugeteilt“ mit Link zu Kontakte.

## Nicht oder nur teilweise geprüft

* Kontakt als Modal: Die Route `@modal/(.)leads/[id]` wird aus Liste und Pipeline nicht genutzt (Links gehen auf `/buyer/kontakte/[id]?von=…`, ganze Seite). Am Rechner öffnet Heute den Kontakt rechts daneben. Klick auf eine Pipeline-Karte am Rechner hat im Skript nicht ausgelöst (Ziehen-und-Ablegen), nicht weiter verfolgt.
* Datums- und Zeitfelder zeigten „mm/dd/yyyy“ und „10:00 AM“. Das kommt vermutlich von der englischen Oberfläche des Test-Chromium, nicht von der App; nicht belastbar.
* Kontraste (lab()-Farben), echte Nutzung/Sentry, öffentliche Seiten, Admin, Angebotsseite, Bestand/Import (Modul ausgeblendet, leitet auf Heute), WhatsApp-Verbinden (leitet zu 360dialog, extern gesperrt).
* Verhalten nach Übernahme eines Leads (Name in der Terminerinnerung).
* Technische Prüfung nach `web-design-guidelines` und Lint/Tests: nicht ausgeführt (keine Codeänderung).

## Dateien

* Belegbilder (Skala 2): `vorher-1-kontakt-kunde-m.png`, `vorher-1b-kontakt-kunde-d.png`, `vorher-1c-abschluss-zuruecknehmen-m.png`, `vorher-2-heute-mobil-m.png`, `vorher-3a-ergebnis-heute-m.png`, `vorher-3b-ergebnis-kontakt-m.png`, `vorher-4-team-leads-berater-m.png`, `vorher-5-laden-2s-m.png`, `vorher-6-phasen-abgeschnitten-d.png`, `vorher-7-postfach-platzhalter-m.png`, `vorher-8-team-m.png`, `vorher-9-pipeline-d.png`, `vorher-9b-kontakte-liste-d.png`, `vorher-10-heute-berater-m.png`.
* Skizzen (390 px, Skala 2, Tokens aus `globals.css`): `nachher-1-kontakt-kunde.png`, `nachher-2-heute-mobil.png`, `nachher-3-ergebnis-einheitlich.png`, `nachher-4-team-leads.png`, `nachher-5-laden.png`; HTML in `skizzen/`.
* Alle Aufnahmen: `shots/` (Präfix `o-` Inhaber, `b-` Beraterin, `e-` offene Einrichtung, `f-` Klickabläufe), Automatik: `audit-*.json`.

## Code-Prüfung nach `web-design-guidelines` (Vercel) mit den Abweichungen aus `pg-design`

Stand a5d9762b, 243 Dateien (rund 48.600 Zeilen) unter `src/app/buyer` und den direkt importierten Komponenten. Jeder Fund im Code nachgesehen. Nicht gefunden: Gedankenstriche, „...“, Zoomsperre, Du-Form. Datum über `Intl`, Leerzustände über `EmptyState`.

### Gemeinsame Ursachen (einmal im Baustein beheben, wirkt überall)

| Nr. | Baustein | Problem | Wirkung | Aufwand |
|---|---|---|---|---|
| B1 | Eingabefeld | rund 50 Felder mit 14 oder 15 px (`text-sm`, `text-[15px]`), u. a. Chat-Antwort `chats/page.tsx:883`, Listensuche `ui/filter-chips.tsx:107`, Einrichtung `einrichtung/forms.tsx:22`, Postfach `postfach/forms.tsx:10`, Bestand, Hilfe-Chat | iPhone zoomt beim Antippen in die Seite | klein, gemeinsamer `Input` mit `text-base` am Handy |
| B2 | Bestätigung | 11 Browser-Dialoge: `window.confirm` in `lead-history.tsx:215`, `lead-contracts.tsx:106`, `lead-files.tsx:102`, `lead-assignee.tsx:35`, `lead-ziehen.tsx:26`, `lead-actions.tsx:198`, `postfach/forms.tsx:167`, `wa-check.tsx:34`, `sign-out-everywhere.tsx:17`; `alert()` in `kanban-board.tsx:203`, `deal-offers-card.tsx:173` | wirkt in der iPhone-App wie ein Systemfehler | mittel, ein `ConfirmSheet` |
| B3 | Löschen ohne Rückweg | Notiz löschen `lead-history.tsx:155`, Kalender trennen `kalender/page.tsx:127`, Postfach trennen `postfach/page.tsx:78`, Kundenlink beenden `kundenlink.tsx:42`, Entwurf löschen `bestand/page.tsx:842`, Zuteilungsregel `zuteilung-uhrzeit.tsx:54`, Pipedrive trennen `pipedrive-karte.tsx:80`, Logo entfernen `logo-form.tsx:97`; „Rückgängig“ im Toast nur ≈ 28 px (`ui/toast.tsx:97`) | ein Fehltipp am Handy ist nicht zu retten | klein bis mittel |
| B4 | Schalter | rund 12 Schalter 22 bis 28 px hoch, Text daneben nicht antippbar, `transition-all`; „Neue Leads per E-Mail“ ohne Namen (`pause-card.tsx:121`) | schwer zu treffen | klein, gemeinsamer `Switch` |
| B5 | Sheet und TapRow | `ui/sheet.tsx:78` ohne `aria-labelledby`, kein Fokus ins Fenster und zurück; `TapRow` (`:196`) ist `role=button` mit Knöpfen darin | Tastatur und Screenreader verlieren sich in allen Fenstern | mittel |
| B6 | Knöpfe | eigene primary-Klassen in rund 20 Dateien ohne Fokusring; mehrere blaue Knöpfe gleichzeitig: Kontakt (`lead-history.tsx:119`), Handy-Chat (`chats/page.tsx:761`), Postfach, Konto (`konto/page.tsx:384`, `:415`, `:500`), Kündigungs-Sheet, Logo | unklar, was der nächste Schritt ist | klein |
| B7 | Laden | kein `loading.tsx` unter `src/app/buyer`; Fallbacks nur Text („Lade Kanban…“) | Doppeltippen, App wirkt eingefroren | klein |
| B8 | Formularfehler | Fehler gesammelt unter dem Knopf, ohne `aria-live`, kein Fokus aufs Feld (u. a. Erstinformation `erstinfo-form.tsx:306`); lange Formulare ohne Warnung vor ungespeicherten Änderungen (Provisionen, Empfehlungen, Erstinformation, Budget) | Fehler suchen, Eingaben still verloren | mittel |

### Einzelne Funde mit Wirkung

* „Starten“ im Bestand schickt einen Kampagnenentwurf mit einem Tipp, ohne Bestätigung mit Anzahl (`bestand/page.tsx:833`). Hoch, klein.
* Senden-Knopf im Chat ohne `aria-label`, 36 px (`chats/page.tsx:885`).
* Pipeline-Karte ist `<div onClick>`, nicht per Tab und nicht als Link (`kanban-board.tsx:625`); am Rechner Phase nur per Ziehen.
* Zurück aus dem Kontakt verliert Suche, Filter, Zeitraum (`kontakte/[id]/page.tsx:26`), am Handy die Pipeline-Phase (`kanban-board.tsx:156`).
* Listen still abgeschnitten: 200 Kontakte (`buyer-leads-body.tsx:128`), 150 Chats (`chats/page.tsx:158`).
* Felder ohne Label: Notiz im Verlauf, Wiedervorlage-Notiz, „Zuständig“, Von/Bis, Team einladen (`invite-form.tsx:20`, `:21`), Tarif suchen, Feedback, ICS-Adresse.
* `autoFocus` öffnet am Handy die Tastatur: Hilfe-Chat, Feedback, Abschluss buchen, Filter-Suche, Team umbenennen.
* Begriffe: Seite „Nachrichten“ gegen Menü/Skill „Chats“, „Kanban“, Fehlerseite „Zur Übersicht“ statt „Heute“.
* Kein Skip-Link, Hilfe-Chat und Feedback ohne `aria-modal` und Esc.
