# Nachprüfung UX-Pakete 1 und 2, Vermittlerbereich /buyer, 19.12.2026

## Stand

* Geprüft: `cf5adefa` (origin/claude/facebook-ad-media-buyer-GdTgt, 19.12.2026 18:19 UTC, „Einrichtung neu …“). Darin enthalten: `b29618e0` (UX-Pakete 1 und 2, 16:26 UTC), `a4401aca` (Erklärvideos), `9b0f0358` (Feinschliff), `cf5adefa` (Einrichtung neu). Vergleichsstand des Berichts: `a5d9762b`.
* Nur gelesen. Keine Änderung an der Software, nichts gepusht, keine Anfrage an app.performancegrowth.de.

## Vorgehen

* Code: `git grep` und `git diff a5d9762b cf5adefa` zu jeder Stelle aus dem Bericht (B1 bis B8, Einzelfunde) und zu jedem Auftragspunkt.
* Oberfläche lokal: Worktree `S/app` auf `cf5adefa` (Lockfile unverändert, kein `npm ci`), Datenbank `kpi` neu, `prisma migrate deploy`, `prisma generate`, Seeds wie am 19.12. (alle ohne Fehler), `next build`, `next start -p 3123`. Playwright mit Chromium, 390×844 und 1440×900, externe Anfragen gesperrt.
* Aufnahmen und Automatik (`np/shoot.js`): Inhaber 19 Seiten, Beraterin Lisa Brandt 9, offene Einrichtung (Max Mustermann) 4, je Handy und Rechner. Ergebnisse `np/audit-o.json`, `audit-b.json`, `audit-e.json`, `audit-b404.json`; Bilder `np/shots/`.
* Klicktests (`np/flow.js`, `z2.js` bis `z4.js`): Seitenwechsel bei 1,5 s Latenz, Eingabefelder antippen, Abschluss zurücknehmen, Notiz anlegen und löschen mit Rückgängig, Vorlage löschen, Zurück aus dem Kontakt nach Suche/Ansicht/Zeitraum und aus der Pipeline nach Phase, Termin-Ergebnis auf Heute und im Kontakt, Berater öffnet fremden Kontakt und fremde Terminvorbereitung. Browser-Dialoge über `page.on('dialog')` gezählt.

## Ergebnis je Auftragspunkt

| Punkt | Stand | Beleg |
|---|---|---|
| P1.1 `loading.tsx` mit Skeleton, Text-Fallbacks weg | erledigt | `src/app/buyer/loading.tsx:5`; kein „Lade …“ mehr unter `src/app/buyer` und `src/components` (nur Admin). Klicktest: nach 300, 800, 1200 ms Skeleton sichtbar, Reiter „Kontakte“ sofort aktiv, `aria-busy`. Bild `nach-laden-800ms-m.png` |
| P1.2 Eingaben am Handy 16 px | erledigt (im Ergebnis) | Klicktest: Kontakte-Suche und Nachrichten-Suche am Handy 16 px, am Rechner 14 px; Automatik: auf keiner der 32 Handyseiten ein Feld unter 16 px. Grund ist zum großen Teil die globale Regel `src/app/globals.css:227` (gab es schon vorher), dazu neu `INPUT_CLASS` (`src/components/ui/index.tsx:99`) und `.input` (`globals.css:120`). Im Code stehen weiter `text-sm` an Suchfeldern (`src/components/ui/filter-chips.tsx:107`, `src/app/buyer/chats/page.tsx:605`, `src/components/bestand/kunden-suche.tsx:42`), die globale Regel überstimmt sie. Antippen auf echtem iPhone nicht geprüft |
| P1.3 window.confirm/alert (11 Stellen) | erledigt | `git grep` findet unter `src/app/buyer` und den dort genutzten Komponenten kein `window.confirm`/`alert(` mehr; Rest nur Admin/Vertrieb. Neuer Baustein `src/components/ui/confirm.tsx`, Provider in `ui/toast.tsx:67`. Klicktests: 0 Browser-Dialoge (Handy und Rechner). Bild `nach-abschluss-zuruecknehmen-m.png` |
| P1.4 „Starten“ im Bestand mit Bestätigung und Empfängerzahl | im Code erledigt, nicht in der Oberfläche geprüft | `src/app/buyer/bestand/kampagne-starten.tsx:20` („An n Empfänger senden“). Bestand ist im Demo-Kunden ausgeblendet (`/buyer/bestand` leitet auf Heute) |
| P1.5 Löschen/Trennen (8 Stellen), Rückgängig im Toast ≥ 40 px | erledigt | Notiz löschen mit Rückgängig `src/components/lead-history.tsx:88`; Rückfrage: `kalender/page.tsx:128`, `postfach/page.tsx:79`, `kundenlink.tsx:49`, `bestand/page.tsx:862`, `zuteilung-uhrzeit.tsx:61`, `pipedrive-karte.tsx:82`, `logo-form.tsx:104`. Toast-Knopf `min-h-10` (`ui/toast.tsx`), gemessen 103×40 px; Rückgängig stellt die Notiz wieder her. Bild `nach-notiz-loeschen-m.png` |
| P1.6 Tippziele ≥ 40 px (Schalter, Senden, Zurück, Schließen) | teilweise | Schalter-Baustein `src/components/ui/switch.tsx` (44 × 64 px Tippfläche) in 10 Dateien; Zurück im Chat gemessen 40×40; Senden `h-10 w-10` mit `aria-label` (`chats/page.tsx:887`, nur im Code, weil in den Demodaten kein Chat ein offenes Antwortfenster hat). Weiter unter 40 px am Handy: „Anzeigen“ (ältere Kontakte) 18 px hoch, Filter „Phase“/„Zuständig“ 38 px, Postfach-Vorlagen Bearbeiten/Löschen 36×36, Wachstum Erklär-Knöpfe 28×28, „Budget ändern“ 18 px, Kalender „Ändern“ 32 px, „Video ausblenden“ 28×28 (Audit `audit-o.json`, `audit-e.json`) |
| P1.7 Zurück behält Suche/Filter/Zeitraum/Ansicht, Pipeline-Phase in der URL | erledigt | `src/lib/kontakt-zurueck.ts`, `kontakte/[id]/page.tsx:28`, `kanban-board.tsx` (`?spalte=`). Klicktest Liste: `?ansicht=alle&range=90d&q=Jung` → Kontakt → Zurück → gleiche Adresse, Suchfeld „Jung“ (Handy und Rechner). Pipeline am Handy: Phase „Angebot gesendet“ → Karte → Zurück → gleiche Phase aktiv. Bilder `nach-zurueck-liste-m.png`, `nach-zurueck-pipeline-m.png` |
| P1.8 Barrierefreiheit | weitgehend erledigt | Sheet mit `aria-labelledby`, Fokus hinein, Tab bleibt im Fenster, Fokus zurück (`ui/sheet.tsx`; Klicktest: Fokus im Fenster); `role="alert"` an Formularfehlern (u. a. `postfach/forms.tsx`, `einrichtung/ablauf.tsx:23`); `autoFocus` nur noch über `autoFokus()` (kein festes `autoFocus` mehr); Felder ohne Namen: Automatik findet auf keiner Seite eines; Warnung bei ungespeicherten Änderungen `ui/ungespeichert.tsx` in Provisionen, Budget, Empfehlungen; Pipeline-Karte ist echter Link (`kanban-board.tsx`, Klicktest: `<a href>` vorhanden). Einschränkung: `focus-visible`-Ringe wurden teils an nicht fokussierbare `<span>` gehängt (Logo in `buyer-shell.tsx`, Zähler in `chats/page.tsx`), wirkungslos. Die Erstinformation mit Warnung (`erstinfo-form.tsx`) wird seit `cf5adefa` nicht mehr verwendet; der neue Ablauf speichert jede Antwort sofort |
| P2 Termin-Ergebnis überall gleiche Wörter | teilweise | Heute: „Angebot folgt, Abschluss, Nicht erschienen, Kein Interesse“ (`today-inbox.tsx:603` bis `:631`, ohne „Etwas anderes“). Kontakt-Karte: „Abschluss, Angebot folgt, Kein Interesse, Etwas anderes“ (`termin-ergebnis-karte.tsx`). Aber „Etwas anderes“ im Kontakt und „Ergebnis eintragen“ in Liste/Pipeline öffnen das Blatt „Wie geht es weiter?“ mit „Ergebnis des Termins: **Angebot senden**, Nicht erschienen, Termin anbieten, Abschluss, **Verloren**“ (`src/components/next-step.tsx:776`, `:779`, `:801`). Reihenfolge auf Heute und im Kontakt verschieden. Bilder `nach-ergebnis-heute-m.png`, `nach-ergebnis-kontakt-anders-m.png` |
| P2 „Nächsten Schritt festlegen“ / „Kein nächster Schritt“ | weitgehend erledigt | Liste (Knopf), Pipeline („Kein nächster Schritt“, `kanban-board.tsx:676`), Heute („Kein nächster Schritt: 3 Kontakte“, `today-inbox.tsx:928`). Weiter vorhanden: „Rückruf nötig“ in der Liste (`buyer-leads-table.tsx:101`) und als Ansicht (`buyer-leads-body.tsx:247`), „… ohne nächsten Schritt“ in Team (`team-stats.tsx:117`), Team-Überblick und Wachstum-Tipp (`lib/team-ueberblick.ts:176`, `lib/zahlen-tipps.ts:143`); „Ergebnis fehlt“ in der Pipeline |
| P2 Wiedervorlage überall Markenblau | offen | Unverändert violett: Liste `buyer-leads-table.tsx:100`, Pipeline `kanban-board.tsx:729`, Kontakt `lead-actions.tsx:397`, Heute „Nächste Tage“ `today-inbox.tsx:1104`. Im Commit `b29618e0` nicht erwähnt. Bild `nach-pipeline-d.png` |
| P2 Chats/Nachrichten einheitlich | erledigt (sichtbar) | Seitentitel und Hilfe „Nachrichten“ (`lib/hilfe.ts`, `hilfe-chat.tsx`); Automatik findet „Chats“ auf keiner Seite. Rest nur unsichtbar: `aria-label="Chats durchsuchen"` (`chats/page.tsx:604`) |
| P2 „Lade Kanban…“ weg | erledigt | kein Treffer mehr unter `src/app/buyer`, `src/components` |
| P2 Fehlerseite „Zu Heute“ | erledigt | `src/app/buyer/error.tsx:32` |
| P2 Filter „Maximum“ → „Alle“ | erledigt | `src/lib/date-ranges.ts`; Bild `nach-filter-m.png` |
| P2 „Go-live“ eingedeutscht | erledigt | sichtbar kein „Go-live“ mehr (nur Kommentare); Einrichtung zeigt „Start“ |
| P2 Platzhalter im Vorlagen-Betreff | erledigt | `postfach/forms.tsx` mit `mitBeispielwerten` (`src/lib/mail/platzhalter.ts`); Liste zeigt „Frau Beispiel, kurz zu Ihrer Anfrage“; kein `{` auf der Seite |
| P2 Hinweis für Berater ohne Zugriff | erledigt | `src/app/buyer/not-found.tsx`; Beraterin öffnet Terminvorbereitung eines Leads von Tom Kaiser: „Diese Seite können Sie nicht öffnen … Zu Heute / Zu den Kontakten“. Bild `nach-kein-zugriff-m.png`. Fremder Kontakt zeigt die Karte „Gehört gerade Tom Kaiser … Übernehmen“ (gut). Eine falsche Adresse unter /buyer (z. B. `/buyer/gibtsnicht`) zeigt weiter die alte Seite „Der Link ist abgelaufen oder unvollständig“ (`src/app/not-found.tsx`) |
| P2 Neuigkeit (ProductUpdate) | offen | keine neue Migration mit `INSERT INTO "ProductUpdate"` nach `20261219120000_neuigkeit_arbeiten_schneller` (die betrifft den UX-Entwurf vom Vormittag). Auch zum neuen Standardfilter „Nur offene Kontakte“ und zur neuen Einrichtung keine Neuigkeit |

Bericht-Codepunkte B1 bis B8: B1 im Ergebnis erledigt (siehe P1.2), B2 erledigt, B3 erledigt, B4 erledigt (Schalter), B5 Sheet erledigt, TapRow unverändert `role=button` mit Knöpfen darin (nicht beauftragt), B6 Fokusringe teilweise, „mehrere blaue Knöpfe“ nicht beauftragt und unverändert (Kunde: Anrufen und „Police erledigt“ blau), B7 erledigt, B8 erledigt für die genannten Formulare.

Nicht beauftragt und unverändert: Phasenleiste am Rechner abgeschnitten („Angebot gesendet“ laut Automatik), Pipeline „Verloren 0“ gegen Wachstum, Angebot-Widerspruch Carina Frank auf Heute, Team-Leads ohne Phase/Termin.

## Neue Fehler durch die Änderung

1. Termin-Ergebnis hat jetzt zwei Wortsätze mit gleichem Anspruch: Heute und Kontakt-Karte sagen „Angebot folgt / Kein Interesse“, das Blatt dahinter („Etwas anderes“ im Kontakt, „Ergebnis eintragen“ in Liste und Pipeline) sagt „Angebot senden / Verloren“. Wer im Kontakt „Etwas anderes“ tippt, sieht zuerst die alten Wörter. `src/components/next-step.tsx:776`, `:779`, `:801`. Bild `nach-ergebnis-kontakt-anders-m.png`.
2. Standardfilter „Nur offene Kontakte“ blendet in Kontakte jetzt auch Abschlüsse aus: Zähler „Alle 28“ wurde „Alle 25“, „Termin 17“ wurde „Termin 14“ bei gleichen Daten (`src/lib/kontakt-liste.ts`, Commit `b29618e0`, Zusatz Ole). Bestandskunden finden ihre Kunden in der Liste nur noch über Suche oder Filter „Auch Abschluss und Verloren“. Keine Neuigkeit dazu.
3. Wirkungslose Fokusringe an `<span>` (`src/components/buyer-shell.tsx`, drei Stellen mit `h-7 w-7` Logo; `src/app/buyer/chats/page.tsx` Zähler „Wartet auf Sie“). Kein Schaden, aber der eigentliche Link hat keinen Ring.
4. `src/app/buyer/einrichtung/erstinfo-form.tsx` wird nach `cf5adefa` nirgends mehr importiert (toter Code mit Warnung bei ungespeicherten Änderungen). Kein sichtbarer Fehler.
5. Klein: Der Toast „Notiz gelöscht · Rückgängig“ liegt am Handy über dem Knopf „Speichern“ der Notiz (`nach-notiz-loeschen-m.png`), für etwa 5 Sekunden.

Keine neuen Abstürze, keine Konsolenfehler außer den erwarteten 404, kein Querscrollen, keine Schrift unter 13 px, kein „n/a“, kein `{{`, keine Gedankenstriche, „undefined/NaN“ auf keiner Seite.

## Verschoben oder entfernt (Vorgabe Ole: nichts verschieben)

Pakete 1 und 2 selbst: nichts verschoben. Heute, Kontakte (Liste, Pipeline), Kontaktansicht (Lead und Kunde), Nachrichten, Team, Konto, Postfach stehen gleich wie in den Vorher-Bildern (`vorher-2-heute-mobil-m.png`, `vorher-1-kontakt-kunde-m.png`, `vorher-9b-kontakte-liste-d.png`, `vorher-8-team-m.png` gegen `np/shots/o-…`); nur Wörter, Ladeanzeige und Rückfragen sind neu.

Außerhalb der Pakete, in den Commits danach (beide von Ole beauftragt, aber sichtbar für bestehende Kunden):

* `9b0f0358`: Hinweis „Benachrichtigungen“ am Rechner von oben über der Seite in die Seitenleiste (`buyer-shell.tsx`); Sprungmarken-Menü oben auf Wachstum entfernt (`zahlen/page.tsx`); Leertext unter „Notizen & Verlauf“ entfernt; roter Punkt am Avatar in Nachrichten entfernt. Seitenleisten-Hinweis in den Demodaten nicht sichtbar geworden, nicht im Bild geprüft.
* `cf5adefa`: Einrichtung komplett neu (zwei Gruppen „Erledigen Sie selbst“ und „Machen wir gemeinsam im Einrichtungstermin“, ein Bildschirm je Frage). Schritte „So arbeitet Ihr Assistent“ und „Einwände im Termin“ fallen aus der Einrichtung, „Was macht Ihre Agentur besonders?“ und der Webex-Link fallen aus „Ihre Angaben“. Bild `nach-einrichtung-neu-m.png` gegen `shots/e-buyer_einrichtung-m.png`. Wer mitten in der Einrichtung steckt, sieht eine andere Seite.
* `b29618e0` Zusatz: Kontakte zeigen standardmäßig keine Abschlüsse mehr (siehe neue Fehler 2).

## SUS je Bereich (Schätzung, Vermittler ohne Einweisung)

| Bereich | Vorher | Jetzt | Begründung |
|---|---|---|---|
| Heute | 67,5 | 70 | Ladeanzeige, „Kein nächster Schritt“, Ergebnis-Wörter; Aufbau unverändert (Hinweis und Team zuerst, Angebot-Widerspruch, zwei Blau am Rechner) |
| Kontakte (Liste, Pipeline) | 62,5 | 67,5 | Zurück behält Suche/Phase, Pipeline-Karte als Link, „Alle“ statt „Maximum“; weiter „Rückruf nötig“, violette Wiedervorlage, „Verloren 0“, Abschlüsse jetzt standardmäßig weg |
| Kontaktdetail | 65 | 70 | Rückfragen im App-Stil, Notiz mit Rückgängig; Blau weiter auf Anrufen neben „Police erledigt“, zwei Wortsätze im Ergebnis-Blatt |
| Nachrichten | 77,5 | 80 | Name einheitlich, Zurück 40 px; sonst gleich |
| Team (Inhaber) | 50 | 55 | Schalter mit großer Tippfläche, Rückfrage bei Regel entfernen; Schalter sagt weiter „an“, Text sagt „bekommt Leads nach …“ |
| Team-Leads (Berater) | 45 | 50 | Übernehmen ohne Browser-Dialog, eigener Hinweis ohne Zugriff; Liste weiter ohne Phase/Termin |
| Einstellungen, Postfach | 70 | 75 | Betreff lesbar, Rückfragen; Knöpfe 36 px |
| Einrichtung (offen) | 67,5 | 80 | neu gebaut: eine Hauptaktion, Fortschritt; bestehende Kunden müssen sich neu zurechtfinden; Schrittbildschirme nicht einzeln durchgeklickt |
| Konto, Provisionen | 72,5 | 75 | Warnung bei ungespeicherten Änderungen, Felder 16 px |
| Kalender, Wachstum, Termin | unverändert | unverändert | nicht vertieft; Wachstum ohne Sprungmarken |

## Nicht oder nur teilweise geprüft

* Echtes iPhone (Zoom beim Antippen): nur `getComputedStyle` in Chromium mit Handy-Emulation.
* „Starten“ im Bestand und Entwurf löschen: Modul im Demo-Kunden ausgeblendet, nur Code.
* Senden-Knopf und Antwortfeld im Chat: in den Demodaten hat kein Chat ein offenes Antwortfenster, nur Code.
* Kalender trennen, Postfach trennen, Pipedrive, Logo, Kundenlink: nur Code (Rückfrage-Baustein überall gleich; Vorlage löschen und Abschluss zurücknehmen live geprüft).
* Neue Einrichtung: nur Übersicht (Handy, Rechner), keine Schrittbildschirme.
* Tastatur-Fokus über alle Fenster, Screenreader: nur Fokus beim Öffnen eines Sheets geprüft.
* Kontraste nicht ausgewertet.

## Dateien

* Belegbilder (Skala 2, 390 px): `nach-laden-800ms-m.png`, `nach-abschluss-zuruecknehmen-m.png`, `nach-notiz-loeschen-m.png`, `nach-ergebnis-heute-m.png`, `nach-ergebnis-kontakt-anders-m.png`, `nach-zurueck-liste-m.png`, `nach-zurueck-pipeline-m.png`, `nach-filter-m.png`, `nach-postfach-vorlagen-m.png`, `nach-chat-m.png`. Skala 1: `nach-kein-zugriff-m.png`, `nach-einrichtung-neu-m.png`, `nach-pipeline-d.png`.
* Alle Aufnahmen und Skripte: `np/shots/`, `np/audit-*.json`, `np/shoot.js`, `np/flow.js`.
